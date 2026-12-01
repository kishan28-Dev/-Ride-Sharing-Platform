/**
 * Environment loader.
 *
 * Every app (gateway + services) reads ONE .env file at the repo root.
 * In Docker the variables come from docker-compose instead, so a missing
 * .env file is not an error.
 */
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });

const NODE_ENV = process.env.NODE_ENV || 'development';

const isProduction = NODE_ENV === 'production';
const isTest = NODE_ENV === 'test';
const isDevelopment = !isProduction && !isTest;

/** Read an env variable, or return the default if it is missing/empty. */
function getEnv(name, defaultValue) {
  const value = process.env[name];
  return value === undefined || value === '' ? defaultValue : value;
}

/** Read a number env variable (e.g. ports, limits). */
function getEnvNumber(name, defaultValue) {
  const value = Number(getEnv(name, defaultValue));
  if (Number.isNaN(value)) {
    throw new Error(`Environment variable ${name} must be a number`);
  }
  return value;
}

/** Read an env variable that MUST exist. Throws a clear message if it is missing. */
function requireEnv(name) {
  const value = getEnv(name);
  if (value === undefined) {
    throw new Error(
      `Missing required environment variable ${name}. ` +
        'Run "npm run env:init" (or copy .env.example to .env) and fill it in.'
    );
  }
  return value;
}

/**
 * Check a list of required variables at startup so the app fails fast
 * with one readable message instead of crashing later.
 */
function assertRequiredEnv(names) {
  const missing = names.filter((name) => getEnv(name) === undefined);
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}. ` +
        'Run "npm run env:init" (or copy .env.example to .env) and fill them in.'
    );
  }
}

module.exports = {
  NODE_ENV,
  isProduction,
  isTest,
  isDevelopment,
  getEnv,
  getEnvNumber,
  requireEnv,
  assertRequiredEnv,
};
