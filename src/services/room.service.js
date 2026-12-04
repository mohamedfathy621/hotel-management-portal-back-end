const prisma = require('../config/prisma');
const { RoomModel, BranchModel, ReservationModel } = require('../models');
const AppError = require('../utils/AppError');
const { toPrismaPagination, buildMeta } = require('../utils/pagination');

const list = async ({ page, limit, branchId, type, available }) => {
  const where = {
    ...(branchId && { branchId }),
    ...(type && { type }),
    ...(available !== undefined && { reservationId: available ? null : { not: null } }),
  };
  const [items, total] = await Promise.all([
    RoomModel.findMany({ where, ...toPrismaPagination({ page, limit }) }),
    RoomModel.count(where),
  ]);
  return { items, meta: buildMeta({ page, limit }, total) };
};

const getById = async (id) => {
  const room = await RoomModel.findByIdDetailed(id);
  if (!room) throw AppError.notFound('Room not found');
  return room;
};

const assertBranchExists = async (branchId, db) => {
  if (!(await BranchModel.findById(branchId, db))) throw AppError.notFound('Branch not found');
};

const assertRoomNumberAvailable = async (roomNumber, excludeId, db) => {
  const existing = await RoomModel.findByRoomNumber(roomNumber, db);
  if (existing && existing.id !== excludeId) {
    throw AppError.conflict(`Room number "${roomNumber}" already exists`);
  }
};

/**
 * Checks that `reservationId` can be attached to a room in `branchId`:
 * the reservation exists, belongs to the same branch and is not held by another room.
 */
const assertReservationAssignable = async (reservationId, branchId, roomId, db) => {
  const reservation = await ReservationModel.findById(reservationId, db);
  if (!reservation) throw AppError.notFound('Reservation not found');
  if (reservation.branchId !== branchId) {
    throw AppError.badRequest('Reservation belongs to a different branch than the room');
  }
  const holder = await RoomModel.findByReservationId(reservationId, db);
  if (holder && holder.id !== roomId) {
    throw AppError.conflict(`Reservation is already assigned to room "${holder.roomNumber}"`);
  }
};

const create = (data) =>
  prisma.$transaction(async (tx) => {
    await assertBranchExists(data.branchId, tx);
    await assertRoomNumberAvailable(data.roomNumber, null, tx);
    if (data.reservationId) {
      await assertReservationAssignable(data.reservationId, data.branchId, null, tx);
    }
    return RoomModel.create(data, tx);
  });

const update = (id, data) =>
  prisma.$transaction(async (tx) => {
    const room = await RoomModel.findById(id, tx);
    if (!room) throw AppError.notFound('Room not found');

    if (data.branchId && data.branchId !== room.branchId) await assertBranchExists(data.branchId, tx);
    if (data.roomNumber && data.roomNumber !== room.roomNumber) {
      await assertRoomNumberAvailable(data.roomNumber, id, tx);
    }

    // Validate the reservation the room will hold after this update (new or existing one).
    const branchId = data.branchId ?? room.branchId;
    const reservationId = data.reservationId !== undefined ? data.reservationId : room.reservationId;
    if (reservationId) await assertReservationAssignable(reservationId, branchId, id, tx);

    return RoomModel.update(id, data, tx);
  });

const remove = async (id) => {
  if (!(await RoomModel.findById(id))) throw AppError.notFound('Room not found');
  await RoomModel.delete(id);
};

module.exports = { list, getById, create, update, remove };
