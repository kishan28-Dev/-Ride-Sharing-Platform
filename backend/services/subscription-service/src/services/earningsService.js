/**
 * Driver earnings ledger. ride-service records one row per completed booking.
 * No real payouts - this is only the record shown on the driver's earnings page.
 */
const { dates } = require('@rs/shared');
const { Earning } = require('../models');

const { TIMEZONE, inIndia } = dates;

/** Safe to call twice for the same booking (unique bookingId). */
async function recordEarning(data) {
  try {
    const earning = await Earning.create(data);
    return { earning, created: true };
  } catch (err) {
    if (err.code === 11000) return { earning: await Earning.findOne({ bookingId: data.bookingId }), created: false };
    throw err;
  }
}

async function getSummary(driverId, now = new Date()) {
  const monthStart = inIndia(now).startOf('month').toDate();
  const twelveMonthsAgo = inIndia(now).subtract(11, 'month').startOf('month').toDate();

  const [totals, thisMonth, monthly] = await Promise.all([
    Earning.aggregate([{ $match: { driverId } }, { $group: { _id: null, amount: { $sum: '$amount' }, rides: { $sum: 1 } } }]),
    Earning.aggregate([
      { $match: { driverId, rideDate: { $gte: monthStart } } },
      { $group: { _id: null, amount: { $sum: '$amount' }, rides: { $sum: 1 } } },
    ]),
    // Group by month in Indian time, for the bar chart
    Earning.aggregate([
      { $match: { driverId, rideDate: { $gte: twelveMonthsAgo } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$rideDate', timezone: TIMEZONE } }, amount: { $sum: '$amount' }, rides: { $sum: 1 } } },
    ]),
  ]);

  // Always return 12 months (zeros where there were no rides) so the chart has no gaps
  const byMonth = Object.fromEntries(monthly.map((m) => [m._id, m]));
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const key = inIndia(now).subtract(i, 'month').format('YYYY-MM');
    months.push({ month: key, amount: byMonth[key]?.amount || 0, rides: byMonth[key]?.rides || 0 });
  }

  return {
    totalEarnings: totals[0]?.amount || 0,
    totalRides: totals[0]?.rides || 0,
    thisMonth: { amount: thisMonth[0]?.amount || 0, rides: thisMonth[0]?.rides || 0 },
    monthly: months,
    currency: 'INR',
  };
}

async function listEarnings(driverId, { page, limit }) {
  const [items, total] = await Promise.all([
    Earning.find({ driverId }).sort({ rideDate: -1 }).skip((page - 1) * limit).limit(limit),
    Earning.countDocuments({ driverId }),
  ]);
  return {
    items: items.map((e) => ({
      id: e._id.toString(),
      bookingId: e.bookingId,
      rideId: e.rideId,
      rideDate: e.rideDate,
      route: e.route,
      seats: e.seats,
      distanceKm: e.distanceKm,
      grossFare: e.grossFare,
      discountPercent: e.discountPercent,
      amount: e.amount,
    })),
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
}

module.exports = { recordEarning, getSummary, listEarnings };
