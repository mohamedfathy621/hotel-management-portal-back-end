const { EventEmitter } = require('events');

/**
 * Job lifecycle events, for logging, metrics or tests:
 *
 *   enqueued   { id, name, attempt, maxRetries, runAt }
 *   started    { ...job }
 *   succeeded  { ...job, result, durationMs }
 *   retrying   { ...job, error, delayMs }
 *   failed     { ...job, error }            (no retries left, or PermanentError)
 *   revoked    { id }
 *   scheduled  { entry, task, at }          (the beat scheduler fired an entry)
 *
 * There is deliberately no "error" event: EventEmitter throws when an "error"
 * event has no listener.
 */
const events = new EventEmitter();

// A listener that throws must never break the queue.
const emit = (name, data) => {
  try {
    events.emit(name, data);
  } catch (err) {
    console.error(`[tasks] "${name}" event listener threw:`, err);
  }
};

const summary = (job) => ({
  id: job.id,
  name: job.name,
  attempt: job.attempt,
  maxRetries: job.maxRetries,
  runAt: new Date(job.runAt),
});

module.exports = { events, emit, summary };
