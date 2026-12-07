const { UserModel } = require('../models');
const AppError = require('../utils/AppError');
const { verifyAccessToken } = require('../utils/jwt');
const { assertAccountUsable } = require('../utils/account');

const extractToken = (req) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  return scheme === 'Bearer' && token ? token : null;
};

const resolveUser = async (token) => {
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw AppError.unauthorized('Invalid or expired access token');
  }
  // Load the user on each request so deactivation / role changes apply immediately.
  const user = await UserModel.findPublicById(payload.sub);
  if (!user) throw AppError.unauthorized('User no longer exists');
  assertAccountUsable(user);
  return user;
};

// Requires a valid access token; sets req.user.
const authenticate = async (req, res, next) => {
  const token = extractToken(req);
  if (!token) throw AppError.unauthorized('Authentication token is required');
  req.user = await resolveUser(token);
  next();
};

// Sets req.user when a valid token is present, but never rejects anonymous requests.
const optionalAuth = async (req, res, next) => {
  const token = extractToken(req);
  if (token) {
    try {
      req.user = await resolveUser(token);
    } catch {
      req.user = undefined;
    }
  }
  next();
};

// Restricts a route to the given roles. Must run after `authenticate`.
const authorize =
  (...roles) =>
  (req, res, next) => {
    if (!req.user) throw AppError.unauthorized();
    if (roles.length && !roles.includes(req.user.role)) {
      throw AppError.forbidden('You do not have permission to perform this action');
    }
    next();
  };

module.exports = { authenticate, optionalAuth, authorize };
