const { ActivityModel } = require('../models');
const AppError = require('../utils/AppError');
const { toPrismaPagination, buildMeta } = require('../utils/pagination');

const list = async ({ page, limit, search }) => {
  const where = search
    ? { OR: [{ name: { contains: search } }, { description: { contains: search } }] }
    : {};
  const [items, total] = await Promise.all([
    ActivityModel.findMany({ where, ...toPrismaPagination({ page, limit }) }),
    ActivityModel.count(where),
  ]);
  return { items, meta: buildMeta({ page, limit }, total) };
};

const getById = async (id, db) => {
  const activity = await ActivityModel.findById(id, db);
  if (!activity) throw AppError.notFound('Activity not found');
  return activity;
};

const create = (data) => ActivityModel.create(data);

const update = async (id, data) => {
  await getById(id);
  return ActivityModel.update(id, data);
};

// Bookings keep a reference to their activity, so it can't be removed while it has any.
const remove = async (id) => {
  const activity = await getById(id);
  if (activity._count.reservations > 0) {
    throw AppError.conflict('Cannot delete an activity that still has reservations', {
      reservations: activity._count.reservations,
    });
  }
  await ActivityModel.delete(id);
};

module.exports = { list, getById, create, update, remove };
