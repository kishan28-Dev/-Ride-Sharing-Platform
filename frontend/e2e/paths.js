import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const FRONTEND = path.resolve(here, '..'); // frontend/
export const ROOT = path.resolve(FRONTEND, '..'); // repo root
export const BACKEND = path.join(ROOT, 'backend'); // backend/ (its .env, seed scripts, demo-files)
export const LOG_FILE = path.join(here, '.logs', 'stack.log');
export const PID_FILE = path.join(here, '.logs', 'stack.pid');
export const DEMO_FILES = path.join(BACKEND, 'demo-files');
export const SCREENSHOTS = path.join(ROOT, 'e2e-screenshots');

/**
 * The E2E run uses its OWN ports, databases and upload folder, so it never
 * touches your normal `npm run dev:all` (ports 5000-5005 / 5173, rs_* databases).
 */
export const E2E = { gateway: 5100, client: 5273 };
export const APP_URL = `http://localhost:${E2E.client}`;
export const API_URL = `http://localhost:${E2E.gateway}`;

const services = { USER: 5101, VEHICLE: 5102, RIDE: 5103, SUBSCRIPTION: 5104, INCIDENT: 5105 };
export const E2E_ENV = {
  GATEWAY_PORT: String(E2E.gateway),
  GATEWAY_URL: API_URL,
  ...Object.fromEntries(Object.entries(services).flatMap(([name, port]) => [
    [`${name}_SERVICE_PORT`, String(port)],
    [`${name}_SERVICE_URL`, `http://localhost:${port}`],
  ])),
  USER_DB_NAME: 'rs_e2e_users',
  VEHICLE_DB_NAME: 'rs_e2e_vehicles',
  RIDE_DB_NAME: 'rs_e2e_rides',
  SUBSCRIPTION_DB_NAME: 'rs_e2e_subscriptions',
  INCIDENT_DB_NAME: 'rs_e2e_incidents',
  UPLOAD_DIR: path.join(here, '.logs', 'uploads'),
  CORS_ORIGINS: APP_URL,
  CLIENT_URL: APP_URL,
  VITE_API_URL: `${API_URL}/api`,
  // many logins in a few minutes: raise the limits for this run only
  AUTH_RATE_LIMIT_MAX: '1000',
  RATE_LIMIT_MAX: '10000',
  EMAIL_MODE: 'console',
  OTP_MODE: 'mock',
  FORCE_COLOR: '0',
};
