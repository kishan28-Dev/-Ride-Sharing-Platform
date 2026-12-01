/**
 * Central error handler. Every error ends up here and is sent back
 * in the same shape: { success: false, message, errors? }
 *
 * Express 5 forwards errors thrown inside async route handlers
 * automatically, so controllers can simply `throw`.
 */
const ApiError = require('../utils/ApiError');
const { sendError, formatZodIssues } = require('../utils/response');
const { isProduction } = require('../config/env');

/** Convert any kind of error into { statusCode, message, errors }. */
function normalizeError(err) {
  // 1. Errors we threw on purpose
  if (err instanceof ApiError) {
    return { statusCode: err.statusCode, message: err.message, errors: err.errors, code: err.code };
  }

  // 2. Zod validation error (thrown by schema.parse)
  if (err.name === 'ZodError' && Array.isArray(err.issues)) {
    return { statusCode: 400, message: 'Validation failed', errors: formatZodIssues(err.issues) };
  }

  // 3. Mongoose errors
  if (err.name === 'ValidationError' && err.errors) {
    const errors = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return { statusCode: 400, message: 'Validation failed', errors };
  }
  if (err.name === 'CastError') {
    return { statusCode: 400, message: `Invalid value for ${err.path}` };
  }
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'value';
    return { statusCode: 409, message: `${field} already exists` };
  }

  // 4. JWT errors
  if (err.name === 'TokenExpiredError') return { statusCode: 401, message: 'Token expired' };
  if (err.name === 'JsonWebTokenError') return { statusCode: 401, message: 'Invalid token' };

  // 5. Body parser errors (bad JSON / body too big)
  if (err.type === 'entity.parse.failed') return { statusCode: 400, message: 'Invalid JSON body' };
  if (err.type === 'entity.too.large') return { statusCode: 413, message: 'Request body too large' };

  // 6. File upload errors (Multer)
  if (err.name === 'MulterError') return { statusCode: 400, message: err.message };

  // 7. Anything else is a bug / unexpected failure
  return { statusCode: 500, message: err.message || 'Something went wrong' };
}

function createErrorHandler(logger) {
  // Express knows this is an error handler because it has 4 arguments.
  // eslint-disable-next-line no-unused-vars
  return function errorHandler(err, req, res, next) {
    let { statusCode, message, errors, code } = normalizeError(err);

    if (statusCode >= 500) {
      logger.error(`${req.method} ${req.originalUrl} failed: ${err.stack || err}`);
      // Never leak internal details to clients in production
      if (isProduction) message = 'Something went wrong';
    }

    if (res.headersSent) return next(err);
    return sendError(res, statusCode, message, errors, code);
  };
}

/** For routes that do not exist. */
function notFoundHandler(req, res) {
  return sendError(res, 404, `Route not found: ${req.method} ${req.originalUrl}`);
}

module.exports = { createErrorHandler, notFoundHandler, normalizeError };
