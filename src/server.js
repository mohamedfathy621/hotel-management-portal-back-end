const app = require('./app');
const env = require('./config/env');
const prisma = require('./config/prisma');
const tasks = require('./tasks');

const server = app.listen(env.port, () => {
  console.log(`Server running on port ${env.port} (${env.nodeEnv})`);
  // Background worker + periodic schedules (reloads saved jobs with TASKS_BROKER=prisma).
  tasks.start().catch((err) => console.error('Failed to start background tasks:', err));
});

const shutdown = async (signal) => {
  console.log(`${signal} received, shutting down...`);
  server.close(async () => {
    await tasks.stop();
    await prisma.$disconnect();
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
