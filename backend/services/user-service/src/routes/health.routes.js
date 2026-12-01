/**
 * @openapi
 * /health:
 *   get:
 *     tags: [Health]
 *     summary: Service health check (direct call, port 5001)
 *     description: Returns 200 when the service and MongoDB are up, 503 when the DB is not connected.
 *     servers:
 *       - url: http://localhost:5001
 *     responses:
 *       200: { description: Service is healthy }
 *       503: { description: Database not connected }
 */
const { createHealthRouter } = require('@rs/shared');

module.exports = createHealthRouter('user-service');
