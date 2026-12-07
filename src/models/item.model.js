const prisma = require('../config/prisma');

const restaurantSelect = { restaurant: { select: { id: true, name: true } } };

const ItemModel = {
  findMany: ({ where, skip, take }, db = prisma) =>
    db.item.findMany({ where, skip, take, orderBy: { name: 'asc' }, include: restaurantSelect }),

  count: (where, db = prisma) => db.item.count({ where }),

  findById: (id, db = prisma) => db.item.findUnique({ where: { id }, include: restaurantSelect }),

  findByIds: (ids, db = prisma) =>
    db.item.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, price: true, restaurantId: true },
    }),

  create: (data, db = prisma) => db.item.create({ data, include: restaurantSelect }),

  update: (id, data, db = prisma) => db.item.update({ where: { id }, data, include: restaurantSelect }),

  delete: (id, db = prisma) => db.item.delete({ where: { id } }),
};

module.exports = ItemModel;
