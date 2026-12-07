const {
  z,
  uuid,
  nonEmptyString,
  discount,
  date,
  paginationQuerySchema,
} = require('./common.validator');
const { clientDataSchema } = require('./client.validator');

const roomNumber = nonEmptyString('Room number', { max: 20 });

const checkDates = (data, ctx) => {
  if (data.dateFrom && data.dateTo && data.dateTo <= data.dateFrom) {
    ctx.addIssue({ code: 'custom', path: ['dateTo'], message: 'dateTo must be after dateFrom' });
  }
};

const checkSingleRoomRef = (data, ctx) => {
  if (data.roomId !== undefined && data.roomNumber !== undefined) {
    ctx.addIssue({
      code: 'custom',
      path: ['roomNumber'],
      message: 'Provide either roomId or roomNumber, not both',
    });
  }
};

/**
 * Create a reservation.
 * - Either `clientId` (existing client) or `client` ({ name, phone, email }) to create a new one.
 * - Room is optional (`roomId` or `roomNumber`).
 * - `branchId` is required unless it can be taken from the given room.
 */
const createReservationSchema = z
  .object({
    dateFrom: date('dateFrom'),
    dateTo: date('dateTo'),
    discount: discount.optional(),
    branchId: uuid.optional(),
    clientId: uuid.optional(),
    client: clientDataSchema.optional(),
    roomId: uuid.optional(),
    roomNumber: roomNumber.optional(),
  })
  .superRefine((data, ctx) => {
    checkDates(data, ctx);
    checkSingleRoomRef(data, ctx);

    if (!data.clientId && !data.client) {
      ctx.addIssue({
        code: 'custom',
        path: ['client'],
        message: 'Client data (name, phone, email) is required when clientId is not provided',
      });
    }
    if (data.clientId && data.client) {
      ctx.addIssue({
        code: 'custom',
        path: ['client'],
        message: 'Provide either clientId or client data, not both',
      });
    }
    if (!data.branchId && !data.roomId && !data.roomNumber) {
      ctx.addIssue({
        code: 'custom',
        path: ['branchId'],
        message: 'branchId is required when no room is provided',
      });
    }
  });

/**
 * Update a reservation. `roomId: null` unassigns the room, `discount: null` removes the discount.
 */
const updateReservationSchema = z
  .object({
    dateFrom: date('dateFrom').optional(),
    dateTo: date('dateTo').optional(),
    discount: discount.nullable().optional(),
    branchId: uuid.optional(),
    clientId: uuid.optional(),
    roomId: uuid.nullable().optional(),
    roomNumber: roomNumber.optional(),
  })
  .superRefine((data, ctx) => {
    checkDates(data, ctx);
    checkSingleRoomRef(data, ctx);
    if (!Object.values(data).some((v) => v !== undefined)) {
      ctx.addIssue({ code: 'custom', path: [], message: 'At least one field must be provided' });
    }
  });

const listReservationsQuerySchema = paginationQuerySchema.extend({
  branchId: uuid.optional(),
  clientId: uuid.optional(),
});

module.exports = {
  createReservationSchema,
  updateReservationSchema,
  listReservationsQuerySchema,
};
