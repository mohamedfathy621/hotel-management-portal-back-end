const prisma = require('../config/prisma');
const { UserModel, RefreshTokenModel } = require('../models');
const AppError = require('../utils/AppError');
const { comparePassword } = require('../utils/password');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
} = require('../utils/jwt');

const toPublicUser = ({ password, ...user }) => user;

// Issues a new access/refresh token pair and persists the (hashed) refresh token.
const issueTokens = async (user, db = prisma) => {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  const { exp } = verifyRefreshToken(refreshToken);

  await RefreshTokenModel.create(
    { tokenHash: hashToken(refreshToken), userId: user.id, expiresAt: new Date(exp * 1000) },
    db,
  );

  return { accessToken, refreshToken };
};

const login = async ({ email, password }) => {
  const user = email ? await UserModel.findByEmail(String(email).toLowerCase()) : null;
  const valid = user && password ? await comparePassword(String(password), user.password) : false;
  if (!valid) throw AppError.unauthorized('Invalid email or password');
  if (!user.isActive) throw AppError.forbidden('Account is deactivated');

  const tokens = await issueTokens(user);
  return { user: toPublicUser(user), ...tokens };
};

// Rotates the refresh token: the presented token is revoked and a new pair is issued.
const refresh = async ({ refreshToken }) => {
  if (!refreshToken) throw AppError.unauthorized('Refresh token is required');

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw AppError.unauthorized('Invalid or expired refresh token');
  }

  const stored = await RefreshTokenModel.findByHash(hashToken(refreshToken));
  if (!stored || stored.userId !== payload.sub) {
    throw AppError.unauthorized('Invalid refresh token');
  }
  if (stored.revokedAt) {
    // Reuse of a revoked token: assume theft and revoke every session of this user.
    await RefreshTokenModel.revokeAllForUser(stored.userId);
    throw AppError.unauthorized('Refresh token has been revoked');
  }
  if (stored.expiresAt < new Date()) throw AppError.unauthorized('Refresh token has expired');

  const user = await UserModel.findById(stored.userId);
  if (!user) throw AppError.unauthorized('User no longer exists');
  if (!user.isActive) throw AppError.forbidden('Account is deactivated');

  return prisma.$transaction(async (tx) => {
    // Conditional revoke guards against two concurrent refreshes with the same token.
    const { count } = await RefreshTokenModel.revokeIfActive(stored.id, tx);
    if (count === 0) throw AppError.unauthorized('Refresh token has been revoked');
    const tokens = await issueTokens(user, tx);
    return { user: toPublicUser(user), ...tokens };
  });
};

const logout = async ({ refreshToken }) => {
  if (!refreshToken) return;
  const stored = await RefreshTokenModel.findByHash(hashToken(refreshToken));
  if (stored && !stored.revokedAt) await RefreshTokenModel.revoke(stored.id);
};

module.exports = { login, refresh, logout };
