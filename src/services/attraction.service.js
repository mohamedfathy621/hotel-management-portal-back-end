const { AttractionModel, BranchModel } = require('../models');
const AppError = require('../utils/AppError');
const { toPrismaPagination, buildMeta } = require('../utils/pagination');

const list = async ({ page, limit, branchId, search }) => {
  const where = {
    ...(branchId && { branchId }),
    ...(search && {
      OR: [{ name: { contains: search } }, { description: { contains: search } }, { location: { contains: search } }],
    }),
  };
  const [items, total] = await Promise.all([
    AttractionModel.findMany({ where, ...toPrismaPagination({ page, limit }) }),
    AttractionModel.count(where),
  ]);
  return { items, meta: buildMeta({ page, limit }, total) };
};

const getById = async (id) => {
  const attraction = await AttractionModel.findById(id);
  if (!attraction) throw AppError.notFound('Attraction not found');
  return attraction;
};

const assertBranchExists = async (branchId) => {
  if (!(await BranchModel.findById(branchId))) throw AppError.notFound('Branch not found');
};

const create = async (data) => {
  await assertBranchExists(data.branchId);
  return AttractionModel.create(data);
};

const update = async (id, data) => {
  await getById(id);
  if (data.branchId) await assertBranchExists(data.branchId);
  return AttractionModel.update(id, data);
};

const remove = async (id) => {
  await getById(id);
  await AttractionModel.delete(id);
};

module.exports = { list, getById, create, update, remove };
