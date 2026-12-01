/**
 * All routes of ride-service.
 */
const express = require('express');
const api = require('./api.routes');

const router = express.Router();
router.use(require('./health.routes'));
router.use('/api/rides', api.rides);
router.use('/api/bookings', api.bookings);
router.use('/api/ratings', api.ratings);
router.use('/internal', require('./internal.routes'));

module.exports = router;
