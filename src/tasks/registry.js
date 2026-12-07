const AppError = require('../utils/AppError');
const config = require('./config');

let tasks = null;

const isNonNegativeInt = (v) => Number.isInteger(v) && v >= 0;

const normalize = (def) => {
  if (!def || typeof def.name !== 'string' || !def.name) throw new Error('Task definition needs a "name"');
  if (typeof def.handler !== 'function') throw new Error(`Task "${def.name}" needs a "handler" function`);
  if (def.schema && typeof def.schema.safeParse !== 'function') {
    throw new Error(`Task "${def.name}": "schema" must be a zod schema`);
  }

  const task = {
    name: def.name,
    handler: def.handler,
    schema: def.schema || null,
    retries: def.retries ?? config.defaults.retries,
    retryDelay: def.retryDelay ?? config.defaults.retryDelay,
    retryMaxDelay: def.retryMaxDelay ?? config.defaults.retryMaxDelay,
    timeout: def.timeout ?? config.defaults.timeout,
  };
  for (const key of ['retries', 'retryDelay', 'retryMaxDelay', 'timeout']) {
    if (!isNonNegativeInt(task[key])) throw new Error(`Task "${def.name}": "${key}" must be a non-negative integer`);
  }
  return Object.freeze(task);
};

// Definitions are loaded on first use, not at import time. That lets a task
// module require('../index') at the top (to enqueue follow-up tasks) without a
// circular-import problem, and keeps importing src/tasks free of side effects.
const load = () => {
  if (tasks) return tasks;
  const map = new Map();
  for (const def of require('./definitions').flat()) {
    const task = normalize(def);
    if (map.has(task.name)) throw new Error(`Task "${task.name}" is defined twice`);
    map.set(task.name, task);
  }
  tasks = map;
  return tasks;
};

const getTask = (name) => {
  const task = load().get(name);
  if (!task) throw new Error(`Unknown task "${name}"`);
  return task;
};

const listTasks = () =>
  [...load().values()].map(({ name, retries, retryDelay, retryMaxDelay, timeout }) => ({
    name,
    retries,
    retryDelay,
    retryMaxDelay,
    timeout,
  }));

/**
 * Turns a payload into what the handler receives. It is JSON round-tripped
 * (Dates become ISO strings, functions/undefined are dropped) so tasks behave
 * the same with an out-of-process broker later, then checked against the
 * task's schema (defaults and coercions applied).
 *
 * @throws {AppError} 400 when the payload is not JSON or fails the schema
 */
const preparePayload = (task, payload = {}) => {
  let data;
  try {
    data = JSON.parse(JSON.stringify(payload) ?? 'null');
  } catch (err) {
    throw AppError.badRequest(`Payload for task "${task.name}" is not JSON-serializable`, [
      { path: '', message: err.message },
    ]);
  }
  if (!task.schema) return data;

  const parsed = task.schema.safeParse(data);
  if (!parsed.success) {
    throw AppError.badRequest(
      `Invalid payload for task "${task.name}"`,
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return parsed.data;
};

module.exports = { getTask, listTasks, preparePayload };
