const config = require('../config');

/**
 * Durable broker: jobs are rows in the `task_jobs` table (Prisma model TaskJob),
 * so they survive a restart or crash. Implements the interface documented in
 * memory.broker.js.
 *
 * Row lifecycle:
 *   push        -> PENDING (insert, or replace an existing row with the same id)
 *   popDue      -> ACTIVE  (claimed atomically, so two workers never get the same job)
 *   ack         -> deleted (succeeded)
 *   fail        -> FAILED  (out of retries; kept for inspection)
 *   push (retry)-> PENDING with the new runAt / attempt / lastError
 *   recover     -> ACTIVE rows back to PENDING (on worker start: the previous
 *                  process died while running them)
 */
class PrismaBroker {
  constructor(prisma = require('../../config/prisma')) {
    this.prisma = prisma;
    this.db = prisma.taskJob;
    // Other processes (or a restart) may add rows this worker was not told about,
    // so the worker also checks the table at this interval.
    this.pollInterval = config.pollInterval;
  }

  static toJob(row) {
    return {
      id: row.id,
      name: row.name,
      payload: JSON.parse(row.payload),
      attempt: row.attempt,
      maxRetries: row.maxRetries,
      runAt: row.runAt.getTime(),
      enqueuedAt: row.enqueuedAt.getTime(),
      lastError: row.lastError,
    };
  }

  async push(job) {
    const data = {
      name: job.name,
      payload: JSON.stringify(job.payload),
      status: 'PENDING',
      attempt: job.attempt,
      maxRetries: job.maxRetries,
      runAt: new Date(job.runAt),
      enqueuedAt: new Date(job.enqueuedAt),
      lastError: job.lastError ?? null,
    };
    await this.db.upsert({ where: { id: job.id }, create: { id: job.id, ...data }, update: data });
  }

  async popDue(now) {
    // Claim with a conditional update: if another worker took the row first,
    // count is 0 and we try the next one.
    for (let tries = 0; tries < 5; tries += 1) {
      const row = await this.db.findFirst({
        where: { status: 'PENDING', runAt: { lte: new Date(now) } },
        orderBy: [{ runAt: 'asc' }, { createdAt: 'asc' }],
      });
      if (!row) return null;
      const { count } = await this.db.updateMany({
        where: { id: row.id, status: 'PENDING' },
        data: { status: 'ACTIVE' },
      });
      if (count === 1) return PrismaBroker.toJob(row);
    }
    return null;
  }

  async ack(job) {
    await this.db.deleteMany({ where: { id: job.id } });
  }

  async fail(job) {
    await this.db.updateMany({
      where: { id: job.id },
      data: { status: 'FAILED', attempt: job.attempt, lastError: job.lastError ?? null },
    });
  }

  async recover() {
    const { count } = await this.db.updateMany({ where: { status: 'ACTIVE' }, data: { status: 'PENDING' } });
    return count;
  }

  async nextRunAt() {
    const row = await this.db.findFirst({
      where: { status: 'PENDING' },
      orderBy: { runAt: 'asc' },
      select: { runAt: true },
    });
    return row ? row.runAt.getTime() : null;
  }

  async get(id) {
    const row = await this.db.findFirst({ where: { id, status: 'PENDING' } });
    return row ? PrismaBroker.toJob(row) : null;
  }

  // Pending or claimed by any worker (used to skip duplicate jobIds).
  async exists(id) {
    return (await this.db.count({ where: { id, status: { in: ['PENDING', 'ACTIVE'] } } })) > 0;
  }

  async remove(id) {
    const { count } = await this.db.deleteMany({ where: { id, status: 'PENDING' } });
    return count === 1;
  }

  async size() {
    return this.db.count({ where: { status: 'PENDING' } });
  }

  // Deletes pending jobs only; FAILED rows are kept (see listFailed / clearFailed).
  async clear() {
    await this.db.deleteMany({ where: { status: 'PENDING' } });
  }

  async listFailed({ limit = 50 } = {}) {
    const rows = await this.db.findMany({ where: { status: 'FAILED' }, orderBy: { updatedAt: 'desc' }, take: limit });
    return rows.map(PrismaBroker.toJob);
  }

  // Puts a FAILED job back in the queue with a fresh set of retries.
  async retryFailed(id, now = Date.now()) {
    const { count } = await this.db.updateMany({
      where: { id, status: 'FAILED' },
      data: { status: 'PENDING', attempt: 0, runAt: new Date(now) },
    });
    return count === 1;
  }

  async clearFailed({ olderThan } = {}) {
    const { count } = await this.db.deleteMany({
      where: { status: 'FAILED', ...(olderThan && { updatedAt: { lt: olderThan } }) },
    });
    return count;
  }
}

module.exports = PrismaBroker;
