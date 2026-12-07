const { ItemModel } = require('../models');
const AppError = require('../utils/AppError');
const { toPrismaPagination, buildMeta } = require('../utils/pagination');
const { findOrThrow: findRestaurant } = require('./restaurant.service');

const list = async ({ page, limit, restaurantId, search }) => {
  const where = {
    ...(restaurantId && { restaurantId }),
    ...(search && { OR: [{ name: { contains: search } }, { description: { contains: search } }] }),
  };
  const [items, total] = await Promise.all([
    ItemModel.findMany({ where, ...toPrismaPagination({ page, limit }) }),
    ItemModel.count(where),
  ]);
  return { items, meta: buildMeta({ page, limit }, total) };
};

const getById = async (id) => {
  const item = await ItemModel.findById(id);
  if (!item) throw AppError.notFound('Item not found');
  return item;
};

const create = async (data) => {
  await findRestaurant(data.restaurantId);
  return ItemModel.create(data);
};

const update = async (id, data) => {
  await getById(id);
  if (data.restaurantId) await findRestaurant(data.restaurantId);
  return ItemModel.update(id, data);
};

// Past orders keep the id and their totalPrice; the item shows as missing in them.
const remove = async (id) => {
  await getById(id);
  await ItemModel.delete(id);
};

module.exports = { list, getById, create, update, remove };
