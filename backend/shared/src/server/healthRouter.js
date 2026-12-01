/**
 * GET /health for every service.
 * 200 when the service and its database are fine, 503 when the DB is down.
 * Docker and the gateway (/health/services) use this.
 */
const express = require('express');
const { sendSuccess, sendError } = require('../utils/response');
const { getDbStatus } = require('../db/connectDB');

function createHealthRouter(serviceName) {
  const router = express.Router();

  router.get('/health', (req, res) => {
    const db = getDbStatus();
    if (db !== 'connected') return sendError(res, 503, `${serviceName} is unhealthy: database ${db}`);

    return sendSuccess(res, {
      service: serviceName,
      status: 'UP',
      db,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  return router;
}

module.exports = { createHealthRouter };
