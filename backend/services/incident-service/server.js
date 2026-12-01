/**
 * Entry point: HTTP server + MongoDB + SLA breach job.
 */
const { startService, stopAllJobs, aiClient } = require('@rs/shared');
const app = require('./app');
const config = require('./src/config');
const logger = require('./src/utils/logger');
const slaJob = require('./src/jobs/slaJob');
const aiTriage = require('./src/services/aiTriage');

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
    slaJob.startJobs();
    await aiTriage.resumePendingTriage(); // finish triage interrupted by a restart
  },
  onShutdown: () => stopAllJobs(),
});
