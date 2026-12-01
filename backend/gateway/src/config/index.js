/**
 * Gateway settings (read from the root .env).
 */
const { env } = require('@rs/shared');

module.exports = {
  port: env.getEnvNumber('GATEWAY_PORT', 5000),

  // Rate limits (requests per IP per RATE_LIMIT_WINDOW_MINUTES)
  rateLimitMax: env.getEnvNumber('RATE_LIMIT_MAX', 300),
  authRateLimitMax: env.getEnvNumber('AUTH_RATE_LIMIT_MAX', 20),

  // How long the gateway waits for a service before giving up (ms)
  proxyTimeoutMs: env.getEnvNumber('PROXY_TIMEOUT_MS', 30000),

  requiredEnv: ['JWT_ACCESS_SECRET', 'INTERNAL_SERVICE_TOKEN'],
};
