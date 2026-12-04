const { Prisma } = require('@prisma/client');
const env = require('../config/env');

// Maps known Prisma errors to HTTP errors so they never surface as 500s.
const fromPrismaError = (err) => {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError)) return null;
  switch (err.code) {
    case 'P2002': {
      const target = err.meta?.target;
      const fields = Array.isArray(target) ? target.join(', ') : target;
      return { statusCode: 409, message: `A record with this ${fields || 'value'} already exists` };
    }
    case 'P2003':
      return { statusCode: 409, message: 'Operation violates a relation constraint' };
    case 'P2025':
      return { statusCode: 404, message: 'Resource not found' };
    default:
      return null;
  }
};

// eslint-disable-next-line no-unused-vars
module.exports = (err, req, res, next) => {
  // Malformed JSON bodies from express.json()
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Malformed JSON body' });
  }

  const prismaError = fromPrismaError(err);
  if (prismaError) {
    return res.status(prismaError.statusCode).json({ success: false, message: prismaError.message });
  }

  const statusCode = err.statusCode || 500;
  const body = {
    success: false,
    message: statusCode === 500 && env.nodeEnv === 'production' ? 'Internal server error' : err.message,
  };
  if (err.details) body.details = err.details;
  if (statusCode === 500) console.error(err);
  res.status(statusCode).json(body);
};
