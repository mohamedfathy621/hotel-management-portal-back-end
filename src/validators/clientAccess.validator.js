const { z, uuid } = require('./common.validator');
const { password } = require('./user.validator');

const createInviteSchema = z.object({ reservationId: uuid });

const activateSchema = z.object({
  inviteId: uuid,
  otp: z.string({ message: 'Code is required' }).trim().regex(/^\d{6}$/, 'Code must be 6 digits'),
  password,
});

module.exports = { createInviteSchema, activateSchema };
