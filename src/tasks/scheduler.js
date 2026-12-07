const { z } = require('zod');
const config = require('./config');
const { getTask, preparePayload } = require('./registry');
const { parseCron, nextRun } = require('./cron');
const { enqueue } = require('./queue');
const { emit } = require('./events');

const MAX_TIMER_DELAY = 2 ** 31 - 1;

const entrySchema = z
  .object({
    name: z.string().min(1),
    task: z.string().min(1),
    cron: z.string().min(1).optional(),
    every: z.number().int().positive().optional(), // ms
    payload: z.any().optional(),
    options: z.object({ retries: z.number().int().nonnegative().optional() }).strict().optional(),
    runOnStart: z.boolean().optional(),
  })
  .strict()
  .refine((e) => (e.cron === undefined) !== (e.every === undefined), {
    message: 'Set exactly one of "cron" or "every"',
    path: ['cron'],
  });

let entries = []; // { ...entry, parsedCron, nextRunAt }
const timers = new Map(); // entry name -> timeout handle
let started = false;

// Checks every entry up front so a typo fails at startup, not at 3 a.m.
const load = (list) => {
  const seen = new Set();
  return list.map((raw, index) => {
    const parsed = entrySchema.safeParse(raw);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join('.') || '(entry)'}: ${i.message}`).join('; ');
      throw new Error(`Invalid schedule entry #${index} (${raw && raw.name}): ${issues}`);
    }
    const entry = parsed.data;
    if (seen.has(entry.name)) throw new Error(`Schedule "${entry.name}" is defined twice`);
    seen.add(entry.name);

    preparePayload(getTask(entry.task), entry.payload); // throws for an unknown task or bad payload
    return { ...entry, parsedCron: entry.cron ? parseCron(entry.cron) : null, nextRunAt: null };
  });
};

const computeNext = (entry, from) =>
  entry.parsedCron
    ? nextRun(entry.parsedCron, from, { utc: config.cronTimezone === 'utc' })
    : new Date(from.getTime() + entry.every);

const fire = (entry, at) => {
  emit('scheduled', { entry: entry.name, task: entry.task, at });
  // The job id includes the slot time, so the same slot is never queued twice.
  enqueue(entry.task, entry.payload, { ...entry.options, jobId: `beat:${entry.name}:${at.getTime()}` }).catch((err) =>
    console.error(`[tasks] schedule "${entry.name}" could not enqueue ${entry.task}:`, err),
  );
};

const arm = (entry, at) => {
  entry.nextRunAt = at;
  const delay = Math.min(Math.max(at.getTime() - Date.now(), 0), MAX_TIMER_DELAY);
  timers.set(
    entry.name,
    setTimeout(() => {
      if (!started) return;
      if (at.getTime() > Date.now()) return arm(entry, at); // long wait split into steps
      fire(entry, at);
      // Next slot after the later of the planned time and now: no catch-up burst
      // if the process was paused, and no drift for interval schedules.
      arm(entry, computeNext(entry, new Date(Math.max(at.getTime(), Date.now()))));
    }, delay),
  );
};

/**
 * Starts the beat scheduler with the entries from schedules.js (or `list`).
 * Run it in ONE process only, or every process will enqueue every slot.
 */
const start = (list = require('./schedules')) => {
  if (started) return;
  entries = load(list);
  started = true;
  const now = new Date();
  for (const entry of entries) {
    if (entry.runOnStart) fire(entry, now);
    arm(entry, computeNext(entry, now));
  }
};

const stop = () => {
  started = false;
  for (const handle of timers.values()) clearTimeout(handle);
  timers.clear();
  for (const entry of entries) entry.nextRunAt = null;
};

const listSchedules = () =>
  entries.map(({ name, task, cron, every, nextRunAt }) => ({ name, task, cron, every, nextRunAt }));

module.exports = { start, stop, listSchedules, isRunning: () => started };
