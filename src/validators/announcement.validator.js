const { z, uuid, nonEmptyString } = require('./common.validator');

// No branchId = every guest; with branchId = guests whose stay is in progress there.
const buffetOpenSchema = z.object({
  branchId: uuid.optional(),
  message: nonEmptyString('Message', { max: 500 }).optional(),
});

module.exports = { buffetOpenSchema };
