/**
 * @rs/shared - everything the gateway and services have in common.
 *
 *   const { ApiError, sendSuccess, authenticate } = require('@rs/shared');
 *
 * Requiring this package also loads the root .env file.
 */
const env = require('./src/config/env');
const ApiError = require('./src/utils/ApiError');
const { createLogger } = require('./src/utils/logger');
const { sendSuccess, sendError, formatZodIssues } = require('./src/utils/response');
const { createErrorHandler, notFoundHandler } = require('./src/middlewares/errorHandler');
const { validate } = require('./src/middlewares/validate');
const { ROLES, getBearerToken, verifyAccessToken, authenticate, authorize } = require('./src/middlewares/auth');
const { SERVICE_TOKEN_HEADER, requireServiceToken } = require('./src/middlewares/serviceAuth');
const { applyCommonMiddleware, corsOptions, requestLogger, createRateLimiter } = require('./src/middlewares/common');
const { connectDB, disconnectDB, getDbStatus } = require('./src/db/connectDB');
const { createServiceClient } = require('./src/http/serviceClient');
const { buildSwaggerSpec, mountSwagger } = require('./src/swagger/swagger');
const { startService } = require('./src/server/startService');
const { uploadSingle, uploadMany, detectFileType, MIME_BY_TYPE } = require('./src/middlewares/upload');
const { scheduleJob, stopAllJobs } = require('./src/server/cron');
const { createHealthRouter } = require('./src/server/healthRouter');
const dates = require('./src/utils/dates');
const { runSeed } = require('./src/db/seed');
const storage = require('./src/storage/storage');
const emailService = require('./src/email/emailService');
const aiClient = require('./src/ai/aiClient');
const ocr = require('./src/ai/ocr');
const { nameSimilarity, normalizeName } = require('./src/utils/nameMatch');
const { maskLongNumbers, maskPhone, maskEmail } = require('./src/utils/mask');

module.exports = {
  env,
  ApiError,
  createLogger,
  sendSuccess,
  sendError,
  formatZodIssues,
  createErrorHandler,
  notFoundHandler,
  validate,
  ROLES,
  getBearerToken,
  verifyAccessToken,
  authenticate,
  authorize,
  SERVICE_TOKEN_HEADER,
  requireServiceToken,
  applyCommonMiddleware,
  corsOptions,
  requestLogger,
  createRateLimiter,
  connectDB,
  disconnectDB,
  getDbStatus,
  createServiceClient,
  buildSwaggerSpec,
  mountSwagger,
  startService,
  uploadSingle,
  uploadMany,
  scheduleJob,
  stopAllJobs,
  createHealthRouter,
  dates,
  runSeed,
  detectFileType,
  MIME_BY_TYPE,
  storage,
  emailService,
  aiClient,
  ocr,
  nameSimilarity,
  normalizeName,
  maskLongNumbers,
  maskPhone,
  maskEmail,
};
