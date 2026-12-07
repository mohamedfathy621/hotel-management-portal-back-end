const { z } = require('zod');

const uuid = z.uuid({ message: 'Must be a valid UUID' });

const idParamSchema = z.object({ id: uuid });

// Normalize first (trim + lowercase), then validate the format.
const email = z
  .string({ message: 'Email is required' })
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: 'Must be a valid email address' }));

// "+XX Nx": "+" and a 1-3 digit country code, a single space, then 4-14 digits.
const PHONE_REGEX = /^\+\d{1,3} \d{4,14}$/;
const phone = z
  .string({ message: 'Phone is required' })
  .trim()
  .regex(PHONE_REGEX, 'Phone must follow the format "+XX N..." (e.g. "+20 1012345678")');

const nonEmptyString = (field, { min = 1, max = 255 } = {}) =>
  z
    .string({ message: `${field} is required` })
    .trim()
    .min(min, `${field} must be at least ${min} character(s)`)
    .max(max, `${field} must be at most ${max} characters`);

// Money stored as a decimal string (e.g. "150.00"); numbers are accepted and converted.
const PRICE_STRING_REGEX = /^\d{1,10}(\.\d{1,2})?$/;
const priceString = z.preprocess(
  (v) => (typeof v === 'number' ? String(v) : v),
  z
    .string({ message: 'Price is required' })
    .trim()
    .regex(PRICE_STRING_REGEX, 'Price must be an amount with up to 2 decimals, e.g. "150.00"'),
);

const discount = z
  .number({ message: 'Discount must be a number' })
  .int('Discount must be a whole number')
  .min(1, 'Discount must be between 1 and 100')
  .max(100, 'Discount must be between 1 and 100');

const date = (field) => z.coerce.date({ message: `${field} must be a valid date` });

const queryBoolean = z.enum(['true', 'false']).transform((v) => v === 'true');

const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// Rejects PATCH bodies that contain no recognised field.
const requireAtLeastOneField = (schema) =>
  schema.refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided',
  });

module.exports = {
  z,
  uuid,
  idParamSchema,
  email,
  phone,
  PHONE_REGEX,
  nonEmptyString,
  priceString,
  discount,
  date,
  queryBoolean,
  paginationQuerySchema,
  requireAtLeastOneField,
};
