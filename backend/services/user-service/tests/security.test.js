/**
 * Security cases not covered elsewhere: NoSQL injection on login, mass
 * assignment on PATCH /me, giving yourself ADMIN, reading other users or their
 * ID image, and suspension ending every session (refresh no longer works).
 */
const request = require('supertest');
const memoryDb = require('@rs/shared/testing/memoryDb');
const { aiClient, ocr } = require('@rs/shared');
const { User } = require('../src/models/User');
const { app, PASSWORD, register, registerPhoneVerified, loginAsAdmin, FAKE_PNG, waitFor } = require('./helpers');

const bearer = (t) => ({ Authorization: `Bearer ${t}` });

beforeAll(memoryDb.start);
afterAll(memoryDb.stop);
beforeEach(() => {
  jest.spyOn(aiClient, 'isAiConfigured').mockReturnValue(false);
  jest.spyOn(ocr, 'recognizeDocument').mockResolvedValue({ text: '', confidence: 0 });
});
afterEach(async () => {
  await memoryDb.clear();
  jest.restoreAllMocks();
});

test('login with NoSQL operators instead of strings -> 400, no login', async () => {
  const { data } = await register();
  for (const body of [{ email: { $gt: '' }, password: { $gt: '' } }, { email: data.email, password: { $ne: 'x' } }, { email: { $regex: '.*' }, password: PASSWORD }]) {
    const res = await request(app).post('/api/auth/login').send(body);
    expect(res.status).toBe(400);
    expect(res.body.data).toBeUndefined();
  }
});

test('PATCH /me ignores status, roles and verification flags (no mass assignment)', async () => {
  const { accessToken, user } = await register();
  await request(app).patch('/api/users/me').set(bearer(accessToken)).send({ name: 'New Name', status: 'VERIFIED', roles: ['ADMIN'], emailVerified: true });
  const saved = await User.findById(user.id);
  expect(saved.status).toBe('PENDING');
  expect(saved.roles).toEqual(['RIDER']);
  expect(saved.emailVerified).toBe(false);
});

test('a user cannot give themselves the ADMIN role', async () => {
  const { accessToken, user } = await register();
  const res = await request(app).post('/api/users/me/roles').set(bearer(accessToken)).send({ role: 'ADMIN' });
  expect(res.status).toBe(400);
  expect((await User.findById(user.id)).roles).not.toContain('ADMIN');
});

test('a user cannot read another user or their ID image; the admin can', async () => {
  const owner = await registerPhoneVerified();
  await request(app).post('/api/users/me/id-document').set(bearer(owner.accessToken)).field('docType', 'AADHAAR').field('idNumber', '234567890123').attach('file', FAKE_PNG, { filename: 'id.png', contentType: 'image/png' });
  await waitFor(async () => (await User.findById(owner.user.id)).idVerification?.ai?.status !== 'PROCESSING');

  const other = await register();
  expect((await request(app).get(`/api/users/${owner.user.id}`).set(bearer(other.accessToken))).status).toBe(403);
  expect((await request(app).get(`/api/users/${owner.user.id}/id-document/file`).set(bearer(other.accessToken))).status).toBe(403);
  expect((await request(app).get(`/api/users/${owner.user.id}/id-document/file`).set(bearer(owner.accessToken))).status).toBe(403); // not even the owner
  const admin = await loginAsAdmin();
  expect((await request(app).get(`/api/users/${owner.user.id}/id-document/file`).set(bearer(admin))).status).toBe(200);

  // The full ID number is nowhere in the stored user
  expect(JSON.stringify(await User.findById(owner.user.id).lean())).not.toContain('234567890123');
});

test('suspension ends all sessions: refresh fails and login is refused', async () => {
  const victim = await register();
  const admin = await loginAsAdmin();
  expect((await request(app).patch(`/api/users/${victim.user.id}/suspend`).set(bearer(admin)).send({ reason: 'Abuse reported' })).status).toBe(200);
  expect((await victim.agent.post('/api/auth/refresh')).status).toBe(401);
  expect((await request(app).post('/api/auth/login').send({ email: victim.data.email, password: PASSWORD })).status).toBe(403);
});

test('login does not reveal whether the email exists', async () => {
  const { data } = await register();
  const wrongPassword = await request(app).post('/api/auth/login').send({ email: data.email, password: 'Wrong12345' });
  const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'Wrong12345' });
  expect(wrongPassword.status).toBe(401);
  expect(unknown.status).toBe(401);
  expect(wrongPassword.body.message).toBe(unknown.body.message);
});
