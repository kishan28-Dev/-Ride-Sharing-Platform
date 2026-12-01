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
 * /internal/vehicles/{vehicleId}/status:
 *   post:
 *     tags: [Internal]
 *     summary: vehicle-service tells us a vehicle became ACTIVE / not ACTIVE -> show / hide its future rides
 *     security: [{ serviceToken: [] }]
 *     servers: [{ url: 'http://localhost:5003' }]
 *     parameters: [{ in: path, name: vehicleId, required: true, schema: { type: string } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, properties: { status: { type: string, enum: [PENDING, ACTIVE, INACTIVE] } } }
 *     responses:
 *       200: { description: '{ ridesUpdated }' }
 * /internal/bookings/{id}:
 *   get:
 *     tags: [Internal]
 *     summary: Booking summary incl. when the ride ended (incident-service 2-day window)
 *     security: [{ serviceToken: [] }]
 *     servers: [{ url: 'http://localhost:5003' }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Summary }
 * /internal/users/{userId}/bookings:
 *   get:
 *     tags: [Internal]
 *     summary: A user's recent bookings as rider or driver
 *     security: [{ serviceToken: [] }]
 *     servers: [{ url: 'http://localhost:5003' }]
 *     parameters:
 *       - { in: path, name: userId, required: true, schema: { type: string } }
 *       - { in: query, name: days, schema: { type: integer, default: 7 } }
 *     responses:
 *       200: { description: List }
 * /internal/stats:
 *   get:
 *     tags: [Internal]
 *     summary: Ride stats for the admin dashboard (rides today, rides per day for 14 days)
 *     security: [{ serviceToken: [] }]
 *     servers: [{ url: 'http://localhost:5003' }]
 *     responses:
 *       200: { description: Stats }
 */
router.post('/vehicles/:vehicleId/status', validate(v.vehicleIdParamSchema, 'params'), validate(v.vehicleStatusSchema), internal.vehicleStatus);
router.get('/bookings/:id', validate(v.idParamSchema, 'params'), internal.booking);
router.get('/users/:userId/bookings', validate(v.userIdParamSchema, 'params'), validate(v.userBookingsQuerySchema, 'query'), internal.userBookings);
router.get('/stats', internal.stats);

module.exports = router;
