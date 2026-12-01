/**
 * Helpers shared by the user-service tests.
 */
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { emailService } = require('@rs/shared');
const app = require('../app');
const { User } = require('../src/models/User');
const { testHooks } = require('../src/services/otpService');

const PASSWORD = 'Password123';

let counter = 0;
function newUserData(overrides = {}) {
  counter += 1;
  return {
    name: 'Rahul Sharma',
    email: `rahul${counter}@example.com`,
    phone: `98765${String(10000 + counter).slice(-5)}`,
    password: PASSWORD,
    roles: ['RIDER'],
    ...overrides,
  };
}

/** Find the token in the last email sent to this address. */
function tokenFromLastEmail(email) {
  const mail = [...emailService.outbox].reverse().find((m) => m.to === email);
  return mail?.text.match(/Token \(for Postman testing\): (\w+)/)?.[1];
}

/** Register through the API. Returns { agent, accessToken, user, data } (agent keeps the cookie). */
async function register(overrides = {}) {
  const data = newUserData(overrides);
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send(data);
  if (res.status !== 201) throw new Error(`register failed: ${JSON.stringify(res.body)}`);
  return { agent, accessToken: res.body.data.accessToken, user: res.body.data.user, data };
}

/** Register + verify email + verify phone -> status PHONE_VERIFIED. */
async function registerPhoneVerified(overrides = {}) {
  const ctx = await register(overrides);
  await ctx.agent.post('/api/auth/verify-email').send({ token: tokenFromLastEmail(ctx.data.email) });
  await ctx.agent.post('/api/users/me/phone/send-otp').set('Authorization', `Bearer ${ctx.accessToken}`);
  const res = await ctx.agent
    .post('/api/users/me/phone/verify-otp')
    .set('Authorization', `Bearer ${ctx.accessToken}`)
    .send({ otp: testHooks.lastMockOtp });
  ctx.accessToken = res.body.data.accessToken;
  return ctx;
}

/** Create an admin straight in the DB and log in. */
async function loginAsAdmin() {
  await User.create({
    name: 'Admin',
    email: 'admin@test.com',
    phone: '+919000000001',
    passwordHash: await bcrypt.hash(PASSWORD, 4),
    roles: ['ADMIN'],
    status: 'VERIFIED',
    emailVerified: true,
    phoneVerified: true,
  });
  const res = await request(app).post('/api/auth/login').send({ email: 'admin@test.com', password: PASSWORD });
  return res.body.data.accessToken;
}

/** A tiny buffer that starts with the PNG signature (real content is not needed, OCR is mocked). */
const FAKE_PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);

/** Wait until fn() returns something truthy (used for the background AI check). */
async function waitFor(fn, timeoutMs = 3000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const result = await fn();
    if (result) return result;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('waitFor timed out');
}

module.exports = { app, PASSWORD, newUserData, tokenFromLastEmail, register, registerPhoneVerified, loginAsAdmin, FAKE_PNG, waitFor };
