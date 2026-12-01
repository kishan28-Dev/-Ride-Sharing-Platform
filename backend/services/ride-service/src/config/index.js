/**
 * All settings and business rules for ride-service in ONE place.
 */
const { env } = require('@rs/shared');

module.exports = {
  serviceName: 'ride-service',
  port: env.getEnvNumber('RIDE_SERVICE_PORT', 5003),
  mongoUrl: env.getEnv('MONGO_URL', 'mongodb://localhost:27017'),
  dbName: env.getEnv('RIDE_DB_NAME', 'rs_rides'),
  requiredEnv: ['JWT_ACCESS_SECRET', 'INTERNAL_SERVICE_TOKEN'],

  userServiceUrl: env.getEnv('USER_SERVICE_URL', 'http://localhost:5001'),
  vehicleServiceUrl: env.getEnv('VEHICLE_SERVICE_URL', 'http://localhost:5002'),
  subscriptionServiceUrl: env.getEnv('SUBSCRIPTION_SERVICE_URL', 'http://localhost:5004'),

  osrm: {
    // Free public OSRM server (no key). Fair use: about 1 request per second.
    baseUrl: env.getEnv('OSRM_URL', 'https://router.project-osrm.org'),
    timeoutMs: 8000,
    // If OSRM is down: straight-line distance x this factor (roads are not straight)
    roadFactor: 1.3,
  },

  fare: {
    baseFare: 20, // rupees per seat
    perKmRate: { HATCHBACK: 6, SEDAN: 8, SUV: 10, BIKE: 4 }, // rupees per km per seat
  },

  offer: {
    minMinutesBeforeDeparture: 15, // cannot offer a ride starting in less than 15 min
    maxDaysAhead: 30,
    recurringWeeks: 2, // recurring rides are created for the next 2 weeks
    minDistanceKm: 1,
    maxDistanceKm: 150,
    overlapMinutes: 60, // a driver cannot have two rides within 60 minutes
  },

  search: {
    defaultRadiusKm: 3, // pickup and drop must each be within 3 km of the rider's points
    maxRadiusKm: 10,
    maxResults: 100,
  },

  booking: {
    maxSeatsPerBooking: 3,
    freeCancelCutoffHours: 2, // cancel at least 2 h before departure -> ride quota is refunded
    pinMaxAttempts: 5, // wrong PIN tries per booking
    startWindowMinutes: 30, // a ride can be started at most 30 min before its departure time
  },

  jobs: {
    earningsRetrySchedule: env.getEnv('EARNINGS_RETRY_CRON', '*/15 * * * *'), // every 15 minutes
  },
};
