const prisma = require('../config/prisma');

// Fields that are safe to return to clients (never expose the password hash).
const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  clientId: true,
  expiresAt: true,
  createdAt: true,
  updatedAt: true,
};

const UserModel = {
  publicUserSelect,

  findById: (id, db = prisma) => db.user.findUnique({ where: { id } }),

  findByEmail: (email, db = prisma) => db.user.findUnique({ where: { email } }),

  findPublicById: (id, db = prisma) =>
    db.user.findUnique({ where: { id }, select: publicUserSelect }),

  create: (data, db = prisma) => db.user.create({ data, select: publicUserSelect }),

  update: (id, data, db = prisma) =>
    db.user.update({ where: { id }, data, select: publicUserSelect }),

  findByClientId: (clientId, db = prisma) => db.user.findUnique({ where: { clientId } }),

  upsertByClientId: (clientId, data, db = prisma) =>
    db.user.upsert({
      where: { clientId },
      create: { ...data, clientId },
      update: data,
      select: publicUserSelect,
    }),

  // Deletes a temporary account only if it really has expired (its expiry may
  // have been extended since the deletion was scheduled). Returns the count.
  deleteIfExpired: (id, now = new Date(), db = prisma) =>
    db.user.deleteMany({ where: { id, role: 'CLIENT', expiresAt: { lte: now } } }),

  // Usable guest accounts whose client has a stay in progress at the branch.
  findGuestIdsStayingAt: (branchId, now = new Date(), db = prisma) =>
    db.user.findMany({
      where: {
        role: 'CLIENT',
        isActive: true,
        expiresAt: { gt: now },
        client: { reservations: { some: { branchId, dateFrom: { lte: now }, dateTo: { gt: now } } } },
      },
      select: { id: true },
    }),

  findExpiredClientIds: (now = new Date(), db = prisma) =>
    db.user.findMany({ where: { role: 'CLIENT', expiresAt: { lte: now } }, select: { id: true } }),
};

module.exports = UserModel;
