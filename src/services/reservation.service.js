const prisma = require('../config/prisma');
const { ReservationModel, RoomModel, BranchModel, ClientModel } = require('../models');
const AppError = require('../utils/AppError');
const { toPrismaPagination, buildMeta } = require('../utils/pagination');
const { assertContactAvailable } = require('./client.service');

const list = async ({ page, limit, branchId, clientId }) => {
  const where = { ...(branchId && { branchId }), ...(clientId && { clientId }) };
  const [items, total] = await Promise.all([
    ReservationModel.findMany({ where, ...toPrismaPagination({ page, limit }) }),
    ReservationModel.count(where),
  ]);
  return { items, meta: buildMeta({ page, limit }, total) };
};

const getById = async (id, db) => {
  const reservation = await ReservationModel.findByIdDetailed(id, db);
  if (!reservation) throw AppError.notFound('Reservation not found');
  return reservation;
};

// Finds a room by id or room number; returns null when neither is given.
const resolveRoom = async ({ roomId, roomNumber }, db) => {
  if (!roomId && !roomNumber) return null;
  const room = roomId
    ? await RoomModel.findById(roomId, db)
    : await RoomModel.findByRoomNumber(roomNumber, db);
  if (!room) throw AppError.notFound('Room not found');
  return room;
};

const assertRoomAssignable = (room, branchId, reservationId = null) => {
  if (room.branchId !== branchId) {
    throw AppError.badRequest('Room belongs to a different branch than the reservation');
  }
  if (room.reservationId && room.reservationId !== reservationId) {
    throw AppError.conflict(`Room "${room.roomNumber}" is already reserved`);
  }
};

/**
 * Creates a reservation.
 * When no clientId is given, a new client is created from the provided client data.
 * When a room is given, it is linked to the new reservation.
 */
const create = (data) =>
  prisma.$transaction(async (tx) => {
    const room = await resolveRoom(data, tx);

    const branchId = data.branchId ?? room.branchId;
    if (!(await BranchModel.findById(branchId, tx))) throw AppError.notFound('Branch not found');
    if (room) assertRoomAssignable(room, branchId);

    let { clientId } = data;
    if (clientId) {
      if (!(await ClientModel.findById(clientId, tx))) throw AppError.notFound('Client not found');
    } else {
      await assertContactAvailable(data.client, null, tx);
      clientId = (await ClientModel.create(data.client, tx)).id;
    }

    const reservation = await ReservationModel.create(
      {
        dateFrom: data.dateFrom,
        dateTo: data.dateTo,
        discount: data.discount,
        branchId,
        clientId,
      },
      tx,
    );

    if (room) await RoomModel.update(room.id, { reservationId: reservation.id }, tx);

    return getById(reservation.id, tx);
  });

/**
 * Updates a reservation. `roomId: null` unassigns its room; `roomId`/`roomNumber` (re)assigns one.
 */
const update = (id, data) =>
  prisma.$transaction(async (tx) => {
    const existing = await ReservationModel.findById(id, tx);
    if (!existing) throw AppError.notFound('Reservation not found');

    const branchId = data.branchId ?? existing.branchId;
    if (branchId !== existing.branchId && !(await BranchModel.findById(branchId, tx))) {
      throw AppError.notFound('Branch not found');
    }

    const dateFrom = data.dateFrom ?? existing.dateFrom;
    const dateTo = data.dateTo ?? existing.dateTo;
    if (dateTo <= dateFrom) throw AppError.badRequest('dateTo must be after dateFrom');

    if (data.clientId && data.clientId !== existing.clientId) {
      if (!(await ClientModel.findById(data.clientId, tx))) throw AppError.notFound('Client not found');
    }

    // Work out which room (if any) the reservation should hold after the update.
    const currentRoom = await RoomModel.findByReservationId(id, tx);
    let targetRoom = currentRoom;
    if (data.roomId === null) {
      targetRoom = null;
    } else if (data.roomId || data.roomNumber) {
      targetRoom = await resolveRoom(data, tx);
    }
    if (targetRoom) assertRoomAssignable(targetRoom, branchId, id);

    await ReservationModel.update(
      id,
      {
        dateFrom: data.dateFrom,
        dateTo: data.dateTo,
        discount: data.discount,
        branchId: data.branchId,
        clientId: data.clientId,
      },
      tx,
    );

    if (currentRoom?.id !== targetRoom?.id) {
      if (currentRoom) await RoomModel.clearReservation(id, tx);
      if (targetRoom) await RoomModel.update(targetRoom.id, { reservationId: id }, tx);
    }

    return getById(id, tx);
  });

/**
 * Deletes a reservation, frees its room, and deletes the client
 * if this was their last reservation.
 */
const remove = (id) =>
  prisma.$transaction(async (tx) => {
    const reservation = await ReservationModel.findById(id, tx);
    if (!reservation) throw AppError.notFound('Reservation not found');

    await RoomModel.clearReservation(id, tx);
    await ReservationModel.delete(id, tx);

    const remaining = await ReservationModel.countByClient(reservation.clientId, tx);
    const clientDeleted = remaining === 0;
    if (clientDeleted) await ClientModel.delete(reservation.clientId, tx);

    return { id, clientId: reservation.clientId, clientDeleted };
  });

module.exports = { list, getById, create, update, remove };
