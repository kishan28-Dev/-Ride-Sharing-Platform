/**
 * Booking a seat - the steps, in this order:
 *
 *   1. Rider must be VERIFIED (asked live from user-service)
 *   2. Ride must be bookable (scheduled, not hidden, in the future, not your own)
 *   3. Use up the ride quota (subscription-service checkAndConsume)
 *   4. Reserve the seat ATOMICALLY:
 *        Ride.findOneAndUpdate({ _id, seatsAvailable: { $gte: seats } }, { $inc: { seatsAvailable: -seats } })
 *      MongoDB runs this as one step, so two riders can never get the last seat.
 *   5. Create the booking (a unique index allows one CONFIRMED booking per rider per ride)
 *
 * Our local MongoDB is a single server (no replica set), so multi-document
 * transactions are not available. Instead, if a later step fails we UNDO the
 * earlier ones (give the seat back, refund the quota). This is called a
 * "compensating action".
 */
const crypto = require('crypto');
const mongoose = require('mongoose');
const { ApiError, dates } = require('@rs/shared');
const { Ride, Booking, RIDE_STATUS, BOOKING_STATUS } = require('../models');
const { requireVerifiedUser } = require('./userChecks');
const fareService = require('./fareService');
const clients = require('../clients');
const config = require('../config');
const { toPoint } = require('../utils/geo');
const logger = require('../utils/logger');

const generatePin = () => String(crypto.randomInt(0, 10000)).padStart(4, '0');

async function createBooking(riderId, { rideId, seats, pickup, drop }, now = new Date()) {
  // 1.
  await requireVerifiedUser(riderId);

  // 2.
  const ride = await Ride.findById(rideId);
  if (!ride) throw ApiError.notFound('Ride not found');
  if (ride.driverId === riderId) throw ApiError.conflict('You cannot book your own ride');
  if (ride.status !== RIDE_STATUS.SCHEDULED || ride.hidden || ride.departureAt <= now) {
    throw ApiError.conflict('This ride can no longer be booked').withCode('RIDE_NOT_BOOKABLE');
  }
  if (await Booking.exists({ rideId, riderId, status: BOOKING_STATUS.CONFIRMED })) {
    throw ApiError.conflict('You have already booked this ride').withCode('ALREADY_BOOKED');
  }
  if (ride.seatsAvailable < seats) throw ApiError.conflict(`Only ${ride.seatsAvailable} seat(s) left`).withCode('NO_SEATS');

  // 3. (throws 403 NO_ACTIVE_PLAN / DISTANCE_OVER_LIMIT / NO_RIDES_LEFT)
  const bookingId = new mongoose.Types.ObjectId();
  const quota = await clients.consumeQuota({ riderId, bookingId: bookingId.toString(), distanceKm: ride.route.distanceKm, rides: seats });
  const undoQuota = () => clients.refundQuota({ riderId, bookingId: bookingId.toString() });

  // 4. atomic seat reservation
  const reserved = await Ride.findOneAndUpdate(
    { _id: ride._id, status: RIDE_STATUS.SCHEDULED, hidden: false, seatsAvailable: { $gte: seats } },
    { $inc: { seatsAvailable: -seats } },
    { returnDocument: 'after' }
  );
  if (!reserved) {
    await undoQuota();
    throw ApiError.conflict('Sorry, the seat was just taken by someone else').withCode('NO_SEATS');
  }

  // 5.
  try {
    const booking = await Booking.create({
      _id: bookingId,
      rideId,
      riderId,
      driverId: ride.driverId,
      seats,
      pin: generatePin(),
      fare: fareService.priceForRider(ride.fare.perSeat, seats, quota.discountPercent),
      distanceKm: ride.route.distanceKm,
      subscriptionId: quota.subscriptionId,
      planCode: quota.planCode,
      riderPickup: pickup ? { address: pickup.address, location: toPoint(pickup) } : undefined,
      riderDrop: drop ? { address: drop.address, location: toPoint(drop) } : undefined,
    });
    return { booking, ride: reserved, ridesLeft: quota.ridesLeft };
  } catch (err) {
    // Undo steps 3 and 4
    await Ride.updateOne({ _id: ride._id }, { $inc: { seatsAvailable: seats } });
    await undoQuota();
    if (err.code === 11000) throw ApiError.conflict('You have already booked this ride').withCode('ALREADY_BOOKED');
    throw err;
  }
}

/**
 * Rider cancels. The seat always goes back to the ride. The ride quota is
 * refunded only if cancelled at least `freeCancelCutoffHours` before departure.
 */
async function cancelBooking(riderId, bookingId, reason, now = new Date()) {
  const booking = await Booking.findById(bookingId);
  if (!booking || booking.riderId !== riderId) throw ApiError.notFound('Booking not found');
  const ride = await Ride.findById(booking.rideId);
  if (booking.status !== BOOKING_STATUS.CONFIRMED || ride.status !== RIDE_STATUS.SCHEDULED) {
    throw ApiError.conflict('This booking can no longer be cancelled');
  }

  // Atomic status change, so a double click cannot cancel (and refund) twice
  const cancelled = await Booking.findOneAndUpdate(
    { _id: booking._id, status: BOOKING_STATUS.CONFIRMED },
    { status: BOOKING_STATUS.CANCELLED_BY_RIDER, cancelledAt: now, cancelReason: reason },
    { returnDocument: 'after' }
  );
  if (!cancelled) throw ApiError.conflict('This booking was already cancelled');

  await Ride.updateOne({ _id: ride._id }, { $inc: { seatsAvailable: booking.seats } });

  const freeUntil = dates.dayjs(ride.departureAt).subtract(config.booking.freeCancelCutoffHours, 'hour');
  let quotaRefunded = false;
  if (!dates.dayjs(now).isAfter(freeUntil)) {
    const refund = await clients.refundQuota({ riderId, bookingId: booking._id.toString() });
    quotaRefunded = Boolean(refund.refunded);
  } else {
    logger.info(`Booking ${bookingId} cancelled after the free-cancel cutoff: quota not refunded`);
  }
  cancelled.quotaRefunded = quotaRefunded;
  await cancelled.save();
  return { booking: cancelled, ride, quotaRefunded };
}

const RIDER_TABS = {
  upcoming: [BOOKING_STATUS.CONFIRMED],
  completed: [BOOKING_STATUS.COMPLETED, BOOKING_STATUS.NO_SHOW],
  cancelled: [BOOKING_STATUS.CANCELLED_BY_RIDER, BOOKING_STATUS.CANCELLED_BY_DRIVER],
};

async function listMyBookings(riderId, { tab, page, limit }) {
  const filter = { riderId, status: { $in: RIDER_TABS[tab] } };
  const [bookings, total] = await Promise.all([
    Booking.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Booking.countDocuments(filter),
  ]);
  const rides = await Ride.find({ _id: { $in: bookings.map((b) => b.rideId) } });
  const rideById = Object.fromEntries(rides.map((r) => [r._id.toString(), r]));
  // Upcoming: soonest departure first
  if (tab === 'upcoming') bookings.sort((a, b) => rideById[a.rideId].departureAt - rideById[b.rideId].departureAt);
  return { bookings, rideById, page, limit, total, totalPages: Math.ceil(total / limit) };
}

/** A booking for its rider or its driver. Returns the viewer role. */
async function getBookingForUser(bookingId, userId) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw ApiError.notFound('Booking not found');
  let viewer = null;
  if (booking.riderId === userId) viewer = 'RIDER';
  else if (booking.driverId === userId) viewer = 'DRIVER';
  else throw ApiError.forbidden('This is not your booking');
  return { booking, ride: await Ride.findById(booking.rideId), viewer };
}

module.exports = { createBooking, cancelBooking, listMyBookings, getBookingForUser, generatePin };
