/**
 * subscription-service: plans, subscription, Razorpay, billing, earnings.
 */
import api, { unwrap } from './client';

export const subscriptionApi = {
  listPlans: (includeInactive = false) => unwrap(api.get('/plans', { params: { includeInactive } })),
  getMine: () => unwrap(api.get('/subscriptions/me')),
  createOrder: (planId) => unwrap(api.post('/subscriptions/orders', { planId })),
  /** body = exactly what Razorpay Checkout returned: { razorpay_order_id, razorpay_payment_id, razorpay_signature } */
  verifyPayment: (body) => unwrap(api.post('/subscriptions/verify', body)),
  markFailed: (orderId, reason) => unwrap(api.post(`/subscriptions/orders/${orderId}/fail`, { reason })),
  setAutoRenew: (autoRenew) => unwrap(api.patch('/subscriptions/me/auto-renew', { autoRenew })),
  scheduleDowngrade: (planId) => unwrap(api.post('/subscriptions/me/downgrade', { planId })),
  cancelDowngrade: () => unwrap(api.delete('/subscriptions/me/downgrade')),
};

export const billingApi = {
  listPayments: (params) => unwrap(api.get('/billing/payments', { params })),
};

export const earningsApi = {
  summary: () => unwrap(api.get('/earnings/me')),
  list: (params) => unwrap(api.get('/earnings/me/rides', { params })),
};
