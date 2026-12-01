/**
 * Business rule: a rider has at most ONE active subscription.
 * Enforced twice: the API refuses a second purchase of the same plan, and the
 * database has a unique partial index on { riderId } where status = ACTIVE.
 */
const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const memoryDb = require('@rs/shared/testing/memoryDb');
const app = require('../app');
const clients = require('../src/clients');
const { Plan, Subscription } = require('../src/models');
const planService = require('../src/services/planService');
const paymentGateway = require('../src/services/paymentGateway');

const riderId = new mongoose.Types.ObjectId().toString();
const token = jwt.sign({ sub: riderId, roles: ['RIDER'] }, process.env.JWT_ACCESS_SECRET, { expiresIn: '10m' });
const auth = { Authorization: `Bearer ${token}` };
let plans;

beforeAll(async () => {
  await memoryDb.start();
  await Subscription.init(); // build the unique index
});
afterAll(memoryDb.stop);
beforeEach(async () => {
  jest.spyOn(clients, 'getUser').mockResolvedValue({ id: riderId, name: 'Asha', email: 'asha@example.com', phone: '+919876543210' });
  await planService.ensureDefaultPlans();
  plans = Object.fromEntries((await Plan.find()).map((p) => [p.code, p]));
});
afterEach(async () => {
  await memoryDb.clear();
  jest.restoreAllMocks();
});

async function buy(code) {
  const order = await request(app).post('/api/subscriptions/orders').set(auth).send({ planId: plans[code].id });
  if (order.status !== 201) return order;
  const orderId = order.body.data.checkout.orderId;
  const paymentId = `pay_${Math.random().toString(36).slice(2)}`;
  return request(app)
    .post('/api/subscriptions/verify')
    .set(auth)
    .send({ razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: paymentGateway.computeSignature(orderId, paymentId) });
}

test('buying the same plan again while it is active -> 409 SAME_PLAN', async () => {
  expect((await buy('STANDARD')).status).toBe(200);
  const again = await buy('STANDARD');
  expect(again.status).toBe(409);
  expect(again.body.code).toBe('SAME_PLAN');
  expect(await Subscription.countDocuments({ riderId, status: 'ACTIVE' })).toBe(1);
});

test('an upgrade replaces the active plan - still exactly one ACTIVE', async () => {
  await buy('BASIC');
  expect((await buy('PREMIUM')).status).toBe(200);
  const active = await Subscription.find({ riderId, status: 'ACTIVE' });
  expect(active).toHaveLength(1);
  expect(active[0].plan.code).toBe('PREMIUM');
});

test('the database itself refuses a second ACTIVE subscription for the same rider', async () => {
  await buy('BASIC');
  const existing = await Subscription.findOne({ riderId, status: 'ACTIVE' }).lean();
  const { _id, ...copy } = existing;
  await expect(Subscription.create({ ...copy, _id: new mongoose.Types.ObjectId() })).rejects.toThrow(/E11000|duplicate key/);
});
