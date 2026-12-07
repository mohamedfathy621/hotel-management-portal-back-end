const {
  z,
  nonEmptyString,
  priceString,
  paginationQuerySchema,
  requireAtLeastOneField,
} = require('./common.validator');

const createActivitySchema = z.object({
  name: nonEmptyString('Name', { min: 2, max: 100 }),
  description: nonEmptyString('Description', { max: 2000 }),
  price: priceString, // per person
});

const updateActivitySchema = requireAtLeastOneField(createActivitySchema.partial());

const listActivitiesQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).optional(),
});

module.exports = { createActivitySchema, updateActivitySchema, listActivitiesQuerySchema };
