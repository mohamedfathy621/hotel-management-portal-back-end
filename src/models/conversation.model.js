const prisma = require('../config/prisma');

const conversationInclude = {
  client: { select: { id: true, name: true, email: true } },
  staff: { select: { id: true, name: true } },
  messages: { orderBy: { createdAt: 'desc' }, take: 1 }, // last message preview
};

const ConversationModel = {
  findMany: ({ where, skip, take }, db = prisma) =>
    db.conversation.findMany({
      where,
      skip,
      take,
      orderBy: { lastMessageAt: 'desc' },
      include: conversationInclude,
    }),

  count: (where, db = prisma) => db.conversation.count({ where }),

  findById: (id, db = prisma) =>
    db.conversation.findUnique({ where: { id }, include: conversationInclude }),

  // One conversation per (client, staff member): starting again reuses it.
  findOrCreate: (clientId, staffId, db = prisma) =>
    db.conversation.upsert({
      where: { clientId_staffId: { clientId, staffId } },
      create: { clientId, staffId },
      update: {},
      include: conversationInclude,
    }),

  touch: (id, at, db = prisma) => db.conversation.update({ where: { id }, data: { lastMessageAt: at } }),
};

const ChatMessageModel = {
  findMany: ({ where, skip, take }, db = prisma) =>
    db.chatMessage.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: { sender: { select: { id: true, name: true } } },
    }),

  count: (where, db = prisma) => db.chatMessage.count({ where }),

  create: (data, db = prisma) =>
    db.chatMessage.create({ data, include: { sender: { select: { id: true, name: true } } } }),
};

module.exports = { ConversationModel, ChatMessageModel };
