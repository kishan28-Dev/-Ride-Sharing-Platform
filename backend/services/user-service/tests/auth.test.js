const request = require('supertest');
const memoryDb = require('@rs/shared/testing/memoryDb');
const { app, PASSWORD, newUserData, tokenFromLastEmail, register } = require('./helpers');
const { User } = require('../src/models/User');

beforeAll(memoryDb.start);
afterAll(memoryDb.stop);
afterEach(memoryDb.clear);

const getCookie = (res) => (res.headers['set-cookie'] || []).find((c) => c.startsWith('refreshToken='));

describe('register', () => {
  test('creates a PENDING user, hashes the password, sets an httpOnly refresh cookie', async () => {
    const data = newUserData({ roles: ['RIDER', 'DRIVER'], phone: '+91 98765-43210' });
    const res = await request(app).post('/api/auth/register').send(data);

    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ email: data.email, status: 'PENDING', roles: ['RIDER', 'DRIVER'], phone: '+919876543210' });
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.user.passwordHash).toBeUndefined();

    const cookie = getCookie(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Path=\/api\/auth/);

    const saved = await User.findOne({ email: data.email });
    expect(saved.passwordHash).not.toBe(PASSWORD);
    expect(saved.emailVerification.tokenHash).toHaveLength(64); // only the hash is stored
  });

  test('rejects ADMIN role, weak password and bad phone with field errors', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send(newUserData({ roles: ['ADMIN'], password: 'short', phone: '12345' }));
    expect(res.status).toBe(400);
    const fields = res.body.errors.map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(['roles.0', 'password', 'phone']));
  });

  test('duplicate email -> 409', async () => {
    const { data } = await register();
    const res = await request(app).post('/api/auth/register').send(newUserData({ email: data.email }));
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/email already exists/);
  });
});

describe('login / refresh / logout', () => {
  test('login with wrong password -> 401 generic message', async () => {
    const { data } = await register();
    const res = await request(app).post('/api/auth/login').send({ email: data.email, password: 'Wrong12345' });
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid email or password');
  });

  test('refresh rotates the token; re-using the old token logs out everything', async () => {
    const { data } = await register();
    const login = await request(app).post('/api/auth/login').send({ email: data.email, password: PASSWORD });
    const oldCookie = getCookie(login).split(';')[0];

    const first = await request(app).post('/api/auth/refresh').set('Cookie', oldCookie);
    expect(first.status).toBe(200);
    const newCookie = getCookie(first).split(';')[0];
    expect(newCookie).not.toBe(oldCookie);

    // Old token used again -> treated as stolen
    const reuse = await request(app).post('/api/auth/refresh').set('Cookie', oldCookie);
    expect(reuse.status).toBe(401);

    // ...and the new one is now revoked too
    const afterReuse = await request(app).post('/api/auth/refresh').set('Cookie', newCookie);
    expect(afterReuse.status).toBe(401);
  });

  test('refresh without a cookie -> 401', async () => {
    const res = await request(app).post('/api/auth/refresh');
    expect(res.status).toBe(401);
  });

  test('logout revokes the session', async () => {
    const { agent } = await register();
    expect((await agent.post('/api/auth/logout')).status).toBe(200);
    expect((await agent.post('/api/auth/refresh')).status).toBe(401);
  });
});

describe('email verification', () => {
  test('valid token -> EMAIL_VERIFIED, token works only once', async () => {
    const { data } = await register();
    const token = tokenFromLastEmail(data.email);

    const res = await request(app).post('/api/auth/verify-email').send({ token });
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ status: 'EMAIL_VERIFIED', emailVerified: true });

    const again = await request(app).post('/api/auth/verify-email').send({ token });
    expect(again.status).toBe(400);
  });

  test('expired token (older than 24 h) is rejected', async () => {
    const { data } = await register();
    const token = tokenFromLastEmail(data.email);
    await User.updateOne({ email: data.email }, { 'emailVerification.expiresAt': new Date(Date.now() - 1000) });

    const res = await request(app).post('/api/auth/verify-email').send({ token });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/invalid or has expired/);
  });
});

describe('forgot / reset password', () => {
  test('unknown email still returns 200 (no account enumeration)', async () => {
    const res = await request(app).post('/api/auth/forgot-password').send({ email: 'nobody@example.com' });
    expect(res.status).toBe(200);
  });

  test('reset changes the password and ends all sessions', async () => {
    const { data, agent } = await register();
    await request(app).post('/api/auth/forgot-password').send({ email: data.email });
    const token = tokenFromLastEmail(data.email);

    const res = await request(app).post('/api/auth/reset-password').send({ token, password: 'NewPassword9' });
    expect(res.status).toBe(200);

    expect((await agent.post('/api/auth/refresh')).status).toBe(401); // old session gone
    const oldLogin = await request(app).post('/api/auth/login').send({ email: data.email, password: PASSWORD });
    expect(oldLogin.status).toBe(401);
    const newLogin = await request(app).post('/api/auth/login').send({ email: data.email, password: 'NewPassword9' });
    expect(newLogin.status).toBe(200);
  });
});
