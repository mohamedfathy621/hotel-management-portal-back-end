// Throw from a task handler when retrying cannot help (bad data, record deleted,
// ...). The job fails at once instead of being retried.
class PermanentError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = 'PermanentError';
  }
}

// Raised when a handler runs longer than its task's `timeout`. It is retried
// like any other failure.
class TaskTimeoutError extends Error {
  constructor(taskName, timeout) {
    super(`Task "${taskName}" timed out after ${timeout}ms`);
    this.name = 'TaskTimeoutError';
  }
}

module.exports = { PermanentError, TaskTimeoutError };
