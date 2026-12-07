const { z } = require('zod');

// The service is required inside the handlers: it imports src/tasks itself.
const clientAccess = () => require('../../services/clientAccess.service');

module.exports = [
  {
    // Scheduled at the reservation end date when a guest activates their account.
    name: 'clientAccount.expire',
    schema: z.object({ userId: z.uuid() }),
    retries: 5,
    handler: async ({ userId }) => clientAccess().expireAccount(userId),
  },
  {
    // Periodic safety net (see schedules.js): deletes every expired CLIENT account.
    name: 'clientAccount.purgeExpired',
    retries: 1,
    handler: async () => clientAccess().purgeExpiredAccounts(),
  },
];
