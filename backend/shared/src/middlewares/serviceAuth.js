/**
 * Protects internal routes (service-to-service calls, e.g. ride-service
 * asking subscription-service to consume a ride quota).
 *
 * The caller sends the shared secret in the "x-service-token" header.
 * Internal routes live under /internal/... and the gateway never forwards
 * /internal, so users cannot reach them through the gateway.
 */
const crypto = require('crypto');
const ApiError = require('../utils/ApiError');

const SERVICE_TOKEN_HEADER = 'x-service-token';
const SERVICE_NAME_HEADER = 'x-service-name';

/** Compare two strings in constant time (avoids timing attacks). */
function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

function requireServiceToken(req, res, next) {
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  const received = req.headers[SERVICE_TOKEN_HEADER];

  if (!expected || !received || !safeEqual(received, expected)) {
    return next(ApiError.unauthorized('Invalid or missing service token'));
  }

  req.callerService = req.headers[SERVICE_NAME_HEADER] || 'unknown';
  return next();
}

module.exports = { SERVICE_TOKEN_HEADER, SERVICE_NAME_HEADER, requireServiceToken, safeEqual };
