const { UserModel, RefreshTokenModel } = require('../models');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { hashPassword } = require('../utils/password');

/**
 * Registers a new user. Anyone may register as STAFF (the default role);
 * assigning any explicit role requires the requester to be an ADMIN.
 */
const register = async ({ name, email, password, role }, requester) => {
  if (role && requester?.role !== 'ADMIN') {
    throw AppError.forbidden('Only admins can assign roles');
  }

  const normalizedEmail = String(email).toLowerCase();
  if (await UserModel.findByEmail(normalizedEmail)) {
    throw AppError.conflict('Email is already registered');
  }

  return UserModel.create({
    name,
    email: normalizedEmail,
    password: await hashPassword(String(password)),
    ...(role && { role }),
  });
};

const getById = async (id) => {
  const user = await UserModel.findPublicById(id);
  if (!user) throw AppError.notFound('User not found');
  return user;
};

const setActive = async (id, isActive, requester) => {
  if (!isActive && requester.id === id) {
    throw AppError.badRequest('You cannot deactivate your own account');
  }
  await getById(id);

  return prisma.$transaction(async (tx) => {
    const user = await UserModel.update(id, { isActive }, tx);
    // A deactivated user must not be able to keep refreshing sessions.
    if (!isActive) await RefreshTokenModel.revokeAllForUser(id, tx);
    return user;
  });
};

module.exports = {
  register,
  getById,
  activate: (id, requester) => setActive(id, true, requester),
  deactivate: (id, requester) => setActive(id, false, requester),
};
