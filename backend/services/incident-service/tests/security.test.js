/**
 * Security: tickets, comments and photos belong to the reporter (and admins);
 * other users cannot read them or report on bookings that are not theirs;
 * admin actions are admin-only; internal routes need the service token.
 */
const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const memoryDb = require('@rs/shared/testing/memoryDb');
const { aiClient, ApiError, dates } = require('@rs/shared');
const app = require('../app');
const clients = require('../src/clients');
const { Incident } = require('../src/models');

const newId = () => new mongoose.Types.ObjectId().toString();
const tokenFor = (id, roles) => jwt.sign({ sub: id, roles }, process.env.JWT_ACCESS_SECRET, { expiresIn: '10m' });
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const FAKE_PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);

const riderId = newId();
const driverId = newId();
const rider = tokenFor(riderId, ['RIDER']);
const driver = tokenFor(driverId, ['DRIVER']);
const stranger = tokenFor(newId(), ['RIDER', 'DRIVER']);
const admin = tokenFor(newId(), ['ADMIN']);

const booking = {
  id: newId(),
  rideId: newId(),
  riderId,
  driverId,
  status: 'COMPLETED',
  ride: { status: 'COMPLETED', departureAt: new Date(), completedAt: new Date(), pickup: 'Hinjewadi', drop: 'Shivajinagar', vehicleNumber: 'MH12AB1234' },
  endedAt: dates.dayjs().subtract(1, 'hour').toDate(),
};

beforeAll(memoryDb.start);
afterAll(memoryDb.stop);
beforeEach(() => {
  jest.spyOn(clients, 'getBooking').mockImplementation(async (id) => {
    if (id !== booking.id) throw ApiError.notFound('Booking not found');
    return booking;
  });
  jest.spyOn(clients, 'lookupUsers').mockResolvedValue({});
  jest.spyOn(clients, 'suspendUser').mockImplementation(async (id) => ({ id, name: 'Driver', status: 'SUSPENDED' }));
  jest.spyOn(aiClient, 'isAiConfigured').mockReturnValue(false);
});
afterEach(async () => {
  await memoryDb.clear();
  jest.restoreAllMocks();
});

async function ticketWithPhoto() {
  const res = await request(app)
    .post('/api/incidents')
    .set(auth(rider))
    .field('bookingId', booking.id)
    .field('type', 'SAFETY')
    .field('description', 'Driver was speeding on the highway')
    .attach('photos', FAKE_PNG, { filename: 'p.png', contentType: 'image/png' });
  expect(res.status).toBe(201);
  return res.body.data.incident;
}

test('a user who was not on the booking cannot report it', async () => {
  const res = await request(app).post('/api/incidents').set(auth(stranger)).field('bookingId', booking.id).field('type', 'SAFETY').field('description', 'Trying to report a ride I was not on');
  expect(res.status).toBe(403);
});

test('other users cannot read, comment on or see the photos of my ticket; admin can', async () => {
  const ticket = await ticketWithPhoto();
  expect((await request(app).get(`/api/incidents/${ticket.id}`).set(auth(stranger))).status).toBe(403);
  expect((await request(app).get(`/api/incidents/${ticket.id}/photos/0`).set(auth(stranger))).status).toBe(403);
  expect((await request(app).post(`/api/incidents/${ticket.id}/comments`).set(auth(stranger)).send({ comment: 'hi' })).status).toBe(403);
  // The reported driver does not get the reporter's ticket either
  expect((await request(app).get(`/api/incidents/${ticket.id}`).set(auth(driver))).status).toBe(403);
  expect((await request(app).get('/api/incidents/me').set(auth(stranger))).body.data.items).toHaveLength(0);

  expect((await request(app).get(`/api/incidents/${ticket.id}/photos/0`).set(auth(rider))).status).toBe(200);
  expect((await request(app).get(`/api/incidents/${ticket.id}/photos/0`).set(auth(admin))).status).toBe(200);
  expect((await request(app).get(`/api/incidents/${ticket.id}/photos/0`)).status).toBe(401);
});

test('the reporter sees the ticket without admin-only fields (AI suggestion, reported user)', async () => {
  const ticket = await ticketWithPhoto();
  const res = await request(app).get(`/api/incidents/${ticket.id}`).set(auth(rider));
  expect(res.body.data.incident.aiSuggestion).toBeUndefined();
  expect(res.body.data.incident.reportedUser).toBeUndefined();
});

test('non-admins cannot change status, triage, suspend or open the queue', async () => {
  const ticket = await ticketWithPhoto();
  for (const token of [rider, driver, stranger]) {
    expect((await request(app).patch(`/api/incidents/${ticket.id}/status`).set(auth(token)).send({ status: 'CLOSED' })).status).toBe(403);
    expect((await request(app).patch(`/api/incidents/${ticket.id}/triage`).set(auth(token)).send({ priority: 'LOW' })).status).toBe(403);
    expect((await request(app).post(`/api/incidents/${ticket.id}/suspend-user`).set(auth(token)).send({ reason: 'abuse' })).status).toBe(403);
    expect((await request(app).get('/api/incidents/admin/queue').set(auth(token))).status).toBe(403);
  }
  expect(clients.suspendUser).not.toHaveBeenCalled();
  expect((await Incident.findById(ticket.id)).status).toBe('OPEN');
});

test('internal stats need the service token; bad ids and operators -> 400', async () => {
  expect([401, 403]).toContain((await request(app).get('/internal/stats').set(auth(admin))).status);
  expect((await request(app).get('/api/incidents/not-an-id').set(auth(rider))).status).toBe(400);
  const res = await request(app).post('/api/incidents').set(auth(rider)).send({ bookingId: { $ne: null }, type: 'SAFETY', description: 'Injection attempt here' });
  expect(res.status).toBe(400);
});
