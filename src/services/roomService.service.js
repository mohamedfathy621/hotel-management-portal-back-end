const { RoomServiceRequestModel, ReservationModel, UserModel } = require('../models');
// Direct imports (not ../sockets): socket handlers import this service.
const emitter = require('../sockets/emitter');
const events = require('../sockets/events');
const AppError = require('../utils/AppError');
const { toPrismaPagination, buildMeta } = require('../utils/pagination');

// What staff and the client receive over the socket.
const toNotification = (request) => ({
  id: request.id,
  status: request.status,
  message: request.message,
  client: request.client,
  room: request.room,
  branch: request.reservation?.branch ?? null,
  resolvedBy: request.resolvedBy,
  resolutionNote: request.resolutionNote,
  resolvedAt: request.resolvedAt,
  createdAt: request.createdAt,
});

/**
 * Step A + B: a guest asks for room service. The request is saved against
 * their current stay and every connected staff member is notified.
 */
const request = async (user, { message }) => {
  if (user.role !== 'CLIENT' || !user.clientId) {
    throw AppError.forbidden('Only guests can request room service');
  }
  const stay = await ReservationModel.findCurrentForClient(user.clientId);
  if (!stay) throw AppError.badRequest('Room service is only available during your stay');

  const created = await RoomServiceRequestModel.create({
    clientId: user.clientId,
    reservationId: stay.id,
    roomId: stay.room?.id ?? null,
    message,
  });
  emitter.toStaff(events.ROOM_SERVICE_REQUESTED, toNotification(created));
  return created;
};

/**
 * Step C: a staff member resolves a request. The guest (if their account still
 * exists) and the other staff members are notified.
 */
const resolve = async (id, staff, { note } = {}) => {
  const existing = await RoomServiceRequestModel.findById(id);
  if (!existing) throw AppError.notFound('Room service request not found');

  const { count } = await RoomServiceRequestModel.resolveIfPending(id, {
    resolvedById: staff.id,
    resolutionNote: note ?? null,
    resolvedAt: new Date(),
  });
  if (count === 0) throw AppError.conflict('This request has already been resolved');

  const resolved = await RoomServiceRequestModel.findById(id);
  const notification = toNotification(resolved);
  const guest = await UserModel.findByClientId(resolved.clientId);
  if (guest) emitter.toUser(guest.id, events.ROOM_SERVICE_RESOLVED, notification);
  emitter.toStaff(events.ROOM_SERVICE_RESOLVED, notification);
  return resolved;
};

// Staff see every request; a guest only sees their own.
const list = async ({ page, limit, status, clientId }, user) => {
  const where = {
    ...(status && { status }),
    ...(user.role === 'CLIENT' ? { clientId: user.clientId } : clientId && { clientId }),
  };
  const [items, total] = await Promise.all([
    RoomServiceRequestModel.findMany({ where, ...toPrismaPagination({ page, limit }) }),
    RoomServiceRequestModel.count(where),
  ]);
  return { items, meta: buildMeta({ page, limit }, total) };
};

module.exports = { request, resolve, list, toNotification };
