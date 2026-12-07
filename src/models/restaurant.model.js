const prisma = require('../config/prisma');

const withCounts = { _count: { select: { items: true, orders: true } } };
const branchSelect = { branch: { select: { id: true, name: true } } };

const RestaurantModel = {
  findMany: ({ where, skip, take }, db = prisma) =>
    db.restaurant.findMany({
      where,
      skip,
      take,
      orderBy: { name: 'asc' },
      include: { ...withCounts, ...branchSelect },
    }),

  count: (where, db = prisma) => db.restaurant.count({ where }),

  findById: (id, db = prisma) =>
    db.restaurant.findUnique({ where: { id }, include: { ...withCounts, ...branchSelect } }),

  // With the full menu.
  findByIdDetailed: (id, db = prisma) =>
    db.restaurant.findUnique({
      where: { id },
      include: { ...withCounts, ...branchSelect, items: { orderBy: { name: 'asc' } } },
    }),

  create: (data, db = prisma) => db.restaurant.create({ data, include: branchSelect }),

  update: (id, data, db = prisma) => db.restaurant.update({ where: { id }, data, include: branchSelect }),

  delete: (id, db = prisma) => db.restaurant.delete({ where: { id } }),
};

module.exports = RestaurantModel;
