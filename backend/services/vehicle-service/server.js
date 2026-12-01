/**
 * Entry point: HTTP server + MongoDB + daily expiry job.
 */
const { startService, aiClient, ocr, stopAllJobs } = require('@rs/shared');
const app = require('./app');
const config = require('./src/config');
const logger = require('./src/utils/logger');
const aiVerification = require('./src/services/aiVerification');
const expiryJob = require('./src/jobs/expiryJob');

startService({
  app,
  name: config.serviceName,
  port: config.port,
  mongoUrl: config.mongoUrl,
  dbName: config.dbName,
  requiredEnv: config.requiredEnv,
  logger,
  onReady: async () => {
    aiClient.warnIfAiDisabled(logger);
    expiryJob.startJobs();
    await aiVerification.resumePendingChecks(); // finish checks interrupted by a restart
  },
  onShutdown: async () => {
    stopAllJobs();
    await ocr.terminateOcr();
  },
});
