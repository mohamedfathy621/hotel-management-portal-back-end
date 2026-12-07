/**
 * Periodic schedules run by the beat scheduler (like Celery's beat_schedule).
 * Each entry enqueues `task` with `payload` on a `cron` expression OR every
 * `every` milliseconds:
 *
 *   {
 *     name: 'release-expired-holds',     // unique, used in logs and job ids
 *     task: 'reservation.releaseExpired', // a registered task name
 *     cron: '*\/15 * * * *',              // OR every: 15 * 60 * 1000
 *     payload: {},                        // optional, checked against the task's schema
 *     options: { retries: 1 },            // optional enqueue options (not countdown/eta/jobId)
 *     runOnStart: false,                  // optional: also enqueue once when beat starts
 *   }
 *
 */
module.exports = [
  {
    // Temporary guest accounts are deleted at their expiry by clientAccount.expire;
    // this catches any that were missed (e.g. memory broker + restart).
    name: 'purge-expired-client-accounts',
    task: 'clientAccount.purgeExpired',
    cron: '*/15 * * * *',
    runOnStart: true,
  },
];
