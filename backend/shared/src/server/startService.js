/**
 * Starts a service: open the HTTP port, connect to MongoDB, run onReady
 * (e.g. start cron jobs), and shut down cleanly on Ctrl+C / docker stop.
 *
 * Every service's server.js calls this, so start-up works the same everywhere.
 */
const { connectDB, disconnectDB } = require('../db/connectDB');
const { assertRequiredEnv } = require('../config/env');

async function startService({ app, name, port, mongoUrl, dbName, logger, requiredEnv = [], onReady, onShutdown }) {
  try {
    assertRequiredEnv(requiredEnv);
  } catch (err) {
    logger.error(err.message);
    process.exit(1);
  }

  const server = app.listen(port, () => {
    logger.info(`${name} listening on http://localhost:${port}  (docs: http://localhost:${port}/api-docs)`);
  });

  try {
    await connectDB({ url: mongoUrl, dbName, logger });
  } catch (err) {
    logger.error(`Could not connect to MongoDB. Is MongoDB running and is MONGO_URL correct? (${err.message})`);
    process.exit(1);
  }

  if (onReady) await onReady();

  const shutdown = async (signal) => {
    logger.info(`${signal} received, shutting down ${name}...`);
    server.close();
    if (onShutdown) await onShutdown(); // e.g. stop cron jobs, close the OCR worker
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  // Safety net: a forgotten promise error is logged instead of crashing the
  // whole service (every request and background task already has its own handling)
  process.on('unhandledRejection', (reason) => {
    logger.error(`Unhandled promise rejection: ${reason?.stack || reason}`);
  });

  return server;
}

module.exports = { startService };
