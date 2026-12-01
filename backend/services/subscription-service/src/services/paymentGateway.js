/**
 * paymentGateway - the ONLY file that talks to Razorpay.
 *
 * Mode (decided from .env):
 *   razorpay - RAZORPAY_KEY_ID + RAZORPAY_KEY_SECRET are set (use TEST keys)
 *   mock     - no keys, not production: fake order ids, signatures checked
 *              with a fixed dev secret. Lets you test everything without an account.
 *   disabled - no keys in production: buying a plan returns 503.
 *
 * Payment check (same for both modes):
 *   signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret)
 * Razorpay Checkout gives the browser { razorpay_order_id, razorpay_payment_id,
 * razorpay_signature }; only someone with the secret can produce a valid signature.
 */
const crypto = require('crypto');
const { ApiError, env } = require('@rs/shared');
const config = require('../config');

const RZP = config.razorpay;
let razorpayClient = null;

function getMode() {
  if (RZP.keyId && RZP.keySecret) return 'razorpay';
  return env.isProduction ? 'disabled' : 'mock';
}

function checkPaymentConfig(logger) {
  const mode = getMode();
  if (mode === 'mock') logger.warn('RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET not set: payments run in MOCK mode (no real Razorpay calls).');
  if (mode === 'disabled') logger.error('Razorpay keys missing in production: plan purchases are disabled.');
}

function getSecret() {
  return getMode() === 'razorpay' ? RZP.keySecret : RZP.mockKeySecret;
}

/** Public key id - the frontend needs it to open Razorpay Checkout. */
function getKeyId() {
  return getMode() === 'razorpay' ? RZP.keyId : RZP.mockKeyId;
}

async function createOrder({ amountPaise, receipt, notes }) {
  const mode = getMode();
  if (mode === 'disabled') throw ApiError.serviceUnavailable('Payments are not configured');

  if (mode === 'mock') {
    return { id: `order_mock_${crypto.randomBytes(8).toString('hex')}`, amount: amountPaise, currency: RZP.currency, gateway: 'mock' };
  }

  if (!razorpayClient) {
    const Razorpay = require('razorpay');
    razorpayClient = new Razorpay({ key_id: RZP.keyId, key_secret: RZP.keySecret });
  }
  try {
    const order = await razorpayClient.orders.create({ amount: amountPaise, currency: RZP.currency, receipt, notes });
    return { id: order.id, amount: order.amount, currency: order.currency, gateway: 'razorpay' };
  } catch (err) {
    const reason = err?.error?.description || err.message;
    throw ApiError.badGateway(`Razorpay could not create the order: ${reason}`);
  }
}

/** Expected signature for an order + payment (also used by the test script). */
function computeSignature(orderId, paymentId, secret = getSecret()) {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

function isSignatureValid(orderId, paymentId, signature) {
  const expected = Buffer.from(computeSignature(orderId, paymentId));
  const received = Buffer.from(String(signature));
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

module.exports = { getMode, checkPaymentConfig, getKeyId, createOrder, computeSignature, isSignatureValid };
