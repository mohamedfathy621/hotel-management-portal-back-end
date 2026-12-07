const prisma = require('../config/prisma');

const activityReservationInclude = {
  client: { select: { id: true, name: true, email: true, phone: true } },
  activity: { select: { id: true, name: true, price: true } },
};

const ActivityReservationModel = {
  findMany: ({ where, skip, take }, db = prisma) =>
    db.activityReservation.findMany({
      where,
      skip,
      take,
      orderBy: { date: 'desc' },
      include: activityReservationInclude,
    }),

  count: (where, db = prisma) => db.activityReservation.count({ where }),

  findById: (id, db = prisma) => db.activityReservation.findUnique({ where: { id } }),

  findByIdDetailed: (id, db = prisma) =>
    db.activityReservation.findUnique({ where: { id }, include: activityReservationInclude }),

  create: (data, db = prisma) =>
    db.activityReservation.create({ data, include: activityReservationInclude }),

  update: (id, data, db = prisma) =>
    db.activityReservation.update({ where: { id }, data, include: activityReservationInclude }),

  delete: (id, db = prisma) => db.activityReservation.delete({ where: { id } }),
};

module.exports = ActivityReservationModel;
