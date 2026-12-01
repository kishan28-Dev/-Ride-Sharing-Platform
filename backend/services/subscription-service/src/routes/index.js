/**
 * All routes of subscription-service.
 */
const express = require('express');
const api = require('./api.routes');

const router = express.Router();
router.use(require('./health.routes'));
router.use('/api/plans', api.plans);
router.use('/api/subscriptions', api.subs);
router.use('/api/billing', api.billing);
router.use('/api/earnings', api.earnings);
router.use('/internal', require('./internal.routes'));

module.exports = router;
