/**
 * API Gateway - the single entry point for the frontend (port 5000).
 *
 * Order of middleware matters:
 *   docs -> security headers -> CORS -> logging -> rate limit -> health
 *   -> JWT gate -> proxy to services -> 404 -> error handler
 *
 * Note: the gateway does NOT parse request bodies. It streams them
 * unchanged to the service (this also keeps file uploads working).
 */
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const { corsOptions, requestLogger, createRateLimiter, notFoundHandler, createErrorHandler } = require('@rs/shared');
const config = require('./src/config');
const SERVICES = require('./src/config/services');
const { authGate } = require('./src/middlewares/authGate');
const { createAuthRateLimiter } = require('./src/middlewares/authRateLimit');
const { createServiceProxy } = require('./src/proxy');
const healthRoutes = require('./src/routes/health.routes');
const docsRoutes = require('./src/routes/docs.routes');
const adminRoutes = require('./src/routes/admin.routes');
const logger = require('./src/utils/logger');

const app = express();
app.set('trust proxy', 1);

app.use(docsRoutes); // Swagger UI, mounted before helmet (its CSP blocks the UI scripts)

app.use(helmet());
app.use(cors(corsOptions()));
app.use(requestLogger());

// Stricter limit on login/register/password/OTP (stops guessing; /auth/refresh is exempt),
// normal limit on everything
app.use(createAuthRateLimiter({ max: config.authRateLimitMax }));
app.use(createRateLimiter({ max: config.rateLimitMax }));

app.use(healthRoutes);

// Everything under /api needs a valid JWT (except public routes)
app.use('/api', authGate);

// Built into the gateway itself: the admin dashboard (combines all services' stats)
app.use(adminRoutes);

// Forward to the right service
SERVICES.forEach((service) => app.use(createServiceProxy(service)));

app.use(notFoundHandler);
app.use(createErrorHandler(logger));

module.exports = app;
