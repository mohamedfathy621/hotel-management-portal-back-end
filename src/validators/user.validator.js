const { z, email } = require('./common.validator');

const ROLES = ['ADMIN', 'MANAGER', 'STAFF'];

const registerSchema = z.object({
  name: z.string({ message: 'Name is required' }).trim().min(2, 'Name must be at least 2 characters').max(100),
  email,
  password: z
    .string({ message: 'Password is required' })
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be at most 128 characters')
    .regex(/[A-Za-z]/, 'Password must contain at least one letter')
    .regex(/\d/, 'Password must contain at least one number'),
  role: z.enum(ROLES, { message: `Role must be one of: ${ROLES.join(', ')}` }).optional(),
});

module.exports = { ROLES, registerSchema };
