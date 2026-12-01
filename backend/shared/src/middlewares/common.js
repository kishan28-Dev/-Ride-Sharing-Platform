/**
 * Middleware that every service uses: security headers, CORS, body parsing,
 * cookies, request logging and rate limiting.
 */
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const { rateLimit } = require('express-rate-limit');
const { sendError } = require('../utils/response');
const { getEnv, getEnvNumber, isTest, isProduction } = require('../config/env');

/** Allowed frontend origins, from CORS_ORIGINS="http://a.com,http://b.com" */
function corsOptions() {
  const origins = getEnv('CORS_ORIGINS', 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  // credentials: true lets the browser send the refresh-token cookie
  return { origin: origins, credentials: true };
}

/** HTTP request logging (switched off during tests to keep output clean). */
function requestLogger() {
  if (isTest) return (req, res, next) => next();
  return morgan(isProduction ? 'combined' : 'dev');
}

/**
 * Build a rate limiter.
 *   createRateLimiter({ max: 20 }) -> 20 requests per IP per window
 *
 * Options:
 *   skip(req)    - return true for requests that should NOT be counted
 *   enabledInTest - tests normally skip limits (they send many requests quickly);
 *                   a test that checks the limiter itself sets this to true
 */
function createRateLimiter({ max, windowMinutes, message, skip, enabledInTest = false } = {}) {
  return rateLimit({
    windowMs: (windowMinutes ?? getEnvNumber('RATE_LIMIT_WINDOW_MINUTES', 15)) * 60 * 1000,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => (isTest && !enabledInTest) || Boolean(skip && skip(req)),
    handler: (req, res) => sendError(res, 429, message || 'Too many requests, please try again later'),
  });
}

/**
 * Apply the standard middleware stack to a service app.
 * (The gateway does NOT parse bodies, so it uses the pieces separately.)
 */
function applyCommonMiddleware(app) {
  // Services sit behind the gateway; trust one proxy hop so req.ip is the real client IP
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(cors(corsOptions()));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(requestLogger());
  app.use(createRateLimiter({ max: getEnvNumber('SERVICE_RATE_LIMIT_MAX', 1000) }));
}

module.exports = { applyCommonMiddleware, corsOptions, requestLogger, createRateLimiter };
