/**
 * All routes of incident-service.
 */
const express = require('express');
const { requireServiceToken } = require('@rs/shared');
const { internal } = require('../controllers');

const router = express.Router();
router.use(require('./health.routes'));
router.use('/api/incidents', require('./incident.routes'));

/**
 * @openapi
 * /internal/stats:
 *   get:
 *     tags: [Internal]
 *     summary: Incident stats for the admin dashboard
 *     security: [{ serviceToken: [] }]
 *     servers: [{ url: 'http://localhost:5005' }]
 *     responses:
 *       200: { description: Stats }
 */
router.get('/internal/stats', requireServiceToken, internal.stats);

module.exports = router;
