const {
  z,
  nonEmptyString,
  paginationQuerySchema,
  requireAtLeastOneField,
} = require('./common.validator');

const createBranchSchema = z.object({
  name: nonEmptyString('Name', { min: 2, max: 100 }),
  location: nonEmptyString('Location', { min: 2, max: 255 }),
});

const updateBranchSchema = requireAtLeastOneField(createBranchSchema.partial());

const listBranchesQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).optional(),
});

module.exports = { createBranchSchema, updateBranchSchema, listBranchesQuerySchema };
