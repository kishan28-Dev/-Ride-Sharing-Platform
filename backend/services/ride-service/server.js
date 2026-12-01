/**
 * Entry point: HTTP server + MongoDB + earnings retry job.
 */
const { startService, stopAllJobs } = require('@rs/shared');
const app = require('./app');
const config = require('./src/config');
const logger = require('./src/utils/logger');
const { Ride, Booking } = require('./src/models');
const earningsRetryJob = require('./src/jobs/earningsRetryJob');

startService({
  app,
  name: config.serviceName,
  port: config.port,
  mongoUrl: config.mongoUrl,
  dbName: config.dbName,
  requiredEnv: config.requiredEnv,
  logger,
  onReady: async () => {
    // Make sure the 2dsphere and unique indexes exist before the first search/booking
    await Promise.all([Ride.syncIndexes(), Booking.syncIndexes()]);
    earningsRetryJob.startJobs();
  },
  onShutdown: () => stopAllJobs(),
});
