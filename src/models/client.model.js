const prisma = require('../config/prisma');

const ClientModel = {
  findMany: ({ where, skip, take }, db = prisma) =>
    db.client.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { reservations: true } } },
    }),

  count: (where, db = prisma) => db.client.count({ where }),

  findById: (id, db = prisma) => db.client.findUnique({ where: { id } }),

  findByIdDetailed: (id, db = prisma) =>
    db.client.findUnique({
      where: { id },
      include: {
        reservations: {
          orderBy: { dateFrom: 'desc' },
          include: {
            branch: { select: { id: true, name: true } },
            room: { select: { id: true, roomNumber: true, type: true } },
          },
        },
      },
    }),

  // Finds any client that already uses the given email or phone.
  findByEmailOrPhone: ({ email, phone }, db = prisma) =>
    db.client.findFirst({
      where: { OR: [email && { email }, phone && { phone }].filter(Boolean) },
    }),

  create: (data, db = prisma) => db.client.create({ data }),

  update: (id, data, db = prisma) => db.client.update({ where: { id }, data }),

  delete: (id, db = prisma) => db.client.delete({ where: { id } }),
};

module.exports = ClientModel;
