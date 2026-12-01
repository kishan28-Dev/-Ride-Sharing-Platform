/**
 * All settings and business rules for subscription-service in ONE place.
 */
const { env } = require('@rs/shared');

module.exports = {
  serviceName: 'subscription-service',
  port: env.getEnvNumber('SUBSCRIPTION_SERVICE_PORT', 5004),
  mongoUrl: env.getEnv('MONGO_URL', 'mongodb://localhost:27017'),
  dbName: env.getEnv('SUBSCRIPTION_DB_NAME', 'rs_subscriptions'),
  requiredEnv: ['JWT_ACCESS_SECRET', 'INTERNAL_SERVICE_TOKEN'],

  userServiceUrl: env.getEnv('USER_SERVICE_URL', 'http://localhost:5001'),

  subscription: {
    periodDays: 30, // one subscription = 30 days
    reminderDaysBefore: 3, // email the rider 3 days before expiry
  },

  /**
   * Default plans, created on first start if the plans collection is empty.
   * Admins can edit them afterwards (PATCH /api/plans/:id).
   * price in rupees; maxDistancePerRideKm = longest ride a booking may have.
   */
  defaultPlans: [
    { code: 'BASIC', name: 'Basic', price: 499, ridesPerMonth: 10, maxDistancePerRideKm: 15, discountPercent: 0, sortOrder: 1, description: 'For occasional commuters' },
    { code: 'STANDARD', name: 'Standard', price: 999, ridesPerMonth: 25, maxDistancePerRideKm: 30, discountPercent: 5, sortOrder: 2, description: 'Daily office or college commute' },
    { code: 'PREMIUM', name: 'Premium', price: 1799, ridesPerMonth: 50, maxDistancePerRideKm: 60, discountPercent: 10, sortOrder: 3, description: 'Two rides a day, longer routes' },
  ],

  razorpay: {
    keyId: env.getEnv('RAZORPAY_KEY_ID'),
    keySecret: env.getEnv('RAZORPAY_KEY_SECRET'),
    currency: 'INR',
    // Used ONLY when no Razorpay keys are set (development "mock" mode)
    mockKeyId: 'rzp_test_mock',
    mockKeySecret: 'mock_razorpay_secret',
  },

  invoice: {
    companyName: env.getEnv('INVOICE_COMPANY_NAME', 'RideShare Commute Pvt. Ltd. (Student Project)'),
    companyAddress: env.getEnv('INVOICE_COMPANY_ADDRESS', 'India'),
  },

  jobs: {
    // Every hour: expiry reminders, expire subscriptions, create renewal orders
    subscriptionSchedule: env.getEnv('SUBSCRIPTION_CRON', '0 * * * *'),
  },
};
