/**
 * Security: a driver cannot see or change another driver's vehicle or
 * documents; protected files are only for the owner and admins; admin routes
 * are admin-only; uploads are checked by content (not by the file name) and size.
 */
const request = require('supertest');
const memoryDb = require('@rs/shared/testing/memoryDb');
const { aiClient, ocr } = require('@rs/shared');
const app = require('../app');
const clients = require('../src/clients');
const { Vehicle } = require('../src/models/Vehicle');
const { VehicleDocument } = require('../src/models/VehicleDocument');
const { tokenFor, newId, auth, FAKE_PNG, vehicleBody, waitFor } = require('./helpers');

const ownerId = newId();
const owner = tokenFor(ownerId, ['DRIVER']);
const otherDriver = tokenFor(newId(), ['DRIVER']);
const rider = tokenFor(newId(), ['RIDER']);
const admin = tokenFor(newId(), ['ADMIN']);

beforeAll(memoryDb.start);
afterAll(memoryDb.stop);
beforeEach(() => {
  jest.spyOn(clients, 'getUser').mockResolvedValue({ id: ownerId, name: 'Rahul Sharma', email: 'rahul@example.com', status: 'VERIFIED' });
  jest.spyOn(clients, 'notifyVehicleStatus').mockResolvedValue(true);
  jest.spyOn(aiClient, 'isAiConfigured').mockReturnValue(false); // -> NEEDS_MANUAL_REVIEW, no AI call
  jest.spyOn(ocr, 'recognizeDocument').mockResolvedValue({ text: '', confidence: 0 });
});
afterEach(async () => {
  await memoryDb.clear();
  jest.restoreAllMocks();
});

async function vehicleWithDocument() {
  const vehicle = (await request(app).post('/api/vehicles').set(auth(owner)).send(vehicleBody())).body.data.vehicle;
  const up = await request(app).post(`/api/vehicles/${vehicle.id}/documents/RC`).set(auth(owner)).attach('file', FAKE_PNG, { filename: 'rc.png', contentType: 'image/png' });
  const docId = up.body.data.document.id;
  await waitFor(async () => (await VehicleDocument.findById(docId)).ai.status !== 'PROCESSING');
  return { vehicle, docId };
}

test('another driver cannot view, edit, delete or upload to my vehicle', async () => {
  const { vehicle } = await vehicleWithDocument();
  expect((await request(app).get(`/api/vehicles/${vehicle.id}`).set(auth(otherDriver))).status).toBe(403);
  expect((await request(app).patch(`/api/vehicles/${vehicle.id}`).set(auth(otherDriver)).send({ color: 'Black' })).status).toBe(403);
  expect((await request(app).delete(`/api/vehicles/${vehicle.id}`).set(auth(otherDriver))).status).toBe(403);
  const up = await request(app).post(`/api/vehicles/${vehicle.id}/documents/PUC`).set(auth(otherDriver)).attach('file', FAKE_PNG, { filename: 'puc.png', contentType: 'image/png' });
  expect(up.status).toBe(403);
  const saved = await Vehicle.findById(vehicle.id);
  expect(saved.isDeleted).toBe(false);
  expect(saved.color).toBe('White');
});

test('document files: owner and admin can open them, others cannot', async () => {
  const { docId } = await vehicleWithDocument();
  expect((await request(app).get(`/api/vehicles/documents/${docId}/file`).set(auth(otherDriver))).status).toBe(403);
  expect((await request(app).get(`/api/vehicles/documents/${docId}`).set(auth(rider))).status).toBe(403);
  expect((await request(app).get(`/api/vehicles/documents/${docId}/file`)).status).toBe(401);
  expect((await request(app).get(`/api/vehicles/documents/${docId}/file`).set(auth(owner))).status).toBe(200);
  expect((await request(app).get(`/api/vehicles/documents/${docId}/file`).set(auth(admin))).status).toBe(200);
});

test('drivers and riders cannot use admin review routes', async () => {
  const { docId } = await vehicleWithDocument();
  for (const token of [owner, otherDriver, rider]) {
    expect((await request(app).get('/api/vehicles/admin/documents').set(auth(token))).status).toBe(403);
    expect((await request(app).patch(`/api/vehicles/admin/documents/${docId}/review`).set(auth(token)).send({ decision: 'APPROVE' })).status).toBe(403);
    expect((await request(app).post('/api/vehicles/admin/expiry-check/run').set(auth(token))).status).toBe(403);
  }
  expect((await VehicleDocument.findById(docId)).reviewStatus).toBe('PENDING_REVIEW');
});

test('a rider cannot add vehicles; internal routes need the service token', async () => {
  expect((await request(app).post('/api/vehicles').set(auth(rider)).send(vehicleBody())).status).toBe(403);
  expect([401, 403]).toContain((await request(app).get(`/internal/vehicles/${newId()}`).set(auth(admin))).status);
});

test('uploads: content is checked (a renamed .exe is rejected) and size is limited', async () => {
  const vehicle = (await request(app).post('/api/vehicles').set(auth(owner)).send(vehicleBody())).body.data.vehicle;
  const exe = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(200, 0)]);
  const fake = await request(app).post(`/api/vehicles/${vehicle.id}/documents/RC`).set(auth(owner)).attach('file', exe, { filename: 'rc.png', contentType: 'image/png' });
  expect(fake.status).toBe(400);

  const big = Buffer.concat([FAKE_PNG, Buffer.alloc(6 * 1024 * 1024, 1)]); // > 5 MB
  const tooBig = await request(app).post(`/api/vehicles/${vehicle.id}/documents/RC`).set(auth(owner)).attach('file', big, { filename: 'rc.png', contentType: 'image/png' });
  expect([400, 413]).toContain(tooBig.status);
  expect(await VehicleDocument.countDocuments()).toBe(0);
});

test('NoSQL operators in the body are rejected', async () => {
  const res = await request(app).post('/api/vehicles').set(auth(owner)).send(vehicleBody({ vehicleNumber: { $gt: '' } }));
  expect(res.status).toBe(400);
});
