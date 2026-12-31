import dotenv from 'dotenv';

dotenv.config();

// Load environment configuration before importing auth middleware, which
// validates JWT_SECRET during module initialization.
const { default: app } = await import('./app.js');
const { startOutboxWorker, stopOutboxWorker } = await import('./services/outbox.service.js');
const { startDemoCleanupWorker, stopDemoCleanupWorker } = await import('./services/demo-workspace.service.js');

const PORT = process.env.PORT || 5088;

const server = app.listen(PORT, () => {
  console.log(`E-Waste Journey Tracker API listening on http://localhost:${PORT}`);
  console.log(`Health check available at http://localhost:${PORT}/api/health`);
  startOutboxWorker();
  startDemoCleanupWorker();
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  stopOutboxWorker();
  stopDemoCleanupWorker();
  server.close(() => {
    console.log('HTTP server closed');
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received: closing HTTP server');
  stopOutboxWorker();
  stopDemoCleanupWorker();
  server.close(() => {
    console.log('HTTP server closed');
  });
});

export default server;
