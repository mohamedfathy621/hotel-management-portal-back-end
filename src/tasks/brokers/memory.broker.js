/**
 * In-process broker: pending jobs live in an array sorted by `runAt` (then by
 * enqueue order). Jobs are lost when the process exits.
 *
 * Broker interface (every method may also return a Promise, so a Redis or
 * database broker can implement the same shape):
 *   push(job)       store a pending job (new, or re-queued for a retry), replacing one with the same id
 *   popDue(now)     claim and return the next pending job with runAt <= now, or null
 *   ack(job)        the claimed job succeeded: forget it
 *   fail(job)       the claimed job failed for good (job.lastError is set)
 *   nextRunAt()     runAt of the earliest pending job, or null when empty
 *   get(id)         the pending job with this id, or null
 *   exists(id)      true if a job with this id is pending or claimed (duplicate jobId check)
 *   remove(id)      delete a pending job; true if it existed
 *   size()          number of pending jobs
 *   clear()         delete every pending job
 * Optional:
 *   recover()       called once when the worker starts; re-queues jobs claimed by
 *                   a process that died, returns how many
 *   pollInterval    ms; when set, the worker also checks the broker at least this
 *                   often (for jobs added by other processes)
 *   listFailed / retryFailed / clearFailed   failed-job admin (see prisma.broker.js)
 */
class MemoryBroker {
  constructor() {
    this.jobs = [];
    this.byId = new Map();
    this.seq = 0;
  }

  push(job) {
    const entry = { job, seq: this.seq++ };
    // Binary search for the first job that runs strictly later: equal runAt keeps FIFO order.
    let lo = 0;
    let hi = this.jobs.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.jobs[mid].job.runAt <= job.runAt) lo = mid + 1;
      else hi = mid;
    }
    this.jobs.splice(lo, 0, entry);
    this.byId.set(job.id, job);
  }

  popDue(now) {
    const first = this.jobs[0];
    if (!first || first.job.runAt > now) return null;
    this.jobs.shift();
    this.byId.delete(first.job.id);
    return first.job;
  }

  // popDue already removed the job, and failed jobs are not kept in memory.
  ack() {}

  fail() {}

  nextRunAt() {
    return this.jobs.length ? this.jobs[0].job.runAt : null;
  }

  get(id) {
    return this.byId.get(id) || null;
  }

  // Pending only: jobs running in this process are tracked by the worker.
  exists(id) {
    return this.byId.has(id);
  }

  remove(id) {
    if (!this.byId.has(id)) return false;
    this.byId.delete(id);
    this.jobs = this.jobs.filter((entry) => entry.job.id !== id);
    return true;
  }

  size() {
    return this.jobs.length;
  }

  clear() {
    this.jobs = [];
    this.byId.clear();
  }
}

module.exports = MemoryBroker;
