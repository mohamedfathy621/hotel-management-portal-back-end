/**
 * Minimal 5-field cron parser, no dependencies.
 *
 *   ┌ minute (0-59)
 *   │ ┌ hour (0-23)
 *   │ │ ┌ day of month (1-31)
 *   │ │ │ ┌ month (1-12 or jan-dec)
 *   │ │ │ │ ┌ day of week (0-7 or sun-sat; 0 and 7 are Sunday)
 *   * * * * *
 *
 * Each field accepts `*`, `5`, `1-5`, `*\/15`, `1-30/5`, `10/5` and lists of
 * those (`1,15,30`). Aliases: @yearly @annually @monthly @weekly @daily
 * @midnight @hourly. As in standard cron, when both day of month and day of
 * week are restricted, a day matches if EITHER matches.
 */

const ALIASES = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
};

const FIELDS = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day of month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12, names: ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'] },
  { name: 'day of week', min: 0, max: 7, names: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] },
];

const MINUTE = 60 * 1000;
// Far enough to find Feb 29 from any date; anything later never matches.
const SEARCH_LIMIT = 8 * 366 * 24 * 60 * MINUTE;

const parseValue = (text, field, expr) => {
  if (field.names) {
    const index = field.names.indexOf(text.toLowerCase());
    if (index !== -1) return index + field.min;
  }
  const n = /^\d+$/.test(text) ? Number(text) : NaN;
  if (!(n >= field.min && n <= field.max)) {
    throw new Error(`Invalid cron expression "${expr}": bad ${field.name} value "${text}"`);
  }
  return n;
};

const parseField = (text, field, expr) => {
  const values = new Set();
  for (const part of text.split(',')) {
    const [range, stepText, extra] = part.split('/');
    if (extra !== undefined || !range || (stepText !== undefined && !/^[1-9]\d*$/.test(stepText))) {
      throw new Error(`Invalid cron expression "${expr}": bad ${field.name} field "${text}"`);
    }
    const step = stepText === undefined ? 1 : Number(stepText);

    let start;
    let end;
    if (range === '*') {
      start = field.min;
      end = field.max;
    } else if (range.includes('-')) {
      const [a, b, more] = range.split('-');
      if (more !== undefined) throw new Error(`Invalid cron expression "${expr}": bad ${field.name} range "${range}"`);
      start = parseValue(a, field, expr);
      end = parseValue(b, field, expr);
      if (start > end) throw new Error(`Invalid cron expression "${expr}": ${field.name} range "${range}" is reversed`);
    } else {
      start = parseValue(range, field, expr);
      end = stepText === undefined ? start : field.max; // "10/5" means 10, 15, 20, ...
    }
    for (let v = start; v <= end; v += step) values.add(v);
  }
  return values;
};

/**
 * Parses a cron expression.
 * @throws {Error} with a message naming the bad field
 */
const parseCron = (expression) => {
  if (typeof expression !== 'string') throw new Error('Cron expression must be a string');
  const expr = expression.trim();
  const fields = (ALIASES[expr.toLowerCase()] || expr).split(/\s+/);
  if (fields.length !== 5) {
    throw new Error(`Invalid cron expression "${expression}": expected 5 fields, got ${fields.length}`);
  }

  const [minutes, hours, days, months, weekdays] = fields.map((f, i) => parseField(f, FIELDS[i], expression));
  if (weekdays.has(7)) {
    weekdays.delete(7);
    weekdays.add(0);
  }
  return {
    expression,
    minutes,
    hours,
    days,
    months,
    weekdays,
    // A field starting with "*" counts as unrestricted for the day-of-month/day-of-week OR rule.
    anyDay: fields[2].startsWith('*'),
    anyWeekday: fields[4].startsWith('*'),
  };
};

const LOCAL = {
  parts: (d) => ({ month: d.getMonth() + 1, day: d.getDate(), weekday: d.getDay(), hour: d.getHours(), minute: d.getMinutes() }),
  nextMonth: (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1),
  nextDay: (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1),
  nextHour: (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1),
};

const UTC = {
  parts: (d) => ({ month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: d.getUTCDay(), hour: d.getUTCHours(), minute: d.getUTCMinutes() }),
  nextMonth: (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)),
  nextDay: (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)),
  nextHour: (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours() + 1)),
};

/**
 * Returns the first time strictly after `from` that matches the expression.
 *
 * @param {string|object} cron  expression or the result of parseCron()
 * @param {Date} [from=new Date()]
 * @param {{ utc?: boolean }} [options]  read the fields in UTC instead of server local time
 * @returns {Date}
 * @throws {Error} if the expression can never match (e.g. "0 0 30 2 *")
 */
const nextRun = (cron, from = new Date(), { utc = false } = {}) => {
  const p = typeof cron === 'string' ? parseCron(cron) : cron;
  const clock = utc ? UTC : LOCAL;
  const limit = from.getTime() + SEARCH_LIMIT;

  // Start at the next whole minute.
  let d = new Date(Math.floor(from.getTime() / MINUTE) * MINUTE + MINUTE);

  while (d.getTime() <= limit) {
    const { month, day, weekday, hour, minute } = clock.parts(d);

    if (!p.months.has(month)) {
      d = clock.nextMonth(d);
      continue;
    }
    const dayOk = p.days.has(day);
    const weekdayOk = p.weekdays.has(weekday);
    const dayMatches = p.anyDay || p.anyWeekday ? dayOk && weekdayOk : dayOk || weekdayOk;
    if (!dayMatches) {
      d = clock.nextDay(d);
      continue;
    }
    if (!p.hours.has(hour)) {
      d = clock.nextHour(d);
      continue;
    }
    if (!p.minutes.has(minute)) {
      d = new Date(d.getTime() + MINUTE);
      continue;
    }
    return d;
  }
  throw new Error(`Cron expression "${p.expression}" never matches`);
};

module.exports = { parseCron, nextRun };
