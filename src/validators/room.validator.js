const {
  z,
  uuid,
  nonEmptyString,
  queryBoolean,
  paginationQuerySchema,
  requireAtLeastOneField,
} = require('./common.validator');

const ROOM_TYPES = ['studio', 'double', 'king', 'penthouse'];

const roomType = z.enum(ROOM_TYPES, { message: `Type must be one of: ${ROOM_TYPES.join(', ')}` });
const price = z
  .number({ message: 'Price must be a number' })
  .positive('Price must be greater than 0');

const createRoomSchema = z.object({
  roomNumber: nonEmptyString('Room number', { max: 20 }),
  branchId: uuid,
  type: roomType,
  price,
  reservationId: uuid.nullable().optional(),
});

// reservationId may be set to a reservation id, or to null to free the room.
const updateRoomSchema = requireAtLeastOneField(createRoomSchema.partial());

const listRoomsQuerySchema = paginationQuerySchema.extend({
  branchId: uuid.optional(),
  type: roomType.optional(),
  available: queryBoolean.optional(),
});

module.exports = { ROOM_TYPES, createRoomSchema, updateRoomSchema, listRoomsQuerySchema };
