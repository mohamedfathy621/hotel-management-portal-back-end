const jwt = require('jsonwebtoken');
const { UserModel } = require('../models');
const { verifyAccessToken } = require('../utils/jwt');
const AppError = require('../utils/AppError');
const { assertAccountUsable } = require('../utils/account');
const events = require('./events');

// The access token can be sent as `io(url, { auth: { token } })` (preferred, works
// in browsers) or as an `Authorization: Bearer <token>` header (non-browser clients).
const extractToken = (handshake) => {
  const fromAuth = handshake.auth?.token;
  if (typeof fromAuth === 'string' && fromAuth) return fromAuth.replace(/^Bearer\s+/i, '');

  const [scheme, token] = (handshake.headers.authorization || '').split(' ');
  return scheme === 'Bearer' && token ? token : null;
};

// Same rules as the HTTP `authenticate` middleware: valid token, existing, active
// and (for temporary CLIENT accounts) not expired user.
const resolveUser = async (token) => {
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw AppError.unauthorized('Invalid or expired access token');
  }
  const user = await UserModel.findPublicById(payload.sub);
  if (!user) throw AppError.unauthorized('User no longer exists');
  assertAccountUsable(user);
  return { user, exp: payload.exp };
};

// Shape Socket.IO hands to the client's `connect_error` listener.
const toConnectError = (err) => {
  const error = new Error(err instanceof AppError ? err.message : 'Authentication failed');
  error.data = { statusCode: err.statusCode || 401 };
  return error;
};

/**
 * Handshake middleware: rejects the connection unless a valid access token is
 * provided. Sets `socket.data.user` and `socket.data.tokenExp`.
 */
const authenticateSocket = async (socket, next) => {
  try {
    const token = extractToken(socket.handshake);
    if (!token) throw AppError.unauthorized('Authentication token is required');

    const { user, exp } = await resolveUser(token);
    socket.data.user = user;
    socket.data.tokenExp = exp ?? jwt.decode(token)?.exp;
    next();
  } catch (err) {
    next(toConnectError(err));
  }
};

/**
 * Disconnects the socket when its access token expires, so a connection cannot
 * outlive the session that opened it. Clients reconnect with a refreshed token.
 */
const scheduleSessionExpiry = (socket) => {
  const { tokenExp } = socket.data;
  if (!tokenExp) return;

  const ms = tokenExp * 1000 - Date.now();
  if (ms > 2 ** 31 - 1) return; // beyond setTimeout's limit (~24.8 days)

  const timer = setTimeout(() => {
    socket.emit(events.SESSION_EXPIRED, { message: 'Access token expired' });
    socket.disconnect(true);
  }, Math.max(ms, 0));

  socket.once('disconnect', () => clearTimeout(timer));
};

module.exports = { authenticateSocket, scheduleSessionExpiry };
