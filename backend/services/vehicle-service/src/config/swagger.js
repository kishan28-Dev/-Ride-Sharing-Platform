const path = require('path');
const { buildSwaggerSpec } = require('@rs/shared');
const config = require('./index');

module.exports = buildSwaggerSpec({
  title: 'Vehicle Service API',
  description:
    'Vehicles, RC / Insurance / PUC upload and **AI document verification** (OCR + Gemini + rules), admin review, daily expiry job.\n\n' +
    `Rules: RC vehicle age <= ${config.rules.rcMaxVehicleAgeYears} years; insurance valid today and policy period >= ${config.rules.insuranceMinPolicyYears} year ` +
    `(warning if < ${config.rules.expiryWarningDays} days left); PUC valid today, period ${config.rules.pucValidityMonths} months.`,
  port: config.port,
  apis: [path.join(__dirname, '../routes/*.js').replace(/\\/g, '/')],
});
