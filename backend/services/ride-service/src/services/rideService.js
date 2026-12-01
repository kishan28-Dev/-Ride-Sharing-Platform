/**
 * Rides from the driver's side: fare preview, offer, list, start (PIN), end,
 * cancel, and hiding rides when the vehicle stops being ACTIVE.
 */
const crypto = require('crypto');
const { ApiError, dates } = require('@rs/shared');
const { Ride, Booking, RIDE_STATUS, BOOKING_STATUS } = require('../models');
const fareService = require('./fareService');
const { requireVerifiedUser } = require('./userChecks');
const clients = require('../clients');
const config = require('../config');
const { toPoint } = require('../utils/geo');
const logger = require('../utils/logger');

const { dayjs } = dates;
const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']; // dayjs .day(): 0 = Sunday

// ---------- fare preview ----------

async function farePreview({ pickup, drop, vehicleType, vehicleId }) {
  let type = vehicleType;
  if (vehicleId) type = (await clients.getVehicle(vehicleId)).type;
  if (!type) throw ApiError.badRequest('Send vehicleId or vehicleType');
  const route = await fareService.getRoute(pickup, drop);
  return { route, fare: fareService.calculateFare(route.distanceKm, type), vehicleType: type };
}

// ---------- offer ----------

/**
 * All departure times for an offer. One-off: just departureAt.
 * Recurring (e.g. MON-FRI): departureAt + every matching weekday in the next
 * `recurringWeeks` weeks, at the same Indian clock time.
 */
function departureTimes(departureAt, recurringDays = []) {
  if (recurringDays.length === 0) return [departureAt];
  const first = dates.inIndia(departureAt);
  const times = [departureAt];
  for (let i = 1; i < config.offer.recurringWeeks * 7; i++) {
    const day = first.add(i, 'day');
    if (recurringDays.includes(WEEKDAYS[day.day()])) times.push(day.toDate());
  }
  return times;
}

async function offerRide(driverId, body, now = new Date()) {
  await requireVerifiedUser(driverId);

  const vehicle = await clients.getVehicle(body.vehicleId);
  if (vehicle.driverId !== driverId) throw ApiError.forbidden('This is not your vehicle');
  if (!vehicle.isActive) {
    throw ApiError.conflict(`Vehicle is not ACTIVE (${vehicle.statusReason || vehicle.status}). All 3 documents must be approved`).withCode('VEHICLE_NOT_ACTIVE');
  }
  if (body.seats > vehicle.seats - 1) {
    throw ApiError.badRequest('Validation failed', [{ field: 'seats', message: `This vehicle can offer at most ${vehicle.seats - 1} seat(s)` }]);
  }

  const earliest = dayjs(now).add(config.offer.minMinutesBeforeDeparture, 'minute');
  const latest = dayjs(now).add(config.offer.maxDaysAhead, 'day');
  if (dayjs(body.departureAt).isBefore(earliest)) {
    throw ApiError.badRequest('Validation failed', [{ field: 'departureAt', message: `Departure must be at least ${config.offer.minMinutesBeforeDeparture} minutes from now` }]);
  }
  if (dayjs(body.departureAt).isAfter(latest)) {
    throw ApiError.badRequest('Validation failed', [{ field: 'departureAt', message: `Departure must be within ${config.offer.maxDaysAhead} days` }]);
  }

  const route = await fareService.getRoute(body.pickup, body.drop);
  if (route.distanceKm < config.offer.minDistanceKm || route.distanceKm > config.offer.maxDistanceKm) {
    throw ApiError.badRequest(`Route must be between ${config.offer.minDistanceKm} and ${config.offer.maxDistanceKm} km (this one is ${route.distanceKm} km)`);
  }
  const fare = fareService.calculateFare(route.distanceKm, vehicle.type);

  // The driver cannot be in two rides at once
  const times = departureTimes(body.departureAt, body.recurringDays);
  const gapMs = config.offer.overlapMinutes * 60 * 1000;
  const clash = await Ride.findOne({
    driverId,
    status: { $in: [RIDE_STATUS.SCHEDULED, RIDE_STATUS.STARTED] },
    $or: times.map((t) => ({ departureAt: { $gt: new Date(t.getTime() - gapMs), $lt: new Date(t.getTime() + gapMs) } })),
  });
  if (clash) {
    throw ApiError.conflict(`You already have a ride at ${dates.inIndia(clash.departureAt).format('DD MMM, hh:mm A')} (rides must be ${config.offer.overlapMinutes} min apart)`).withCode('RIDE_OVERLAP');
  }

  const seriesId = times.length > 1 ? crypto.randomUUID() : undefined;
  const rides = await Ride.insertMany(
    times.map((departureAt) => ({
      driverId,
      vehicleId: vehicle.id,
      vehicle: { vehicleNumber: vehicle.vehicleNumber, make: vehicle.make, model: vehicle.model, color: vehicle.color, type: vehicle.type, seats: vehicle.seats },
      pickup: { address: body.pickup.address, location: toPoint(body.pickup) },
      drop: { address: body.drop.address, location: toPoint(body.drop) },
      departureAt,
      seatsOffered: body.seats,
      seatsAvailable: body.seats,
      route,
      fare,
      recurringDays: body.recurringDays,
      seriesId,
      notes: body.notes,
    }))
  );
  return rides;
}

// ---------- read ----------

async function getRide(rideId) {
  const ride = await Ride.findById(rideId);
  if (!ride) throw ApiError.notFound('Ride not found');
  return ride;
}

async function getOwnRide(rideId, driverId) {
  const ride = await getRide(rideId);
  if (ride.driverId !== driverId) throw ApiError.forbidden('This is not your ride');
  return ride;
}

const TAB_FILTERS = {
  upcoming: { status: RIDE_STATUS.SCHEDULED },
  ongoing: { status: RIDE_STATUS.STARTED },
  completed: { status: RIDE_STATUS.COMPLETED },
  cancelled: { status: RIDE_STATUS.CANCELLED },
};

async function listDriverRides(driverId, { tab, page, limit }) {
  const filter = { driverId, ...TAB_FILTERS[tab] };
  const sort = tab === 'upcoming' || tab === 'ongoing' ? { departureAt: 1 } : { departureAt: -1 };
  const [rides, total] = await Promise.all([Ride.find(filter).sort(sort).skip((page - 1) * limit).limit(limit), Ride.countDocuments(filter)]);
  const bookings = await Booking.find({ rideId: { $in: rides.map((r) => r._id.toString()) } }).sort({ createdAt: 1 });
  return { rides, bookings, page, limit, total, totalPages: Math.ceil(total / limit) };
}

// ---------- start / end / cancel ----------

/**
 * Driver enters the PIN shown on a rider's phone. The first correct PIN
 * starts the ride; the same endpoint marks further riders as boarded.
 */
async function startRide(rideId, driverId, { bookingId, pin }, now = new Date()) {
  const ride = await getOwnRide(rideId, driverId);
  if (![RIDE_STATUS.SCHEDULED, RIDE_STATUS.STARTED].includes(ride.status)) throw ApiError.conflict(`Ride is ${ride.status}`);
  if (ride.hidden) throw ApiError.conflict(`This ride is on hold: ${ride.hiddenReason}`).withCode('RIDE_ON_HOLD');

  const opensAt = dayjs(ride.departureAt).subtract(config.booking.startWindowMinutes, 'minute');
  if (ride.status === RIDE_STATUS.SCHEDULED && dayjs(now).isBefore(opensAt)) {
    throw ApiError.conflict(`You can start this ride from ${dates.inIndia(opensAt).format('DD MMM, hh:mm A')}`).withCode('TOO_EARLY');
  }

  const booking = await Booking.findOne({ _id: bookingId, rideId });
  if (!booking || booking.status !== BOOKING_STATUS.CONFIRMED) throw ApiError.notFound('No confirmed booking with this id on this ride');
  if (booking.boardedAt) throw ApiError.conflict('This rider is already on board');
  if (booking.pinAttempts >= config.booking.pinMaxAttempts) throw ApiError.tooManyRequests('Too many wrong PINs for this booking').withCode('PIN_LOCKED');

  if (booking.pin !== pin) {
    booking.pinAttempts += 1;
    await booking.save();
    const left = config.booking.pinMaxAttempts - booking.pinAttempts;
    throw ApiError.badRequest(`Wrong PIN. ${left} ${left === 1 ? 'try' : 'tries'} left`).withCode('WRONG_PIN');
  }

  booking.boardedAt = now;
  await booking.save();
  if (ride.status === RIDE_STATUS.SCHEDULED) {
    ride.status = RIDE_STATUS.STARTED;
    ride.startedAt = now;
    await ride.save();
  }
  return { ride, booking };
}

/** Send one completed booking to the earnings ledger (subscription-service). */
async function recordEarningFor(booking, ride) {
  const ok = await clients.recordEarning({
    driverId: booking.driverId,
    bookingId: booking._id.toString(),
    rideId: ride._id.toString(),
    riderId: booking.riderId,
    seats: booking.seats,
    distanceKm: booking.distanceKm,
    grossFare: booking.fare.gross,
    discountPercent: booking.fare.discountPercent,
    amount: booking.fare.total,
    rideDate: ride.completedAt || ride.departureAt,
    route: { from: ride.pickup.address, to: ride.drop.address },
  });
  if (ok) await Booking.updateOne({ _id: booking._id }, { earningRecorded: true });
  return ok;
}

/**
 * End the ride: boarded riders -> COMPLETED (+ earning recorded),
 * riders who never boarded -> NO_SHOW (their ride quota is not refunded).
 */
async function endRide(rideId, driverId, now = new Date()) {
  const ride = await getOwnRide(rideId, driverId);
  if (ride.status !== RIDE_STATUS.STARTED) throw ApiError.conflict('Only a started ride can be ended');

  ride.status = RIDE_STATUS.COMPLETED;
  ride.completedAt = now;
  await ride.save();

  const bookings = await Booking.find({ rideId, status: BOOKING_STATUS.CONFIRMED });
  let completed = 0;
  let noShows = 0;
  let earningsRecorded = 0;
  for (const booking of bookings) {
    if (booking.boardedAt) {
      booking.status = BOOKING_STATUS.COMPLETED;
      booking.completedAt = now;
      await booking.save();
      completed++;
      if (await recordEarningFor(booking, ride)) earningsRecorded++;
    } else {
      booking.status = BOOKING_STATUS.NO_SHOW;
      await booking.save();
      noShows++;
    }
  }
  return { ride, summary: { completed, noShows, earningsRecorded } };
}

/** Driver cancels: every confirmed rider gets their ride quota back. */
async function cancelRide(rideId, driverId, reason, now = new Date()) {
  const ride = await getOwnRide(rideId, driverId);
  if (ride.status !== RIDE_STATUS.SCHEDULED) throw ApiError.conflict('Only a scheduled ride can be cancelled');

  ride.status = RIDE_STATUS.CANCELLED;
  ride.cancelledAt = now;
  ride.cancelReason = reason;
  await ride.save();

  const bookings = await Booking.find({ rideId, status: BOOKING_STATUS.CONFIRMED });
  for (const booking of bookings) {
    booking.status = BOOKING_STATUS.CANCELLED_BY_DRIVER;
    booking.cancelledAt = now;
    booking.cancelReason = reason;
    const refund = await clients.refundQuota({ riderId: booking.riderId, bookingId: booking._id.toString() });
    booking.quotaRefunded = Boolean(refund.refunded);
    await booking.save();
  }
  return { ride, cancelledBookings: bookings.length };
}

// ---------- vehicle status (from vehicle-service) ----------

/** Vehicle not ACTIVE -> hide its future rides from search; ACTIVE again -> show them. */
async function setVehicleVisibility(vehicleId, status, now = new Date()) {
  const active = status === 'ACTIVE';
  const filter = { vehicleId, status: RIDE_STATUS.SCHEDULED, departureAt: { $gt: now } };
  const update = active
    ? { hidden: false, $unset: { hiddenReason: 1 } }
    : { hidden: true, hiddenReason: `Vehicle is ${status} (a document is missing or expired)` };
  const result = await Ride.updateMany(active ? { ...filter, hidden: true } : filter, update);
  logger.info(`Vehicle ${vehicleId} is ${status}: ${result.modifiedCount} future ride(s) ${active ? 'shown again' : 'hidden'}`);
  return { ridesUpdated: result.modifiedCount };
}

module.exports = {
  farePreview,
  departureTimes,
  offerRide,
  getRide,
  getOwnRide,
  listDriverRides,
  startRide,
  endRide,
  cancelRide,
  recordEarningFor,
  setVehicleVisibility,
};
