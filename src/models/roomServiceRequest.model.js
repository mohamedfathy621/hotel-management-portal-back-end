const prisma = require('../config/prisma');

const requestInclude = {
  client: { select: { id: true, name: true } },
  room: { select: { id: true, roomNumber: true } },
  reservation: { select: { id: true, branch: { select: { id: true, name: true } } } },
  resolvedBy: { select: { id: true, name: true } },
};

const RoomServiceRequestModel = {
  findMany: ({ where, skip, take }, db = prisma) =>
    db.roomServiceRequest.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: requestInclude,
    }),

  count: (where, db = prisma) => db.roomServiceRequest.count({ where }),

  findById: (id, db = prisma) =>
    db.roomServiceRequest.findUnique({ where: { id }, include: requestInclude }),

  create: (data, db = prisma) => db.roomServiceRequest.create({ data, include: requestInclude }),

  // Resolves only a PENDING request, so two staff members can't both resolve it.
  resolveIfPending: (id, data, db = prisma) =>
    db.roomServiceRequest.updateMany({ where: { id, status: 'PENDING' }, data: { ...data, status: 'RESOLVED' } }),
};

module.exports = RoomServiceRequestModel;
