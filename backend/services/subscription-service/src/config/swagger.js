const path = require('path');
const { buildSwaggerSpec } = require('@rs/shared');
const config = require('./index');

module.exports = buildSwaggerSpec({
  title: 'Subscription & Billing Service API',
  description:
    'Plans, Razorpay (test mode) purchases, upgrade / downgrade, ride quota, invoices (PDF) and the driver earnings ledger.\n\n' +
    '**Testing a payment without the frontend:** create an order, then compute ' +
    '`signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret)` (Postman does this automatically, or run ' +
    '`npm run razorpay:sign -- <order_id> <payment_id>`) and call /api/subscriptions/verify. ' +
    'Without Razorpay keys the service runs in MOCK mode with key_secret `' + config.razorpay.mockKeySecret + '`.',
  port: config.port,
  apis: [path.join(__dirname, '../routes/*.js').replace(/\\/g, '/')],
});
