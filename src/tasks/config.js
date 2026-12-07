// Task queue settings. Read here (not in src/config/env.js) so the task layer
// stays self-contained until it is wired into the app. Invalid values fall back
// to the defaults; an unknown TASKS_BROKER is reported when it is first used.
const toInt = (value, fallback, min = 0) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n >= min ? n : fallback;
};

const config = {
  // memory – keep jobs in this process and run them with the worker (default)
  // prisma – save jobs in the task_jobs table; they survive restarts and crashes
  // eager  – run each job right away inside enqueue(); no worker needed (tests, scripts)
  broker: (process.env.TASKS_BROKER || 'memory').toLowerCase(),
  // prisma broker: how often the worker also checks the table for due jobs
  // (jobs added by another process, or a timer missed while the DB was down).
  pollInterval: toInt(process.env.TASKS_POLL_INTERVAL_MS, 5000, 100),
  // How many jobs the worker runs at the same time.
  concurrency: toInt(process.env.TASKS_CONCURRENCY, 5, 1),
  // Defaults for tasks that don't set their own.
  defaults: {
    retries: toInt(process.env.TASKS_DEFAULT_RETRIES, 3),
    retryDelay: toInt(process.env.TASKS_RETRY_DELAY_MS, 1000),
    retryMaxDelay: toInt(process.env.TASKS_RETRY_MAX_DELAY_MS, 5 * 60 * 1000),
    timeout: toInt(process.env.TASKS_DEFAULT_TIMEOUT_MS, 60 * 1000), // 0 = no timeout
  },
  // Time zone used to read cron expressions: "local" (server time) or "utc".
  cronTimezone: (process.env.TASKS_CRON_TZ || 'local').toLowerCase() === 'utc' ? 'utc' : 'local',
  // How long stop() waits for running jobs before giving up.
  shutdownTimeout: toInt(process.env.TASKS_SHUTDOWN_TIMEOUT_MS, 10 * 1000),
};

module.exports = config;
