/**
 * All settings and business rules for incident-service in ONE place.
 */
const { env } = require('@rs/shared');

module.exports = {
  serviceName: 'incident-service',
  port: env.getEnvNumber('INCIDENT_SERVICE_PORT', 5005),
  mongoUrl: env.getEnv('MONGO_URL', 'mongodb://localhost:27017'),
  dbName: env.getEnv('INCIDENT_DB_NAME', 'rs_incidents'),
  requiredEnv: ['JWT_ACCESS_SECRET', 'INTERNAL_SERVICE_TOKEN'],

  userServiceUrl: env.getEnv('USER_SERVICE_URL', 'http://localhost:5001'),
  rideServiceUrl: env.getEnv('RIDE_SERVICE_URL', 'http://localhost:5003'),

  types: ['SAFETY', 'HARASSMENT', 'ACCIDENT', 'VEHICLE_ISSUE', 'PAYMENT', 'LOST_ITEM', 'OTHER'],

  reportingWindowDays: 2, // report within 2 days of the ride's end time

  // SLA = how many hours the team has to resolve a ticket of this type (etaAt = createdAt + hours)
  slaHours: { SAFETY: 24, HARASSMENT: 24, ACCIDENT: 24, PAYMENT: 72, VEHICLE_ISSUE: 72, LOST_ITEM: 120, OTHER: 120 },

  // Used until the AI suggests a priority (or when the AI is not available)
  defaultPriority: { SAFETY: 'CRITICAL', HARASSMENT: 'HIGH', ACCIDENT: 'CRITICAL', PAYMENT: 'MEDIUM', VEHICLE_ISSUE: 'MEDIUM', LOST_ITEM: 'LOW', OTHER: 'LOW' },
  priorities: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
  priorityRank: { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 }, // for sorting the admin queue

  // Allowed status changes: OPEN -> IN_PROGRESS -> RESOLVED / REJECTED -> CLOSED
  transitions: {
    OPEN: ['IN_PROGRESS', 'REJECTED'],
    IN_PROGRESS: ['RESOLVED', 'REJECTED'],
    RESOLVED: ['CLOSED'],
    REJECTED: ['CLOSED'],
    CLOSED: [],
  },
  commentRequiredFor: ['RESOLVED', 'REJECTED'],

  photos: { maxCount: 3, maxSizeMb: 5, types: ['jpg', 'png', 'webp'] },

  jobs: { slaSchedule: env.getEnv('INCIDENT_SLA_CRON', '*/15 * * * *') }, // every 15 minutes
};
