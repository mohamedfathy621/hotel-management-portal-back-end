const { TaskTimeoutError } = require('./errors');

/**
 * Runs a task's handler for one attempt of a job, enforcing the task timeout.
 *
 * The handler gets `(payload, ctx)` where ctx is
 *   { jobId, taskName, attempt, maxRetries, signal }
 * `signal` is an AbortSignal that is aborted on timeout. JavaScript can't kill a
 * running function, so long handlers should pass `signal` to fetch/Prisma or
 * check `signal.aborted` to stop early.
 */
const runHandler = async (task, job) => {
  const controller = new AbortController();
  const ctx = {
    jobId: job.id,
    taskName: task.name,
    attempt: job.attempt,
    maxRetries: job.maxRetries,
    signal: controller.signal,
  };
  const run = Promise.resolve().then(() => task.handler(job.payload, ctx));
  if (!task.timeout) return run;

  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new TaskTimeoutError(task.name, task.timeout);
      controller.abort(err);
      reject(err);
    }, task.timeout);
  });
  try {
    return await Promise.race([run, timeout]);
  } finally {
    clearTimeout(timer);
  }
};

// Exponential backoff with "equal jitter": half of the delay is fixed, the other
// half random, so many failing jobs don't all retry at the same moment.
const retryDelayFor = (task, attempt) => {
  const base = Math.min(task.retryMaxDelay, task.retryDelay * 2 ** (attempt - 1));
  return Math.round(base / 2 + Math.random() * (base / 2));
};

module.exports = { runHandler, retryDelayFor };
