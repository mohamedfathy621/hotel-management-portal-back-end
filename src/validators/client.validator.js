const {
  z,
  email,
  phone,
  nonEmptyString,
  paginationQuerySchema,
  requireAtLeastOneField,
} = require('./common.validator');

const clientDataSchema = z.object({
  name: nonEmptyString('Name', { min: 2, max: 100 }),
  phone,
  email,
});

const updateClientSchema = requireAtLeastOneField(clientDataSchema.partial());

const listClientsQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).optional(),
});

module.exports = { clientDataSchema, updateClientSchema, listClientsQuerySchema };
