/**
 * An error we throw on purpose (wrong input, not logged in, not found, ...).
 * The error handler turns it into: { success: false, message, errors? }
 *
 * Usage:  throw ApiError.notFound('Vehicle not found');
 */
class ApiError extends Error {
  constructor(statusCode, message, errors, code) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.errors = errors; // optional list of field errors
    this.code = code; // optional machine-readable reason, e.g. 'NO_RIDES_LEFT'
  }

  /** Attach a code:  throw ApiError.forbidden('No rides left').withCode('NO_RIDES_LEFT') */
  withCode(code) {
    this.code = code;
    return this;
  }

  static badRequest(message = 'Bad request', errors) {
    return new ApiError(400, message, errors);
  }

  static unauthorized(message = 'Authentication required') {
    return new ApiError(401, message);
  }

  static forbidden(message = 'You do not have permission to do this') {
    return new ApiError(403, message);
  }

  static notFound(message = 'Resource not found') {
    return new ApiError(404, message);
  }

  static conflict(message = 'Conflict') {
    return new ApiError(409, message);
  }

  static tooManyRequests(message = 'Too many requests, please try again later') {
    return new ApiError(429, message);
  }

  static internal(message = 'Something went wrong') {
    return new ApiError(500, message);
  }

  static badGateway(message = 'Upstream service error') {
    return new ApiError(502, message);
  }

  static serviceUnavailable(message = 'Service unavailable') {
    return new ApiError(503, message);
  }
}

module.exports = ApiError;
