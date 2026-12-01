/**
 * All routes of user-service.
 *
 *   /health        health check
 *   /api/auth      public auth routes        (gateway forwards these)
 *   /api/users     logged-in user + admin    (gateway forwards these)
 *   /internal      other services only       (gateway NEVER forwards these)
 */
const express = require('express');
const healthRoutes = require('./health.routes');
const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const internalRoutes = require('./internal.routes');

const router = express.Router();

router.use(healthRoutes);
router.use('/api/auth', authRoutes);
router.use('/api/users', userRoutes);
router.use('/internal', internalRoutes);

module.exports = router;
