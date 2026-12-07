# Background tasks layer (`src/tasks/`)

The base for work that should not run inside an HTTP request, or that runs on a
schedule: sending emails in the background, reservation reminders, releasing
expired holds, nightly cleanups, and so on. It is a small Celery-style queue
(tasks, broker, worker, beat scheduler) with **no extra dependencies**. With
`TASKS_BROKER=prisma`, queued jobs are saved in the database and reloaded on
startup, so they survive a restart or crash.

> **Status: in use.** `src/server.js` starts the worker and beat on startup and
> stops them on shutdown. Tasks: `system.ping`, `clientAccount.expire`,
> `clientAccount.purgeExpired` (see [Current tasks](#current-tasks)). The jobs
> table is the `TaskJob` Prisma model (`task_jobs`).
>
> **Keep this file up to date.** Every change to the task layer (new tasks,
> schedules, brokers, config, wiring into services) must be recorded here,
> including an entry in the [Changelog](#changelog).

---

## Contents

- [Current tasks](#current-tasks)
- [Celery → this layer](#celery--this-layer)
- [Folder structure](#folder-structure)
- [How a job runs](#how-a-job-runs)
- [API](#api)
- [Defining tasks](#defining-tasks)
- [Periodic schedules (beat)](#periodic-schedules-beat)
- [Cron syntax](#cron-syntax)
- [Retries, timeouts and failures](#retries-timeouts-and-failures)
- [Brokers (modes)](#brokers-modes)
- [Persistence and recovery (prisma broker)](#persistence-and-recovery-prisma-broker)
- [Events](#events)
- [Configuration](#configuration)
- [Enabling it](#enabling-it)
- [Using it from a service](#using-it-from-a-service)
- [Errors](#errors)
- [Design decisions](#design-decisions)
- [Known limitations / future work](#known-limitations--future-work)
- [Changelog](#changelog)

---

## Current tasks

| Task | Module | Payload | Enqueued by |
| ---- | ------ | ------- | ----------- |
| `system.ping` | `system.tasks.js` | `{ message? }` | nobody (health check / reference) |
| `clientAccount.expire` | `clientAccount.tasks.js` | `{ userId }` | `clientAccess.service.activate`, with `eta` = account expiry and `jobId` = `client-account-expire:<userId>` (re-activation revokes and replaces it) |
| `clientAccount.purgeExpired` | `clientAccount.tasks.js` | none | beat schedule `purge-expired-client-accounts` (`*/15 * * * *`, also on start) |

---

## Celery → this layer

| Celery | Here |
| ------ | ---- |
| `@app.task` | an entry in `definitions/*.tasks.js` |
| `task.delay(x)` / `task.apply_async(x, countdown=, eta=)` | `tasks.enqueue(name, payload, { countdown, eta })` |
| calling the task function directly | `tasks.run(name, payload)` |
| `autoretry_for`, `max_retries`, `retry_backoff` | `retries`, `retryDelay`, `retryMaxDelay` (on by default) |
| `time_limit` | `timeout` |
| `app.control.revoke(id)` | `tasks.revoke(id)` |
| `beat_schedule` + `crontab()` | `schedules.js` with `cron` or `every` |
| `celery worker -B` | `tasks.start()` (`{ worker, beat }`) |
| `task_always_eager` | `TASKS_BROKER=eager` |
| broker (Redis/RabbitMQ) | `brokers/`: `memory` or `prisma` (durable); same interface for Redis later |
| `acks_late` + redelivery after a worker crash | `prisma` broker: interrupted jobs are re-queued on startup |
| signals (`task_success`, ...) | `tasks.events` |

---

## Folder structure

```
src/tasks/
  index.js                public API: start, stop, enqueue, run, revoke, getJob, stats, listTasks, listSchedules, events, ...
  config.js               settings read from environment variables
  registry.js             loads task definitions (lazily), validates payloads
  queue.js                producer side: enqueue, run, revoke, getJob, stats, failed-job admin
  worker.js               consumer side: pulls due jobs, concurrency, retries
  execute.js              runs one attempt of a handler (timeout, AbortSignal), backoff formula
  scheduler.js            beat: fires schedules.js entries on cron / interval
  cron.js                 dependency-free 5-field cron parser + nextRun()
  events.js               lifecycle EventEmitter
  errors.js               PermanentError, TaskTimeoutError
  brokers/
    index.js              picks the broker for TASKS_BROKER
    memory.broker.js      in-process broker + the broker interface
    prisma.broker.js      durable broker: task_jobs table (Prisma model TaskJob)
  definitions/
    index.js              list of task modules
    system.tasks.js       system.ping (health check + reference)
    clientAccount.tasks.js  clientAccount.expire / clientAccount.purgeExpired
  schedules.js            periodic schedule entries
  README.md               this file
```

Always import from `src/tasks` (`index.js`), not from the inner files.

---

## How a job runs

```
enqueue(name, payload, options)
  └─ look up the task (registry; definitions load on first use)
  └─ check options (zod) and payload (JSON round-trip + the task's zod schema)
  └─ eager?  run the handler now, return its result
  └─ jobId given and already pending/claimed?  return { duplicate: true }
  └─ broker.push(job)  (runAt = now + countdown, or eta)
  └─ wake the worker

worker (after start())
  └─ broker.recover()  (prisma: jobs left ACTIVE by a dead process -> PENDING)
  └─ while free slots < TASKS_CONCURRENCY: broker.popDue(now) -> claim + run job
  └─ otherwise sleep until the next job's runAt (one timer; the prisma broker
     also re-checks every TASKS_POLL_INTERVAL_MS)
  └─ job attempt:
       └─ handler(payload, ctx) with timeout
       └─ success -> broker.ack(job) -> "succeeded" event
       └─ failure -> retries left and not PermanentError?
                       yes: push back with backoff delay -> "retrying"
                       no:  broker.fail(job) + log + "failed"

beat (after start())
  └─ for each schedules.js entry: timer until next cron / interval slot
  └─ on fire: enqueue(task, payload, { jobId: "beat:<entry>:<slot time>" })
```

A job is a plain object:
`{ id, name, payload, attempt, maxRetries, runAt, enqueuedAt, lastError }`
(`runAt` / `enqueuedAt` are millisecond timestamps).

---

## API

### `start({ worker = true, beat = true })` → `Promise<void>`

Starts the worker and/or the beat scheduler. Safe to call twice. With the
prisma broker it first re-queues jobs interrupted by the last shutdown (see
[Persistence and recovery](#persistence-and-recovery-prisma-broker)). Jobs
enqueued before `start()` wait in the broker and run once the worker starts;
jobs whose time passed while the server was down run right away. Rejects if
`TASKS_BROKER` is invalid, the database is unreachable, or a schedule entry is
invalid.

### `stop({ timeout = TASKS_SHUTDOWN_TIMEOUT_MS })` → `Promise<{ drained, active }>`

Stops the scheduler, stops taking new jobs and waits up to `timeout` ms for
running ones. `drained` is `false` if some were still running. Call it on
graceful shutdown. The worker keeps a timer while it has pending jobs, so a
script that started it must call `stop()` to exit.

### `enqueue(name, payload = {}, options)` → `Promise<{ id, name, runAt, duplicate, result? }>`

| Option | Type | Notes |
| ------ | ---- | ----- |
| `countdown` | integer ms | run this many ms from now |
| `eta` | `Date` \| ISO string \| timestamp | run at this time (not with `countdown`) |
| `retries` | integer ≥ 0 | overrides the task's `retries` for this job |
| `jobId` | string | custom id; if a job with this id is pending or running, nothing is added and `duplicate: true` is returned. A **failed** job with the same id is replaced |

In eager mode the job runs before the promise resolves, `result` is the
handler's return value and errors are thrown to the caller.

### `run(name, payload)` → `Promise<any>`

Runs the handler now, in this process, without the queue or retries. The
payload is still validated. Handy in tests and scripts.

### `revoke(id)` → `Promise<boolean>`

Removes a **pending** job. Returns `false` if it is unknown, already running or
finished.

### `getJob(id)` → `Promise<Job | null>`

A copy of a pending job (`runAt` / `enqueuedAt` as `Date`s), or `null`.

### `stats()` → `Promise<{ broker, running, concurrency, active, pending }>`

### `listFailed({ limit = 50 })` / `retryFailed(id)` / `clearFailed({ olderThan })`

Prisma broker only (other modes throw). Jobs that ran out of retries are kept
as `FAILED` rows:

- `listFailed` returns them, most recent first, with `lastError` and `attempt`.
- `retryFailed(id)` puts one back in the queue now, with its retries reset.
  Returns `false` if there is no failed job with that id.
- `clearFailed()` deletes them (all, or those that failed before the
  `olderThan` Date) and returns the count. Nothing deletes them automatically;
  a periodic cleanup task is a good first schedule once the layer is in use.

### `listTasks()` / `listSchedules()`

Registered tasks with their effective settings; schedule entries with their
`nextRunAt` (only set while beat runs).

### Also exported

`events` (see [Events](#events)), `PermanentError`, `TaskTimeoutError`,
`cron.parseCron`, `cron.nextRun`.

---

## Defining tasks

A task module in `definitions/` exports an **array** of definitions:

```js
// definitions/reservation.tasks.js
const { z } = require('zod');
const prisma = require('../../config/prisma');
const { PermanentError } = require('../errors');

module.exports = [
  {
    name: 'reservation.sendReminder',          // "<area>.<action>", unique
    schema: z.object({ reservationId: z.string() }),
    retries: 5,                                 // optional, default TASKS_DEFAULT_RETRIES
    retryDelay: 2000,                           // optional, ms before the 1st retry
    retryMaxDelay: 10 * 60 * 1000,              // optional, backoff cap
    timeout: 30 * 1000,                         // optional, ms; 0 = none
    handler: async ({ reservationId }, ctx) => {
      const reservation = await prisma.reservation.findUnique({ where: { id: reservationId } });
      if (!reservation) throw new PermanentError('Reservation no longer exists');
      // ... send the email ...
      return { sent: true };                    // shown in the "succeeded" event
    },
  },
];
```

Then add the module to [definitions/index.js](definitions/index.js) and document
it in the [Changelog](#changelog).

`ctx` is `{ jobId, taskName, attempt, maxRetries, signal }`. `attempt` starts at
1. `signal` is an `AbortSignal` aborted when the timeout hits.

Rules for handlers:

- **Pass ids, not objects.** Payloads are JSON round-tripped (`Date` → ISO
  string, class instances → plain objects) and, with the prisma broker, stored
  as JSON text. Load fresh data inside the handler.
- **Make them idempotent.** A job can run more than once: a retry after a
  partial success, or a job the server was in the middle of when it died
  (re-run on startup). Check state before acting ("already sent?").
- **Keep task names stable** once jobs may be saved in the database. A saved
  job whose task no longer exists fails (as `FAILED`) instead of running.
- **Throw to fail.** Any thrown error is retried; throw `PermanentError` when
  retrying can't help.
- A handler may enqueue other tasks: `require('../index')` at the top of the
  module works because definitions are loaded lazily.

---

## Periodic schedules (beat)

Entries in [schedules.js](schedules.js):

```js
module.exports = [
  { name: 'release-expired-holds', task: 'reservation.releaseExpired', cron: '*/15 * * * *' },
  { name: 'nightly-cleanup', task: 'system.cleanup', cron: '0 3 * * *', payload: { days: 30 } },
  { name: 'heartbeat', task: 'system.ping', every: 60 * 1000, runOnStart: true },
];
```

| Field | Notes |
| ----- | ----- |
| `name` | unique; part of the job id |
| `task` | a registered task name |
| `cron` **or** `every` | cron expression, or interval in ms |
| `payload` | optional, checked against the task schema at start |
| `options` | optional, `{ retries }` |
| `runOnStart` | optional, also enqueue once when beat starts |

- All entries are checked when beat starts (unknown task, bad cron, bad payload
  → `start()` throws).
- Each slot is enqueued with `jobId: beat:<name>:<slot timestamp>`, so the same
  slot is never queued twice.
- Schedules themselves are not saved: they come from `schedules.js` every time
  beat starts. Only the jobs they enqueue are persisted (prisma broker).
- Missed slots (process down or paused) are **skipped**, not caught up.
- Cron uses server local time by default; set `TASKS_CRON_TZ=utc` for UTC.
- **Run beat in exactly one process** (see [Enabling it](#enabling-it)).

---

## Cron syntax

```
┌ minute (0-59)
│ ┌ hour (0-23)
│ │ ┌ day of month (1-31)
│ │ │ ┌ month (1-12 or jan-dec)
│ │ │ │ ┌ day of week (0-7 or sun-sat; 0 and 7 = Sunday)
* * * * *
```

Each field: `*`, `5`, `1-5`, `*/15`, `1-30/5`, `10/5` (10, 15, 20, ...), or a
comma list. Aliases: `@yearly` / `@annually`, `@monthly`, `@weekly`, `@daily` /
`@midnight`, `@hourly`. As in standard cron, when **both** day of month and day
of week are restricted, a day matches if either one matches
(`0 9 1 * mon` = the 1st of the month *and* every Monday).

Seconds are not supported; the smallest cron step is one minute (use `every`
for shorter intervals). In local time, a slot inside a DST gap moves to the
next valid time, and a repeated hour runs once.

---

## Retries, timeouts and failures

- `retries` = retries **after** the first attempt (`3` → up to 4 attempts).
- Delay before retry *n*: `min(retryMaxDelay, retryDelay × 2^(n-1))`, of which a
  random half is jitter. Defaults: 1 s, 2 s, 4 s, ... capped at 5 minutes.
- `PermanentError` fails the job at once.
- On timeout the attempt fails with `TaskTimeoutError` (retried like any error)
  and `ctx.signal` is aborted. JavaScript can't kill a running function, so the
  handler keeps running unless it listens to the signal; pass `signal` to
  `fetch` and check `signal.aborted` in loops.
- A job that finally fails is logged (`[tasks] <name> (<id>) failed after N
  attempt(s)`) and emitted as `failed`. There is no dead-letter store yet.

---

## Brokers (modes)

Set with `TASKS_BROKER`:

| Mode | Where jobs live | Survives restart | Worker needed | Use |
| ---- | --------------- | ---------------- | ------------- | --- |
| `memory` (default) | an array in this process | no | yes | development, jobs that may be lost |
| `prisma` | the `task_jobs` table | yes | yes | production |
| `eager` | nowhere: runs inside `enqueue()` | n/a | no | tests, scripts |

The broker interface is documented in
[brokers/memory.broker.js](brokers/memory.broker.js): `push`, `popDue`, `ack`,
`fail`, `nextRunAt`, `get`, `exists`, `remove`, `size`, `clear`, plus the
optional `recover`, `pollInterval` and failed-job methods. Each method may
return a Promise. Another broker (e.g. Redis) can implement it and be selected
in [brokers/index.js](brokers/index.js) without changing tasks or callers.

---

## Persistence and recovery (prisma broker)

Every job is a row in `task_jobs` (Prisma model `TaskJob`, see
`prisma/schema.prisma`):

| Column | |
| ------ | - |
| `id` | job id (UUID or your `jobId`) |
| `name`, `payload` | task name, payload as JSON text |
| `status` | `PENDING` → `ACTIVE` (claimed by a worker) → deleted on success, or `FAILED` |
| `attempt`, `maxRetries`, `lastError` | retry state |
| `runAt`, `enqueuedAt` | when it should run / was queued |

Index: `(status, runAt)`, which is what the worker queries.

What happens when the server goes down:

| Job state at the time | On the next `start()` |
| --------------------- | --------------------- |
| `PENDING`, time not reached yet (e.g. a reminder for tomorrow) | runs at its `runAt` as planned |
| `PENDING`, time passed while the server was down | runs right away |
| waiting for a retry | retried right away (or at its retry time if still ahead) |
| `ACTIVE` (the server died while running it) | reset to `PENDING` and run again from the start; the interrupted attempt doesn't count against `retries` |
| `FAILED` | stays failed; use `retryFailed(id)` |
| succeeded | already deleted, never runs again |

Notes:

- Claiming is atomic (`UPDATE ... WHERE status = 'PENDING'`), so two workers
  sharing the database never run the same job.
- On graceful shutdown `stop()` waits for running jobs. Any still running when
  the timeout hits stay `ACTIVE` and are re-run on the next start.
- `recover()` resets **every** `ACTIVE` row, so it assumes one worker process
  per database (see [Known limitations](#known-limitations--future-work)).
- If a database call fails while the worker runs (e.g. the DB is briefly
  unreachable), the error is logged and the worker tries again after
  `TASKS_POLL_INTERVAL_MS`. A job whose result could not be written stays
  `ACTIVE` and is re-run on the next start.
- The worker re-checks the table every `TASKS_POLL_INTERVAL_MS` (default 5 s),
  so jobs inserted by another process (a script, a second app instance that
  only enqueues) are picked up.

---

## Events

`tasks.events` is an `EventEmitter`:

| Event | Data |
| ----- | ---- |
| `enqueued` | `{ id, name, attempt, maxRetries, runAt }` |
| `started` | same |
| `succeeded` | same + `result`, `durationMs` |
| `retrying` | same + `error`, `delayMs` |
| `failed` | same + `error` |
| `revoked` | `{ id }` |
| `scheduled` | `{ entry, task, at }` |

```js
tasks.events.on('failed', ({ name, id, error }) => alertOps(`${name} ${id}: ${error.message}`));
```

A listener that throws is logged and ignored. There is no `error` event on
purpose (an unhandled `error` event crashes Node).

---

## Configuration

Read in [config.js](config.js). Importing `src/tasks` never throws or starts
timers; an invalid `TASKS_BROKER` throws on first use.

| Variable | Default | Description |
| -------- | ------- | ----------- |
| `TASKS_BROKER` | `memory` | `memory`, `prisma` or `eager` |
| `TASKS_POLL_INTERVAL_MS` | `5000` | prisma broker: how often the worker re-checks the table (min 100) |
| `TASKS_CONCURRENCY` | `5` | jobs run at the same time |
| `TASKS_DEFAULT_RETRIES` | `3` | for tasks without `retries` |
| `TASKS_RETRY_DELAY_MS` | `1000` | for tasks without `retryDelay` |
| `TASKS_RETRY_MAX_DELAY_MS` | `300000` | for tasks without `retryMaxDelay` |
| `TASKS_DEFAULT_TIMEOUT_MS` | `60000` | for tasks without `timeout`; `0` = none |
| `TASKS_CRON_TZ` | `local` | `local` or `utc` |
| `TASKS_SHUTDOWN_TIMEOUT_MS` | `10000` | default wait in `stop()` |

When the layer is wired in, add these to `.env.example`.

---

## Enabling it

Done in [src/server.js](../server.js):

```js
const tasks = require('./tasks');

// after the HTTP server starts listening (reloads saved jobs with TASKS_BROKER=prisma):
await tasks.start(); // or tasks.start({ beat: false }) on all but one instance

// in the shutdown handler, before disconnecting Prisma:
await tasks.stop();
```

Set `TASKS_BROKER=prisma` in production so queued jobs survive restarts. The
`task_jobs` table is created by the regular `npm run prisma:deploy`.

Running more than one app instance: with the memory broker each instance has
its own queue (fine for fire-and-forget jobs). With the prisma broker all
instances may enqueue, but run the worker and beat in **one** process (see
[Known limitations](#known-limitations--future-work)).

For tests, set `TASKS_BROKER=eager` so jobs run inline and failures surface in
the test.

---

## Using it from a service

```js
const tasks = require('../tasks');

// after the reservation is committed:
await tasks.enqueue('reservation.sendConfirmation', { reservationId: reservation.id });

// a reminder the day before check-in:
await tasks.enqueue(
  'reservation.sendReminder',
  { reservationId: reservation.id },
  { eta: new Date(reservation.checkIn.getTime() - 24 * 60 * 60 * 1000), jobId: `reminder:${reservation.id}` },
);

// cancelled? drop the reminder:
await tasks.revoke(`reminder:${reservation.id}`);
```

Guidelines:

- Enqueue **after** the database transaction commits, so the job never sees
  data that was rolled back.
- Use a meaningful `jobId` when you may need to `revoke` the job later or must
  not queue it twice.
- With the memory broker, pending jobs are lost on restart. Use
  `TASKS_BROKER=prisma` for jobs that must not be lost, such as reminders
  scheduled days ahead.
- Enqueue with the prisma broker writes to the database, so `await` it if you
  need to know the job was saved.

---

## Errors

| Situation | Error |
| --------- | ----- |
| Payload fails the task schema / isn't JSON | `AppError` 400 `Invalid payload for task "<name>"`, `details: [{ path, message }]` |
| Bad options (`countdown` and `eta`, unknown key, ...) | `AppError` 400 `Invalid task options`, `details` |
| Unknown task, invalid task definition, invalid schedule entry | `Error` (programming error) |
| Invalid `TASKS_BROKER` | `Error` with the allowed values |
| Failed-job admin with a broker other than prisma | `Error` |
| Database error during `enqueue` / `start` (prisma broker) | the Prisma error, thrown to the caller |
| Database error inside the running worker | logged, retried after `TASKS_POLL_INTERVAL_MS` (not thrown) |
| Handler fails (queued job) | not thrown; retried, then logged + `failed` event |
| Handler fails (eager mode or `run()`) | thrown to the caller as-is |

---

## Design decisions

- **No dependency.** The app has no Redis, and the current needs (background
  emails, reminders, cleanups) fit one process. The same self-contained
  approach as `src/mail/` and `src/sockets/`: its own `config.js`, no changes
  to existing app code. The `TaskJob` Prisma model is the single, agreed
  exception, needed for persistence.
- **Persistence in the existing database** (`prisma` broker) instead of Redis
  or a JSON file. There's no new infrastructure, writes are transactional, and
  the claim-by-conditional-update keeps it safe if a second worker is ever
  added. The memory broker stays the default so nothing touches the database
  until `TASKS_BROKER=prisma` is set.
- **Claim, then ack** (like Celery's `acks_late`). A job is only removed after
  it succeeds, so a crash mid-run re-runs it instead of losing it. That's why
  handlers must be idempotent.
- **Interrupted attempts don't count as retries.** A deploy or crash shouldn't
  use up a job's retries, and a task with `retries: 0` should still run after a
  restart.
- **Failed jobs are kept** (`FAILED` rows) as a simple dead-letter store you
  can inspect and retry.
- **A broker interface from day one.** The worker only talks to the broker
  through the interface and awaits every call, so adding Redis/BullMQ later is
  a new file, not a rewrite.
- **JSON payloads.** Payloads are JSON round-tripped even in memory, so tasks
  that work now keep working with an out-of-process broker.
- **zod schemas for payloads**, checked at enqueue time, so a bad call fails in
  the caller (400) instead of later in the worker. Same pattern as request
  validation and mail templates.
- **Retries on by default with exponential backoff and jitter**, because most
  background failures (SMTP, network) are temporary. `PermanentError` opts out.
- **Timer-driven.** The worker keeps one timer for the earliest pending job.
  The memory broker never polls; the prisma broker adds a light poll (one
  indexed query every 5 s) to see jobs written by other processes.
- **Own cron parser** (~170 lines) instead of `cron-parser` / `node-cron`:
  standard 5-field syntax covers our needs and keeps the layer dependency-free.
- **Missed beat slots are skipped**, not replayed: a nightly job that missed a
  night should run the next night, not twice in a row.
- **Lazy loading.** Definitions load on first use and nothing starts on import,
  so scripts and tests can import the layer freely, and task modules can import
  the layer to chain tasks.

---

## Known limitations / future work

- **Memory broker is not durable.** It loses pending jobs on restart or crash;
  use the prisma broker for jobs that matter.
- **One worker process per database.** `recover()` resets every `ACTIVE` row at
  startup, which would re-run jobs another live worker is running. Multiple
  workers would need a heartbeat/lease column (`lockedAt` + timeout) instead.
  Beat must also run in one place only.
- **No protection against a job that crashes the server.** It is re-run on
  every start, since interrupted attempts aren't counted. Revoke it or fix the
  handler.
- **No result backend.** Results are only available through the `succeeded`
  event; there is no `AsyncResult.get()`. Succeeded rows are deleted.
- **Failed rows are never cleaned up automatically**; call `clearFailed`.
- **No priorities or named queues.** All jobs share one FIFO-by-`runAt` queue
  and one concurrency limit.
- **Running jobs can't be cancelled**; `revoke` only removes pending ones.
- **Config is read once at import.** Changing env vars needs a restart.

---

## Changelog

Add an entry for every change to the task layer (newest first).

### 2026-12-08: Guest account expiry (first use)
- Wired into `src/server.js`: `tasks.start()` after the HTTP server listens,
  `tasks.stop()` on shutdown.
- Added `clientAccount.expire` and `clientAccount.purgeExpired`
  (`definitions/clientAccount.tasks.js`) and the `purge-expired-client-accounts`
  schedule.
- `.env.example` sets `TASKS_BROKER=prisma`.

### 2026-12-08: Persistent jobs (prisma broker)
- Added the `TaskJob` Prisma model (`task_jobs` table, migration
  `20261207224737_add_task_jobs`), the one agreed change outside this folder.
- Added the `prisma` broker (`TASKS_BROKER=prisma`): jobs are saved, claimed
  atomically, deleted on success and kept as `FAILED` when out of retries.
- On `start()`, jobs interrupted by a shutdown or crash are re-queued and
  overdue jobs run right away. `start()` now returns a Promise.
- Broker interface: added `ack`, `fail`, `exists` and the optional `recover`,
  `pollInterval`, `listFailed`, `retryFailed`, `clearFailed`.
- Added `listFailed`, `retryFailed`, `clearFailed` to the public API and
  `TASKS_POLL_INTERVAL_MS` to the config.
- The worker survives broker errors (logs and retries) instead of stalling.
- Duplicate `jobId` checks now also see jobs claimed by another process.
- Still not used by any service.

### 2026-12-08: Base architecture
- Added the task registry (`definitions/`) with zod payload schemas, and the
  `system.ping` task.
- Added `enqueue` (countdown / eta / retries / jobId), `run`, `revoke`,
  `getJob`, `stats`, `start`, `stop`.
- Added the `memory` and `eager` brokers and the broker interface.
- Added the worker: concurrency limit, exponential backoff with jitter,
  timeouts with `AbortSignal`, `PermanentError`.
- Added the beat scheduler (`schedules.js`, `cron` or `every`) and a
  dependency-free cron parser.
- Added lifecycle `events`.
- No new npm dependencies. Not used by any service yet.
