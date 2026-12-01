/**
 * Security: access control, token checks, internal routes and NoSQL injection
 * for ride-service. Each test is one "can someone do what they should not?" case.
 */
const jwt = require('jsonwebtoken');
const request = require('supertest');
const memoryDb = require('@rs/shared/testing/memoryDb');
const app = require('../app');
const { Ride, Booking } = require('../src/models');
const { newId, tokenFor, auth, minutesFromNow, PLACES, mockServices, plan } = require('./helpers');

const driverId = newId();
const otherDriverId = newId();
const riderA = newId();
const riderB = newId();
const driver = tokenFor(driverId, ['DRIVER']);
const otherDriver = tokenFor(otherDriverId, ['DRIVER']);
const tokenA = tokenFor(riderA, ['RIDER']);
const tokenB = tokenFor(riderB, ['RIDER']);
const vehicle = { id: newId(), driverId, vehicleNumber: 'MH12AB1234', make: 'Maruti', model: 'Swift', type: 'HATCHBACK', seats: 5, isActive: true, status: 'ACTIVE' };

beforeAll(async () => {
  await memoryDb.start();
  await Promise.all([Ride.init(), Booking.init()]);
});
afterAll(memoryDb.stop);
beforeEach(() => mockServices({ vehicle, quota: { [riderA]: plan(), [riderB]: plan() } }));
afterEach(async () => {
  await memoryDb.clear();
  jest.restoreAllMocks();
});

async function rideWithBooking(departInMinutes = 20) {
  const offered = await request(app)
    .post('/api/rides')
    .set(auth(driver))
    .send({ vehicleId: vehicle.id, pickup: PLACES.hinjewadi, drop: PLACES.shivajinagar, departureAt: minutesFromNow(departInMinutes), seats: 3 });
  const ride = offered.body.data.rides[0];
  const booked = await request(app).post('/api/bookings').set(auth(tokenA)).send({ rideId: ride.id, seats: 1 });
  return { ride, booking: booked.body.data.booking };
}

describe('tokens', () => {
  test('no token, garbage token, wrong secret and expired token -> 401', async () => {
    const expired = jwt.sign({ sub: riderA, roles: ['RIDER'], exp: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_ACCESS_SECRET);
    const wrongSecret = jwt.sign({ sub: riderA, roles: ['RIDER'] }, 'not-the-secret');
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: riderA, roles: ['ADMIN'] })).toString('base64url')}.`;
    for (const headers of [{}, auth('garbage'), auth(wrongSecret), auth(expired), auth(none)]) {
      const res = await request(app).get('/api/bookings/me').set(headers);
      expect(res.status).toBe(401);
    }
    const res = await request(app).get('/api/bookings/me').set(auth(expired));
    expect(res.body.message).toBe('Access token expired');
  });
});

describe('a rider cannot touch another rider\'s booking', () => {
  test('view and cancel -> 403 / 404, booking unchanged', async () => {
    const { booking } = await rideWithBooking(180);
    expect((await request(app).get(`/api/bookings/${booking.id}`).set(auth(tokenB))).status).toBe(403);
    const cancel = await request(app).post(`/api/bookings/${booking.id}/cancel`).set(auth(tokenB)).send({});
    expect(cancel.status).toBe(404);
    expect((await Booking.findById(booking.id)).status).toBe('CONFIRMED');
  });

  test('rating a booking you were not part of -> 403', async () => {
    const { booking } = await rideWithBooking();
    const res = await request(app).post('/api/ratings').set(auth(tokenB)).send({ bookingId: booking.id, stars: 1 });
    expect(res.status).toBe(403);
  });

  test('another rider viewing the ride does not see the bookings, PINs or phone numbers', async () => {
    const { ride, booking } = await rideWithBooking();
    const res = await request(app).get(`/api/rides/${ride.id}`).set(auth(tokenB));
    expect(res.status).toBe(200);
    const body = JSON.stringify(res.body);
    expect(body).not.toContain(booking.pin);
    expect(res.body.data.bookings).toBeUndefined();
    expect(res.body.data.myBooking).toBeNull();
  });
});

describe('a driver cannot change another driver\'s ride', () => {
  test('start, end and cancel -> 403, ride unchanged', async () => {
    const { ride, booking } = await rideWithBooking();
    expect((await request(app).post(`/api/rides/${ride.id}/start`).set(auth(otherDriver)).send({ bookingId: booking.id, pin: booking.pin })).status).toBe(403);
    expect((await request(app).post(`/api/rides/${ride.id}/end`).set(auth(otherDriver))).status).toBe(403);
    expect((await request(app).post(`/api/rides/${ride.id}/cancel`).set(auth(otherDriver)).send({ reason: 'not mine' })).status).toBe(403);
    expect((await Ride.findById(ride.id)).status).toBe('SCHEDULED');
  });

  test('offering a ride with someone else\'s vehicle -> 403', async () => {
    const res = await request(app)
      .post('/api/rides')
      .set(auth(otherDriver))
      .send({ vehicleId: vehicle.id, pickup: PLACES.hinjewadi, drop: PLACES.shivajinagar, departureAt: minutesFromNow(60), seats: 1 });
    expect(res.status).toBe(403);
  });

  test('a rider cannot use driver routes, a driver-only user cannot book', async () => {
    expect((await request(app).get('/api/rides/mine').set(auth(tokenA))).status).toBe(403);
    expect((await request(app).post('/api/bookings').set(auth(driver)).send({ rideId: newId(), seats: 1 })).status).toBe(403);
  });
});

describe('internal routes need the service token', () => {
  test('missing or wrong x-service-token -> 401/403', async () => {
    for (const headers of [{}, { 'x-service-token': 'wrong' }, auth(tokenFor(newId(), ['ADMIN']))]) {
      const res = await request(app).get('/internal/stats').set(headers);
      expect([401, 403]).toContain(res.status);
    }
    expect((await request(app).get('/internal/stats').set({ 'x-service-token': process.env.INTERNAL_SERVICE_TOKEN })).status).toBe(200);
  });
});

describe('input validation / NoSQL injection', () => {
  test('operators instead of values are rejected with 400', async () => {
    expect((await request(app).post('/api/bookings').set(auth(tokenA)).send({ rideId: { $gt: '' }, seats: 1 })).status).toBe(400);
    expect((await request(app).get('/api/rides/search?pickupLat[$gt]=0&pickupLng=1&dropLat=1&dropLng=1&date=2026-12-01').set(auth(tokenA))).status).toBe(400);
    expect((await request(app).get('/api/rides/not-an-id').set(auth(tokenA))).status).toBe(400);
    expect((await request(app).post('/api/bookings').set(auth(tokenA)).send({ rideId: newId(), seats: 99 })).status).toBe(400);
  });
});
