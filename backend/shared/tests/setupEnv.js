// Runs before every test file: test-only settings (never real secrets)
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.JWT_ACCESS_SECRET = 'test-access-secret';
process.env.INTERNAL_SERVICE_TOKEN = 'test-service-token';
