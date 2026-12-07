const { on } = require('../handler');
const events = require('../events');

// Connection health check: `socket.emit('system:ping', (res) => ...)`.
module.exports = (socket) => {
  on(socket, events.PING, async () => ({ pong: true, serverTime: new Date().toISOString() }));
};
