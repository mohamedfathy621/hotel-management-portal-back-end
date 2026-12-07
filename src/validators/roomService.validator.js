const { z, uuid, nonEmptyString, paginationQuerySchema } = require('./common.validator');

const STATUSES = ['PENDING', 'RESOLVED'];

const createRoomServiceSchema = z.object({
  message: nonEmptyString('Message', { max: 1000 }),
});

const resolveRoomServiceSchema = z.object({
  note: nonEmptyString('Note', { max: 1000 }).optional(),
});

// Socket version of resolve: the id travels in the payload.
const resolveRoomServiceEventSchema = resolveRoomServiceSchema.extend({ requestId: uuid });

const listRoomServiceQuerySchema = paginationQuerySchema.extend({
  status: z.enum(STATUSES, { message: `Status must be one of: ${STATUSES.join(', ')}` }).optional(),
  clientId: uuid.optional(),
});

module.exports = {
  createRoomServiceSchema,
  resolveRoomServiceSchema,
  resolveRoomServiceEventSchema,
  listRoomServiceQuerySchema,
};
