/**
 * Base background-task layer (a small Celery-style queue: tasks, broker,
 * worker, beat scheduler). Not used anywhere yet. See README.md.
 *
 *   const tasks = require('../tasks');
 *   await tasks.start();                                        // worker + beat
 *   await tasks.enqueue('system.ping', { message: 'hi' });      // run ASAP
 *   await tasks.enqueue('system.ping', {}, { countdown: 5000 }); // in 5 s
 *   await tasks.stop();                                         // on shutdown
 */
const config = require('./config');
const worker = require('./worker');
const scheduler = require('./scheduler');
const queue = require('./queue');
const { listTasks } = require('./registry');
const { events } = require('./events');
const { PermanentError, TaskTimeoutError } = require('./errors');
const { parseCron, nextRun } = require('./cron');

/**
 * Starts the worker and/or the beat scheduler (like `celery worker -B`).
 * With TASKS_BROKER=prisma the worker first reloads jobs saved before the last
 * shutdown or crash. Pass { beat: false } on all but one process when running
 * several instances.
 *
 * @returns {Promise<void>}
 */
const start = async ({ worker: runWorker = true, beat = true } = {}) => {
  if (runWorker) await worker.start();
  if (beat) scheduler.start();
};

/**
 * Stops the scheduler, then the worker, waiting up to `timeout` ms for running
 * jobs. Call it on graceful shutdown.
 */
const stop = async ({ timeout = config.shutdownTimeout } = {}) => {
  scheduler.stop();
  return worker.stop({ timeout });
};

module.exports = {
  start,
  stop,
  enqueue: queue.enqueue,
  run: queue.run,
  revoke: queue.revoke,
  getJob: queue.getJob,
  stats: queue.stats,
  listFailed: queue.listFailed,
  retryFailed: queue.retryFailed,
  clearFailed: queue.clearFailed,
  listTasks,
  listSchedules: scheduler.listSchedules,
  events,
  PermanentError,
  TaskTimeoutError,
  cron: { parseCron, nextRun },
};
