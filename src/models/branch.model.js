const prisma = require('../config/prisma');

const withCounts = { _count: { select: { rooms: true, reservations: true, restaurants: true } } };

const BranchModel = {
  findMany: ({ where, skip, take }, db = prisma) =>
    db.branch.findMany({ where, skip, take, orderBy: { createdAt: 'desc' }, include: withCounts }),

  count: (where, db = prisma) => db.branch.count({ where }),

  findById: (id, db = prisma) => db.branch.findUnique({ where: { id } }),

  findByIdDetailed: (id, db = prisma) =>
    db.branch.findUnique({
      where: { id },
      include: { ...withCounts, rooms: { orderBy: { roomNumber: 'asc' } } },
    }),

  create: (data, db = prisma) => db.branch.create({ data }),

  update: (id, data, db = prisma) => db.branch.update({ where: { id }, data }),

  delete: (id, db = prisma) => db.branch.delete({ where: { id } }),
};

module.exports = BranchModel;
