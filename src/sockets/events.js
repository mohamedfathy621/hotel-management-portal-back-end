// Event names exchanged over the socket. Add feature events here
// (e.g. NOTIFICATION_NEW: 'notification:new', CHAT_MESSAGE: 'chat:message').
const events = {
  // client -> server
  PING: 'system:ping',
  ROOM_SERVICE_REQUEST: 'room_service:request', // CLIENT: { message }
  ROOM_SERVICE_RESOLVE: 'room_service:resolve', // staff: { requestId, note? }
  CHAT_SEND: 'chat:send', // staff or CLIENT: { conversationId, body }
  BUFFET_ANNOUNCE: 'buffet:announce', // staff: { branchId?, message? }

  // server -> client
  READY: 'system:ready',
  ERROR: 'system:error',
  SESSION_EXPIRED: 'system:session_expired',
  FORCE_DISCONNECT: 'system:force_disconnect',
  ROOM_SERVICE_REQUESTED: 'room_service:requested', // -> staff
  ROOM_SERVICE_RESOLVED: 'room_service:resolved', // -> the client and staff
  CHAT_STARTED: 'chat:started', // -> the client a staff member started a conversation with
  CHAT_MESSAGE: 'chat:message', // -> both participants
  BUFFET_OPEN: 'buffet:open', // -> guests (all, or those staying at the branch)
};

module.exports = events;
