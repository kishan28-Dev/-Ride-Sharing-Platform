/**
 * Test helpers for ride-service. Every other service is replaced by a small
 * fake (jest.spyOn on src/clients), so these tests need no other service.
 */
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { ApiError, dates } = require('@rs/shared');
const clients = require('../src/clients');
const fareService = require('../src/services/fareService');

const newId = () => new mongoose.Types.ObjectId().toString();
const tokenFor = (id, roles) => jwt.sign({ sub: id, roles }, process.env.JWT_ACCESS_SECRET, { expiresIn: '10m' });
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const minutesFromNow = (m) => dates.dayjs().add(m, 'minute').toDate();

// Pune: Hinjewadi -> Shivajinagar, and points close to them
const PLACES = {
  hinjewadi: { address: 'Hinjewadi Phase 1, Pune', lat: 18.5913, lng: 73.7389 },
  nearHinjewadi: { address: 'Wakad, Pune', lat: 18.5980, lng: 73.7600 }, // ~2.4 km away
  shivajinagar: { address: 'Shivajinagar, Pune', lat: 18.5308, lng: 73.8475 },
  nearShivajinagar: { address: 'FC Road, Pune', lat: 18.5250, lng: 73.8410 }, // ~0.9 km away
  hadapsar: { address: 'Hadapsar, Pune', lat: 18.5089, lng: 73.9259 }, // far from Shivajinagar
};

/**
 * Installs fakes for the other services.
 * quota: { [riderId]: { ridesLeft, discountPercent, maxDistancePerRideKm } }
 */
function mockServices({ users = {}, vehicle, quota = {}, distanceKm = 18.2 } = {}) {
  const state = { quota, refunds: [], earnings: [] };

  jest.spyOn(clients, 'getUser').mockImplementation(async (id) => users[id] || { id, name: `User ${id.slice(-4)}`, status: 'VERIFIED' });
  jest.spyOn(clients, 'lookupUsers').mockImplementation(async (ids) => Object.fromEntries(ids.map((id) => [id, { id, name: users[id]?.name || `User ${id.slice(-4)}`, phone: '+919800000000' }])));
  jest.spyOn(clients, 'getVehicle').mockImplementation(async () => vehicle);

  jest.spyOn(clients, 'consumeQuota').mockImplementation(async ({ riderId, distanceKm: km, rides }) => {
    await new Promise((r) => setImmediate(r)); // let parallel requests interleave like real HTTP calls
    const plan = state.quota[riderId];
    if (!plan) throw ApiError.forbidden('You need an active subscription plan to book rides').withCode('NO_ACTIVE_PLAN');
    if (km > plan.maxDistancePerRideKm) throw ApiError.forbidden('Too far for your plan').withCode('DISTANCE_OVER_LIMIT');
    if (plan.ridesLeft < rides) throw ApiError.forbidden('No rides left').withCode('NO_RIDES_LEFT');
    plan.ridesLeft -= rides;
    return { subscriptionId: 'sub1', planCode: 'STANDARD', discountPercent: plan.discountPercent, ridesLeft: plan.ridesLeft };
  });
  jest.spyOn(clients, 'refundQuota').mockImplementation(async (args) => {
    state.refunds.push(args);
    return { refunded: true };
  });
  jest.spyOn(clients, 'getActiveSubscription').mockImplementation(async (riderId) => {
    const plan = state.quota[riderId];
    return plan ? { plan: { code: 'STANDARD', name: 'Standard', discountPercent: plan.discountPercent, maxDistancePerRideKm: plan.maxDistancePerRideKm }, ridesLeft: plan.ridesLeft } : null;
  });
  jest.spyOn(clients, 'recordEarning').mockImplementation(async (earning) => {
    state.earnings.push(earning);
    return true;
  });

  jest.spyOn(fareService, 'getRoute').mockResolvedValue({
    distanceKm,
    durationMin: 40,
    source: 'OSRM',
    geometry: { type: 'LineString', coordinates: [[73.7389, 18.5913], [73.8475, 18.5308]] },
  });
  return state;
}

const plan = (overrides = {}) => ({ ridesLeft: 10, discountPercent: 5, maxDistancePerRideKm: 30, ...overrides });

module.exports = { newId, tokenFor, auth, minutesFromNow, PLACES, mockServices, plan };
