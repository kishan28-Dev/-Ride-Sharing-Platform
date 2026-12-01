/**
 * Service registry: which URL prefixes go to which service.
 *
 * The gateway forwards the path unchanged, e.g.
 *   GET http://localhost:5000/api/vehicles/123  ->  GET http://localhost:5002/api/vehicles/123
 *
 * "key" is used for the docs URL: /docs/<key>.json
 */
const { env } = require('@rs/shared');

const SERVICES = [
  {
    key: 'users',
    name: 'user-service',
    url: env.getEnv('USER_SERVICE_URL', 'http://localhost:5001'),
    prefixes: ['/api/auth', '/api/users'],
  },
  {
    key: 'vehicles',
    name: 'vehicle-service',
    url: env.getEnv('VEHICLE_SERVICE_URL', 'http://localhost:5002'),
    prefixes: ['/api/vehicles'],
  },
  {
    key: 'rides',
    name: 'ride-service',
    url: env.getEnv('RIDE_SERVICE_URL', 'http://localhost:5003'),
    prefixes: ['/api/rides', '/api/bookings', '/api/ratings'],
  },
  {
    key: 'subscriptions',
    name: 'subscription-service',
    url: env.getEnv('SUBSCRIPTION_SERVICE_URL', 'http://localhost:5004'),
    prefixes: ['/api/plans', '/api/subscriptions', '/api/billing', '/api/earnings'],
  },
  {
    key: 'incidents',
    name: 'incident-service',
    url: env.getEnv('INCIDENT_SERVICE_URL', 'http://localhost:5005'),
    prefixes: ['/api/incidents'],
  },
];

module.exports = SERVICES;
