/**
 * Ratings after a completed booking: the rider rates the driver and the
 * driver rates the rider (1-5 stars + optional comment), once each.
 */
const { ApiError } = require('@rs/shared');
const { Booking, Rating, BOOKING_STATUS } = require('../models');

async function rate(userId, { bookingId, stars, comment }) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw ApiError.notFound('Booking not found');

  let direction;
  let toUserId;
  if (booking.riderId === userId) {
    direction = 'RIDER_TO_DRIVER';
    toUserId = booking.driverId;
  } else if (booking.driverId === userId) {
    direction = 'DRIVER_TO_RIDER';
    toUserId = booking.riderId;
  } else {
    throw ApiError.forbidden('You were not part of this booking');
  }
  if (booking.status !== BOOKING_STATUS.COMPLETED) throw ApiError.conflict('You can rate only after the ride is completed');

  try {
    return await Rating.create({ bookingId, rideId: booking.rideId, fromUserId: userId, toUserId, direction, stars, comment });
  } catch (err) {
    if (err.code === 11000) throw ApiError.conflict('You have already rated this booking').withCode('ALREADY_RATED');
    throw err;
  }
}

/** { [userId]: { average, count } } for many users (for search results and lists). */
async function summaries(userIds) {
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return {};
  const rows = await Rating.aggregate([
    { $match: { toUserId: { $in: unique } } },
    { $group: { _id: '$toUserId', average: { $avg: '$stars' }, count: { $sum: 1 } } },
  ]);
  return Object.fromEntries(rows.map((r) => [r._id, { average: Math.round(r.average * 10) / 10, count: r.count }]));
}

async function getUserRatings(userId, limit = 10) {
  const [summary, recent] = await Promise.all([
    summaries([userId]),
    Rating.find({ toUserId: userId }).sort({ createdAt: -1 }).limit(limit),
  ]);
  return {
    userId,
    average: summary[userId]?.average ?? null,
    count: summary[userId]?.count ?? 0,
    recent: recent.map((r) => ({ stars: r.stars, comment: r.comment || null, direction: r.direction, createdAt: r.createdAt })),
  };
}

/** Which of these bookings has this user already rated? -> Set of bookingIds */
async function ratedBookingIds(userId, bookingIds) {
  const rows = await Rating.find({ fromUserId: userId, bookingId: { $in: bookingIds } }, 'bookingId');
  return new Set(rows.map((r) => r.bookingId));
}

module.exports = { rate, summaries, getUserRatings, ratedBookingIds };
