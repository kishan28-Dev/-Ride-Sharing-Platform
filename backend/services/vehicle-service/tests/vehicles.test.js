const request = require('supertest');
const memoryDb = require('@rs/shared/testing/memoryDb');
const { aiClient, ocr, emailService, storage, dates } = require('@rs/shared');
const app = require('../app');
const clients = require('../src/clients');
const { Vehicle } = require('../src/models/Vehicle');
const { VehicleDocument } = require('../src/models/VehicleDocument');
const { runExpiryCheck } = require('../src/jobs/expiryJob');
const { tokenFor, newId, auth, FAKE_PNG, FAKE_PDF, vehicleBody, waitFor } = require('./helpers');

const { dayjs } = dates;
const day = (offsetDays) => dayjs().add(offsetDays, 'day').format('YYYY-MM-DD');

const driverId = newId();
const driverToken = tokenFor(driverId, ['DRIVER', 'RIDER']);
const otherDriverToken = tokenFor(newId(), ['DRIVER']);
const riderToken = tokenFor(newId(), ['RIDER']);
const adminToken = tokenFor(newId(), ['ADMIN']);

// What the (mocked) AI "reads" from each document type
const aiFields = {
  RC: { docType: 'RC', vehicleNumber: 'MH12AB1234', ownerName: 'RAHUL SHARMA', registrationDate: '2021-04-10', validFrom: null, validTill: null, policyNumber: null },
  INSURANCE: { docType: 'INSURANCE', vehicleNumber: 'MH12AB1234', ownerName: 'Rahul Sharma', registrationDate: null, validFrom: day(-60), validTill: day(304), policyNumber: 'POL-778899' },
  PUC: { docType: 'PUC', vehicleNumber: 'MH12AB1234', ownerName: null, registrationDate: null, validFrom: day(-10), validTill: null, policyNumber: 'PUC-123' },
};

let notifySpy;
function mockEverything({ aiEnabled = true, overrides = {} } = {}) {
  jest.spyOn(clients, 'getUser').mockResolvedValue({ id: driverId, name: 'Rahul Sharma', email: 'rahul@example.com', status: 'VERIFIED' });
  notifySpy = jest.spyOn(clients, 'notifyVehicleStatus').mockResolvedValue(true);
  jest.spyOn(aiClient, 'isAiConfigured').mockReturnValue(aiEnabled);
  jest.spyOn(ocr, 'recognizeDocument').mockResolvedValue({ text: 'GOVERNMENT OF MAHARASHTRA TRANSPORT DEPARTMENT MH12AB1234 RAHUL SHARMA', confidence: 88 });
  jest.spyOn(aiClient, 'extractJson').mockImplementation(async (prompt) => {
    const type = prompt.match(/The driver says this is a (\w+)/)[1];
    return { ...aiFields[type], ...(overrides[type] || {}) };
  });
}

beforeAll(memoryDb.start);
afterAll(memoryDb.stop);
beforeEach(() => mockEverything());
afterEach(async () => {
  await memoryDb.clear();
  jest.restoreAllMocks();
  emailService.outbox.length = 0;
});

async function createVehicle(body = vehicleBody()) {
  const res = await request(app).post('/api/vehicles').set(auth(driverToken)).send(body);
  expect(res.status).toBe(201);
  return res.body.data.vehicle;
}

async function upload(vehicleId, docType, file = FAKE_PNG, contentType = 'image/png') {
  return request(app)
    .post(`/api/vehicles/${vehicleId}/documents/${docType}`)
    .set(auth(driverToken))
    .attach('file', file, { filename: `${docType}.${contentType === 'application/pdf' ? 'pdf' : 'png'}`, contentType });
}

const aiFinished = (docId) => async () => {
  const doc = await VehicleDocument.findById(docId);
  return doc.ai.status !== 'PROCESSING' && doc;
};

async function uploadAndWait(vehicleId, docType) {
  const res = await upload(vehicleId, docType);
  expect(res.status).toBe(202);
  return waitFor(aiFinished(res.body.data.document.id));
}

const approve = (docId, body = {}) =>
  request(app).patch(`/api/vehicles/admin/documents/${docId}/review`).set(auth(adminToken)).send({ decision: 'APPROVE', ...body });

describe('vehicles', () => {
  test('driver adds a vehicle: number normalised, status PENDING', async () => {
    const vehicle = await createVehicle();
    expect(vehicle).toMatchObject({ vehicleNumber: 'MH12AB1234', status: 'PENDING', maxOfferSeats: 4 });
  });

  test('rider without DRIVER role cannot add a vehicle', async () => {
    const res = await request(app).post('/api/vehicles').set(auth(riderToken)).send(vehicleBody());
    expect(res.status).toBe(403);
  });

  test('invalid number, BIKE with 5 seats, duplicate number', async () => {
    const bad = await request(app).post('/api/vehicles').set(auth(driverToken)).send(vehicleBody({ vehicleNumber: 'ABC' }));
    expect(bad.status).toBe(400);
    const bike = await request(app).post('/api/vehicles').set(auth(driverToken)).send(vehicleBody({ type: 'BIKE', seats: 5 }));
    expect(bike.status).toBe(400);
    expect(bike.body.errors[0].field).toBe('seats');
    await createVehicle();
    const dup = await request(app).post('/api/vehicles').set(auth(driverToken)).send(vehicleBody());
    expect(dup.status).toBe(409);
  });

  test('another driver cannot see my vehicle', async () => {
    const vehicle = await createVehicle();
    const res = await request(app).get(`/api/vehicles/${vehicle.id}`).set(auth(otherDriverToken));
    expect(res.status).toBe(403);
  });
});

describe('document upload + AI verification', () => {
  test('RC upload -> 202 PROCESSING, then AI_PASSED with rule results and confidence', async () => {
    const vehicle = await createVehicle();
    const res = await upload(vehicle.id, 'RC');
    expect(res.status).toBe(202);
    expect(res.body.data.document.ai.status).toBe('PROCESSING');

    await waitFor(aiFinished(res.body.data.document.id));
    const poll = await request(app).get(`/api/vehicles/documents/${res.body.data.document.id}`).set(auth(driverToken));
    const { ai } = poll.body.data.document;
    expect(ai.status).toBe('AI_PASSED');
    expect(ai.confidenceScore).toBeGreaterThanOrEqual(70);
    expect(ai.ruleResults.map((r) => r.rule)).toEqual(expect.arrayContaining(['VEHICLE_NUMBER_MATCH', 'OWNER_NAME_MATCH', 'VEHICLE_AGE']));
    expect(ai.extracted.registrationDate).toBeDefined();
  });

  test('PDF documents are OCRed as PDF', async () => {
    const vehicle = await createVehicle();
    const res = await upload(vehicle.id, 'INSURANCE', FAKE_PDF, 'application/pdf');
    expect(res.status).toBe(202);
    await waitFor(aiFinished(res.body.data.document.id));
    expect(ocr.recognizeDocument).toHaveBeenCalledWith(expect.any(Buffer), 'pdf');
  });

  test('wrong owner name -> AI_FLAGGED', async () => {
    jest.restoreAllMocks();
    mockEverything({ overrides: { RC: { ownerName: 'PRIYA VERMA' } } });
    const vehicle = await createVehicle();
    const doc = await uploadAndWait(vehicle.id, 'RC');
    expect(doc.ai.status).toBe('AI_FLAGGED');
    expect(doc.ai.ruleResults.find((r) => r.rule === 'OWNER_NAME_MATCH').passed).toBe(false);
  });

  test('no GEMINI_API_KEY -> NEEDS_MANUAL_REVIEW', async () => {
    jest.restoreAllMocks();
    mockEverything({ aiEnabled: false });
    const vehicle = await createVehicle();
    const doc = await uploadAndWait(vehicle.id, 'PUC');
    expect(doc.ai.status).toBe('NEEDS_MANUAL_REVIEW');
  });

  test('AI returns bad JSON twice -> NEEDS_MANUAL_REVIEW after one retry', async () => {
    aiClient.extractJson.mockResolvedValue({ nonsense: true });
    const vehicle = await createVehicle();
    const doc = await uploadAndWait(vehicle.id, 'RC');
    expect(doc.ai.status).toBe('NEEDS_MANUAL_REVIEW');
    expect(aiClient.extractJson).toHaveBeenCalledTimes(2);
  });

  test('a text file is rejected; other drivers cannot download my file', async () => {
    const vehicle = await createVehicle();
    const bad = await upload(vehicle.id, 'RC', Buffer.from('definitely not an image file'));
    expect(bad.status).toBe(400);

    const doc = await uploadAndWait(vehicle.id, 'RC');
    const mine = await request(app).get(`/api/vehicles/documents/${doc.id}/file`).set(auth(driverToken));
    expect(mine.status).toBe(200);
    const theirs = await request(app).get(`/api/vehicles/documents/${doc.id}/file`).set(auth(otherDriverToken));
    expect(theirs.status).toBe(403);
  });
});

describe('admin review', () => {
  test('queue shows flagged documents first', async () => {
    const vehicle = await createVehicle();
    await uploadAndWait(vehicle.id, 'PUC'); // passes
    aiClient.extractJson.mockResolvedValue({ ...aiFields.RC, ownerName: 'SOMEONE ELSE' });
    await uploadAndWait(vehicle.id, 'RC'); // flagged

    const res = await request(app).get('/api/vehicles/admin/documents').set(auth(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.data.items.map((d) => d.ai.status)).toEqual(['AI_FLAGGED', 'AI_PASSED']);
    expect(res.body.data.items[0].vehicle.vehicleNumber).toBe('MH12AB1234');
  });

  test('review detail has the file URL, AI fields, rules and driver', async () => {
    const vehicle = await createVehicle();
    const doc = await uploadAndWait(vehicle.id, 'RC');
    const res = await request(app).get(`/api/vehicles/admin/documents/${doc.id}`).set(auth(adminToken));
    expect(res.body.data.document.fileUrl).toBe(`/api/vehicles/documents/${doc.id}/file`);
    expect(res.body.data.document.ai.ruleResults.length).toBeGreaterThan(0);
    expect(res.body.data.driver.name).toBe('Rahul Sharma');
  });

  test('vehicle becomes ACTIVE only when all 3 documents are approved', async () => {
    const vehicle = await createVehicle();
    const rc = await uploadAndWait(vehicle.id, 'RC');
    const ins = await uploadAndWait(vehicle.id, 'INSURANCE');
    const puc = await uploadAndWait(vehicle.id, 'PUC');

    expect((await approve(rc.id)).body.data.vehicle.status).toBe('PENDING');
    expect((await approve(ins.id)).body.data.vehicle.status).toBe('PENDING');
    const last = await approve(puc.id);
    expect(last.body.data.vehicle.status).toBe('ACTIVE');
    expect(notifySpy).toHaveBeenCalledWith(vehicle.id, 'ACTIVE');
  });

  test('reject needs a reason; non-admin cannot review', async () => {
    const vehicle = await createVehicle();
    const doc = await uploadAndWait(vehicle.id, 'RC');
    const noReason = await request(app).patch(`/api/vehicles/admin/documents/${doc.id}/review`).set(auth(adminToken)).send({ decision: 'REJECT' });
    expect(noReason.status).toBe(400);
    const byDriver = await request(app).patch(`/api/vehicles/admin/documents/${doc.id}/review`).set(auth(driverToken)).send({ decision: 'APPROVE' });
    expect(byDriver.status).toBe(403);
    const ok = await request(app).patch(`/api/vehicles/admin/documents/${doc.id}/review`).set(auth(adminToken)).send({ decision: 'REJECT', reason: 'Blurry photo' });
    expect(ok.body.data.document.reviewStatus).toBe('REJECTED');
  });

  test('admin corrects a misread date; expired documents cannot be approved', async () => {
    aiClient.extractJson.mockImplementation(async () => ({ ...aiFields.INSURANCE, validTill: day(-5) })); // AI misread
    const vehicle = await createVehicle();
    const doc = await uploadAndWait(vehicle.id, 'INSURANCE');

    const blocked = await approve(doc.id);
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('DOCUMENT_EXPIRED');

    const fixed = await approve(doc.id, { fields: { validTill: day(304) } });
    expect(fixed.status).toBe(200);
    expect(fixed.body.data.document.review.editedFields).toEqual(['validTill']);
    expect(fixed.body.data.document.review.ruleResults.find((r) => r.rule === 'VALID_TODAY').passed).toBe(true);
  });

  test('a new PUC version keeps the vehicle ACTIVE until it is approved; then the old file is removed', async () => {
    const vehicle = await createVehicle();
    for (const type of ['RC', 'INSURANCE', 'PUC']) await approve((await uploadAndWait(vehicle.id, type)).id);
    const oldPuc = await VehicleDocument.findOne({ vehicleId: vehicle.id, docType: 'PUC' });

    const newPuc = await uploadAndWait(vehicle.id, 'PUC');
    expect((await Vehicle.findById(vehicle.id)).status).toBe('ACTIVE');
    expect(await storage.fileExists(oldPuc.file.key)).toBe(true); // old one is still in use

    await approve(newPuc.id);
    const old = await VehicleDocument.findById(oldPuc.id);
    expect(old.reviewStatus).toBe('SUPERSEDED');
    expect(await storage.fileExists(oldPuc.file.key)).toBe(false);
    expect((await Vehicle.findById(vehicle.id)).status).toBe('ACTIVE');
  });
});

describe('daily expiry job', () => {
  async function activeVehicle() {
    const vehicle = await createVehicle();
    for (const type of ['RC', 'INSURANCE', 'PUC']) await approve((await uploadAndWait(vehicle.id, type)).id);
    return vehicle;
  }

  test('reminds 7 days before expiry (only once), then makes the vehicle INACTIVE when expired', async () => {
    const vehicle = await activeVehicle();
    const puc = await VehicleDocument.findOne({ vehicleId: vehicle.id, docType: 'PUC', reviewStatus: 'APPROVED' });

    // 5 days before the PUC expires
    const soon = dayjs(puc.expiresAt).subtract(5, 'day').toDate();
    expect(await runExpiryCheck(soon)).toMatchObject({ remindersSent: 1, documentsExpired: 0 });
    expect(await runExpiryCheck(soon)).toMatchObject({ remindersSent: 0 }); // not twice
    expect(emailService.outbox.at(-1).subject).toMatch(/PUC for MH12AB1234 expires/);

    // 1 day after it expired
    const after = dayjs(puc.expiresAt).add(1, 'day').toDate();
    expect(await runExpiryCheck(after)).toMatchObject({ documentsExpired: 1, vehiclesUpdated: 1 });
    const updated = await Vehicle.findById(vehicle.id);
    expect(updated.status).toBe('INACTIVE');
    expect(updated.statusReason).toMatch(/PUC expired/);
    expect(notifySpy).toHaveBeenLastCalledWith(vehicle.id, 'INACTIVE');
  });
});

describe('internal API', () => {
  test('needs the service token and returns live status', async () => {
    const vehicle = await createVehicle();
    expect((await request(app).get(`/internal/vehicles/${vehicle.id}`)).status).toBe(401);
    const res = await request(app).get(`/internal/vehicles/${vehicle.id}`).set('x-service-token', process.env.INTERNAL_SERVICE_TOKEN);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: vehicle.id, driverId, type: 'HATCHBACK', seats: 5, isActive: false });
  });
});
