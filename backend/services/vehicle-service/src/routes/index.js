/**
 * All routes of vehicle-service.
 *   /health        health check
 *   /api/vehicles  drivers + admins (gateway forwards these)
 *   /internal      other services only
 */
const express = require('express');

const router = express.Router();
router.use(require('./health.routes'));
router.use('/api/vehicles', require('./vehicle.routes'));
router.use('/internal', require('./internal.routes'));

module.exports = router;
