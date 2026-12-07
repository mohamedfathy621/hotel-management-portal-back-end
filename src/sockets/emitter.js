const rooms = require('./rooms');
const events = require('./events');

/**
 * Server-side API for pushing events, so future services never touch Socket.IO
 * directly:
 *
 *   const { emitter } = require('../sockets');
 *   emitter.toUser(userId, 'notification:new', { ... });
 *   emitter.toRole('MANAGER', 'reservation:created', reservation);
 *
 * Every method is a safe no-op (returns false) until `initSocket` has run.
 */
let io = null;

const attach = (server) => {
  io = server;
};

const detach = () => {
  io = null;
};

const isReady = () => io !== null;

const toRoom = (room, event, payload) => {
  if (!io) return false;
  io.to(room).emit(event, payload);
  return true;
};

const toUser = (userId, event, payload) => toRoom(rooms.user(userId), event, payload);
const toRole = (role, event, payload) => toRoom(rooms.role(role), event, payload);

const broadcast = (event, payload) => {
  if (!io) return false;
  io.emit(event, payload);
  return true;
};

// Closes every open connection of a user (e.g. after deactivation or logout).
const disconnectUser = (userId, reason = 'Your session has been terminated') => {
  if (!io) return false;
  const room = rooms.user(userId);
  io.to(room).emit(events.FORCE_DISCONNECT, { message: reason });
  io.in(room).disconnectSockets(true);
  return true;
};

const isUserOnline = async (userId) => {
  if (!io) return false;
  const sockets = await io.in(rooms.user(userId)).fetchSockets();
  return sockets.length > 0;
};

module.exports = {
  attach,
  detach,
  isReady,
  toRoom,
  toUser,
  toRole,
  broadcast,
  disconnectUser,
  isUserOnline,
};
