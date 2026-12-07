const prisma = require('../config/prisma');
const { ConversationModel, ChatMessageModel, ClientModel, UserModel } = require('../models');
// Direct imports (not ../sockets): socket handlers import this service.
const emitter = require('../sockets/emitter');
const events = require('../sockets/events');
const rooms = require('../sockets/rooms');
const AppError = require('../utils/AppError');
const { isExpired } = require('../utils/account');
const { toPrismaPagination, buildMeta } = require('../utils/pagination');

const isClient = (user) => user.role === 'CLIENT';

// Conversations are only visible to their two participants (404 for anyone else).
const getForParticipant = async (user, id, db) => {
  const conversation = await ConversationModel.findById(id, db);
  const allowed =
    conversation &&
    (isClient(user) ? conversation.clientId === user.clientId : conversation.staffId === user.id);
  if (!allowed) throw AppError.notFound('Conversation not found');
  return conversation;
};

// The guest account of a conversation's client (null if it has none / expired).
const findGuestUser = async (clientId) => {
  const user = await UserModel.findByClientId(clientId);
  return user && user.isActive && !isExpired(user) ? user : null;
};

const toMessage = (message) => ({
  id: message.id,
  conversationId: message.conversationId,
  senderType: message.senderType,
  sender: message.sender,
  body: message.body,
  createdAt: message.createdAt,
});

// Saves a message and delivers it live to both participants (all their tabs).
const deliver = async (conversation, sender, body, db = prisma) => {
  const message = await ChatMessageModel.create(
    {
      conversationId: conversation.id,
      senderId: sender.id,
      senderType: isClient(sender) ? 'CLIENT' : 'STAFF',
      body,
    },
    db,
  );
  await ConversationModel.touch(conversation.id, message.createdAt, db);
  return toMessage(message);
};

const notifyMessage = async (conversation, message) => {
  const guest = await findGuestUser(conversation.clientId);
  const targets = [rooms.user(conversation.staffId), ...(guest ? [rooms.user(guest.id)] : [])];
  emitter.toRoom(targets, events.CHAT_MESSAGE, message);
};

/**
 * A staff member starts a chat with some clients: one conversation per client
 * (reused if it already exists), each optionally opened with `message`. Every
 * client must have an active guest account, so they can take part.
 */
const start = async (staff, { clientIds, message }) => {
  const guests = [];
  for (const clientId of clientIds) {
    if (!(await ClientModel.findById(clientId))) throw AppError.notFound(`Client ${clientId} not found`);
    const guest = await findGuestUser(clientId);
    if (!guest) {
      throw AppError.badRequest('Chats can only be started with clients who have an active guest account', {
        clientId,
      });
    }
    guests.push(guest);
  }

  const started = await prisma.$transaction(async (tx) => {
    const results = [];
    for (const clientId of clientIds) {
      const conversation = await ConversationModel.findOrCreate(clientId, staff.id, tx);
      const opening = message ? await deliver(conversation, staff, message, tx) : null;
      results.push({ conversation, opening });
    }
    return results;
  });

  // Notify after the commit.
  const conversations = [];
  for (const [i, { conversation, opening }] of started.entries()) {
    const fresh = await ConversationModel.findById(conversation.id);
    emitter.toUser(guests[i].id, events.CHAT_STARTED, fresh);
    if (opening) await notifyMessage(fresh, opening);
    conversations.push(fresh);
  }
  return conversations;
};

// Staff: conversations they started; guests: their own.
const listConversations = async (user, { page, limit }) => {
  const where = isClient(user) ? { clientId: user.clientId } : { staffId: user.id };
  const [items, total] = await Promise.all([
    ConversationModel.findMany({ where, ...toPrismaPagination({ page, limit }) }),
    ConversationModel.count(where),
  ]);
  return { items, meta: buildMeta({ page, limit }, total) };
};

// Newest first.
const listMessages = async (user, conversationId, { page, limit }) => {
  await getForParticipant(user, conversationId);
  const where = { conversationId };
  const [items, total] = await Promise.all([
    ChatMessageModel.findMany({ where, ...toPrismaPagination({ page, limit }) }),
    ChatMessageModel.count(where),
  ]);
  return { items: items.map(toMessage), meta: buildMeta({ page, limit }, total) };
};

/** Either participant sends a message; both receive `chat:message`. */
const send = async (user, conversationId, { body }) => {
  const conversation = await getForParticipant(user, conversationId);
  const message = await deliver(conversation, user, body);
  await notifyMessage(conversation, message);
  return message;
};

module.exports = { start, listConversations, listMessages, send };
