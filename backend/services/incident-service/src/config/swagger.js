const path = require('path');
const { buildSwaggerSpec } = require('@rs/shared');
const config = require('./index');

module.exports = buildSwaggerSpec({
  title: 'Incident Service API',
  description:
    `Incident tickets (YYYY-XXXX), ${config.reportingWindowDays}-day reporting window, SLA/ETA per type, timeline, AI priority + summary suggestion, admin queue.\n\n` +
    `SLA hours: ${JSON.stringify(config.slaHours)}`,
  port: config.port,
  apis: [path.join(__dirname, '../routes/*.js').replace(/\\/g, '/')],
});
