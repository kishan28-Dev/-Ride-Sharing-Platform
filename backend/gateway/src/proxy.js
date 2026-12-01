/**
 * One proxy per service, built from the registry in config/services.js.
 */
const { createProxyMiddleware } = require('http-proxy-middleware');
const config = require('./config');
const logger = require('./utils/logger');

function createServiceProxy(service) {
  return createProxyMiddleware({
    target: service.url,
    pathFilter: service.prefixes, // only these paths go to this service
    changeOrigin: true,
    xfwd: true, // adds X-Forwarded-For so the service knows the real client IP
    proxyTimeout: config.proxyTimeoutMs,
    on: {
      // Service down / not built yet / timed out -> clean JSON error instead of a crash
      error: (err, req, res) => {
        logger.warn(`${service.name} unreachable for ${req.method} ${req.originalUrl}: ${err.code || err.message}`);
        if (res.headersSent || typeof res.writeHead !== 'function') return;
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, message: `${service.name} is unavailable, please try again later` }));
      },
    },
  });
}

module.exports = { createServiceProxy };
