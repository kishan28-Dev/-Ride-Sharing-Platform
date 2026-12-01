/**
 * Gateway entry point. The gateway has no database.
 */
const { env } = require('@rs/shared');
const app = require('./app');
const config = require('./src/config');
const SERVICES = require('./src/config/services');
const logger = require('./src/utils/logger');

try {
  env.assertRequiredEnv(config.requiredEnv);
} catch (err) {
  logger.error(err.message);
  process.exit(1);
}

const server = app.listen(config.port, () => {
  logger.info(`Gateway listening on http://localhost:${config.port}`);
  logger.info(`Swagger UI (all services): http://localhost:${config.port}/api-docs`);
  SERVICES.forEach((s) => logger.info(`  ${s.prefixes.join(', ')}  ->  ${s.name} (${s.url})`));
});

const shutdown = (signal) => {
  logger.info(`${signal} received, shutting down gateway...`);
  server.close(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
