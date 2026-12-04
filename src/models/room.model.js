const prisma = require('../config/prisma');

const roomInclude = {
  branch: { select: { id: true, name: true, location: true } },
  reservation: true,
};

const RoomModel = {
  findMany: ({ where, skip, take }, db = prisma) =>
    db.room.findMany({ where, skip, take, orderBy: { roomNumber: 'asc' }, include: roomInclude }),

  count: (where, db = prisma) => db.room.count({ where }),

  findById: (id, db = prisma) => db.room.findUnique({ where: { id } }),

  findByIdDetailed: (id, db = prisma) => db.room.findUnique({ where: { id }, include: roomInclude }),

  findByRoomNumber: (roomNumber, db = prisma) => db.room.findUnique({ where: { roomNumber } }),

  findByReservationId: (reservationId, db = prisma) =>
    db.room.findUnique({ where: { reservationId } }),

  create: (data, db = prisma) => db.room.create({ data, include: roomInclude }),

  update: (id, data, db = prisma) => db.room.update({ where: { id }, data, include: roomInclude }),

  // Detaches a reservation from whichever room currently holds it.
  clearReservation: (reservationId, db = prisma) =>
    db.room.updateMany({ where: { reservationId }, data: { reservationId: null } }),

  delete: (id, db = prisma) => db.room.delete({ where: { id } }),
};

module.exports = RoomModel;
