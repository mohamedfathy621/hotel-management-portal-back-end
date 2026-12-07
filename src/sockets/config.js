// Socket.IO settings. Read here (not in src/config/env.js) so the socket layer
// stays self-contained until it is wired into the app.
const config = {
  path: process.env.SOCKET_PATH || '/socket.io',
  // SOCKET_CORS_ORIGIN: comma separated list of allowed origins, or "*" for any.
  corsOrigin: (process.env.SOCKET_CORS_ORIGIN || '*')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
};

module.exports = config;
