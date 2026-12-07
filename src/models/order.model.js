const prisma = require('../config/prisma');

const restaurantSelect = { restaurant: { select: { id: true, name: true, branchId: true } } };

const OrderModel = {
  findMany: ({ where, skip, take }, db = prisma) =>
    db.order.findMany({ where, skip, take, orderBy: { date: 'desc' }, include: restaurantSelect }),

  count: (where, db = prisma) => db.order.count({ where }),

  findById: (id, db = prisma) => db.order.findUnique({ where: { id }, include: restaurantSelect }),

  create: (data, db = prisma) => db.order.create({ data, include: restaurantSelect }),

  update: (id, data, db = prisma) => db.order.update({ where: { id }, data, include: restaurantSelect }),

  delete: (id, db = prisma) => db.order.delete({ where: { id } }),
};

module.exports = OrderModel;
