/**
 * Models of subscription-service.
 *
 *   Plan          - Basic / Standard / Premium (admin can edit)
 *   Subscription  - a rider's 30-day plan period (max ONE active per rider)
 *   Payment       - one Razorpay order (NEW / UPGRADE / RENEWAL) + invoice number
 *   QuotaUsage    - one row per booking that used a ride from the quota (for refunds)
 *   Earning       - driver earnings ledger, one row per completed booking
 *   Counter       - atomic counters (invoice numbers per year)
 */
const mongoose = require('mongoose');

// ---------- Plan ----------
const planSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true }, // BASIC | STANDARD | PREMIUM
    name: { type: String, required: true },
    description: String,
    price: { type: Number, required: true, min: 1 }, // rupees per 30 days
    ridesPerMonth: { type: Number, required: true, min: 1 },
    maxDistancePerRideKm: { type: Number, required: true, min: 1 },
    discountPercent: { type: Number, required: true, min: 0, max: 100 },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// The plan as it was when bought. Editing a plan later does NOT change running subscriptions.
const planSnapshotSchema = new mongoose.Schema(
  { planId: String, code: String, name: String, price: Number, ridesPerMonth: Number, maxDistancePerRideKm: Number, discountPercent: Number },
  { _id: false }
);

// ---------- Subscription ----------
const SUBSCRIPTION_STATUS = Object.freeze({ ACTIVE: 'ACTIVE', EXPIRED: 'EXPIRED', CANCELLED: 'CANCELLED' });

const subscriptionSchema = new mongoose.Schema(
  {
    riderId: { type: String, required: true, index: true },
    plan: { type: planSnapshotSchema, required: true },
    status: { type: String, enum: Object.values(SUBSCRIPTION_STATUS), default: SUBSCRIPTION_STATUS.ACTIVE },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true, index: true },
    ridesUsed: { type: Number, default: 0, min: 0 },
    autoRenew: { type: Boolean, default: false },
    scheduledDowngrade: planSnapshotSchema, // applied at the next renewal
    reminderSentAt: Date,
    expiredAt: Date,
    renewalPaymentId: String, // pending renewal order created when it expired
  },
  { timestamps: true }
);
// MongoDB itself guarantees ONE active subscription per rider
subscriptionSchema.index({ riderId: 1 }, { unique: true, partialFilterExpression: { status: 'ACTIVE' }, name: 'one_active_per_rider' });

// ---------- Payment ----------
const PAYMENT_STATUS = Object.freeze({ CREATED: 'CREATED', PAID: 'PAID', FAILED: 'FAILED' });
const PAYMENT_PURPOSE = Object.freeze({ NEW: 'NEW', UPGRADE: 'UPGRADE', RENEWAL: 'RENEWAL' });

const paymentSchema = new mongoose.Schema(
  {
    riderId: { type: String, required: true, index: true },
    purpose: { type: String, enum: Object.values(PAYMENT_PURPOSE), required: true },
    plan: { type: planSnapshotSchema, required: true }, // plan being bought / upgraded to
    subscriptionId: String, // existing subscription (UPGRADE)
    amountPaise: { type: Number, required: true }, // Razorpay works in paise (1 rupee = 100 paise)
    currency: { type: String, default: 'INR' },
    proration: { fromPlanCode: String, remainingDays: Number, priceDifference: Number, periodEnd: Date },

    gateway: { type: String, enum: ['razorpay', 'mock'] },
    razorpayOrderId: { type: String, required: true, unique: true },
    razorpayPaymentId: String,
    status: { type: String, enum: Object.values(PAYMENT_STATUS), default: PAYMENT_STATUS.CREATED, index: true },
    failureReason: String,
    paidAt: Date,

    invoiceNumber: { type: String, unique: true, sparse: true }, // INV-2026-000001
    billedTo: { name: String, email: String, phone: String },
  },
  { timestamps: true }
);

// ---------- QuotaUsage ----------
const quotaUsageSchema = new mongoose.Schema(
  {
    bookingId: { type: String, required: true, unique: true }, // makes consume/refund safe to retry
    riderId: { type: String, required: true },
    subscriptionId: { type: String, required: true },
    rides: { type: Number, required: true, min: 1 },
    distanceKm: Number,
    status: { type: String, enum: ['CONSUMED', 'REFUNDED'], default: 'CONSUMED' },
    refundedAt: Date,
  },
  { timestamps: true }
);

// ---------- Earning ----------
const earningSchema = new mongoose.Schema(
  {
    driverId: { type: String, required: true, index: true },
    bookingId: { type: String, required: true, unique: true }, // a booking is paid out once
    rideId: { type: String, required: true },
    riderId: String,
    seats: Number,
    distanceKm: Number,
    grossFare: Number, // rupees before the rider's plan discount
    discountPercent: Number,
    amount: { type: Number, required: true }, // rupees the driver earned
    rideDate: { type: Date, required: true, index: true },
    route: { from: String, to: String },
  },
  { timestamps: true }
);

// ---------- Counter ----------
const counterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } });

module.exports = {
  Plan: mongoose.model('Plan', planSchema),
  Subscription: mongoose.model('Subscription', subscriptionSchema),
  Payment: mongoose.model('Payment', paymentSchema),
  QuotaUsage: mongoose.model('QuotaUsage', quotaUsageSchema),
  Earning: mongoose.model('Earning', earningSchema),
  Counter: mongoose.model('Counter', counterSchema),
  SUBSCRIPTION_STATUS,
  PAYMENT_STATUS,
  PAYMENT_PURPOSE,
};
