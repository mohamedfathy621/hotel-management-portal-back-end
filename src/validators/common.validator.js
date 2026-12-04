const { z } = require('zod');

const uuid = z.uuid({ message: 'Must be a valid UUID' });

const idParamSchema = z.object({ id: uuid });

// Normalize first (trim + lowercase), then validate the format.
const email = z
  .string({ message: 'Email is required' })
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: 'Must be a valid email address' }));

module.exports = { z, uuid, idParamSchema, email };
