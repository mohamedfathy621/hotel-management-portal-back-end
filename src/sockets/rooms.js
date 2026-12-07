// Room naming in one place, so the code that joins a room and the code that
// emits to it can never disagree. Add rooms for new features here
// (e.g. branch: (id) => `branch:${id}`, chat: (id) => `chat:${id}`).
const rooms = {
  // Every socket of a user (all tabs/devices) joins this room on connect.
  user: (userId) => `user:${userId}`,
  // Every socket of a user with this role joins this room on connect.
  role: (role) => `role:${role}`,
};

module.exports = rooms;
