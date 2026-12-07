const { on } = require('../handler');
const events = require('../events');
const { STAFF_ROLES } = require('../../utils/roles');
const roomService = require('../../services/roomService.service');
const {
  createRoomServiceSchema,
  resolveRoomServiceEventSchema,
} = require('../../validators/roomService.validator');

/**
 * Room service:
 *   guest  -> room_service:request { message }            ack: the saved request
 *   server -> staff  room_service:requested
 *   staff  -> room_service:resolve { requestId, note? }    ack: the resolved request
 *   server -> guest + staff  room_service:resolved
 */
module.exports = (socket) => {
  on(socket, events.ROOM_SERVICE_REQUEST, { schema: createRoomServiceSchema, roles: ['CLIENT'] }, async (payload) =>
    roomService.toNotification(await roomService.request(socket.data.user, payload)),
  );

  on(
    socket,
    events.ROOM_SERVICE_RESOLVE,
    { schema: resolveRoomServiceEventSchema, roles: STAFF_ROLES },
    async ({ requestId, note }) =>
      roomService.toNotification(await roomService.resolve(requestId, socket.data.user, { note })),
  );
};
