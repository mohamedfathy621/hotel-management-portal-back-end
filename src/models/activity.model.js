const prisma = require('../config/prisma');

const withCounts = { _count: { select: { reservations: true } } };

const ActivityModel = {
  findMany: ({ where, skip, take }, db = prisma) =>
    db.activity.findMany({ where, skip, take, orderBy: { name: 'asc' }, include: withCounts }),

  count: (where, db = prisma) => db.activity.count({ where }),

  findById: (id, db = prisma) => db.activity.findUnique({ where: { id }, include: withCounts }),

  create: (data, db = prisma) => db.activity.create({ data }),

  update: (id, data, db = prisma) => db.activity.update({ where: { id }, data }),

  delete: (id, db = prisma) => db.activity.delete({ where: { id } }),
};

module.exports = ActivityModel;
