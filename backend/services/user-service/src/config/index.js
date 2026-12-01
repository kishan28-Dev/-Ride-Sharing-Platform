/**
 * All settings and business rules for user-service in ONE place.
 * Values come from the root .env; the numbers below are the defaults.
 */
const { env } = require('@rs/shared');

module.exports = {
  serviceName: 'user-service',
  port: env.getEnvNumber('USER_SERVICE_PORT', 5001),
  mongoUrl: env.getEnv('MONGO_URL', 'mongodb://localhost:27017'),
  dbName: env.getEnv('USER_DB_NAME', 'rs_users'),

  // Frontend URL, used to build links inside emails
  clientUrl: env.getEnv('CLIENT_URL', 'http://localhost:5173'),

  // The service will refuse to start if any of these are missing
  requiredEnv: ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'INTERNAL_SERVICE_TOKEN'],

  auth: {
    accessTokenExpiresIn: env.getEnv('JWT_ACCESS_EXPIRES_IN', '15m'),
    refreshTokenDays: env.getEnvNumber('JWT_REFRESH_EXPIRES_DAYS', 7),
    refreshCookieName: 'refreshToken',
    // The cookie is only sent to /api/auth/* (refresh + logout), never to other APIs
    refreshCookiePath: '/api/auth',
    bcryptRounds: env.isTest ? 4 : 10, // fewer rounds in tests = faster tests
  },

  emailVerification: {
    tokenTtlHours: 24,
  },

  passwordReset: {
    tokenTtlMinutes: 60,
  },

  otp: {
    mode: env.getEnv('OTP_MODE', 'mock'), // mock = print the OTP in this terminal
    length: 6,
    ttlMinutes: 5,
    maxAttempts: 3,
    resendAfterSeconds: 60,
  },

  idVerification: {
    allowedFileTypes: ['jpg', 'png', 'webp'],
    maxFileSizeMb: 5,
    nameMatchThreshold: 0.8, // fuzzy name score needed to pass (0-1)
    minConfidenceToPass: 70, // AI confidence needed for AI_PASSED (0-100)
    minOcrTextLength: 20, // less text than this = OCR could not read the image
    // Privacy: delete the ID image once the admin has approved/rejected it.
    // Only the doc type + last 4 digits are kept.
    deleteImageAfterReview: env.getEnv('ID_DELETE_IMAGE_AFTER_REVIEW', 'true') === 'true',
  },
};
