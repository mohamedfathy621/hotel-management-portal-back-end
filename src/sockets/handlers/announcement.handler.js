const { on } = require('../handler');
const events = require('../events');
const { STAFF_ROLES } = require('../../utils/roles');
const announcementService = require('../../services/announcement.service');
const { buffetOpenSchema } = require('../../validators/announcement.validator');

/**
 * Announcements:
 *   staff  -> buffet:announce { branchId?, message? }   ack: { ...notification, audience, recipients }
 *   server -> guests  buffet:open { message, branch, announcedBy, at }
 */
module.exports = (socket) => {
  // The payload is optional: `socket.emit('buffet:announce', ack)` announces to every guest.
  on(socket, events.BUFFET_ANNOUNCE, { schema: buffetOpenSchema.default({}), roles: STAFF_ROLES }, async (payload) =>
    announcementService.announceBuffetOpen(socket.data.user, payload),
  );
};
