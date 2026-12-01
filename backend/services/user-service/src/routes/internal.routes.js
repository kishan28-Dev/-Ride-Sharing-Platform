/**
 * /internal - service-to-service only (x-service-token header).
 * The gateway never forwards /internal, so the outside world cannot reach these.
 */
const express = require('express');
const { validate, requireServiceToken } = require('@rs/shared');
const controller = require('../controllers/internal.controller');
const schemas = require('../validators/user.validators');

const router = express.Router();
router.use(requireServiceToken);

/**
 * @openapi
 * /internal/users/{id}:
 *   get:
 *     tags: [Internal]
 *     summary: User summary (name, email, phone, roles, status, isVerified)
 *     security: [{ serviceToken: [] }]
 *     servers: [{ url: 'http://localhost:5001' }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Summary }
 */
router.get('/users/:id', validate(schemas.userIdParamSchema, 'params'), controller.getUser);

/**
 * @openapi
 * /internal/users/lookup:
 *   post:
 *     tags: [Internal]
 *     summary: Summaries for many users at once (e.g. names for a list of bookings)
 *     security: [{ serviceToken: [] }]
 *     servers: [{ url: 'http://localhost:5001' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [ids], properties: { ids: { type: array, items: { type: string } } } }
 *     responses:
 *       200: { description: Array of summaries }
 */
router.post('/users/lookup', validate(schemas.lookupUsersSchema), controller.lookupUsers);

/**
 * @openapi
 * /internal/users/{id}/suspend:
 *   post:
 *     tags: [Internal]
 *     summary: Suspend a user (used by incident-service)
 *     security: [{ serviceToken: [] }]
 *     servers: [{ url: 'http://localhost:5001' }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [reason, by]
 *             properties: { reason: { type: string }, by: { type: string, example: 'admin 674... via ticket 2026-0042' } }
 *     responses:
 *       200: { description: Suspended }
 */
router.post('/users/:id/suspend', validate(schemas.userIdParamSchema, 'params'), validate(schemas.internalSuspendSchema), controller.suspendUser);

/**
 * @openapi
 * /internal/stats:
 *   get:
 *     tags: [Internal]
 *     summary: User counts (for the admin dashboard aggregator)
 *     security: [{ serviceToken: [] }]
 *     servers: [{ url: 'http://localhost:5001' }]
 *     responses:
 *       200: { description: Counts }
 */
router.get('/stats', controller.stats);

module.exports = router;
