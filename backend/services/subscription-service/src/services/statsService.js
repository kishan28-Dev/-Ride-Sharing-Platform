/**
 * Numbers for the admin dashboard.
 */
const { dates } = require('@rs/shared');
const { Subscription, Payment, Earning, SUBSCRIPTION_STATUS, PAYMENT_STATUS } = require('../models');

async function getStats(now = new Date()) {
  const monthStart = dates.inIndia(now).startOf('month').toDate();
  const [active, byPlan, revenue, paymentsByStatus, earnings] = await Promise.all([
    Subscription.countDocuments({ status: SUBSCRIPTION_STATUS.ACTIVE, endAt: { $gt: now } }),
    Subscription.aggregate([
      { $match: { status: SUBSCRIPTION_STATUS.ACTIVE, endAt: { $gt: now } } },
      { $group: { _id: '$plan.code', count: { $sum: 1 } } },
    ]),
    Payment.aggregate([
      { $match: { status: PAYMENT_STATUS.PAID, paidAt: { $gte: monthStart } } },
      { $group: { _id: null, paise: { $sum: '$amountPaise' }, count: { $sum: 1 } } },
    ]),
    Payment.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Earning.aggregate([{ $group: { _id: null, amount: { $sum: '$amount' }, rides: { $sum: 1 } } }]),
  ]);

  return {
    activeSubscriptions: active,
    byPlan: Object.fromEntries(byPlan.map((p) => [p._id, p.count])), // for the plan-split chart
    revenueThisMonth: (revenue[0]?.paise || 0) / 100,
    paymentsThisMonth: revenue[0]?.count || 0,
    paymentsByStatus: Object.fromEntries(paymentsByStatus.map((p) => [p._id, p.count])),
    driverEarningsTotal: earnings[0]?.amount || 0,
    completedPaidRides: earnings[0]?.rides || 0,
  };
}

module.exports = { getStats };
