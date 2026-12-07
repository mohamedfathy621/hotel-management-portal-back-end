const { BranchModel } = require('../models');
const AppError = require('../utils/AppError');
const { toPrismaPagination, buildMeta } = require('../utils/pagination');

const list = async ({ page, limit, search }) => {
  const where = search
    ? { OR: [{ name: { contains: search } }, { location: { contains: search } }] }
    : {};
  const [items, total] = await Promise.all([
    BranchModel.findMany({ where, ...toPrismaPagination({ page, limit }) }),
    BranchModel.count(where),
  ]);
  return { items, meta: buildMeta({ page, limit }, total) };
};

const getById = async (id) => {
  const branch = await BranchModel.findByIdDetailed(id);
  if (!branch) throw AppError.notFound('Branch not found');
  return branch;
};

const create = (data) => BranchModel.create(data);

const update = async (id, data) => {
  if (!(await BranchModel.findById(id))) throw AppError.notFound('Branch not found');
  return BranchModel.update(id, data);
};

// A branch can only be removed once it has no rooms, reservations or restaurants.
const remove = async (id) => {
  const branch = await getById(id);
  const { rooms, reservations, restaurants } = branch._count;
  if (rooms > 0 || reservations > 0 || restaurants > 0) {
    throw AppError.conflict('Cannot delete a branch that still has rooms, reservations or restaurants', {
      rooms,
      reservations,
      restaurants,
    });
  }
  await BranchModel.delete(id);
};

module.exports = { list, getById, create, update, remove };
