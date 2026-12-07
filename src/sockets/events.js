// Event names exchanged over the socket. Add feature events here
// (e.g. NOTIFICATION_NEW: 'notification:new', CHAT_MESSAGE: 'chat:message').
const events = {
  // client -> server
  PING: 'system:ping',

  // server -> client
  READY: 'system:ready',
  ERROR: 'system:error',
  SESSION_EXPIRED: 'system:session_expired',
  FORCE_DISCONNECT: 'system:force_disconnect',
};

module.exports = events;
