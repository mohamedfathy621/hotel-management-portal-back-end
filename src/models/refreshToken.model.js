const prisma = require('../config/prisma');

const RefreshTokenModel = {
  create: (data, db = prisma) => db.refreshToken.create({ data }),

  findByHash: (tokenHash, db = prisma) => db.refreshToken.findUnique({ where: { tokenHash } }),

  revoke: (id, db = prisma) =>
    db.refreshToken.update({ where: { id }, data: { revokedAt: new Date() } }),

  revokeIfActive: (id, db = prisma) =>
    db.refreshToken.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),

  revokeAllForUser: (userId, db = prisma) =>
    db.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
};

module.exports = RefreshTokenModel;
