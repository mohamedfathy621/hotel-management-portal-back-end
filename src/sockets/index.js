/**
 * Base WebSocket (Socket.IO) layer – not wired into the app yet.
 *
 * To enable it, attach it to the HTTP server in src/server.js:
 *
 *   const http = require('http');
 *   const { initSocket, closeSocket } = require('./sockets');
 *
 *   const server = http.createServer(app);
 *   initSocket(server);
 *   server.listen(env.port, ...);
 *   // on shutdown: await closeSocket();  (also closes the HTTP server)
 *
 * Structure:
 *   config.js     path / CORS settings (SOCKET_PATH, SOCKET_CORS_ORIGIN)
 *   auth.js       JWT handshake auth + disconnect on token expiry
 *   rooms.js      room name helpers (user:<id>, role:<ROLE>)
 *   events.js     event name constants
 *   handler.js    `on()` helper: role check, zod validation, ack/error handling
 *   handlers/     feature event modules, registered for every connection
 *   emitter.js    API for services to push events (toUser, toRole, ...)
 *
 * Client:
 *   const socket = io(URL, { auth: { token: accessToken } });
 *   socket.on('system:ready', ...);
 *   socket.emit('system:ping', (res) => ...);
 */
const { Server } = require('socket.io');
const config = require('./config');
const emitter = require('./emitter');
const { authenticateSocket, scheduleSessionExpiry } = require('./auth');
const registerHandlers = require('./handlers');
const rooms = require('./rooms');
const events = require('./events');

let io = null;

/**
 * Attaches Socket.IO to an HTTP server. Only authenticated users can connect;
 * each socket joins its user room and its role room.
 */
const initSocket = (httpServer) => {
  if (io) return io;

  io = new Server(httpServer, {
    path: config.path,
    cors: { origin: config.corsOrigin.includes('*') ? '*' : config.corsOrigin },
  });

  io.use(authenticateSocket);

  io.on('connection', (socket) => {
    const { user } = socket.data;

    socket.join([rooms.user(user.id), rooms.role(user.role)]);
    scheduleSessionExpiry(socket);
    registerHandlers(socket, io);

    socket.emit(events.READY, {
      socketId: socket.id,
      user: { id: user.id, name: user.name, role: user.role },
    });
  });

  emitter.attach(io);
  return io;
};

const getIO = () => {
  if (!io) throw new Error('Socket.IO has not been initialized');
  return io;
};

const closeSocket = () =>
  new Promise((resolve) => {
    if (!io) return resolve();
    const server = io;
    io = null;
    emitter.detach();
    server.close(() => resolve());
  });

module.exports = { initSocket, getIO, closeSocket, emitter, rooms, events };
