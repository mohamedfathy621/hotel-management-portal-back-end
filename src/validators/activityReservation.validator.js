const { z, uuid, discount, date, paginationQuerySchema } = require('./common.validator');

const totalPersons = z
  .number({ message: 'totalPersons must be a number' })
  .int('totalPersons must be a whole number')
  .min(1, 'totalPersons must be at least 1')
  .max(1000, 'totalPersons must be at most 1000');

// Total price before discount. When omitted it is computed as activity price x totalPersons.
const price = z.number({ message: 'Price must be a number' }).nonnegative('Price cannot be negative');

const createActivityReservationSchema = z.object({
  activityId: uuid,
  clientId: uuid,
  date: date('date'),
  totalPersons,
  price: price.optional(),
  discount: discount.optional(),
});

// `discount: null` removes the discount.
const updateActivityReservationSchema = z
  .object({
    activityId: uuid.optional(),
    clientId: uuid.optional(),
    date: date('date').optional(),
    totalPersons: totalPersons.optional(),
    price: price.optional(),
    discount: discount.nullable().optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided',
  });

const listActivityReservationsQuerySchema = paginationQuerySchema
  .extend({
    activityId: uuid.optional(),
    clientId: uuid.optional(),
    from: date('from').optional(),
    to: date('to').optional(),
  })
  .refine((q) => !(q.from && q.to && q.to < q.from), { message: '"to" must be after "from"', path: ['to'] });

module.exports = {
  createActivityReservationSchema,
  updateActivityReservationSchema,
  listActivityReservationsQuerySchema,
};
