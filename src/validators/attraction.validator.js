const {
  z,
  uuid,
  nonEmptyString,
  paginationQuerySchema,
  requireAtLeastOneField,
} = require('./common.validator');

const createAttractionSchema = z.object({
  name: nonEmptyString('Name', { min: 2, max: 150 }),
  description: nonEmptyString('Description', { max: 2000 }),
  location: nonEmptyString('Location', { min: 2, max: 255 }),
  distance: nonEmptyString('Distance', { max: 50 }), // e.g. "2 km", "10 min walk"
  branchId: uuid,
});

const updateAttractionSchema = requireAtLeastOneField(createAttractionSchema.partial());

const listAttractionsQuerySchema = paginationQuerySchema.extend({
  branchId: uuid.optional(),
  search: z.string().trim().min(1).optional(),
});

module.exports = { createAttractionSchema, updateAttractionSchema, listAttractionsQuerySchema };
