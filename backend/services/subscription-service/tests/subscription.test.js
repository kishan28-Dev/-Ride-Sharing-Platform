const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const memoryDb = require('@rs/shared/testing/memoryDb');
const { dates } = require('@rs/shared');
const app = require('../app');
const clients = require('../src/clients');
const { Plan, Subscription, Payment } = require('../src/models');
const planService = require('../src/services/planService');
const paymentGateway = require('../src/services/paymentGateway');
const { upgradePrice } = require('../src/services/subscriptionService');
const { runSubscriptionJob } = require('../src/jobs/subscriptionJob');

const { dayjs } = dates;
const newId = () => new mongoose.Types.ObjectId().toString();
const tokenFor = (id, roles) => jwt.sign({ sub: id, roles }, process.env.JWT_ACCESS_SECRET, { expiresIn: '10m' });
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const service = { 'x-service-token': 'test-service-token' };

const riderId = newId();
const riderToken = tokenFor(riderId, ['RIDER']);
const adminToken = tokenFor(newId(), ['ADMIN']);

let plans; // { BASIC, STANDARD, PREMIUM }

beforeAll(memoryDb.start);
afterAll(memoryDb.stop);
beforeEach(async () => {
  jest.spyOn(clients, 'getUser').mockResolvedValue({ id: riderId, name: 'Asha Patel', email: 'asha@example.com', phone: '+919876543210' });
  await planService.ensureDefaultPlans();
  plans = Object.fromEntries((await Plan.find()).map((p) => [p.code, p]));
});
afterEach(async () => {
  await memoryDb.clear();
  jest.restoreAllMocks();
});

/** Create an order and pay it (mock mode signature). */
async function buy(planCode, token = riderToken) {
  const order = await request(app).post('/api/subscriptions/orders').set(auth(token)).send({ planId: plans[planCode].id });
  expect(order.status).toBe(201);
  const orderId = order.body.data.checkout.orderId;
  const paymentId = `pay_${Math.random().toString(36).slice(2)}`;
  const verify = await request(app)
    .post('/api/subscriptions/verify')
    .set(auth(token))
    .send({ razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: paymentGateway.computeSignature(orderId, paymentId) });
  return { order, verify };
}

describe('plans', () => {
  test('default plans are public and sorted', async () => {
    const res = await request(app).get('/api/plans');
    expect(res.status).toBe(200);
    expect(res.body.data.plans.map((p) => p.code)).toEqual(['BASIC', 'STANDARD', 'PREMIUM']);
  });

  test('admin edits a plan; running subscriptions keep their old values', async () => {
    await buy('BASIC');
    const res = await request(app).patch(`/api/plans/${plans.BASIC.id}`).set(auth(adminToken)).send({ ridesPerMonth: 99 });
    expect(res.body.data.plan.ridesPerMonth).toBe(99);
    const sub = await Subscription.findOne({ riderId });
    expect(sub.plan.ridesPerMonth).toBe(10);
  });

  test('non-admin cannot edit plans', async () => {
    const res = await request(app).patch(`/api/plans/${plans.BASIC.id}`).set(auth(riderToken)).send({ price: 1 });
    expect(res.status).toBe(403);
  });
});

describe('Razorpay purchase (mock mode)', () => {
  test('order -> verify -> ACTIVE for 30 days, invoice number assigned', async () => {
    const { order, verify } = await buy('STANDARD');
    expect(order.body.data.checkout).toMatchObject({ amount: 99900, currency: 'INR', mode: 'mock', key: 'rzp_test_mock' });

    expect(verify.status).toBe(200);
    const { subscription, payment } = verify.body.data;
    expect(subscription).toMatchObject({ status: 'ACTIVE', ridesLeft: 25, daysLeft: 30 });
    expect(payment.status).toBe('PAID');
    expect(payment.invoiceNumber).toMatch(/^INV-\d{4}-000001$/);
  });

  test('wrong signature is rejected and nothing is activated', async () => {
    const order = await request(app).post('/api/subscriptions/orders').set(auth(riderToken)).send({ planId: plans.BASIC.id });
    const res = await request(app)
      .post('/api/subscriptions/verify')
      .set(auth(riderToken))
      .send({ razorpay_order_id: order.body.data.checkout.orderId, razorpay_payment_id: 'pay_x', razorpay_signature: 'forged' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_SIGNATURE');
    expect(await Subscription.countDocuments()).toBe(0);
  });

  test('verifying the same payment twice (even at the same time) activates only once', async () => {
    const order = await request(app).post('/api/subscriptions/orders').set(auth(riderToken)).send({ planId: plans.BASIC.id });
    const orderId = order.body.data.checkout.orderId;
    const body = { razorpay_order_id: orderId, razorpay_payment_id: 'pay_1', razorpay_signature: paymentGateway.computeSignature(orderId, 'pay_1') };

    const results = await Promise.all([1, 2, 3].map(() => request(app).post('/api/subscriptions/verify').set(auth(riderToken)).send(body)));
    expect(results.every((r) => r.status === 200)).toBe(true);
    expect(results.filter((r) => !r.body.data.alreadyVerified)).toHaveLength(1);
    expect(await Subscription.countDocuments({ riderId })).toBe(1);
  });

  test("another rider cannot verify my order", async () => {
    const order = await request(app).post('/api/subscriptions/orders').set(auth(riderToken)).send({ planId: plans.BASIC.id });
    const orderId = order.body.data.checkout.orderId;
    const res = await request(app)
      .post('/api/subscriptions/verify')
      .set(auth(tokenFor(newId(), ['RIDER'])))
      .send({ razorpay_order_id: orderId, razorpay_payment_id: 'p', razorpay_signature: paymentGateway.computeSignature(orderId, 'p') });
    expect(res.status).toBe(404);
  });

  test('invoice PDF for a paid payment', async () => {
    const { verify } = await buy('BASIC');
    const res = await request(app).get(verify.body.data.payment.invoiceUrl).set(auth(riderToken));
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.body.subarray(0, 5).toString()).toBe('%PDF-');
  });
});

describe('upgrade / downgrade', () => {
  test('upgrade price = difference x remaining days / 30', () => {
    expect(upgradePrice({ price: 499 }, { price: 999 }, 30)).toBe(500);
    expect(upgradePrice({ price: 499 }, { price: 999 }, 15)).toBe(250);
    expect(upgradePrice({ price: 499 }, { price: 999 }, 1)).toBe(17);
  });

  test('upgrade takes effect immediately, same end date, rides used still count', async () => {
    await buy('BASIC');
    const before = await Subscription.findOne({ riderId });
    await Subscription.updateOne({ _id: before._id }, { ridesUsed: 4, endAt: dayjs().add(15, 'day').toDate() });

    const { order, verify } = await buy('PREMIUM');
    expect(order.body.data.payment.purpose).toBe('UPGRADE');
    expect(order.body.data.payment.amount).toBe(650); // (1799 - 499) * 15 / 30
    expect(verify.body.data.subscription).toMatchObject({ plan: { code: 'PREMIUM' }, ridesUsed: 4, ridesLeft: 46 });
    expect(await Subscription.countDocuments({ riderId })).toBe(1);
  });

  test('buying a cheaper plan is refused; downgrade is scheduled for renewal instead', async () => {
    await buy('PREMIUM');
    const order = await request(app).post('/api/subscriptions/orders').set(auth(riderToken)).send({ planId: plans.BASIC.id });
    expect(order.status).toBe(409);
    expect(order.body.code).toBe('USE_DOWNGRADE');

    const res = await request(app).post('/api/subscriptions/me/downgrade').set(auth(riderToken)).send({ planId: plans.BASIC.id });
    expect(res.body.data.subscription.scheduledDowngrade.code).toBe('BASIC');
    expect(res.body.data.subscription.plan.code).toBe('PREMIUM'); // still Premium now
  });
});

describe('quota (internal)', () => {
  const consume = (body) => request(app).post('/internal/quota/consume').set(service).send({ riderId, bookingId: newId(), distanceKm: 10, ...body });

  test('no plan -> 403 NO_ACTIVE_PLAN', async () => {
    const res = await consume({});
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('NO_ACTIVE_PLAN');
  });

  test('distance over the plan limit -> 403 DISTANCE_OVER_LIMIT', async () => {
    await buy('BASIC'); // max 15 km
    const res = await consume({ distanceKm: 22.5 });
    expect(res.body.code).toBe('DISTANCE_OVER_LIMIT');
  });

  test('consume, then no rides left; same bookingId twice counts once', async () => {
    await buy('BASIC'); // 10 rides
    await Subscription.updateOne({ riderId }, { ridesUsed: 8 });
    const bookingId = newId();
    const first = await consume({ bookingId });
    const retry = await consume({ bookingId });
    expect(first.body.data.ridesLeft).toBe(1);
    expect(retry.body.data.ridesLeft).toBe(1); // not counted twice

    expect((await consume({})).status).toBe(200); // last ride
    const none = await consume({});
    expect(none.status).toBe(403);
    expect(none.body.code).toBe('NO_RIDES_LEFT');
  });

  test('10 bookings at the same time with 3 rides left -> exactly 3 succeed', async () => {
    await buy('BASIC');
    await Subscription.updateOne({ riderId }, { ridesUsed: 7 });
    const results = await Promise.all(Array.from({ length: 10 }, () => consume({})));
    expect(results.filter((r) => r.status === 200)).toHaveLength(3);
    expect((await Subscription.findOne({ riderId })).ridesUsed).toBe(10);
  });

  test('refund gives the ride back, only once', async () => {
    await buy('BASIC');
    const bookingId = newId();
    await consume({ bookingId });
    const r1 = await request(app).post('/internal/quota/refund').set(service).send({ riderId, bookingId });
    const r2 = await request(app).post('/internal/quota/refund').set(service).send({ riderId, bookingId });
    expect(r1.body.data).toMatchObject({ refunded: true, ridesLeft: 10 });
    expect(r2.body.data.refunded).toBe(false);
  });

  test('internal routes need the service token', async () => {
    expect((await request(app).post('/internal/quota/consume').send({})).status).toBe(401);
  });
});

describe('hourly subscription job', () => {
  test('reminds 3 days before, expires at the end, auto-renew creates a renewal order with the downgrade plan', async () => {
    await buy('PREMIUM');
    await request(app).patch('/api/subscriptions/me/auto-renew').set(auth(riderToken)).send({ autoRenew: true });
    await request(app).post('/api/subscriptions/me/downgrade').set(auth(riderToken)).send({ planId: plans.STANDARD.id });
    const sub = await Subscription.findOne({ riderId });

    const twoDaysBefore = dayjs(sub.endAt).subtract(2, 'day').toDate();
    expect(await runSubscriptionJob(twoDaysBefore)).toMatchObject({ remindersSent: 1, expired: 0 });

    const afterEnd = dayjs(sub.endAt).add(1, 'hour').toDate();
    expect(await runSubscriptionJob(afterEnd)).toMatchObject({ expired: 1, renewalOrders: 1 });
    expect((await Subscription.findById(sub._id)).status).toBe('EXPIRED');

    const renewal = await Payment.findOne({ purpose: 'RENEWAL' });
    expect(renewal).toMatchObject({ status: 'CREATED', amountPaise: 99900 });
    expect(renewal.plan.code).toBe('STANDARD');

    // Paying the renewal order starts a new 30-day period on the Standard plan
    const res = await request(app)
      .post('/api/subscriptions/verify')
      .set(auth(riderToken))
      .send({ razorpay_order_id: renewal.razorpayOrderId, razorpay_payment_id: 'pay_r', razorpay_signature: paymentGateway.computeSignature(renewal.razorpayOrderId, 'pay_r') });
    expect(res.body.data.subscription).toMatchObject({ status: 'ACTIVE', plan: { code: 'STANDARD' }, ridesUsed: 0 });
  });
});

describe('driver earnings', () => {
  const driverId = newId();
  const driverToken = tokenFor(driverId, ['DRIVER']);
  const record = (overrides = {}) =>
    request(app)
      .post('/internal/earnings')
      .set(service)
      .send({ driverId, bookingId: newId(), rideId: newId(), amount: 120, grossFare: 126, discountPercent: 5, rideDate: new Date(), ...overrides });

  test('recording is idempotent per booking; summary shows total, this month and 12 months', async () => {
    const bookingId = newId();
    expect((await record({ bookingId })).status).toBe(201);
    expect((await record({ bookingId })).status).toBe(200); // retry, not added twice
    await record({ amount: 80 });
    await record({ amount: 50, rideDate: dayjs().subtract(2, 'month').toDate() });

    const res = await request(app).get('/api/earnings/me').set(auth(driverToken));
    expect(res.body.data).toMatchObject({ totalEarnings: 250, totalRides: 3, thisMonth: { amount: 200, rides: 2 } });
    expect(res.body.data.monthly).toHaveLength(12);
    expect(res.body.data.monthly.at(-1)).toMatchObject({ amount: 200, rides: 2 });

    const list = await request(app).get('/api/earnings/me/rides').set(auth(driverToken));
    expect(list.body.data.total).toBe(3);
  });
});
