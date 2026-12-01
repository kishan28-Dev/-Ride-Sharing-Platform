/**
 * Entry point: starts the HTTP server and connects to MongoDB.
 */
const { startService, emailService, aiClient, ocr } = require('@rs/shared');
const app = require('./app');
const config = require('./src/config');
const logger = require('./src/utils/logger');
const otpService = require('./src/services/otpService');
const idVerificationService = require('./src/services/idVerificationService');

startService({
  app,
  name: config.serviceName,
  port: config.port,
  mongoUrl: config.mongoUrl,
  dbName: config.dbName,
  requiredEnv: config.requiredEnv,
  logger,
  onReady: async () => {
    // Tell the developer clearly what is mocked / missing
    emailService.checkEmailConfig(logger);
    otpService.checkOtpConfig();
    aiClient.warnIfAiDisabled(logger);
    // Finish AI checks that were interrupted by a restart
    await idVerificationService.resumePendingAiChecks();
  },
  onShutdown: () => ocr.terminateOcr(),
});
