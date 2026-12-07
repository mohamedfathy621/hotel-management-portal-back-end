const {
  z,
  uuid,
  nonEmptyString,
  priceString,
  date,
  paginationQuerySchema,
  requireAtLeastOneField,
} = require('./common.validator');

// ─── Restaurants ──────────────────────────────────────────────────────────────

const createRestaurantSchema = z.object({
  name: nonEmptyString('Name', { min: 2, max: 150 }),
  branchId: uuid,
});

const updateRestaurantSchema = requireAtLeastOneField(createRestaurantSchema.partial());

const listRestaurantsQuerySchema = paginationQuerySchema.extend({
  branchId: uuid.optional(),
  search: z.string().trim().min(1).optional(),
});

// ─── Menu items ──────────────────────────────────────────────────────────────

const createItemSchema = z.object({
  name: nonEmptyString('Name', { min: 2, max: 150 }),
  description: nonEmptyString('Description', { max: 2000 }),
  price: priceString,
  restaurantId: uuid,
});

const updateItemSchema = requireAtLeastOneField(createItemSchema.partial());

const listItemsQuerySchema = paginationQuerySchema.extend({
  restaurantId: uuid.optional(),
  search: z.string().trim().min(1).optional(),
});

// ─── Orders ──────────────────────────────────────────────────────────────────

// Item ids; repeat an id to order it more than once.
const orderItems = z.array(uuid).min(1, 'An order needs at least one item').max(200);
const totalPrice = z.number({ message: 'totalPrice must be a number' }).nonnegative('totalPrice cannot be negative');

const createOrderSchema = z.object({
  restaurantId: uuid,
  items: orderItems,
  totalPrice: totalPrice.optional(), // default: sum of the item prices
  date: date('date').optional(), // default: now
});

const updateOrderSchema = requireAtLeastOneField(
  z.object({
    restaurantId: uuid.optional(),
    items: orderItems.optional(),
    totalPrice: totalPrice.optional(),
    date: date('date').optional(),
  }),
);

const listOrdersQuerySchema = paginationQuerySchema
  .extend({
    restaurantId: uuid.optional(),
    from: date('from').optional(),
    to: date('to').optional(),
  })
  .refine((q) => !(q.from && q.to && q.to < q.from), { message: '"to" must be after "from"', path: ['to'] });

module.exports = {
  createRestaurantSchema,
  updateRestaurantSchema,
  listRestaurantsQuerySchema,
  createItemSchema,
  updateItemSchema,
  listItemsQuerySchema,
  createOrderSchema,
  updateOrderSchema,
  listOrdersQuerySchema,
};
