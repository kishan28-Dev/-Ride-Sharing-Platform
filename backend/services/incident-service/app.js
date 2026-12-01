/**
 * Builds the Express app (no port, no DB). Tests import this file directly.
 */
const express = require('express');
const { applyCommonMiddleware, mountSwagger, notFoundHandler, createErrorHandler } = require('@rs/shared');
const swaggerSpec = require('./src/config/swagger');
const routes = require('./src/routes');
const logger = require('./src/utils/logger');

const app = express();

mountSwagger(app, swaggerSpec); // before helmet (its CSP blocks the Swagger UI scripts)
applyCommonMiddleware(app);

app.use(routes);

app.use(notFoundHandler);
app.use(createErrorHandler(logger));

module.exports = app;
