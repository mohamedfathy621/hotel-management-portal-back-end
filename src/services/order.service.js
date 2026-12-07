const prisma = require('../config/prisma');
const { OrderModel, ItemModel } = require('../models');
const AppError = require('../utils/AppError');
const { toPrismaPagination, buildMeta } = require('../utils/pagination');
const { findOrThrow: findRestaurant } = require('./restaurant.service');

/**
 * Adds `itemDetails` to orders: one entry per id in `items` (so quantities
 * show), `null` for items deleted since. One query for all the orders.
 */
const withItemDetails = async (orders, db) => {
  const ids = [...new Set(orders.flatMap((o) => o.items))];
  const byId = new Map((await ItemModel.findByIds(ids, db)).map((i) => [i.id, i]));
  return orders.map((o) => ({ ...o, itemDetails: o.items.map((id) => byId.get(id) ?? null) }));
};

// Every item must exist and be on the restaurant's menu. Returns the items in order.
const resolveItems = async (restaurantId, itemIds, db) => {
  const byId = new Map((await ItemModel.findByIds([...new Set(itemIds)], db)).map((i) => [i.id, i]));
  const invalid = [...new Set(itemIds)].filter((id) => byId.get(id)?.restaurantId !== restaurantId);
  if (invalid.length) {
    throw AppError.badRequest("Some items don't exist or aren't on this restaurant's menu", { items: invalid });
  }
  return itemIds.map((id) => byId.get(id));
};

// Item prices are decimal strings; the total is rounded to cents.
const sumPrices = (items) => Math.round(items.reduce((sum, i) => sum + Number(i.price) * 100, 0)) / 100;

const list = async ({ page, limit, restaurantId, from, to }) => {
  const where = {
    ...(restaurantId && { restaurantId }),
    ...((from || to) && { date: { ...(from && { gte: from }), ...(to && { lte: to }) } }),
  };
  const [orders, total] = await Promise.all([
    OrderModel.findMany({ where, ...toPrismaPagination({ page, limit }) }),
    OrderModel.count(where),
  ]);
  return { items: await withItemDetails(orders), meta: buildMeta({ page, limit }, total) };
};

const getById = async (id, db) => {
  const order = await OrderModel.findById(id, db);
  if (!order) throw AppError.notFound('Order not found');
  return (await withItemDetails([order], db))[0];
};

const create = (data) =>
  prisma.$transaction(async (tx) => {
    await findRestaurant(data.restaurantId, tx);
    const items = await resolveItems(data.restaurantId, data.items, tx);
    const order = await OrderModel.create(
      {
        restaurantId: data.restaurantId,
        items: data.items,
        totalPrice: data.totalPrice ?? sumPrices(items),
        date: data.date ?? new Date(),
      },
      tx,
    );
    return getById(order.id, tx);
  });

/**
 * Updates an order. When the items or the restaurant change, the items are
 * checked against the (new) restaurant's menu and, unless `totalPrice` is sent,
 * the total is recomputed.
 */
const update = (id, data) =>
  prisma.$transaction(async (tx) => {
    const existing = await OrderModel.findById(id, tx);
    if (!existing) throw AppError.notFound('Order not found');

    const restaurantId = data.restaurantId ?? existing.restaurantId;
    let { totalPrice } = data;
    if (data.items || restaurantId !== existing.restaurantId) {
      if (restaurantId !== existing.restaurantId) await findRestaurant(restaurantId, tx);
      const items = await resolveItems(restaurantId, data.items ?? existing.items, tx);
      totalPrice ??= sumPrices(items);
    }

    await OrderModel.update(id, { restaurantId: data.restaurantId, items: data.items, totalPrice, date: data.date }, tx);
    return getById(id, tx);
  });

const remove = async (id) => {
  await getById(id);
  await OrderModel.delete(id);
};

module.exports = { list, getById, create, update, remove };
