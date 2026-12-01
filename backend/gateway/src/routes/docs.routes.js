/**
 * One Swagger UI for the whole system: http://localhost:5000/api-docs
 * Use the "Select a definition" dropdown (top right) to switch service.
 *
 * GET /docs/<key>.json fetches that service's spec from <service>/api-docs.json.
 * GET /docs/gateway.json is the gateway's own routes (health, admin dashboard).
 * A service that is not running shows "Failed to load".
 */
const path = require('path');
const express = require('express');
const axios = require('axios');
const swaggerUi = require('swagger-ui-express');
const { ApiError, buildSwaggerSpec } = require('@rs/shared');
const SERVICES = require('../config/services');
const config = require('../config');

const router = express.Router();

const gatewaySpec = buildSwaggerSpec({
  title: 'API Gateway',
  description: 'Single entry point (port 5000). Checks the JWT, rate-limits, forwards /api/... to the services, and serves the combined admin dashboard.',
  port: config.port,
  apis: [path.join(__dirname, '*.js').replace(/\\/g, '/')],
});

router.get('/docs/gateway.json', (req, res) => res.json(gatewaySpec));

router.get('/docs/:key.json', async (req, res) => {
  const service = SERVICES.find((s) => s.key === req.params.key);
  if (!service) throw ApiError.notFound(`No service called "${req.params.key}"`);

  try {
    const response = await axios.get(`${service.url}/api-docs.json`, { timeout: 3000 });
    res.json(response.data);
  } catch {
    throw ApiError.serviceUnavailable(`${service.name} is not running, so its docs cannot be loaded`);
  }
});

const swaggerUiOptions = {
  explorer: true,
  swaggerOptions: {
    urls: [...SERVICES.map((s) => ({ url: `/docs/${s.key}.json`, name: s.name })), { url: '/docs/gateway.json', name: 'gateway (dashboard, health)' }],
    persistAuthorization: true,
  },
};

router.use('/api-docs', swaggerUi.serve, swaggerUi.setup(null, swaggerUiOptions));

module.exports = router;
