/**
 * Buying, upgrading, downgrading and renewing subscriptions.
 *
 * Purchase flow (Razorpay test mode):
 *   1. POST /api/subscriptions/orders  -> we create a Payment + Razorpay order
 *   2. The frontend opens Razorpay Checkout with that order id
 *   3. POST /api/subscriptions/verify  -> we check the signature, mark the payment
 *      PAID (only once!) and activate / upgrade / renew the subscription.
 *
 * Rules:
 *   - one ACTIVE subscription per rider (also enforced by a unique index)
 *   - upgrade: takes effect immediately, rider pays the price difference for
 *     the remaining days:  (newPrice - oldPrice) * remainingDays / 30
 *   - downgrade: saved and applied at the next renewal
 */
const { ApiError, dates } = require('@rs/shared');
const { Subscription, Payment, Counter, SUBSCRIPTION_STATUS, PAYMENT_STATUS, PAYMENT_PURPOSE } = require('../models');
const planService = require('./planService');
const paymentGateway = require('./paymentGateway');
const clients = require('../clients');
const config = require('../config');

const { dayjs } = dates;
const PERIOD_DAYS = config.subscription.periodDays;
const DAY_MS = 24 * 60 * 60 * 1000;

function getActiveSubscription(riderId, now = new Date()) {
  return Subscription.findOne({ riderId, status: SUBSCRIPTION_STATUS.ACTIVE, endAt: { $gt: now } });
}

/** Whole days left, rounded up (an upgrade on the last day still counts 1 day). */
function remainingDays(subscription, now = new Date()) {
  return Math.max(1, Math.ceil((subscription.endAt - now) / DAY_MS));
}

/** Upgrade price for the rest of the current period, in rupees (min 1). */
function upgradePrice(currentPlan, newPlan, daysLeft) {
  const difference = newPlan.price - currentPlan.price;
  return Math.max(1, Math.round((difference * daysLeft) / PERIOD_DAYS));
}

// ---------- 1. create order ----------

async function createOrder(riderId, planId, now = new Date()) {
  const plan = await planService.getPlan(planId);
  const active = await getActiveSubscription(riderId, now);

  let purpose = PAYMENT_PURPOSE.NEW;
  let amountRupees = plan.price;
  let proration;

  if (active) {
    if (active.plan.planId === plan._id.toString()) throw ApiError.conflict('You are already on this plan').withCode('SAME_PLAN');
    if (plan.price <= active.plan.price) {
      throw ApiError.conflict('This is a downgrade. Use POST /api/subscriptions/me/downgrade - it starts at your next renewal').withCode('USE_DOWNGRADE');
    }
    const daysLeft = remainingDays(active, now);
    purpose = PAYMENT_PURPOSE.UPGRADE;
    amountRupees = upgradePrice(active.plan, plan, daysLeft);
    proration = { fromPlanCode: active.plan.code, remainingDays: daysLeft, priceDifference: plan.price - active.plan.price, periodEnd: active.endAt };
  }

  return createPayment({ riderId, plan: planService.snapshot(plan), purpose, amountRupees, proration, subscriptionId: active?._id.toString() });
}

/** Creates the Razorpay order and our Payment row. Also used for renewals. */
async function createPayment({ riderId, plan, purpose, amountRupees, proration, subscriptionId }) {
  const amountPaise = Math.round(amountRupees * 100);
  const order = await paymentGateway.createOrder({
    amountPaise,
    receipt: `rs_${Date.now()}`,
    notes: { riderId, planCode: plan.code, purpose },
  });

  const rider = await clients.getUser(riderId);
  return Payment.create({
    riderId,
    purpose,
    plan,
    subscriptionId,
    amountPaise,
    currency: order.currency,
    proration,
    gateway: order.gateway,
    razorpayOrderId: order.id,
    billedTo: rider ? { name: rider.name, email: rider.email, phone: rider.phone } : undefined,
  });
}

// ---------- 2. verify payment ----------

/** Next invoice number for the year: INV-2026-000001 (atomic counter). */
async function nextInvoiceNumber(now = new Date()) {
  const year = dates.inIndia(now).year();
  const counter = await Counter.findOneAndUpdate({ _id: `invoice-${year}` }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
  return `INV-${year}-${String(counter.seq).padStart(6, '0')}`;
}

async function verifyPayment(riderId, { orderId, paymentId, signature }, now = new Date()) {
  const payment = await Payment.findOne({ razorpayOrderId: orderId });
  if (!payment || payment.riderId !== riderId) throw ApiError.notFound('Order not found');

  // Verifying the same payment twice is fine: return the result of the first time
  if (payment.status === PAYMENT_STATUS.PAID) {
    return { payment, subscription: await getActiveSubscription(riderId, now), alreadyVerified: true };
  }
  if (payment.status === PAYMENT_STATUS.FAILED) throw ApiError.conflict('This order was marked as failed. Please create a new order');

  if (!paymentGateway.isSignatureValid(orderId, paymentId, signature)) {
    throw ApiError.badRequest('Payment verification failed: invalid signature').withCode('INVALID_SIGNATURE');
  }

  // Mark PAID atomically: if two verify requests arrive together, only one activates
  const paid = await Payment.findOneAndUpdate(
    { _id: payment._id, status: PAYMENT_STATUS.CREATED },
    { status: PAYMENT_STATUS.PAID, razorpayPaymentId: paymentId, paidAt: now, invoiceNumber: await nextInvoiceNumber(now) },
    { returnDocument: 'after' }
  );
  if (!paid) return { payment: await Payment.findById(payment._id), subscription: await getActiveSubscription(riderId, now), alreadyVerified: true };

  const subscription = await activate(paid, now);
  return { payment: paid, subscription, alreadyVerified: false };
}

/**
 * A subscription whose end date has passed may still say ACTIVE until the
 * hourly job runs. Close it first, so the "one ACTIVE per rider" index allows the new one.
 */
function closeEndedSubscriptions(riderId, now) {
  return Subscription.updateMany(
    { riderId, status: SUBSCRIPTION_STATUS.ACTIVE, endAt: { $lte: now } },
    { status: SUBSCRIPTION_STATUS.EXPIRED, expiredAt: now }
  );
}

/** Apply a PAID payment to the rider's subscription. */
async function activate(payment, now) {
  await closeEndedSubscriptions(payment.riderId, now);
  const active = await getActiveSubscription(payment.riderId, now);

  if (payment.purpose === PAYMENT_PURPOSE.UPGRADE) {
    if (active) {
      // Upgrade now: new limits, same end date, rides already used still count
      active.plan = payment.plan;
      active.scheduledDowngrade = undefined;
      await active.save();
      return active;
    }
    // The old plan ended before the payment finished: give the new plan until the old end date
    const endAt = payment.proration?.periodEnd > now ? payment.proration.periodEnd : dayjs(now).add(1, 'day').toDate();
    return Subscription.create({ riderId: payment.riderId, plan: payment.plan, startAt: now, endAt });
  }

  // NEW or RENEWAL
  if (active) {
    // Already has an active plan (e.g. paid twice): add another period after the current one
    active.endAt = dayjs(active.endAt).add(PERIOD_DAYS, 'day').toDate();
    await active.save();
    return active;
  }
  return Subscription.create({
    riderId: payment.riderId,
    plan: payment.plan,
    startAt: now,
    endAt: dayjs(now).add(PERIOD_DAYS, 'day').toDate(),
  });
}

async function markPaymentFailed(riderId, orderId, reason) {
  const payment = await Payment.findOneAndUpdate(
    { razorpayOrderId: orderId, riderId, status: PAYMENT_STATUS.CREATED },
    { status: PAYMENT_STATUS.FAILED, failureReason: reason || 'Payment failed or cancelled' },
    { returnDocument: 'after' }
  );
  if (!payment) throw ApiError.notFound('No pending order with this id');
  return payment;
}

// ---------- settings ----------

async function requireActive(riderId) {
  const active = await getActiveSubscription(riderId);
  if (!active) throw ApiError.notFound('You have no active subscription').withCode('NO_ACTIVE_PLAN');
  return active;
}

async function setAutoRenew(riderId, autoRenew) {
  const active = await requireActive(riderId);
  active.autoRenew = autoRenew;
  await active.save();
  return active;
}

async function scheduleDowngrade(riderId, planId) {
  const active = await requireActive(riderId);
  const plan = await planService.getPlan(planId);
  if (plan.price >= active.plan.price) throw ApiError.conflict('Choose a cheaper plan to downgrade. To upgrade, create an order').withCode('NOT_A_DOWNGRADE');
  active.scheduledDowngrade = planService.snapshot(plan);
  await active.save();
  return active;
}

async function cancelDowngrade(riderId) {
  const active = await requireActive(riderId);
  active.scheduledDowngrade = undefined;
  await active.save();
  return active;
}

// ---------- responses ----------

function toSubscriptionResponse(sub, now = new Date()) {
  if (!sub) return null;
  const ridesLeft = Math.max(0, sub.plan.ridesPerMonth - sub.ridesUsed);
  return {
    id: sub._id.toString(),
    status: sub.status,
    plan: sub.plan,
    startAt: sub.startAt,
    endAt: sub.endAt,
    daysLeft: Math.max(0, Math.ceil((sub.endAt - now) / DAY_MS)),
    ridesUsed: sub.ridesUsed,
    ridesLeft,
    ridesPerMonth: sub.plan.ridesPerMonth,
    autoRenew: sub.autoRenew,
    scheduledDowngrade: sub.scheduledDowngrade?.code ? sub.scheduledDowngrade : null,
  };
}

function toPaymentResponse(p) {
  return {
    id: p._id.toString(),
    purpose: p.purpose,
    plan: { code: p.plan.code, name: p.plan.name },
    amount: p.amountPaise / 100, // rupees
    amountPaise: p.amountPaise,
    currency: p.currency,
    status: p.status,
    orderId: p.razorpayOrderId,
    paymentId: p.razorpayPaymentId || null,
    invoiceNumber: p.invoiceNumber || null,
    invoiceUrl: p.status === PAYMENT_STATUS.PAID ? `/api/billing/payments/${p._id}/invoice` : null,
    proration: p.proration?.fromPlanCode ? p.proration : null,
    failureReason: p.failureReason || null,
    createdAt: p.createdAt,
    paidAt: p.paidAt || null,
  };
}

/** What the frontend needs to open Razorpay Checkout. */
function toCheckoutResponse(payment) {
  return {
    payment: toPaymentResponse(payment),
    checkout: {
      key: paymentGateway.getKeyId(),
      orderId: payment.razorpayOrderId,
      amount: payment.amountPaise,
      currency: payment.currency,
      name: 'RideShare',
      description: `${payment.plan.name} plan (${payment.purpose.toLowerCase()})`,
      prefill: payment.billedTo || {},
      mode: payment.gateway, // 'mock' = no real Razorpay, see README
    },
  };
}

module.exports = {
  getActiveSubscription,
  remainingDays,
  upgradePrice,
  createOrder,
  createPayment,
  verifyPayment,
  markPaymentFailed,
  setAutoRenew,
  scheduleDowngrade,
  cancelDowngrade,
  toSubscriptionResponse,
  toPaymentResponse,
  toCheckoutResponse,
  nextInvoiceNumber,
};
