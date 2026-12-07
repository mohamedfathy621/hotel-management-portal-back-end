// Each feature registers its socket events in a module exporting
// `(socket, io) => void`. Add future modules (notifications, chat) to this list.
const handlers = [require('./system.handler'), require('./roomService.handler')];

const registerHandlers = (socket, io) => {
  handlers.forEach((register) => register(socket, io));
};

module.exports = registerHandlers;
