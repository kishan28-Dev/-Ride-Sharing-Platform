/**
 * Strict rate limit for "guessable" auth actions (stops password / OTP guessing).
 *
 * Limited:   everything under /api/auth (login, register, forgot/reset password,
 *            verify email) and the phone OTP routes /api/users/me/phone/*
 * NOT limited: POST /api/auth/refresh - the frontend calls it on every page load
 *            to restore the session; it needs a valid httpOnly cookie anyway,
 *            so it cannot be used to guess anything. (The normal global limit
 *            still applies to it.)
 */
const { createRateLimiter } = require('@rs/shared');

const STRICT_PREFIXES = ['/api/auth/', '/api/users/me/phone/'];
const EXEMPT_PATHS = ['/api/auth/refresh'];

/** true when this request path should count towards the strict limit */
function isStrictAuthPath(path) {
  const clean = path.replace(/\/+$/, ''); // ignore a trailing slash
  if (EXEMPT_PATHS.includes(clean)) return false;
  return STRICT_PREFIXES.some((prefix) => `${clean}/`.startsWith(prefix));
}

function createAuthRateLimiter({ max, windowMinutes, enabledInTest } = {}) {
  return createRateLimiter({
    max,
    windowMinutes,
    enabledInTest,
    message: 'Too many attempts, please try again later',
    // req.originalUrl keeps the full path; drop the query string
    skip: (req) => !isStrictAuthPath(req.originalUrl.split('?')[0]),
  });
}

module.exports = { createAuthRateLimiter, isStrictAuthPath };
