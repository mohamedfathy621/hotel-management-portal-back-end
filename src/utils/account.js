const AppError = require('./AppError');

const isExpired = (user, now = new Date()) => Boolean(user.expiresAt && user.expiresAt <= now);

/**
 * Throws unless the account may be used: it must be active and, for temporary
 * (CLIENT) accounts, not past its expiry. Used by login, refresh, the HTTP
 * `authenticate` middleware and the socket handshake, so an expired account is
 * locked out at once, even before the cleanup task deletes it.
 */
const assertAccountUsable = (user) => {
  if (!user.isActive) throw AppError.forbidden('Account is deactivated');
  if (isExpired(user)) throw AppError.forbidden('Account has expired');
};

module.exports = { isExpired, assertAccountUsable };
