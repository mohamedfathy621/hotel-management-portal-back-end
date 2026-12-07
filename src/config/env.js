require('dotenv').config({ quiet: true });

const required = (name, fallback) => {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

const env = {
  nodeEnv,
  port: Number(process.env.PORT) || 3000,
  jwt: {
    // Secrets are mandatory in production; dev falls back to insecure defaults.
    accessSecret: required('JWT_ACCESS_SECRET', isProd ? undefined : 'dev-access-secret'),
    refreshSecret: required('JWT_REFRESH_SECRET', isProd ? undefined : 'dev-refresh-secret'),
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS) || 10,
  clientAccess: {
    // Guest portal page that reads ?invite=&otp= and asks the client for a password.
    activationUrl: process.env.CLIENT_ACTIVATION_URL || 'http://localhost:5173/activate',
    inviteTtlHours: Number(process.env.CLIENT_INVITE_TTL_HOURS) || 48,
    maxOtpAttempts: Number(process.env.CLIENT_INVITE_MAX_ATTEMPTS) || 5,
  },
};

module.exports = env;
