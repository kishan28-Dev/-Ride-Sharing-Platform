/**
 * @openapi
 * /health:
 *   get:
 *     tags: [Health]
 *     summary: Service health check (direct call, port 5005)
 *     servers:
 *       - url: http://localhost:5005
 *     responses:
 *       200: { description: Service is healthy }
 *       503: { description: Database not connected }
 */
const { createHealthRouter } = require('@rs/shared');

module.exports = createHealthRouter('incident-service');
