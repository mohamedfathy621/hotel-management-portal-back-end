const http = require('http');
const app = require('./app');
const env = require('./config/env');
const prisma = require('./config/prisma');
const tasks = require('./tasks');
const { initSocket, closeSocket } = require('./sockets');

// Express and Socket.IO share one HTTP server (same port).
const server = http.createServer(app);
initSocket(server);

server.listen(env.port, () => {
  console.log(`Server running on port ${env.port} (${env.nodeEnv})`);
  // Background worker + periodic schedules (reloads saved jobs with TASKS_BROKER=prisma).
  tasks.start().catch((err) => console.error('Failed to start background tasks:', err));
});

const shutdown = async (signal) => {
  console.log(`${signal} received, shutting down...`);
  await tasks.stop();
  await closeSocket(); // disconnects sockets and closes the HTTP server
  await prisma.$disconnect();
  process.exit(0);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
