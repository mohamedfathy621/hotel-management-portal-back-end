const { BranchModel, UserModel } = require('../models');
// Direct imports (not ../sockets): socket handlers import this service.
const emitter = require('../sockets/emitter');
const events = require('../sockets/events');
const rooms = require('../sockets/rooms');
const AppError = require('../utils/AppError');

const DEFAULT_BUFFET_MESSAGE = 'The buffet is now open. Enjoy your meal!';

/**
 * A staff member announces that the buffet is open; guests get `buffet:open`
 * live. With a branchId only guests staying at that branch right now are
 * notified, otherwise every connected guest. Not stored: guests who are not
 * connected at that moment don't get it.
 */
const announceBuffetOpen = async (staff, { branchId, message } = {}) => {
  let branch = null;
  if (branchId) {
    branch = await BranchModel.findById(branchId);
    if (!branch) throw AppError.notFound('Branch not found');
  }

  const notification = {
    message: message || DEFAULT_BUFFET_MESSAGE,
    branch: branch && { id: branch.id, name: branch.name },
    announcedBy: { id: staff.id, name: staff.name },
    at: new Date(),
  };

  let recipients = null; // null = all guests
  if (branch) {
    const guests = await UserModel.findGuestIdsStayingAt(branch.id);
    recipients = guests.length;
    if (guests.length) emitter.toRoom(guests.map((g) => rooms.user(g.id)), events.BUFFET_OPEN, notification);
  } else {
    emitter.toRole('CLIENT', events.BUFFET_OPEN, notification);
  }

  return { ...notification, audience: branch ? 'branch' : 'all', recipients };
};

module.exports = { announceBuffetOpen, DEFAULT_BUFFET_MESSAGE };
