const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const memoryDb = require('@rs/shared/testing/memoryDb');
const { aiClient, ApiError, dates } = require('@rs/shared');
const app = require('../app');
const clients = require('../src/clients');
const { Incident } = require('../src/models');
const { nextTicketId } = require('../src/services/ticketId');
const { reportingWindow } = require('../src/services/incidentService');
const { markSlaBreaches } = require('../src/jobs/slaJob');

const { dayjs } = dates;
const newId = () => new mongoose.Types.ObjectId().toString();
const tokenFor = (id, roles) => jwt.sign({ sub: id, roles }, process.env.JWT_ACCESS_SECRET, { expiresIn: '10m' });
const auth = (t) => ({ Authorization: `Bearer ${t}` });

const riderId = newId();
const driverId = newId();
const riderToken = tokenFor(riderId, ['RIDER']);
const driverToken = tokenFor(driverId, ['DRIVER']);
const strangerToken = tokenFor(newId(), ['RIDER']);
const adminToken = tokenFor(newId(), ['ADMIN']);
const FAKE_PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);

/** A booking as ride-service would return it, ended `endedHoursAgo` hours ago. */
function bookingEnded(endedHoursAgo, overrides = {}) {
  const endedAt = endedHoursAgo === null ? null : dayjs().subtract(endedHoursAgo, 'hour').toDate();
  return {
    id: newId(),
    rideId: newId(),
    riderId,
    driverId,
    status: 'COMPLETED',
    ride: { status: endedAt ? 'COMPLETED' : 'SCHEDULED', departureAt: new Date(), completedAt: endedAt, pickup: 'Hinjewadi', drop: 'Shivajinagar', vehicleNumber: 'MH12AB1234' },
    endedAt,
    ...overrides,
  };
}

let bookings;
beforeAll(memoryDb.start);
afterAll(memoryDb.stop);
beforeEach(() => {
  bookings = {};
  jest.spyOn(clients, 'getBooking').mockImplementation(async (id) => {
    if (!bookings[id]) throw ApiError.notFound('Booking not found');
    return bookings[id];
  });
  jest.spyOn(clients, 'lookupUsers').mockImplementation(async (ids) => Object.fromEntries(ids.map((id) => [id, { id, name: id === driverId ? 'Driver Dev' : 'Rider Ria', status: 'VERIFIED' }])));
  jest.spyOn(clients, 'suspendUser').mockImplementation(async (id) => ({ id, name: 'Driver Dev', status: 'SUSPENDED' }));
  jest.spyOn(aiClient, 'isAiConfigured').mockReturnValue(false);
});
afterEach(async () => {
  await memoryDb.clear();
  jest.restoreAllMocks();
});

function addBooking(b) {
  bookings[b.id] = b;
  return b;
}

const report = (bookingId, { token = riderToken, type = 'SAFETY', description = 'Driver was overspeeding and using the phone', photos = [] } = {}) => {
  const req = request(app).post('/api/incidents').set(auth(token)).field('bookingId', bookingId).field('type', type).field('description', description);
  photos.forEach((p, i) => req.attach('photos', p, { filename: `p${i}.png`, contentType: 'image/png' }));
  return req;
};

describe('ticket id YYYY-XXXX', () => {
  test('format, increments, and restarts every year', async () => {
    const in2026 = new Date('2026-06-01T10:00:00+05:30');
    expect(await nextTicketId(in2026)).toBe('2026-0001');
    expect(await nextTicketId(in2026)).toBe('2026-0002');
    expect(await nextTicketId(new Date('2027-01-01T00:30:00+05:30'))).toBe('2027-0001'); // new year, new counter
    expect(await nextTicketId(in2026)).toBe('2026-0003');
  });

  test('uses the Indian date: 31 Dec 20:00 UTC is already 1 Jan in India', async () => {
    expect(await nextTicketId(new Date('2026-12-31T20:00:00Z'))).toBe('2027-0001');
  });

  test('50 tickets at the same moment all get different numbers', async () => {
    const ids = await Promise.all(Array.from({ length: 50 }, () => nextTicketId(new Date('2026-06-01T10:00:00+05:30'))));
    expect(new Set(ids).size).toBe(50);
    expect(ids.sort().at(-1)).toBe('2026-0050');
  });
});

describe('2-day reporting window', () => {
  test.each([
    [1, true],
    [47, true],
    [49, false],
  ])('ride ended %d hours ago -> canReport %s', (hours, expected) => {
    expect(reportingWindow(bookingEnded(hours)).canReport).toBe(expected);
  });

  test('ride in progress can be reported; ride not started cannot', () => {
    expect(reportingWindow(bookingEnded(null, { ride: { status: 'STARTED' } })).canReport).toBe(true);
    expect(reportingWindow(bookingEnded(null)).code).toBe('RIDE_NOT_STARTED');
  });

  test('API refuses a report after 2 days with REPORTING_WINDOW_CLOSED', async () => {
    const b = addBooking(bookingEnded(60));
    const res = await report(b.id);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('REPORTING_WINDOW_CLOSED');
  });
});

describe('reporting', () => {
  test('rider reports: ticket id, SLA 24h for SAFETY, default priority, photos, timeline', async () => {
    const b = addBooking(bookingEnded(2));
    const res = await report(b.id, { photos: [FAKE_PNG, FAKE_PNG] });
    expect(res.status).toBe(201);
    const { incident } = res.body.data;
    expect(incident.ticketId).toMatch(/^\d{4}-0001$/);
    expect(incident).toMatchObject({ status: 'OPEN', priority: 'CRITICAL', reporterRole: 'RIDER' });
    expect(incident.sla.slaHours).toBe(24);
    expect(incident.sla.remainingMinutes).toBeGreaterThan(24 * 60 - 2);
    expect(incident.photoUrls).toHaveLength(2);
    expect(incident.timeline[0]).toMatchObject({ action: 'CREATED', toStatus: 'OPEN' });

    const saved = await Incident.findById(incident.id);
    expect(saved.reportedUserId).toBe(driverId); // the other side of the booking
  });

  test('SLA per type: LOST_ITEM 120h, PAYMENT 72h', async () => {
    const b = addBooking(bookingEnded(2));
    expect((await report(b.id, { type: 'LOST_ITEM', description: 'I left my black umbrella in the car' })).body.data.incident.sla.slaHours).toBe(120);
    expect((await report(b.id, { type: 'PAYMENT', description: 'Driver asked for extra cash' })).body.data.incident.sla.slaHours).toBe(72);
  });

  test('driver can report the rider; a stranger cannot report someone else\'s booking', async () => {
    const b = addBooking(bookingEnded(2));
    const byDriver = await report(b.id, { token: driverToken, type: 'HARASSMENT', description: 'Rider was abusive during the ride' });
    expect(byDriver.body.data.incident.reporterRole).toBe('DRIVER');
    expect((await report(b.id, { token: strangerToken })).status).toBe(403);
  });

  test('duplicate open ticket of the same type -> 409; description too short -> 400', async () => {
    const b = addBooking(bookingEnded(2));
    await report(b.id);
    expect((await report(b.id)).body.code).toBe('DUPLICATE_INCIDENT');
    expect((await report(b.id, { type: 'OTHER', description: 'short' })).status).toBe(400);
  });

  test('photos: only reporter and admin can see them', async () => {
    const b = addBooking(bookingEnded(2));
    const { incident } = (await report(b.id, { photos: [FAKE_PNG] })).body.data;
    expect((await request(app).get(incident.photoUrls[0]).set(auth(riderToken))).status).toBe(200);
    expect((await request(app).get(incident.photoUrls[0]).set(auth(adminToken))).status).toBe(200);
    expect((await request(app).get(incident.photoUrls[0]).set(auth(strangerToken))).status).toBe(403);
  });
});

describe('AI triage', () => {
  const waitForAi = async (id) => {
    for (let i = 0; i < 100; i++) {
      const doc = await Incident.findById(id);
      if (doc.aiSuggestion.status !== 'PENDING') return doc;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error('AI triage did not finish');
  };

  test('AI suggestion sets priority + summary', async () => {
    aiClient.isAiConfigured.mockReturnValue(true);
    jest.spyOn(aiClient, 'extractJson').mockResolvedValue({ priority: 'HIGH', summary: 'Rider reports reckless driving and phone use.' });
    const b = addBooking(bookingEnded(2));
    const { incident } = (await report(b.id, { type: 'OTHER' })).body.data;
    expect(incident.priority).toBe('LOW'); // default for OTHER until the AI answers

    const doc = await waitForAi(incident.id);
    expect(doc).toMatchObject({ priority: 'HIGH', summary: 'Rider reports reckless driving and phone use.' });
    expect(doc.aiSuggestion.status).toBe('DONE');
  });

  test('no AI key -> default priority stays, summary = start of description', async () => {
    const b = addBooking(bookingEnded(2));
    const { incident } = (await report(b.id, { type: 'LOST_ITEM', description: 'Left my laptop bag on the back seat' })).body.data;
    const doc = await waitForAi(incident.id);
    expect(doc.aiSuggestion.status).toBe('UNAVAILABLE');
    expect(doc.priority).toBe('LOW');
    expect(doc.summary).toBe('Left my laptop bag on the back seat');
  });
});

describe('admin', () => {
  async function ticket(type = 'SAFETY', description = 'Driver was overspeeding and using the phone') {
    const b = addBooking(bookingEnded(2));
    return (await report(b.id, { type, description })).body.data.incident;
  }
  const setStatus = (id, body) => request(app).patch(`/api/incidents/${id}/status`).set(auth(adminToken)).send(body);

  test('queue: priority first, then SLA breach, then nearest deadline', async () => {
    const low = await ticket('LOST_ITEM', 'Lost my water bottle in the car');
    const critical = await ticket('ACCIDENT', 'Minor accident at the signal, bumper damaged');
    const medium = await ticket('PAYMENT', 'Charged twice for the same booking');
    const res = await request(app).get('/api/incidents/admin/queue').set(auth(adminToken));
    expect(res.body.data.items.map((i) => i.id)).toEqual([critical.id, medium.id, low.id]);
    expect(res.body.data.items[0].reporter.name).toBe('Rider Ria');
    expect(res.body.data.items[0].reportedUser.name).toBe('Driver Dev');
  });

  test('status flow with timeline; invalid jump refused; RESOLVED needs a comment', async () => {
    const t = await ticket();
    expect((await setStatus(t.id, { status: 'CLOSED' })).body.code).toBe('INVALID_TRANSITION');
    expect((await setStatus(t.id, { status: 'IN_PROGRESS', comment: 'Calling the driver' })).status).toBe(200);
    expect((await setStatus(t.id, { status: 'RESOLVED' })).status).toBe(400);
    const resolved = await setStatus(t.id, { status: 'RESOLVED', comment: 'Driver warned' });
    expect(resolved.body.data.incident.status).toBe('RESOLVED');
    const closed = await setStatus(t.id, { status: 'CLOSED' });
    const actions = closed.body.data.incident.timeline.map((e) => e.toStatus).filter(Boolean);
    expect(actions).toEqual(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']);
  });

  test('admin changes priority and summary; reporter cannot', async () => {
    const t = await ticket('OTHER', 'Something strange happened on the ride');
    const res = await request(app).patch(`/api/incidents/${t.id}/triage`).set(auth(adminToken)).send({ priority: 'HIGH', summary: 'Needs a call back' });
    expect(res.body.data.incident).toMatchObject({ priority: 'HIGH', summary: 'Needs a call back' });
    expect((await request(app).patch(`/api/incidents/${t.id}/triage`).set(auth(riderToken)).send({ priority: 'LOW' })).status).toBe(403);
  });

  test('SLA job marks overdue open tickets as breached (once), with a timeline entry', async () => {
    const t = await ticket();
    const later = dayjs().add(25, 'hour').toDate();
    expect(await markSlaBreaches(later)).toEqual({ breached: 1 });
    expect(await markSlaBreaches(later)).toEqual({ breached: 0 });
    const doc = await Incident.findById(t.id);
    expect(doc.slaBreached).toBe(true);
    expect(doc.timeline.at(-1).action).toBe('SLA_BREACHED');

    const stats = await request(app).get('/api/incidents/admin/stats').set(auth(adminToken));
    expect(stats.body.data).toMatchObject({ open: 1, slaBreachedOpen: 1, byType: { SAFETY: 1 } });
  });

  test('suspend the reported user via user-service', async () => {
    const t = await ticket('HARASSMENT', 'Driver made inappropriate comments');
    const res = await request(app).post(`/api/incidents/${t.id}/suspend-user`).set(auth(adminToken)).send({ reason: 'Harassment confirmed' });
    expect(res.status).toBe(200);
    expect(clients.suspendUser).toHaveBeenCalledWith(driverId, 'Harassment confirmed', expect.stringContaining(t.ticketId));
    expect(res.body.data.incident.timeline.at(-1).action).toBe('USER_SUSPENDED');
  });

  test('reporter and admin can comment; my incidents list', async () => {
    const t = await ticket();
    await request(app).post(`/api/incidents/${t.id}/comments`).set(auth(riderToken)).send({ comment: 'Any update?' });
    await request(app).post(`/api/incidents/${t.id}/comments`).set(auth(adminToken)).send({ comment: 'We are on it' });
    const res = await request(app).get(`/api/incidents/${t.id}`).set(auth(riderToken));
    expect(res.body.data.incident.timeline.filter((e) => e.action === 'COMMENT').map((e) => e.byRole)).toEqual(['RIDER', 'ADMIN']);
    expect((await request(app).get('/api/incidents/me').set(auth(riderToken))).body.data.total).toBe(1);
  });
});
