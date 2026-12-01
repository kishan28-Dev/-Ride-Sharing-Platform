/**
 * /internal - service-to-service only (x-service-token). Never forwarded by the gateway.
 */
const express = require('express');
const { validate, requireServiceToken } = require('@rs/shared');
const { internal } = require('../controllers');
const v = require('../validators');

const router = express.Router();
router.use(requireServiceToken);

/**
 * @openapi
 * /internal/quota/consume:
 *   post:
 *     tags: [Internal]
 *     summary: checkAndConsume - use rides from the rider's plan for a booking (403 NO_ACTIVE_PLAN / DISTANCE_OVER_LIMIT / NO_RIDES_LEFT)
 *     security: [{ serviceToken: [] }]
 *     servers: [{ url: 'http://localhost:5004' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [riderId, bookingId, distanceKm]
 *             properties: { riderId: { type: string }, bookingId: { type: string }, distanceKm: { type: number }, rides: { type: integer, default: 1 } }
 *     responses:
 *       200: { description: '{ subscriptionId, planCode, discountPercent, ridesConsumed, ridesLeft }' }
 *       403: { description: Quota check failed (see code) }
 * /internal/quota/refund:
 *   post:
 *     tags: [Internal]
 *     summary: Give the rides of a booking back
 *     security: [{ serviceToken: [] }]
 *     servers: [{ url: 'http://localhost:5004' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [riderId, bookingId], properties: { riderId: { type: string }, bookingId: { type: string } } }
 *     responses:
 *       200: { description: '{ refunded, ridesRefunded, ridesLeft }' }
 * /internal/subscriptions/active/{riderId}:
 *   get:
 *     tags: [Internal]
 *     summary: Rider's active subscription or null (used for the fare discount preview)
 *     security: [{ serviceToken: [] }]
 *     servers: [{ url: 'http://localhost:5004' }]
 *     parameters: [{ in: path, name: riderId, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Subscription or null }
 * /internal/earnings:
 *   post:
 *     tags: [Internal]
 *     summary: Record a driver earning for a completed booking (safe to retry)
 *     security: [{ serviceToken: [] }]
 *     servers: [{ url: 'http://localhost:5004' }]
 *     responses:
 *       201: { description: Created }
 *       200: { description: Already recorded }
 * /internal/stats:
 *   get:
 *     tags: [Internal]
 *     summary: Billing stats for the admin dashboard
 *     security: [{ serviceToken: [] }]
 *     servers: [{ url: 'http://localhost:5004' }]
 *     responses:
 *       200: { description: Stats }
 */
router.post('/quota/consume', validate(v.consumeSchema), internal.consume);
router.post('/quota/refund', validate(v.refundSchema), internal.refund);
router.get('/subscriptions/active/:riderId', validate(v.riderIdParamSchema, 'params'), internal.activeSubscription);
router.post('/earnings', validate(v.earningSchema), internal.recordEarning);
router.get('/stats', internal.stats);

module.exports = router;
