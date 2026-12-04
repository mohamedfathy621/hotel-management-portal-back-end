const { z, email } = require('./common.validator');

const loginSchema = z.object({
  email,
  password: z.string({ message: 'Password is required' }).min(1, 'Password is required'),
});

const refreshTokenSchema = z.object({
  refreshToken: z.string({ message: 'Refresh token is required' }).min(1, 'Refresh token is required'),
});

module.exports = { loginSchema, refreshTokenSchema };
