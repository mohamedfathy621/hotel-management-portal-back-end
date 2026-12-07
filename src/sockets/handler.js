const { ZodError } = require('zod');
const AppError = require('../utils/AppError');
const events = require('./events');

const isProd = process.env.NODE_ENV === 'production';

const toErrorPayload = (err) => {
  if (err instanceof ZodError) {
    return {
      success: false,
      message: 'Validation failed',
      details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    };
  }
  const statusCode = err.statusCode || 500;
  if (statusCode === 500) console.error('[socket]', err);
  const payload = {
    success: false,
    message: statusCode === 500 && isProd ? 'Internal server error' : err.message,
  };
  if (err.details) payload.details = err.details;
  return payload;
};

/**
 * Registers a socket event handler with the same guarantees as the HTTP layer
 * (role check, zod validation, error handling), so handlers only hold logic:
 *
 *   on(socket, 'chat:send', { schema, roles: ['ADMIN'] }, async (payload, socket) => result)
 *
 * If the client passes an acknowledgement callback it receives
 * `{ success: true, data }` or `{ success: false, message, details? }`;
 * without one, errors are emitted to the client as `system:error`.
 */
const on = (socket, event, options, handler) => {
  if (typeof options === 'function') {
    handler = options;
    options = {};
  }
  const { schema, roles = [] } = options;

  socket.on(event, async (...args) => {
    const ack = typeof args[args.length - 1] === 'function' ? args.pop() : null;
    try {
      if (roles.length && !roles.includes(socket.data.user.role)) {
        throw AppError.forbidden('You do not have permission to perform this action');
      }
      const payload = schema ? schema.parse(args[0]) : args[0];
      const data = await handler(payload, socket);
      if (ack) ack({ success: true, data: data ?? null });
    } catch (err) {
      const payload = toErrorPayload(err);
      if (ack) ack(payload);
      else socket.emit(events.ERROR, { event, ...payload });
    }
  });
};

module.exports = { on };
