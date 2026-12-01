/**
 * Data for other services: booking summaries (incident-service) and
 * dashboard stats (gateway).
 */
const { ApiError, dates } = require('@rs/shared');
const { Ride, Booking, RIDE_STATUS } = require('../models');

/** When did the ride "end" for this booking? (used for the 2-day incident window) */
function endedAt(booking, ride) {
  return ride.completedAt || ride.cancelledAt || booking.cancelledAt || null;
}

function bookingSummary(booking, ride) {
  return {
    id: booking._id.toString(),
    rideId: booking.rideId,
    riderId: booking.riderId,
    driverId: booking.driverId,
    status: booking.status,
    seats: booking.seats,
    ride: {
      status: ride.status,
      departureAt: ride.departureAt,
      startedAt: ride.startedAt || null,
      completedAt: ride.completedAt || null,
      cancelledAt: ride.cancelledAt || null,
      pickup: ride.pickup.address,
      drop: ride.drop.address,
      vehicleNumber: ride.vehicle?.vehicleNumber,
    },
    endedAt: endedAt(booking, ride),
  };
}

async function getBookingSummary(bookingId) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw ApiError.notFound('Booking not found');
  const ride = await Ride.findById(booking.rideId);
  return bookingSummary(booking, ride);
}

/** A user's bookings as rider OR driver, newest first (incident "pick a booking" list). */
async function listUserBookings(userId, { days }) {
  const since = dates.dayjs().subtract(days, 'day').toDate();
  const bookings = await Booking.find({ $or: [{ riderId: userId }, { driverId: userId }], updatedAt: { $gte: since } })
    .sort({ updatedAt: -1 })
    .limit(100);
  const rides = await Ride.find({ _id: { $in: bookings.map((b) => b.rideId) } });
  const rideById = Object.fromEntries(rides.map((r) => [r._id.toString(), r]));
  return bookings.map((b) => ({ ...bookingSummary(b, rideById[b.rideId]), role: b.riderId === userId ? 'RIDER' : 'DRIVER' }));
}

async function getStats(now = new Date()) {
  const today = dates.inIndia(now);
  const fourteenDaysAgo = today.subtract(13, 'day').startOf('day').toDate();

  const [ridesToday, byStatus, perDay, bookingsByStatus] = await Promise.all([
    Ride.countDocuments({ departureAt: { $gte: today.startOf('day').toDate(), $lte: today.endOf('day').toDate() }, status: { $ne: RIDE_STATUS.CANCELLED } }),
    Ride.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Ride.aggregate([
      { $match: { departureAt: { $gte: fourteenDaysAgo, $lte: today.endOf('day').toDate() }, status: { $ne: RIDE_STATUS.CANCELLED } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$departureAt', timezone: dates.TIMEZONE } }, rides: { $sum: 1 } } },
    ]),
    Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  // 14 days, oldest first, zero-filled (for the "rides per day" chart)
  const perDayMap = Object.fromEntries(perDay.map((d) => [d._id, d.rides]));
  const ridesPerDay = [];
  for (let i = 13; i >= 0; i--) {
    const key = today.subtract(i, 'day').format('YYYY-MM-DD');
    ridesPerDay.push({ date: key, rides: perDayMap[key] || 0 });
  }

  return {
    ridesToday,
    ridesByStatus: Object.fromEntries(byStatus.map((s) => [s._id, s.count])),
    bookingsByStatus: Object.fromEntries(bookingsByStatus.map((s) => [s._id, s.count])),
    ridesPerDay,
  };
}

module.exports = { getBookingSummary, listUserBookings, getStats, bookingSummary };
