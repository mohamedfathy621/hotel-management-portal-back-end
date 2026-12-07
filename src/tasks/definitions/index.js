// Task definition modules. Each module exports an array of task definitions:
//   { name, handler(payload, ctx), schema?, retries?, retryDelay?, retryMaxDelay?, timeout? }
// Add new modules (e.g. reservation.tasks.js) to this list.
module.exports = [require('./system.tasks'), require('./clientAccount.tasks')];
