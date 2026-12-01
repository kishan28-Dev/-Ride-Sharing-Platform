const express = require('express');
const request = require('supertest');
const { createAuthRateLimiter, isStrictAuthPath } = require('../src/middlewares/authRateLimit');

/** A tiny app with the real limiter (limit 2) in front of an "ok" handler. */
function buildApp() {
  const app = express();
  app.use(createAuthRateLimiter({ max: 2, enabledInTest: true }));
  app.all('/{*any}', (req, res) => res.json({ ok: true }));
  return app;
}

describe('auth rate limit', () => {
  test('isStrictAuthPath: login/register/forgot/OTP are limited, refresh is not', () => {
    expect(isStrictAuthPath('/api/auth/login')).toBe(true);
    expect(isStrictAuthPath('/api/auth/register')).toBe(true);
    expect(isStrictAuthPath('/api/auth/forgot-password')).toBe(true);
    expect(isStrictAuthPath('/api/users/me/phone/send-otp')).toBe(true);
    expect(isStrictAuthPath('/api/users/me/phone/verify-otp')).toBe(true);
    expect(isStrictAuthPath('/api/auth/refresh')).toBe(false);
    expect(isStrictAuthPath('/api/auth/refresh/')).toBe(false);
    expect(isStrictAuthPath('/api/rides/search')).toBe(false);
  });

  test('login is blocked with 429 after the limit', async () => {
    const app = buildApp();
    await request(app).post('/api/auth/login').expect(200);
    await request(app).post('/api/auth/login').expect(200);
    const res = await request(app).post('/api/auth/login');
    expect(res.status).toBe(429);
    expect(res.body.success).toBe(false);
  });

  test('refresh is never counted, even after many calls', async () => {
    const app = buildApp();
    for (let i = 0; i < 6; i += 1) {
      await request(app).post('/api/auth/refresh').expect(200);
    }
    // ...and refresh calls did not use up the login budget
    await request(app).post('/api/auth/login').expect(200);
  });

  test('OTP routes share the strict limit', async () => {
    const app = buildApp();
    await request(app).post('/api/users/me/phone/send-otp').expect(200);
    await request(app).post('/api/users/me/phone/verify-otp').expect(200);
    await request(app).post('/api/users/me/phone/verify-otp').expect(429);
  });
});
