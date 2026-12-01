const request = require('supertest');
const memoryDb = require('@rs/shared/testing/memoryDb');
const { aiClient, storage } = require('@rs/shared');
const { app, PASSWORD, registerPhoneVerified, loginAsAdmin, FAKE_PNG, waitFor } = require('./helpers');
const { User } = require('../src/models/User');

beforeAll(memoryDb.start);
afterAll(memoryDb.stop);
afterEach(async () => {
  await memoryDb.clear();
  jest.restoreAllMocks();
});

const auth = (token) => ({ Authorization: `Bearer ${token}` });

/** A user whose ID is uploaded and the (disabled) AI check has finished. */
async function userWithSubmittedId() {
  jest.spyOn(aiClient, 'isAiConfigured').mockReturnValue(false); // -> NEEDS_MANUAL_REVIEW
  const ctx = await registerPhoneVerified();
  await ctx.agent
    .post('/api/users/me/id-document')
    .set(auth(ctx.accessToken))
    .field('docType', 'PAN')
    .field('idNumber', 'abcde1234f')
    .attach('file', FAKE_PNG, { filename: 'pan.png', contentType: 'image/png' });
  await waitFor(async () => (await User.findOne({ email: ctx.data.email })).idVerification.ai.status !== 'PROCESSING');
  return ctx;
}

describe('admin user management', () => {
  test('non-admin cannot use admin APIs', async () => {
    const { accessToken } = await registerPhoneVerified();
    const res = await request(app).get('/api/users').set(auth(accessToken));
    expect(res.status).toBe(403);
  });

  test('verification queue lists submitted users with the AI result', async () => {
    const admin = await loginAsAdmin();
    const { user } = await userWithSubmittedId();

    const res = await request(app).get('/api/users?status=ID_SUBMITTED').set(auth(admin));
    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(1);
    expect(res.body.data.items[0]).toMatchObject({ id: user.id, idVerification: { docType: 'PAN', idLast4: '234F' } });
    expect(res.body.data.items[0].idVerification.ai.status).toBe('NEEDS_MANUAL_REVIEW');
  });

  test('admin can view the ID image, then approve -> VERIFIED and the image is deleted', async () => {
    const admin = await loginAsAdmin();
    const { user, agent } = await userWithSubmittedId();
    const { fileKey } = (await User.findById(user.id)).idVerification;

    const file = await request(app).get(`/api/users/${user.id}/id-document/file`).set(auth(admin));
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('image/png');
    expect(file.headers['cache-control']).toBe('no-store');

    const res = await request(app).patch(`/api/users/${user.id}/id-verification`).set(auth(admin)).send({ decision: 'APPROVE' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.status).toBe('VERIFIED');
    expect(await storage.fileExists(fileKey)).toBe(false);

    // The user's next refresh gives a token with status VERIFIED
    const refreshed = await agent.post('/api/auth/refresh');
    expect(refreshed.body.data.user.status).toBe('VERIFIED');
  });

  test('reject needs a reason; rejected user sees it and can upload again', async () => {
    const admin = await loginAsAdmin();
    const { user, agent, accessToken } = await userWithSubmittedId();

    const noReason = await request(app).patch(`/api/users/${user.id}/id-verification`).set(auth(admin)).send({ decision: 'REJECT' });
    expect(noReason.status).toBe(400);

    await request(app).patch(`/api/users/${user.id}/id-verification`).set(auth(admin)).send({ decision: 'REJECT', reason: 'Photo is blurry' });
    const progress = await agent.get('/api/users/me/verification').set(auth(accessToken));
    expect(progress.body.data).toMatchObject({ status: 'REJECTED', currentStep: 'ID_UPLOAD' });
    expect(progress.body.data.idVerification.rejectionReason).toBe('Photo is blurry');

    const again = await agent
      .post('/api/users/me/id-document')
      .set(auth(accessToken))
      .field('docType', 'PAN')
      .field('idNumber', 'ABCDE1234F')
      .attach('file', FAKE_PNG, { filename: 'pan.png', contentType: 'image/png' });
    expect(again.status).toBe(202);
  });

  test('suspend blocks login; unsuspend restores the previous status', async () => {
    const admin = await loginAsAdmin();
    const { user, data, agent } = await registerPhoneVerified();

    const s = await request(app).patch(`/api/users/${user.id}/suspend`).set(auth(admin)).send({ reason: 'Fake profile' });
    expect(s.body.data.user.status).toBe('SUSPENDED');

    const login = await request(app).post('/api/auth/login').send({ email: data.email, password: PASSWORD });
    expect(login.status).toBe(403);
    expect(login.body.message).toMatch(/Fake profile/);
    expect((await agent.post('/api/auth/refresh')).status).toBe(401); // sessions were revoked

    const u = await request(app).patch(`/api/users/${user.id}/unsuspend`).set(auth(admin));
    expect(u.body.data.user.status).toBe('PHONE_VERIFIED');
  });

  test('admins cannot be suspended', async () => {
    const admin = await loginAsAdmin();
    const adminUser = await User.findOne({ email: 'admin@test.com' });
    const res = await request(app).patch(`/api/users/${adminUser.id}/suspend`).set(auth(admin)).send({ reason: 'test' });
    expect(res.status).toBe(403);
  });
});

describe('internal API', () => {
  const service = { 'x-service-token': process.env.INTERNAL_SERVICE_TOKEN, 'x-service-name': 'ride-service' };

  test('needs the service token', async () => {
    const { user } = await registerPhoneVerified();
    expect((await request(app).get(`/internal/users/${user.id}`)).status).toBe(401);
    const res = await request(app).get(`/internal/users/${user.id}`).set(service);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: user.id, isVerified: false, status: 'PHONE_VERIFIED' });
  });

  test('lookup returns summaries for many ids', async () => {
    const a = await registerPhoneVerified();
    const b = await registerPhoneVerified();
    const res = await request(app).post('/internal/users/lookup').set(service).send({ ids: [a.user.id, b.user.id] });
    expect(res.body.data).toHaveLength(2);
  });

  test('suspend from incident-service', async () => {
    const { user } = await registerPhoneVerified();
    const res = await request(app)
      .post(`/internal/users/${user.id}/suspend`)
      .set({ ...service, 'x-service-name': 'incident-service' })
      .send({ reason: 'Harassment report', by: 'ticket 2026-0001' });
    expect(res.body.data.status).toBe('SUSPENDED');
    const saved = await User.findById(user.id);
    expect(saved.suspension.suspendedBy).toBe('incident-service: ticket 2026-0001');
  });
});
