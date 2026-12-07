const prisma = require('../config/prisma');

const ClientInviteModel = {
  create: (data, db = prisma) => db.clientInvite.create({ data }),

  findById: (id, db = prisma) =>
    db.clientInvite.findUnique({
      where: { id },
      include: { reservation: { include: { client: true } } },
    }),

  incrementAttempts: (id, db = prisma) =>
    db.clientInvite.update({ where: { id }, data: { attempts: { increment: 1 } } }),

  // Marks the invite used only if nobody used it first (guards double submits).
  markUsed: (id, db = prisma) =>
    db.clientInvite.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } }),

  // A new invite replaces older unused ones for the same reservation.
  invalidateOpenForReservation: (reservationId, db = prisma) =>
    db.clientInvite.updateMany({
      where: { reservationId, usedAt: null, expiresAt: { gt: new Date() } },
      data: { expiresAt: new Date() },
    }),
};

module.exports = ClientInviteModel;
