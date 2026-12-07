const { on } = require('../handler');
const events = require('../events');
const chatService = require('../../services/chat.service');
const { sendMessageEventSchema } = require('../../validators/chat.validator');

/**
 * Chat (conversations are started by staff over REST: POST /api/chats):
 *   staff or guest -> chat:send { conversationId, body }   ack: the saved message
 *   server -> both participants  chat:message
 *   server -> guest              chat:started (when a staff member starts a conversation)
 */
module.exports = (socket) => {
  on(socket, events.CHAT_SEND, { schema: sendMessageEventSchema }, async ({ conversationId, body }) =>
    chatService.send(socket.data.user, conversationId, { body }),
  );
};
