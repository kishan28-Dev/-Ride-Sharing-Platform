/**
 * Public API of subscription-service (the gateway forwards these):
 *   /api/plans          plans (GET is public, PATCH admin)
 *   /api/subscriptions  my subscription, Razorpay order + verify, settings, admin
 *   /api/billing        payment history + invoice PDF
 *   /api/earnings       driver earnings ledger
 */
const express = require('express');
const { validate, authenticate, authorize, ROLES } = require('@rs/shared');
const c = require('../controllers');
const v = require('../validators');

const riderOnly = [authenticate, authorize(ROLES.RIDER)];
const adminOnly = [authenticate, authorize(ROLES.ADMIN)];
const validateId = validate(v.idParamSchema, 'params');

// ======================= Plans =======================
const plans = express.Router();

/**
 * @openapi
 * /api/plans:
 *   get:
 *     tags: [Plans]
 *     summary: Subscription plans (public). Admins can add ?includeInactive=true
 *     parameters: [{ in: query, name: includeInactive, schema: { type: boolean } }]
 *     responses:
 *       200: { description: '{ plans: [{ id, code, name, price, ridesPerMonth, maxDistancePerRideKm, discountPercent, periodDays }] }' }
 * /api/plans/{id}:
 *   get:
 *     tags: [Plans]
 *     summary: One plan (public)
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Plan }
 *   patch:
 *     tags: [Plans]
 *     summary: Edit a plan (ADMIN). Running subscriptions keep their old values.
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               price: { type: integer, example: 1099 }
 *               ridesPerMonth: { type: integer, example: 30 }
 *               maxDistancePerRideKm: { type: number, example: 35 }
 *               discountPercent: { type: number, example: 7 }
 *               isActive: { type: boolean }
 *     responses:
 *       200: { description: Updated }
 */
plans.get('/', validate(v.listPlansQuerySchema, 'query'), c.plans.list);
plans.get('/:id', validateId, c.plans.getOne);
plans.patch('/:id', ...adminOnly, validateId, validate(v.updatePlanSchema), c.plans.update);

// ======================= Subscriptions =======================
const subs = express.Router();

/**
 * @openapi
 * /api/subscriptions/me:
 *   get:
 *     tags: [Subscriptions]
 *     summary: My active subscription (rides used / left, end date, auto-renew, scheduled downgrade) + pending renewal order
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: '{ subscription | null, pendingRenewal | null }' }
 * /api/subscriptions/orders:
 *   post:
 *     tags: [Subscriptions]
 *     summary: Step 1 - create a Razorpay order for a NEW plan or an UPGRADE (price difference for the remaining days)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [planId], properties: { planId: { type: string } } }
 *     responses:
 *       201: { description: '{ payment, checkout: { key, orderId, amount (paise), currency, name, description, prefill, mode } }' }
 *       409: { description: 'SAME_PLAN or USE_DOWNGRADE' }
 * /api/subscriptions/verify:
 *   post:
 *     tags: [Subscriptions]
 *     summary: Step 2 - send what Razorpay Checkout returned. Signature is checked, then the plan is activated / upgraded / renewed.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [razorpay_order_id, razorpay_payment_id, razorpay_signature]
 *             properties:
 *               razorpay_order_id: { type: string }
 *               razorpay_payment_id: { type: string, example: pay_test_001 }
 *               razorpay_signature: { type: string, description: 'HMAC_SHA256(order_id + "|" + payment_id, key_secret)' }
 *     responses:
 *       200: { description: '{ payment, subscription, alreadyVerified }' }
 *       400: { description: INVALID_SIGNATURE }
 * /api/subscriptions/orders/{orderId}/fail:
 *   post:
 *     tags: [Subscriptions]
 *     summary: Mark an order as failed (checkout closed / payment failed)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: orderId, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Marked failed }
 * /api/subscriptions/me/auto-renew:
 *   patch:
 *     tags: [Subscriptions]
 *     summary: Turn auto-renew on/off
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [autoRenew], properties: { autoRenew: { type: boolean } } }
 *     responses:
 *       200: { description: Updated }
 * /api/subscriptions/me/downgrade:
 *   post:
 *     tags: [Subscriptions]
 *     summary: Schedule a downgrade - the cheaper plan starts at the next renewal
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [planId], properties: { planId: { type: string } } }
 *     responses:
 *       200: { description: Scheduled }
 *   delete:
 *     tags: [Subscriptions]
 *     summary: Cancel the scheduled downgrade
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Cancelled }
 */
subs.get('/me', ...riderOnly, c.subscriptions.getMine);
subs.post('/orders', ...riderOnly, validate(v.createOrderSchema), c.subscriptions.createOrder);
subs.post('/verify', ...riderOnly, validate(v.verifyPaymentSchema), c.subscriptions.verify);
subs.post('/orders/:orderId/fail', ...riderOnly, validate(v.orderIdParamSchema, 'params'), validate(v.failPaymentSchema), c.subscriptions.fail);
subs.patch('/me/auto-renew', ...riderOnly, validate(v.autoRenewSchema), c.subscriptions.setAutoRenew);
subs.post('/me/downgrade', ...riderOnly, validate(v.downgradeSchema), c.subscriptions.downgrade);
subs.delete('/me/downgrade', ...riderOnly, c.subscriptions.cancelDowngrade);

/**
 * @openapi
 * /api/subscriptions/admin/active:
 *   get:
 *     tags: [Admin - billing]
 *     summary: Active subscriptions (soonest ending first)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Paged list }
 * /api/subscriptions/admin/payments:
 *   get:
 *     tags: [Admin - billing]
 *     summary: All payments
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: query, name: status, schema: { type: string, enum: [CREATED, PAID, FAILED] } }]
 *     responses:
 *       200: { description: Paged list }
 * /api/subscriptions/admin/stats:
 *   get:
 *     tags: [Admin - billing]
 *     summary: Active subscriptions, plan split, revenue this month
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Stats }
 * /api/subscriptions/admin/jobs/run:
 *   post:
 *     tags: [Admin - billing]
 *     summary: Run the hourly subscription job now (reminders, expiry, renewal orders)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: '{ remindersSent, expired, renewalOrders }' }
 */
subs.get('/admin/active', ...adminOnly, validate(v.pagination, 'query'), c.admin.subscriptions);
subs.get('/admin/payments', ...adminOnly, validate(v.adminPaymentsQuerySchema, 'query'), c.admin.payments);
subs.get('/admin/stats', ...adminOnly, c.admin.stats);
subs.post('/admin/jobs/run', ...adminOnly, c.admin.runJob);

// ======================= Billing =======================
const billing = express.Router();

/**
 * @openapi
 * /api/billing/payments:
 *   get:
 *     tags: [Billing]
 *     summary: My payment history (with invoice links for paid ones)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: page, schema: { type: integer } }
 *       - { in: query, name: limit, schema: { type: integer } }
 *     responses:
 *       200: { description: Paged list }
 * /api/billing/payments/{id}/invoice:
 *   get:
 *     tags: [Billing]
 *     summary: Invoice PDF of a paid payment (owner or admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: PDF file, content: { application/pdf: {} } }
 */
billing.get('/payments', authenticate, validate(v.pagination, 'query'), c.billing.myPayments);
billing.get('/payments/:id/invoice', authenticate, validateId, c.billing.invoice);

// ======================= Earnings =======================
const earnings = express.Router();

/**
 * @openapi
 * /api/earnings/me:
 *   get:
 *     tags: [Earnings]
 *     summary: Driver earnings - total, this month, last 12 months (for the bar chart)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: '{ totalEarnings, totalRides, thisMonth: { amount, rides }, monthly: [{ month: "2026-11", amount, rides }] }' }
 * /api/earnings/me/rides:
 *   get:
 *     tags: [Earnings]
 *     summary: Per-ride earnings (newest first)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Paged list }
 */
earnings.get('/me', authenticate, authorize(ROLES.DRIVER), c.earnings.summary);
earnings.get('/me/rides', authenticate, authorize(ROLES.DRIVER), validate(v.pagination, 'query'), c.earnings.list);

module.exports = { plans, subs, billing, earnings };
