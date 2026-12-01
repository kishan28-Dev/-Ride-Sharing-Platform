/**
 * GET /health           -> is the gateway itself up?
 * GET /health/services  -> asks every service's /health and reports UP/DOWN
 */
const express = require('express');
const axios = require('axios');
const { sendSuccess } = require('@rs/shared');
const SERVICES = require('../config/services');

const router = express.Router();

/**
 * @openapi
 * /health:
 *   get:
 *     tags: [Health]
 *     summary: Is the gateway up?
 *     responses:
 *       200: { description: Gateway is up }
 * /health/services:
 *   get:
 *     tags: [Health]
 *     summary: Asks every service's /health and reports UP / DOWN
 *     responses:
 *       200: { description: '{ gateway, summary: "5/5 services up", services: [...] }' }
 */
router.get('/health', (req, res) => {
  sendSuccess(res, {
    service: 'gateway',
    status: 'UP',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

async function checkService(service) {
  try {
    const response = await axios.get(`${service.url}/health`, { timeout: 2000 });
    return { name: service.name, url: service.url, status: 'UP', db: response.data?.data?.db };
  } catch (err) {
    const reason = err.response ? err.response.data?.message || `HTTP ${err.response.status}` : err.code || err.message;
    return { name: service.name, url: service.url, status: 'DOWN', reason };
  }
}

router.get('/health/services', async (req, res) => {
  const services = await Promise.all(SERVICES.map(checkService));
  const upCount = services.filter((s) => s.status === 'UP').length;
  sendSuccess(res, { gateway: 'UP', summary: `${upCount}/${services.length} services up`, services });
});

module.exports = router;
