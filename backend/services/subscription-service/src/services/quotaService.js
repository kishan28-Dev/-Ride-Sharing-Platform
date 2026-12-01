/**
 * Ride quota (called by ride-service when a rider books / cancels).
 *
 * checkAndConsume(riderId, distanceKm, bookingId, rides)
 *   fails with 403 + code when:
 *     NO_ACTIVE_PLAN       - no active subscription
 *     DISTANCE_OVER_LIMIT  - ride longer than the plan's maxDistancePerRideKm
 *     NO_RIDES_LEFT        - not enough rides left this period
 *
 * refund(riderId, bookingId) gives the rides back (e.g. cancelled in time).
 *
 * Both are safe to call twice with the same bookingId (QuotaUsage is unique
 * per booking), which matters when a network call is retried.
 */
const { ApiError } = require('@rs/shared');
const { Subscription, QuotaUsage, SUBSCRIPTION_STATUS } = require('../models');
const { getActiveSubscription } = require('./subscriptionService');

function quotaResult(sub, usage) {
  return {
    subscriptionId: sub._id.toString(),
    planCode: sub.plan.code,
    discountPercent: sub.plan.discountPercent,
    ridesConsumed: usage.rides,
    ridesLeft: Math.max(0, sub.plan.ridesPerMonth - sub.ridesUsed),
  };
}

async function checkAndConsume({ riderId, distanceKm, bookingId, rides = 1 }, now = new Date()) {
  // Retry of a booking we already counted -> same answer, nothing counted twice
  const existing = await QuotaUsage.findOne({ bookingId });
  if (existing) {
    if (existing.status === 'REFUNDED') throw ApiError.conflict('This booking was already refunded');
    return quotaResult(await Subscription.findById(existing.subscriptionId), existing);
  }

  const sub = await getActiveSubscription(riderId, now);
  if (!sub) throw ApiError.forbidden('You need an active subscription plan to book rides').withCode('NO_ACTIVE_PLAN');

  if (distanceKm > sub.plan.maxDistancePerRideKm) {
    throw ApiError.forbidden(
      `This ride is ${distanceKm} km but your ${sub.plan.name} plan allows up to ${sub.plan.maxDistancePerRideKm} km per ride. Upgrade your plan to book it`
    ).withCode('DISTANCE_OVER_LIMIT');
  }

  // Atomic: only succeeds if enough rides are left. Two bookings at the same
  // moment can never both use the last ride.
  const updated = await Subscription.findOneAndUpdate(
    { _id: sub._id, status: SUBSCRIPTION_STATUS.ACTIVE, ridesUsed: { $lte: sub.plan.ridesPerMonth - rides } },
    { $inc: { ridesUsed: rides } },
    { returnDocument: 'after' }
  );
  if (!updated) {
    const left = Math.max(0, sub.plan.ridesPerMonth - sub.ridesUsed);
    throw ApiError.forbidden(`Not enough rides left in your plan (${left} left, ${rides} needed)`).withCode('NO_RIDES_LEFT');
  }

  try {
    const usage = await QuotaUsage.create({ bookingId, riderId, subscriptionId: sub._id.toString(), rides, distanceKm });
    return quotaResult(updated, usage);
  } catch (err) {
    // Same bookingId sent twice at the same time: undo our count, return the other one
    await Subscription.updateOne({ _id: sub._id }, { $inc: { ridesUsed: -rides } });
    if (err.code === 11000) return checkAndConsume({ riderId, distanceKm, bookingId, rides }, now);
    throw err;
  }
}

async function refund({ riderId, bookingId }) {
  const usage = await QuotaUsage.findOneAndUpdate(
    { bookingId, riderId, status: 'CONSUMED' },
    { status: 'REFUNDED', refundedAt: new Date() },
    { returnDocument: 'after' }
  );
  if (!usage) return { refunded: false, reason: 'Nothing to refund for this booking' };

  // Give the rides back (never below 0). If the subscription already expired this changes nothing useful.
  await Subscription.updateOne({ _id: usage.subscriptionId, ridesUsed: { $gte: usage.rides } }, { $inc: { ridesUsed: -usage.rides } });
  const sub = await Subscription.findById(usage.subscriptionId);
  return { refunded: true, ridesRefunded: usage.rides, ridesLeft: Math.max(0, sub.plan.ridesPerMonth - sub.ridesUsed) };
}

module.exports = { checkAndConsume, refund };
