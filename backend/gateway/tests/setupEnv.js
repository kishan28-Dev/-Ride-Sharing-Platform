// Runs before every test file: test-only settings (never real secrets)
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.JWT_ACCESS_SECRET = 'test-access-secret';
process.env.INTERNAL_SERVICE_TOKEN = 'test-service-token';

// Point every service at a port where nothing is running ("service down").
// gateway.test.js starts a fake user-service and overrides USER_SERVICE_URL.
process.env.VEHICLE_SERVICE_URL = 'http://127.0.0.1:59992';
process.env.RIDE_SERVICE_URL = 'http://127.0.0.1:59993';
process.env.SUBSCRIPTION_SERVICE_URL = 'http://127.0.0.1:59994';
process.env.INCIDENT_SERVICE_URL = 'http://127.0.0.1:59995';
