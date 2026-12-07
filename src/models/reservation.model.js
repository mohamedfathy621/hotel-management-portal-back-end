const prisma = require('../config/prisma');

const reservationInclude = {
  client: true,
  branch: { select: { id: true, name: true, location: true } },
  room: { select: { id: true, roomNumber: true, type: true, price: true } },
};

const ReservationModel = {
  include: reservationInclude,

  findMany: ({ where, skip, take }, db = prisma) =>
    db.reservation.findMany({
      where,
      skip,
      take,
      orderBy: { dateFrom: 'desc' },
      include: reservationInclude,
    }),

  count: (where, db = prisma) => db.reservation.count({ where }),

  findById: (id, db = prisma) => db.reservation.findUnique({ where: { id } }),

  findByIdDetailed: (id, db = prisma) =>
    db.reservation.findUnique({ where: { id }, include: reservationInclude }),

  countByClient: (clientId, db = prisma) => db.reservation.count({ where: { clientId } }),

  // All reservations of a client (light), most recent first.
  findManyForClient: (clientId, db = prisma) =>
    db.reservation.findMany({
      where: { clientId },
      orderBy: { dateFrom: 'desc' },
      select: { id: true, dateFrom: true, dateTo: true, branch: { select: { id: true, name: true } } },
    }),

  // The client's stay in progress at `now` (dateFrom <= now < dateTo), if any.
  findCurrentForClient: (clientId, now = new Date(), db = prisma) =>
    db.reservation.findFirst({
      where: { clientId, dateFrom: { lte: now }, dateTo: { gt: now } },
      orderBy: { dateFrom: 'desc' },
      include: reservationInclude,
    }),

  create: (data, db = prisma) => db.reservation.create({ data }),

  update: (id, data, db = prisma) => db.reservation.update({ where: { id }, data }),

  delete: (id, db = prisma) => db.reservation.delete({ where: { id } }),
};

module.exports = ReservationModel;
