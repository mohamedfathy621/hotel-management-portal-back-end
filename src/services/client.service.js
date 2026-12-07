const prisma = require('../config/prisma');
const { ClientModel, UserModel } = require('../models');
const AppError = require('../utils/AppError');
const { toPrismaPagination, buildMeta } = require('../utils/pagination');

const list = async ({ page, limit, search }) => {
  const where = search
    ? {
        OR: [
          { name: { contains: search } },
          { email: { contains: search } },
          { phone: { contains: search } },
        ],
      }
    : {};
  const [items, total] = await Promise.all([
    ClientModel.findMany({ where, ...toPrismaPagination({ page, limit }) }),
    ClientModel.count(where),
  ]);
  return { items, meta: buildMeta({ page, limit }, total) };
};

const getById = async (id) => {
  const client = await ClientModel.findByIdDetailed(id);
  if (!client) throw AppError.notFound('Client not found');
  return client;
};

// Throws 409 if another client already uses the given email / phone.
const assertContactAvailable = async ({ email, phone }, excludeId, db) => {
  if (!email && !phone) return;
  const existing = await ClientModel.findByEmailOrPhone({ email, phone }, db);
  if (existing && existing.id !== excludeId) {
    const field = email && existing.email === email ? 'email' : 'phone';
    throw AppError.conflict(`A client with this ${field} already exists`, {
      field,
      clientId: existing.id,
    });
  }
};

const update = async (id, data) => {
  if (!(await ClientModel.findById(id))) throw AppError.notFound('Client not found');
  await assertContactAvailable(data, id);
  return prisma.$transaction(async (tx) => {
    const client = await ClientModel.update(id, data, tx);
    // Keep the guest's temporary login account (if any) in sync: they log in with their email.
    if (data.name || data.email) {
      const user = await UserModel.findByClientId(id, tx);
      if (user) await UserModel.update(user.id, { name: client.name, email: client.email }, tx);
    }
    return client;
  });
};

module.exports = { list, getById, update, assertContactAvailable };
