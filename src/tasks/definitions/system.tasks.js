const { z } = require('zod');

// Health-check task and the reference for writing new ones. See README.md.
module.exports = [
  {
    name: 'system.ping',
    schema: z.object({ message: z.string().default('pong') }),
    retries: 0,
    timeout: 5000,
    handler: async ({ message }, ctx) => ({
      message,
      jobId: ctx.jobId,
      attempt: ctx.attempt,
      at: new Date().toISOString(),
    }),
  },
];
