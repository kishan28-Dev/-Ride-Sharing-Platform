// Runs before every test file: test-only settings (never real secrets)
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.JWT_ACCESS_SECRET = 'test-access-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
process.env.INTERNAL_SERVICE_TOKEN = 'test-service-token';
// Uploaded files go to a temp folder, never into the real uploads/
process.env.UPLOAD_DIR = require('path').join(require('os').tmpdir(), 'rs-subscription-service-test-uploads');
process.env.GEMINI_API_KEY = ''; // tests never call the real AI
process.env.RAZORPAY_KEY_ID = ''; // tests never call the real Razorpay
process.env.RAZORPAY_KEY_SECRET = '';
