/**
 * Swagger helpers. Each service writes @openapi comments above its routes,
 * and swagger-jsdoc turns them into one OpenAPI spec.
 *
 * Docs are served at:
 *   GET /api-docs       -> Swagger UI
 *   GET /api-docs.json  -> raw spec (the gateway reads this to show all services in one UI)
 */
const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');
const { getEnv } = require('../config/env');

function buildSwaggerSpec({ title, description, version = '1.0.0', port, apis, schemas = {} }) {
  return swaggerJsdoc({
    definition: {
      openapi: '3.0.3',
      info: { title, description, version },
      servers: [
        { url: getEnv('GATEWAY_URL', 'http://localhost:5000'), description: 'Through the API gateway (recommended)' },
        { url: `http://localhost:${port}`, description: 'Directly to this service' },
      ],
      components: {
        securitySchemes: {
          bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
          serviceToken: { type: 'apiKey', in: 'header', name: 'x-service-token' },
        },
        schemas: {
          ErrorResponse: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: false },
              message: { type: 'string', example: 'Validation failed' },
              errors: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { field: { type: 'string' }, message: { type: 'string' } },
                },
              },
            },
          },
          ...schemas, // service-specific schemas (User, Vehicle, ...)
        },
      },
    },
    apis,
  });
}

/** Mount Swagger UI. Call this BEFORE helmet (helmet's CSP would block the UI scripts). */
function mountSwagger(app, spec) {
  app.get('/api-docs.json', (req, res) => res.json(spec));
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(spec, { swaggerOptions: { persistAuthorization: true } }));
}

module.exports = { buildSwaggerSpec, mountSwagger };
