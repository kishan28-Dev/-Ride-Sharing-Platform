/**
 * /internal - service-to-service only (x-service-token). Never forwarded by the gateway.
 */
const express = require('express');
const { validate, requireServiceToken } = require('@rs/shared');
const controller = require('../controllers/internal.controller');
const schemas = require('../validators/vehicle.validators');

const router = express.Router();
router.use(requireServiceToken);

/**
 * @openapi
 * /internal/vehicles/{id}:
 *   get:
 *     tags: [Internal]
 *     summary: Vehicle summary incl. live status (used by ride-service when offering a ride)
 *     security: [{ serviceToken: [] }]
 *     servers: [{ url: 'http://localhost:5002' }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Summary }
 * /internal/stats:
 *   get:
 *     tags: [Internal]
 *     summary: Vehicle counts for the admin dashboard
 *     security: [{ serviceToken: [] }]
 *     servers: [{ url: 'http://localhost:5002' }]
 *     responses:
 *       200: { description: Counts }
 */
router.get('/vehicles/:id', validate(schemas.idParamSchema, 'params'), controller.getVehicle);
router.get('/stats', controller.stats);

module.exports = router;
