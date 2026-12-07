const crypto = require('crypto');
const { z } = require('zod');
const AppError = require('../utils/AppError');
const config = require('./config');
const { getBroker, assertValidBroker } = require('./brokers');
const { getTask, preparePayload } = require('./registry');
const { runHandler } = require('./execute');
const worker = require('./worker');
const { emit, summary } = require('./events');

const optionsSchema = z
  .object({
    countdown: z.number().int().nonnegative().optional(), // ms from now
    eta: z.coerce.date().optional(), // Date, ISO string or timestamp
    retries: z.number().int().nonnegative().optional(), // overrides the task's retries
    jobId: z.string().min(1).optional(), // custom id; a pending job with the same id is not added twice
  })
  .strict()
  .refine((o) => !(o.countdown !== undefined && o.eta !== undefined), {
    message: 'Use either countdown or eta, not both',
    path: ['eta'],
  });

const parseOptions = (options) => {
  const parsed = optionsSchema.safeParse(options);
  if (!parsed.success) {
    throw AppError.badRequest(
      'Invalid task options',
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return parsed.data;
};

/**
 * Queues a task (Celery's apply_async).
 *
 *   await tasks.enqueue('system.ping', { message: 'hi' });
 *   await tasks.enqueue('reservation.remind', { id }, { eta: checkIn });
 *
 * In eager mode the handler runs before this resolves, `result` holds its
 * return value, and a failure is thrown to the caller (no retries).
 *
 * @returns {Promise<{ id: string, name: string, runAt: Date, duplicate: boolean, result?: any }>}
 * @throws {AppError} 400 for an invalid payload or options; Error for an unknown task
 */
const enqueue = async (name, payload, options = {}) => {
  assertValidBroker();
  const task = getTask(name);
  const opts = parseOptions(options);
  const data = preparePayload(task, payload);

  const now = Date.now();
  const job = {
    id: opts.jobId || crypto.randomUUID(),
    name: task.name,
    payload: data,
    attempt: 0,
    maxRetries: opts.retries ?? task.retries,
    runAt: opts.eta ? opts.eta.getTime() : now + (opts.countdown || 0),
    enqueuedAt: now,
    lastError: null,
  };

  if (config.broker === 'eager') {
    job.attempt = 1;
    emit('enqueued', summary(job));
    const result = await runHandler(task, job);
    return { id: job.id, name: job.name, runAt: new Date(now), duplicate: false, result };
  }

  const broker = getBroker();
  if (opts.jobId) {
    if (worker.isActive(job.id) || (await broker.exists(job.id))) {
      const existing = await broker.get(job.id);
      return {
        id: job.id,
        name: job.name,
        runAt: new Date(existing ? existing.runAt : now),
        duplicate: true,
      };
    }
  }

  await broker.push(job);
  emit('enqueued', summary(job));
  worker.notify();
  return { id: job.id, name: job.name, runAt: new Date(job.runAt), duplicate: false };
};

/**
 * Runs a task's handler now, in this process, without the queue (like calling a
 * Celery task function directly). The payload is still validated. No retries.
 */
const run = async (name, payload) => {
  const task = getTask(name);
  const job = { id: crypto.randomUUID(), name: task.name, payload: preparePayload(task, payload), attempt: 1, maxRetries: 0 };
  return runHandler(task, job);
};

/**
 * Removes a pending job (Celery's revoke). A job that is already running can't
 * be revoked.
 *
 * @returns {Promise<boolean>} true if the job was pending and is now removed
 */
const revoke = async (id) => {
  assertValidBroker();
  if (config.broker === 'eager') return false;
  const removed = await getBroker().remove(id);
  if (removed) emit('revoked', { id });
  return removed;
};

// Returns a pending job (a copy), or null if it is unknown, running or finished.
const getJob = async (id) => {
  assertValidBroker();
  if (config.broker === 'eager') return null;
  const job = await getBroker().get(id);
  return job ? { ...job, runAt: new Date(job.runAt), enqueuedAt: new Date(job.enqueuedAt) } : null;
};

// Failed-job admin. Only brokers that keep failed jobs (prisma) support these.
const failedJobsBroker = (fn) => {
  assertValidBroker();
  const broker = config.broker === 'eager' ? null : getBroker();
  if (!broker || typeof broker[fn] !== 'function') {
    throw new Error(`TASKS_BROKER=${config.broker} does not keep failed jobs (use prisma)`);
  }
  return broker;
};

// Most recently failed jobs first: [{ id, name, payload, attempt, lastError, ... }]
const listFailed = async (options) => {
  const jobs = await failedJobsBroker('listFailed').listFailed(options);
  return jobs.map((job) => ({ ...job, runAt: new Date(job.runAt), enqueuedAt: new Date(job.enqueuedAt) }));
};

// Re-queues a failed job now, with its retries reset. Returns false if not found.
const retryFailed = async (id) => {
  const ok = await failedJobsBroker('retryFailed').retryFailed(id);
  if (ok) worker.notify();
  return ok;
};

// Deletes failed jobs (all, or only those that failed before `olderThan`). Returns the count.
const clearFailed = async (options) => failedJobsBroker('clearFailed').clearFailed(options);

const stats = async () => ({
  broker: config.broker,
  running: worker.isRunning(),
  concurrency: config.concurrency,
  active: worker.activeCount(),
  pending: config.broker === 'eager' ? 0 : await getBroker().size(),
});

module.exports = { enqueue, run, revoke, getJob, stats, listFailed, retryFailed, clearFailed };
