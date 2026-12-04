const prisma = require('../config/prisma');

// Fields that are safe to return to clients (never expose the password hash).
const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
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
};

module.exports = UserModel;
