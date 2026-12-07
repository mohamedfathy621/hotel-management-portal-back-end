const config = require('./config');
const { getBroker, assertValidBroker } = require('./brokers');
const { getTask } = require('./registry');
const { runHandler, retryDelayFor } = require('./execute');
const { PermanentError } = require('./errors');
const { emit, summary } = require('./events');

// setTimeout overflows above ~24.8 days; longer waits are re-armed in steps.
const MAX_TIMER_DELAY = 2 ** 31 - 1;
// Wait before retrying after the broker itself failed (e.g. database down).
const BROKER_ERROR_DELAY = 5000;

let running = false;
let starting = null;
let timer = null;
let pumping = false;
let pumpAgain = false;
const active = new Map(); // job id -> { job, promise }

// A broker write that fails must not crash the worker. With the prisma broker
// the row stays ACTIVE and is re-queued by recover() on the next start.
const brokerCall = async (what, job, fn) => {
  try {
    await fn();
  } catch (err) {
    console.error(`[tasks] broker error while ${what} ${job.name} (${job.id}):`, err);
  }
};

const handleFailure = async (task, job, err) => {
  job.lastError = err && err.message ? err.message : String(err);
  const canRetry = task && !(err instanceof PermanentError) && job.attempt <= job.maxRetries;

  if (canRetry) {
    const delayMs = retryDelayFor(task, job.attempt);
    job.runAt = Date.now() + delayMs;
    await brokerCall('re-queuing', job, () => getBroker().push(job));
    emit('retrying', { ...summary(job), error: err, delayMs });
    console.warn(
      `[tasks] ${job.name} (${job.id}) failed on attempt ${job.attempt}/${job.maxRetries + 1}, ` +
        `retrying in ${delayMs}ms: ${job.lastError}`,
    );
    return;
  }

  await brokerCall('marking as failed', job, () => getBroker().fail(job));
  emit('failed', { ...summary(job), error: err });
  console.error(`[tasks] ${job.name} (${job.id}) failed after ${job.attempt} attempt(s):`, err);
};

const runJob = (job) => {
  const entry = { job, promise: null };
  active.set(job.id, entry);
  job.attempt += 1;

  entry.promise = (async () => {
    const startedAt = Date.now();
    let task = null;
    try {
      task = getTask(job.name);
      emit('started', summary(job));
      const result = await runHandler(task, job);
      await brokerCall('acknowledging', job, () => getBroker().ack(job));
      emit('succeeded', { ...summary(job), result, durationMs: Date.now() - startedAt });
    } catch (err) {
      // task is null for an unknown task (definition removed): fail without retrying.
      await handleFailure(task, job, err);
    } finally {
      active.delete(job.id);
      pump();
    }
  })();
};

const setTimer = (delay) => {
  clearTimeout(timer);
  timer = setTimeout(pump, Math.min(Math.max(delay, 0), MAX_TIMER_DELAY));
};

// Sleeps until the next pending job is due, capped by the broker's pollInterval.
// No timer when every slot is busy: a finishing job pumps again.
const armTimer = async (broker) => {
  clearTimeout(timer);
  timer = null;
  if (!running || active.size >= config.concurrency) return;
  const next = await broker.nextRunAt();
  const poll = broker.pollInterval || Infinity;
  const delay = next === null || next === undefined ? poll : Math.min(next - Date.now(), poll);
  if (delay !== Infinity) setTimer(delay);
};

// Starts due jobs until the concurrency limit is reached. Re-entrant calls are
// folded into one extra pass, so pump() is safe to call from anywhere.
async function pump() {
  if (!running) return;
  if (pumping) {
    pumpAgain = true;
    return;
  }
  pumping = true;
  try {
    do {
      pumpAgain = false;
      const broker = getBroker();
      while (running && active.size < config.concurrency) {
        const job = await broker.popDue(Date.now());
        if (!job) break;
        runJob(job);
      }
      await armTimer(broker);
    } while (pumpAgain && running);
  } catch (err) {
    console.error('[tasks] worker loop error (retrying shortly):', err);
    if (running) setTimer(getBroker().pollInterval || BROKER_ERROR_DELAY);
  } finally {
    pumping = false;
  }
}

/**
 * Starts processing jobs. First lets the broker re-queue jobs left running by a
 * process that died (prisma broker), then runs everything that is due (jobs
 * whose time passed while the server was down run right away).
 * No-op in eager mode (jobs run inside enqueue()).
 *
 * @returns {Promise<void>}
 */
const start = () => {
  assertValidBroker();
  if (config.broker === 'eager' || running) return Promise.resolve();
  if (starting) return starting;

  starting = (async () => {
    const broker = getBroker();
    // Before running = true, so nothing this process claims gets reset.
    if (typeof broker.recover === 'function') {
      const recovered = await broker.recover();
      if (recovered) console.warn(`[tasks] re-queued ${recovered} job(s) interrupted by the last shutdown`);
    }
    const pending = await broker.size();
    if (pending) console.log(`[tasks] worker started with ${pending} pending job(s)`);
    running = true;
    pump();
  })().finally(() => {
    starting = null;
  });
  return starting;
};

// Called by enqueue() so a new job is picked up without waiting for the timer.
const notify = () => {
  if (running) pump();
};

/**
 * Stops taking new jobs and waits up to `timeout` ms for running ones.
 * Pending jobs stay in the broker: kept in the database with the prisma broker,
 * lost when the process exits with the memory broker.
 *
 * @returns {Promise<{ drained: boolean, active: number }>}
 */
const stop = async ({ timeout = config.shutdownTimeout } = {}) => {
  if (starting) await starting.catch(() => {});
  running = false;
  clearTimeout(timer);
  timer = null;

  const pending = [...active.values()].map((entry) => entry.promise);
  if (!pending.length) return { drained: true, active: 0 };

  let waitTimer;
  const drained = await Promise.race([
    Promise.allSettled(pending).then(() => true),
    new Promise((resolve) => {
      waitTimer = setTimeout(() => resolve(false), timeout);
    }),
  ]);
  clearTimeout(waitTimer);
  return { drained, active: active.size };
};

const isRunning = () => running;
const isActive = (id) => active.has(id);
const activeCount = () => active.size;

module.exports = { start, stop, notify, isRunning, isActive, activeCount };
