/**
 * HTTP handlers of subscription-service (plans, subscriptions, billing,
 * earnings, admin and internal). Business rules live in src/services.
 */
const { sendSuccess, ApiError, ROLES } = require('@rs/shared');
const { Payment, Subscription, PAYMENT_STATUS } = require('../models');
const planService = require('../services/planService');
const subscriptionService = require('../services/subscriptionService');
const quotaService = require('../services/quotaService');
const earningsService = require('../services/earningsService');
const invoiceService = require('../services/invoiceService');
const statsService = require('../services/statsService');
const { runSubscriptionJob } = require('../jobs/subscriptionJob');

const S = subscriptionService;

// ---------- plans ----------
const plans = {
  async list(req, res) {
    const items = await planService.listPlans({ includeInactive: req.validated.query.includeInactive });
    return sendSuccess(res, { plans: items.map(planService.toPlanResponse) });
  },
  async getOne(req, res) {
    return sendSuccess(res, { plan: planService.toPlanResponse(await planService.getPlan(req.validated.params.id)) });
  },
  async update(req, res) {
    const plan = await planService.updatePlan(req.validated.params.id, req.body);
    return sendSuccess(res, { plan: planService.toPlanResponse(plan), note: 'Changes apply to new purchases; running subscriptions keep their plan values' });
  },
};

// ---------- subscriptions ----------
const subscriptions = {
  async getMine(req, res) {
    const active = await S.getActiveSubscription(req.user.id);
    const pendingRenewal = await Payment.findOne({ riderId: req.user.id, purpose: 'RENEWAL', status: PAYMENT_STATUS.CREATED }).sort({ createdAt: -1 });
    return sendSuccess(res, {
      subscription: S.toSubscriptionResponse(active),
      pendingRenewal: pendingRenewal ? S.toCheckoutResponse(pendingRenewal) : null,
    });
  },
  async createOrder(req, res) {
    const payment = await S.createOrder(req.user.id, req.body.planId);
    return sendSuccess(res, S.toCheckoutResponse(payment), 201);
  },
  async verify(req, res) {
    const { payment, subscription, alreadyVerified } = await S.verifyPayment(req.user.id, {
      orderId: req.body.razorpay_order_id,
      paymentId: req.body.razorpay_payment_id,
      signature: req.body.razorpay_signature,
    });
    return sendSuccess(res, { payment: S.toPaymentResponse(payment), subscription: S.toSubscriptionResponse(subscription), alreadyVerified });
  },
  async fail(req, res) {
    const payment = await S.markPaymentFailed(req.user.id, req.validated.params.orderId, req.body.reason);
    return sendSuccess(res, { payment: S.toPaymentResponse(payment) });
  },
  async setAutoRenew(req, res) {
    return sendSuccess(res, { subscription: S.toSubscriptionResponse(await S.setAutoRenew(req.user.id, req.body.autoRenew)) });
  },
  async downgrade(req, res) {
    const sub = await S.scheduleDowngrade(req.user.id, req.body.planId);
    return sendSuccess(res, { subscription: S.toSubscriptionResponse(sub), note: 'The cheaper plan starts at your next renewal' });
  },
  async cancelDowngrade(req, res) {
    return sendSuccess(res, { subscription: S.toSubscriptionResponse(await S.cancelDowngrade(req.user.id)) });
  },
};

// ---------- billing ----------
const billing = {
  async myPayments(req, res) {
    const { page, limit } = req.validated.query;
    const filter = { riderId: req.user.id };
    const [items, total] = await Promise.all([
      Payment.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Payment.countDocuments(filter),
    ]);
    return sendSuccess(res, { items: items.map(S.toPaymentResponse), page, limit, total, totalPages: Math.ceil(total / limit) });
  },
  async invoice(req, res) {
    const payment = await Payment.findById(req.validated.params.id);
    const isAdmin = req.user.roles.includes(ROLES.ADMIN);
    if (!payment || (!isAdmin && payment.riderId !== req.user.id)) throw ApiError.notFound('Payment not found');
    if (payment.status !== PAYMENT_STATUS.PAID) throw ApiError.conflict('An invoice exists only for paid payments');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${payment.invoiceNumber}.pdf"`);
    invoiceService.writeInvoice(payment, res);
  },
};

// ---------- earnings (driver) ----------
const earnings = {
  async summary(req, res) {
    return sendSuccess(res, await earningsService.getSummary(req.user.id));
  },
  async list(req, res) {
    return sendSuccess(res, await earningsService.listEarnings(req.user.id, req.validated.query));
  },
};

// ---------- admin ----------
const admin = {
  async payments(req, res) {
    const { page, limit, status } = req.validated.query;
    const filter = status ? { status } : {};
    const [items, total] = await Promise.all([
      Payment.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Payment.countDocuments(filter),
    ]);
    return sendSuccess(res, {
      items: items.map((p) => ({ ...S.toPaymentResponse(p), riderId: p.riderId, billedTo: p.billedTo })),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  },
  async subscriptions(req, res) {
    const { page, limit } = req.validated.query;
    const filter = { status: 'ACTIVE' };
    const [items, total] = await Promise.all([
      Subscription.find(filter).sort({ endAt: 1 }).skip((page - 1) * limit).limit(limit),
      Subscription.countDocuments(filter),
    ]);
    return sendSuccess(res, { items: items.map((s) => ({ ...S.toSubscriptionResponse(s), riderId: s.riderId })), page, limit, total, totalPages: Math.ceil(total / limit) });
  },
  async stats(req, res) {
    return sendSuccess(res, await statsService.getStats());
  },
  async runJob(req, res) {
    return sendSuccess(res, await runSubscriptionJob(new Date()));
  },
};

// ---------- internal ----------
const internal = {
  async consume(req, res) {
    return sendSuccess(res, await quotaService.checkAndConsume(req.body));
  },
  async refund(req, res) {
    return sendSuccess(res, await quotaService.refund(req.body));
  },
  async activeSubscription(req, res) {
    return sendSuccess(res, S.toSubscriptionResponse(await S.getActiveSubscription(req.validated.params.riderId)));
  },
  async recordEarning(req, res) {
    const { earning, created } = await earningsService.recordEarning(req.body);
    return sendSuccess(res, { id: earning._id.toString(), created }, created ? 201 : 200);
  },
  async stats(req, res) {
    return sendSuccess(res, await statsService.getStats());
  },
};

module.exports = { plans, subscriptions, billing, earnings, admin, internal };
