const { RestaurantModel, BranchModel } = require('../models');
const AppError = require('../utils/AppError');
const { toPrismaPagination, buildMeta } = require('../utils/pagination');

const list = async ({ page, limit, branchId, search }) => {
  const where = { ...(branchId && { branchId }), ...(search && { name: { contains: search } }) };
  const [items, total] = await Promise.all([
    RestaurantModel.findMany({ where, ...toPrismaPagination({ page, limit }) }),
    RestaurantModel.count(where),
  ]);
  return { items, meta: buildMeta({ page, limit }, total) };
};

const findOrThrow = async (id, db) => {
  const restaurant = await RestaurantModel.findById(id, db);
  if (!restaurant) throw AppError.notFound('Restaurant not found');
  return restaurant;
};

// Includes the menu.
const getById = async (id) => {
  const restaurant = await RestaurantModel.findByIdDetailed(id);
  if (!restaurant) throw AppError.notFound('Restaurant not found');
  return restaurant;
};

const assertBranchExists = async (branchId) => {
  if (!(await BranchModel.findById(branchId))) throw AppError.notFound('Branch not found');
};

const create = async (data) => {
  await assertBranchExists(data.branchId);
  return RestaurantModel.create(data);
};

const update = async (id, data) => {
  await findOrThrow(id);
  if (data.branchId) await assertBranchExists(data.branchId);
  return RestaurantModel.update(id, data);
};

// Orders are sales records, so a restaurant that has any can't be deleted.
// Its menu items are deleted with it.
const remove = async (id) => {
  const restaurant = await findOrThrow(id);
  if (restaurant._count.orders > 0) {
    throw AppError.conflict('Cannot delete a restaurant that has orders', { orders: restaurant._count.orders });
  }
  await RestaurantModel.delete(id);
};

module.exports = { list, getById, create, update, remove, findOrThrow };
