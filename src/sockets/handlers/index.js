// Each feature registers its socket events in a module exporting
// `(socket, io) => void`. Add new feature modules to this list.
const handlers = [
  require('./system.handler'),
  require('./roomService.handler'),
  require('./chat.handler'),
  require('./announcement.handler'),
];

const registerHandlers = (socket, io) => {
  handlers.forEach((register) => register(socket, io));
};

module.exports = registerHandlers;
