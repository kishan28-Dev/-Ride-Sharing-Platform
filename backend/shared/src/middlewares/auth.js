/**
 * JWT authentication used by the gateway AND by every service.
 *
 * The gateway checks the token first (so bad requests never reach a service),
 * and each service checks it again (so a service is safe even if someone
 * calls it directly on its port).
 */
const jwt = require('jsonwebtoken');
const ApiError = require('../utils/ApiError');
const { requireEnv } = require('../config/env');

const ROLES = Object.freeze({
  RIDER: 'RIDER',
  DRIVER: 'DRIVER',
  ADMIN: 'ADMIN',
});

/** Read "Authorization: Bearer <token>" and return the token (or null). */
function getBearerToken(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  return scheme === 'Bearer' && token ? token : null;
}

/** Verify an access token and return its payload. Throws if invalid/expired. */
function verifyAccessToken(token) {
  return jwt.verify(token, requireEnv('JWT_ACCESS_SECRET'));
}

/** Middleware: request must carry a valid access token. Sets req.user. */
function authenticate(req, res, next) {
  const token = getBearerToken(req);
  if (!token) return next(ApiError.unauthorized('Login required: missing access token'));

  try {
    const payload = verifyAccessToken(token);
    req.user = {
      id: payload.sub,
      roles: payload.roles || [],
      status: payload.status,
    };
    return next();
  } catch (err) {
    const message = err.name === 'TokenExpiredError' ? 'Access token expired' : 'Invalid access token';
    return next(ApiError.unauthorized(message));
  }
}

/**
 * Middleware: user must have at least ONE of the given roles.
 * Use after authenticate:  router.get('/x', authenticate, authorize(ROLES.ADMIN), handler)
 */
function authorize(...allowedRoles) {
  return function checkRole(req, res, next) {
    if (!req.user) return next(ApiError.unauthorized());
    const allowed = allowedRoles.some((role) => req.user.roles.includes(role));
    if (!allowed) return next(ApiError.forbidden());
    return next();
  };
}

module.exports = { ROLES, getBearerToken, verifyAccessToken, authenticate, authorize };
