const prisma = require('../config/prisma');
const { ActivityReservationModel, ActivityModel, ClientModel } = require('../models');
const AppError = require('../utils/AppError');
const { toPrismaPagination, buildMeta } = require('../utils/pagination');

const list = async ({ page, limit, activityId, clientId, from, to }) => {
  const where = {
    ...(activityId && { activityId }),
    ...(clientId && { clientId }),
    ...((from || to) && { date: { ...(from && { gte: from }), ...(to && { lte: to }) } }),
  };
  const [items, total] = await Promise.all([
    ActivityReservationModel.findMany({ where, ...toPrismaPagination({ page, limit }) }),
    ActivityReservationModel.count(where),
  ]);
  return { items, meta: buildMeta({ page, limit }, total) };
};

const getById = async (id) => {
  const booking = await ActivityReservationModel.findByIdDetailed(id);
  if (!booking) throw AppError.notFound('Activity reservation not found');
  return booking;
};

const findActivity = async (id, db) => {
  const activity = await ActivityModel.findById(id, db);
  if (!activity) throw AppError.notFound('Activity not found');
  return activity;
};

const assertClientExists = async (id, db) => {
  if (!(await ClientModel.findById(id, db))) throw AppError.notFound('Client not found');
};

// Activity prices are decimal strings ("150.00"); totals are rounded to cents.
const computePrice = (activity, totalPersons) =>
  Math.round(Number(activity.price) * totalPersons * 100) / 100;

const create = (data) =>
  prisma.$transaction(async (tx) => {
    const activity = await findActivity(data.activityId, tx);
    await assertClientExists(data.clientId, tx);
    return ActivityReservationModel.create(
      {
        activityId: data.activityId,
        clientId: data.clientId,
        date: data.date,
        totalPersons: data.totalPersons,
        price: data.price ?? computePrice(activity, data.totalPersons),
        discount: data.discount,
      },
      tx,
    );
  });

/**
 * Updates a booking. When the activity or number of persons changes and no
 * explicit `price` is sent, the price is recomputed from the activity.
 */
const update = (id, data) =>
  prisma.$transaction(async (tx) => {
    const existing = await ActivityReservationModel.findById(id, tx);
    if (!existing) throw AppError.notFound('Activity reservation not found');
    if (data.clientId && data.clientId !== existing.clientId) await assertClientExists(data.clientId, tx);

    const activityId = data.activityId ?? existing.activityId;
    const totalPersons = data.totalPersons ?? existing.totalPersons;
    const activity = activityId !== existing.activityId ? await findActivity(activityId, tx) : null;

    let { price } = data;
    if (price === undefined && (activity || totalPersons !== existing.totalPersons)) {
      price = computePrice(activity ?? (await findActivity(activityId, tx)), totalPersons);
    }

    return ActivityReservationModel.update(
      id,
      {
        activityId: data.activityId,
        clientId: data.clientId,
        date: data.date,
        totalPersons: data.totalPersons,
        price,
        discount: data.discount,
      },
      tx,
    );
  });

const remove = async (id) => {
  await getById(id);
  await ActivityReservationModel.delete(id);
};

module.exports = { list, getById, create, update, remove };
