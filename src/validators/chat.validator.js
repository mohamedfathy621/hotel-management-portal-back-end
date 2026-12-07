const { z, uuid, nonEmptyString, paginationQuerySchema } = require('./common.validator');

const body = nonEmptyString('Message', { max: 4000 });

// A staff member starts conversations with one or more clients, optionally with an opening message.
const startChatSchema = z.object({
  clientIds: z
    .array(uuid)
    .min(1, 'Select at least one client')
    .max(50, 'At most 50 clients at a time')
    .refine((ids) => new Set(ids).size === ids.length, 'Client ids must be unique'),
  message: body.optional(),
});

const sendMessageSchema = z.object({ body });

// Socket version: the conversation id travels in the payload.
const sendMessageEventSchema = sendMessageSchema.extend({ conversationId: uuid });

const listChatsQuerySchema = paginationQuerySchema;

module.exports = { startChatSchema, sendMessageSchema, sendMessageEventSchema, listChatsQuerySchema };
