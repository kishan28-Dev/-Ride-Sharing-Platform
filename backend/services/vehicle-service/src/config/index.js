/**
 * All settings and business rules for vehicle-service in ONE place.
 * Every threshold used by the document rules lives in `rules`.
 */
const { env } = require('@rs/shared');

module.exports = {
  serviceName: 'vehicle-service',
  port: env.getEnvNumber('VEHICLE_SERVICE_PORT', 5002),
  mongoUrl: env.getEnv('MONGO_URL', 'mongodb://localhost:27017'),
  dbName: env.getEnv('VEHICLE_DB_NAME', 'rs_vehicles'),
  requiredEnv: ['JWT_ACCESS_SECRET', 'INTERNAL_SERVICE_TOKEN'],

  userServiceUrl: env.getEnv('USER_SERVICE_URL', 'http://localhost:5001'),
  rideServiceUrl: env.getEnv('RIDE_SERVICE_URL', 'http://localhost:5003'),

  vehicle: {
    types: ['HATCHBACK', 'SEDAN', 'SUV', 'BIKE'],
    fuelTypes: ['PETROL', 'DIESEL', 'CNG', 'ELECTRIC', 'HYBRID'],
    // Total seats INCLUDING the driver
    seatLimits: { HATCHBACK: [4, 5], SEDAN: [4, 5], SUV: [5, 8], BIKE: [2, 2] },
    minRegistrationYear: 1990,
  },

  documents: {
    types: ['RC', 'INSURANCE', 'PUC'],
    allowedFileTypes: ['jpg', 'png', 'webp', 'pdf'],
    maxFileSizeMb: 5,
  },

  rules: {
    rcMaxVehicleAgeYears: 15, // RC: vehicle must be at most 15 years old
    insuranceMinPolicyYears: 1, // Insurance: policy period (from -> till) at least 1 year
    pucValidityMonths: 6, // PUC: certificate period is 6 months
    expiryWarningDays: 30, // warning (not rejection) when fewer days are left
    ownerNameMatchThreshold: 0.8, // fuzzy owner-name score needed (0-1)
    minConfidenceToPass: 70, // AI confidence needed for AI_PASSED (0-100)
    minOcrTextLength: 20, // less text = OCR could not read the file
  },

  expiryJob: {
    schedule: env.getEnv('VEHICLE_EXPIRY_CRON', '0 6 * * *'), // every day at 06:00 IST
    reminderDaysBefore: 7, // email the driver 7 days before a document expires
  },
};
