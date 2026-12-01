/**
 * /api/incidents - all routes need a valid access token.
 * Specific paths (/eligible-bookings, /me, /admin/...) come before /:id.
 */
const express = require('express');
const { validate, authenticate, authorize, uploadMany, ROLES } = require('@rs/shared');
const c = require('../controllers');
const v = require('../validators');
const config = require('../config');

const router = express.Router();
router.use(authenticate);

const adminOnly = authorize(ROLES.ADMIN);
const validateId = validate(v.idParamSchema, 'params');

/**
 * @openapi
 * /api/incidents/eligible-bookings:
 *   get:
 *     tags: [Incidents]
 *     summary: My recent bookings (as rider or driver), each with canReport + reason + windowEndsAt (2-day window)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: '{ bookings: [...] }' }
 * /api/incidents:
 *   post:
 *     tags: [Incidents]
 *     summary: Report an incident for a booking (within 2 days of the ride's end). Up to 3 photos.
 *     description: 'Ticket id format YYYY-XXXX. etaAt = now + SLA hours of the type (SAFETY/HARASSMENT/ACCIDENT 24h, PAYMENT/VEHICLE_ISSUE 72h, LOST_ITEM/OTHER 120h).'
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [bookingId, type, description]
 *             properties:
 *               bookingId: { type: string }
 *               type: { type: string, enum: [SAFETY, HARASSMENT, ACCIDENT, VEHICLE_ISSUE, PAYMENT, LOST_ITEM, OTHER] }
 *               description: { type: string, example: 'Driver was driving very fast and using the phone.' }
 *               photos: { type: array, items: { type: string, format: binary } }
 *     responses:
 *       201: { description: '{ incident: { ticketId, sla: { etaAt, remainingMinutes }, ... } }' }
 *       400: { description: 'REPORTING_WINDOW_CLOSED / RIDE_NOT_STARTED' }
 *       409: { description: DUPLICATE_INCIDENT }
 * /api/incidents/me:
 *   get:
 *     tags: [Incidents]
 *     summary: My tickets (newest first)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Paged list }
 */
router.get('/eligible-bookings', c.incidents.eligibleBookings);
router.post(
  '/',
  uploadMany('photos', { types: config.photos.types, maxSizeMb: config.photos.maxSizeMb, maxCount: config.photos.maxCount }),
  validate(v.createIncidentSchema),
  c.incidents.create
);
router.get('/me', validate(v.myIncidentsQuerySchema, 'query'), c.incidents.mine);

/**
 * @openapi
 * /api/incidents/admin/queue:
 *   get:
 *     tags: [Admin - incidents]
 *     summary: Ticket queue - highest priority first, then SLA-breached, then nearest deadline. Default = OPEN + IN_PROGRESS
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: status, schema: { type: string, enum: [OPEN, IN_PROGRESS, RESOLVED, REJECTED, CLOSED] } }
 *       - { in: query, name: type, schema: { type: string } }
 *       - { in: query, name: priority, schema: { type: string, enum: [LOW, MEDIUM, HIGH, CRITICAL] } }
 *       - { in: query, name: breached, schema: { type: boolean } }
 *     responses:
 *       200: { description: 'Paged list with reporter, reportedUser, aiSuggestion, sla' }
 * /api/incidents/admin/stats:
 *   get:
 *     tags: [Admin - incidents]
 *     summary: Open tickets, SLA breaches, by type, average resolution time
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Stats }
 * /api/incidents/admin/sla-check/run:
 *   post:
 *     tags: [Admin - incidents]
 *     summary: Run the SLA breach job now (demo / testing)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: '{ breached }' }
 */
router.get('/admin/queue', adminOnly, validate(v.queueQuerySchema, 'query'), c.admin.queue);
router.get('/admin/stats', adminOnly, c.admin.stats);
router.post('/admin/sla-check/run', adminOnly, c.admin.runSlaJob);

/**
 * @openapi
 * /api/incidents/{id}:
 *   get:
 *     tags: [Incidents]
 *     summary: One ticket with its full timeline (reporter or admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Ticket }
 * /api/incidents/{id}/photos/{index}:
 *   get:
 *     tags: [Incidents]
 *     summary: A photo of the ticket (reporter or admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *       - { in: path, name: index, required: true, schema: { type: integer } }
 *     responses:
 *       200: { description: Image }
 * /api/incidents/{id}/comments:
 *   post:
 *     tags: [Incidents]
 *     summary: Add a comment to the timeline (reporter or admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [comment], properties: { comment: { type: string } } }
 *     responses:
 *       200: { description: Updated ticket }
 * /api/incidents/{id}/status:
 *   patch:
 *     tags: [Admin - incidents]
 *     summary: 'Change status: OPEN -> IN_PROGRESS -> RESOLVED / REJECTED -> CLOSED (comment required for RESOLVED / REJECTED)'
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [status]
 *             properties: { status: { type: string, enum: [IN_PROGRESS, RESOLVED, REJECTED, CLOSED] }, comment: { type: string } }
 *     responses:
 *       200: { description: Updated }
 *       409: { description: INVALID_TRANSITION }
 * /api/incidents/{id}/triage:
 *   patch:
 *     tags: [Admin - incidents]
 *     summary: Change the priority and/or the one-line summary (overrides the AI suggestion)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, properties: { priority: { type: string, enum: [LOW, MEDIUM, HIGH, CRITICAL] }, summary: { type: string } } }
 *     responses:
 *       200: { description: Updated }
 * /api/incidents/{id}/suspend-user:
 *   post:
 *     tags: [Admin - incidents]
 *     summary: Suspend the reported user (calls user-service)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [reason], properties: { reason: { type: string } } }
 *     responses:
 *       200: { description: Suspended }
 */
router.get('/:id', validateId, c.incidents.getOne);
router.get('/:id/photos/:index', validate(v.photoParamSchema, 'params'), c.incidents.photo);
router.post('/:id/comments', validateId, validate(v.commentSchema), c.incidents.comment);
router.patch('/:id/status', adminOnly, validateId, validate(v.statusSchema), c.admin.changeStatus);
router.patch('/:id/triage', adminOnly, validateId, validate(v.triageSchema), c.admin.triage);
router.post('/:id/suspend-user', adminOnly, validateId, validate(v.suspendSchema), c.admin.suspendUser);

module.exports = router;
