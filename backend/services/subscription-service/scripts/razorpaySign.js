/**
 * Test helper: prints the Razorpay signature for an order, so you can call
 * POST /api/subscriptions/verify from Postman/Swagger without the frontend.
 *
 *   npm run razorpay:sign -- <order_id> [payment_id]
 *
 * Uses RAZORPAY_KEY_SECRET from .env, or the mock secret when no keys are set
 * (exactly like the service does). Never use this with LIVE keys.
 */
const crypto = require('crypto');
require('@rs/shared'); // loads .env
const config = require('../src/config');

const [orderId, paymentId = `pay_test_${crypto.randomBytes(6).toString('hex')}`] = process.argv.slice(2);
if (!orderId) {
  console.error('Usage: npm run razorpay:sign -- <order_id> [payment_id]');
  process.exit(1);
}

const usingKeys = Boolean(config.razorpay.keyId && config.razorpay.keySecret);
const secret = usingKeys ? config.razorpay.keySecret : config.razorpay.mockKeySecret;
const signature = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');

console.log(`Mode: ${usingKeys ? 'razorpay (test keys)' : 'mock'}\nBody for POST /api/subscriptions/verify:\n`);
console.log(JSON.stringify({ razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature }, null, 2));
