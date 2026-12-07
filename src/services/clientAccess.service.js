const crypto = require('crypto');
const prisma = require('../config/prisma');
const env = require('../config/env');
const mail = require('../mail');
const tasks = require('../tasks');
const emitter = require('../sockets/emitter');
const { ReservationModel, UserModel, RefreshTokenModel, ClientInviteModel } = require('../models');
const AppError = require('../utils/AppError');
const { hashPassword, comparePassword } = require('../utils/password');
const { issueTokens } = require('./auth.service');

const HOUR = 60 * 60 * 1000;

const formatDate = (d) => d.toISOString().slice(0, 10);
const formatDateTime = (d) => `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;

const generateOtp = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');

const invalidInvite = () => AppError.badRequest('This invitation is invalid or has expired');

// The account email must not belong to a staff member (User.email is unique).
const assertEmailFree = async (email, clientId, db) => {
  const user = await UserModel.findByEmail(email, db);
  if (user && user.clientId !== clientId) {
    throw AppError.conflict('This email is already used by another account');
  }
};

/**
 * Step A + B: a staff member invites the client of a reservation. A one-time
 * code is generated (only its hash is stored) and emailed to the client with a
 * link to the guest portal. Older unused invites for the reservation stop working.
 */
const invite = async ({ reservationId }, requester) => {
  const reservation = await ReservationModel.findByIdDetailed(reservationId);
  if (!reservation) throw AppError.notFound('Reservation not found');

  const now = new Date();
  if (reservation.dateTo <= now) throw AppError.badRequest('This reservation has already ended');

  const { client } = reservation;
  await assertEmailFree(client.email, client.id);

  const otp = generateOtp();
  const otpHash = await hashPassword(otp);
  // The code never outlives the stay.
  const expiresAt = new Date(
    Math.min(now.getTime() + env.clientAccess.inviteTtlHours * HOUR, reservation.dateTo.getTime()),
  );

  const created = await prisma.$transaction(async (tx) => {
    await ClientInviteModel.invalidateOpenForReservation(reservation.id, tx);
    return ClientInviteModel.create(
      { reservationId: reservation.id, otpHash, expiresAt, createdById: requester.id },
      tx,
    );
  });

  const activationUrl = new URL(env.clientAccess.activationUrl);
  activationUrl.searchParams.set('invite', created.id);
  activationUrl.searchParams.set('otp', otp);

  // Awaited: staff need to know if the email could not be sent (502), and can
  // simply send a new invitation.
  await mail.sendTemplate(
    'client-invite',
    {
      clientName: client.name,
      otp,
      activationUrl: activationUrl.toString(),
      branchName: reservation.branch.name,
      dateFrom: formatDate(reservation.dateFrom),
      dateTo: formatDate(reservation.dateTo),
      expiresAt: formatDateTime(expiresAt),
    },
    { to: client.email },
  );

  return {
    inviteId: created.id,
    reservationId: reservation.id,
    clientId: client.id,
    email: client.email,
    expiresAt,
  };
};

// Schedules deletion of the account at its expiry (replacing an earlier
// schedule). A failure here only logs: the periodic purge is the safety net.
const scheduleExpiry = async (user) => {
  const jobId = `client-account-expire:${user.id}`;
  try {
    await tasks.revoke(jobId);
    await tasks.enqueue('clientAccount.expire', { userId: user.id }, { eta: user.expiresAt, jobId });
  } catch (err) {
    console.error(`[client-access] could not schedule expiry of account ${user.id}:`, err.message);
  }
};

/**
 * Step C: the client opens the link, enters a password and gets a CLIENT
 * account (login = their email + this password). Using an invite again resets
 * the password of the existing account. Returns the user and a token pair, so
 * the client is logged in right away.
 */
const activate = async ({ inviteId, otp, password }) => {
  const found = await ClientInviteModel.findById(inviteId);
  const now = new Date();
  if (!found || found.usedAt || found.expiresAt <= now) throw invalidInvite();
  if (found.attempts >= env.clientAccess.maxOtpAttempts) {
    throw AppError.forbidden('Too many failed attempts. Ask the hotel staff for a new invitation');
  }

  if (!(await comparePassword(otp, found.otpHash))) {
    const { attempts } = await ClientInviteModel.incrementAttempts(found.id);
    throw AppError.badRequest('Invalid code', {
      attemptsLeft: Math.max(env.clientAccess.maxOtpAttempts - attempts, 0),
    });
  }

  const { reservation } = found;
  const { client } = reservation;
  if (reservation.dateTo <= now) throw invalidInvite();
  await assertEmailFree(client.email, client.id);

  const passwordHash = await hashPassword(password);

  const result = await prisma.$transaction(async (tx) => {
    const { count } = await ClientInviteModel.markUsed(found.id, tx);
    if (count === 0) throw invalidInvite();

    const existing = await UserModel.findByClientId(client.id, tx);
    // Keep a later expiry if the account already covers a longer stay.
    const expiresAt =
      existing?.expiresAt && existing.expiresAt > reservation.dateTo ? existing.expiresAt : reservation.dateTo;

    const user = await UserModel.upsertByClientId(
      client.id,
      {
        name: client.name,
        email: client.email,
        password: passwordHash,
        role: 'CLIENT',
        isActive: true,
        expiresAt,
      },
      tx,
    );
    // A password reset ends the account's other sessions.
    if (existing) await RefreshTokenModel.revokeAllForUser(user.id, tx);

    const tokens = await issueTokens(user, tx);
    return { user, ...tokens };
  });

  await scheduleExpiry(result.user);
  return result;
};

/**
 * Step D: deletes a temporary account once it has expired, and closes its open
 * sockets. Called by the `clientAccount.expire` task at the reservation end
 * date. Does nothing if the expiry was extended in the meantime.
 */
const expireAccount = async (userId) => {
  const { count } = await UserModel.deleteIfExpired(userId);
  if (count) emitter.disconnectUser(userId, 'Your guest account has expired');
  return { userId, deleted: count === 1 };
};

// Safety net run periodically: deletes every expired CLIENT account.
const purgeExpiredAccounts = async () => {
  const expired = await UserModel.findExpiredClientIds();
  let deleted = 0;
  for (const { id } of expired) {
    if ((await expireAccount(id)).deleted) deleted += 1;
  }
  return { deleted };
};

module.exports = { invite, activate, expireAccount, purgeExpiredAccounts };
