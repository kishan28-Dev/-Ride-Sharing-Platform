/**
 * First line of defence: every /api request needs a valid access token,
 * except the public routes listed below.
 *
 * Services check the token again themselves (and check roles), so this
 * gate only stops obviously unauthenticated traffic early.
 */
const { authenticate } = require('@rs/shared');

// method 'ANY' = all HTTP methods. "prefix" matches the start of the path.
const PUBLIC_ROUTES = [
  { method: 'ANY', prefix: '/api/auth/' }, // register, login, refresh, verify-email, forgot/reset password
  { method: 'GET', prefix: '/api/plans' }, // anyone can see subscription plans
];

function isPublicRoute(req) {
  // req.baseUrl + req.path = full path without the query string.
  // (When mounted with app.use('/api', ...), req.path alone would lose the "/api" part.)
  const fullPath = req.baseUrl + req.path;
  return PUBLIC_ROUTES.some(
    (route) => (route.method === 'ANY' || route.method === req.method) && fullPath.startsWith(route.prefix)
  );
}

function authGate(req, res, next) {
  // CORS pre-flight requests never carry a token
  if (req.method === 'OPTIONS' || isPublicRoute(req)) return next();
  return authenticate(req, res, next);
}

module.exports = { authGate, isPublicRoute, PUBLIC_ROUTES };
