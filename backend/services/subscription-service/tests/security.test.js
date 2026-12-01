/**
 * Security: one rider cannot see or use another rider's payments, invoices
 * or orders; non-admins cannot call admin routes; internal routes need the
 * service token; request bodies are validated (no NoSQL operators).
 */
const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const memoryDb = require('@rs/shared/testing/memoryDb');
const app = require('../app');
const clients = require('../src/clients');
const { Plan } = require('../src/models');
const planService = require('../src/services/planService');
const paymentGateway = require('../src/services/paymentGateway');

const newId = () => new mongoose.Types.ObjectId().toString();
const tokenFor = (id, roles) => jwt.sign({ sub: id, roles }, process.env.JWT_ACCESS_SECRET, { expiresIn: '10m' });
const auth = (t) => ({ Authorization: `Bearer ${t}` });

const riderA = newId();
const tokenA = tokenFor(riderA, ['RIDER']);
const tokenB = tokenFor(newId(), ['RIDER']);
const driverToken = tokenFor(newId(), ['DRIVER']);
let plans;

beforeAll(memoryDb.start);
afterAll(memoryDb.stop);
beforeEach(async () => {
  jest.spyOn(clients, 'getUser').mockResolvedValue({ id: riderA, name: 'Asha Patel', email: 'asha@example.com', phone: '+919876543210' });
  await planService.ensureDefaultPlans();
  plans = Object.fromEntries((await Plan.find()).map((p) => [p.code, p]));
});
afterEach(async () => {
  await memoryDb.clear();
  jest.restoreAllMocks();
});

async function createOrder(token, code = 'BASIC') {
  const res = await request(app).post('/api/subscriptions/orders').set(auth(token)).send({ planId: plans[code].id });
  return res.body.data.checkout.orderId;
}
const signed = (orderId, paymentId = `pay_${Date.now()}`) => ({ razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: paymentGateway.computeSignature(orderId, paymentId) });

test('rider B cannot pay for, fail, or download the invoice of rider A\'s order', async () => {
  const orderId = await createOrder(tokenA);
  expect((await request(app).post('/api/subscriptions/verify').set(auth(tokenB)).send(signed(orderId))).status).toBe(404);
  expect((await request(app).post(`/api/subscriptions/orders/${orderId}/fail`).set(auth(tokenB)).send({ reason: 'x' })).status).toBe(404);

  const paid = await request(app).post('/api/subscriptions/verify').set(auth(tokenA)).send(signed(orderId));
  expect(paid.status).toBe(200);
  const paymentId = paid.body.data.payment.id;
  expect((await request(app).get(`/api/billing/payments/${paymentId}/invoice`).set(auth(tokenB))).status).toBe(404);
  expect((await request(app).get(`/api/billing/payments/${paymentId}/invoice`).set(auth(tokenA))).headers['content-type']).toMatch(/pdf/);

  const listB = await request(app).get('/api/billing/payments').set(auth(tokenB));
  expect(listB.body.data.items).toHaveLength(0);
});

test('a forged payment signature is rejected', async () => {
  const orderId = await createOrder(tokenA);
  const res = await request(app).post('/api/subscriptions/verify').set(auth(tokenA)).send({ ...signed(orderId), razorpay_signature: 'a'.repeat(64) });
  expect(res.status).toBe(400);
  expect(res.body.code).toBe('INVALID_SIGNATURE');
});

test('non-admins cannot call admin routes or edit plans', async () => {
  for (const token of [tokenA, driverToken]) {
    expect((await request(app).patch(`/api/plans/${plans.BASIC.id}`).set(auth(token)).send({ price: 1 })).status).toBe(403);
    expect((await request(app).get('/api/subscriptions/admin/payments').set(auth(token))).status).toBe(403);
    expect((await request(app).post('/api/subscriptions/admin/jobs/run').set(auth(token))).status).toBe(403);
  }
  expect((await Plan.findById(plans.BASIC.id)).price).toBe(499);
});

test('earnings are for drivers only; riders get 403', async () => {
  expect((await request(app).get('/api/earnings/me').set(auth(tokenA))).status).toBe(403);
  expect((await request(app).get('/api/earnings/me').set(auth(driverToken))).status).toBe(200);
});

test('internal quota routes need the service token (a user token is not enough)', async () => {
  const body = { riderId: riderA, bookingId: newId(), distanceKm: 5, rides: 1 };
  for (const headers of [{}, { 'x-service-token': 'wrong' }, auth(tokenA)]) {
    expect([401, 403]).toContain((await request(app).post('/internal/quota/consume').set(headers).send(body)).status);
  }
});

test('NoSQL operators in bodies and ids are rejected with 400', async () => {
  expect((await request(app).post('/api/subscriptions/orders').set(auth(tokenA)).send({ planId: { $ne: null } })).status).toBe(400);
  expect((await request(app).get('/api/billing/payments/%7B%22%24ne%22%3Anull%7D/invoice').set(auth(tokenA))).status).toBe(400);
  expect((await request(app).post('/api/subscriptions/verify').set(auth(tokenA)).send({ razorpay_order_id: { $gt: '' }, razorpay_payment_id: 'x', razorpay_signature: 'y' })).status).toBe(400);
});
