/**
 * Entry point: HTTP server + MongoDB + default plans + hourly subscription job.
 */
const { startService, stopAllJobs, emailService } = require('@rs/shared');
const app = require('./app');
const config = require('./src/config');
const logger = require('./src/utils/logger');
const planService = require('./src/services/planService');
const paymentGateway = require('./src/services/paymentGateway');
const subscriptionJob = require('./src/jobs/subscriptionJob');

startService({
  app,
  name: config.serviceName,
  port: config.port,
  mongoUrl: config.mongoUrl,
  dbName: config.dbName,
  requiredEnv: config.requiredEnv,
  logger,
  onReady: async () => {
    paymentGateway.checkPaymentConfig(logger);
    emailService.checkEmailConfig(logger);
    await planService.ensureDefaultPlans();
    subscriptionJob.startJobs();
  },
  onShutdown: () => stopAllJobs(),
});
