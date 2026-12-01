/**
 * Turn rides and bookings into the objects we send to clients.
 * The ride PIN is included ONLY when the rider of that booking asks.
 */
const { fromPoint } = require('./geo');
const config = require('../config');

function place(p) {
  return p ? { address: p.address, ...fromPoint(p.location) } : null;
}

function toRideResponse(ride, { driver, rating, includeGeometry = true } = {}) {
  return {
    id: ride._id.toString(),
    driverId: ride.driverId,
    driver: driver ? { id: driver.id, name: driver.name, rating: rating || { average: null, count: 0 } } : undefined,
    vehicleId: ride.vehicleId,
    vehicle: ride.vehicle,
    pickup: place(ride.pickup),
    drop: place(ride.drop),
    departureAt: ride.departureAt,
    seatsOffered: ride.seatsOffered,
    seatsAvailable: ride.seatsAvailable,
    route: {
      distanceKm: ride.route.distanceKm,
      durationMin: ride.route.durationMin,
      source: ride.route.source,
      geometry: includeGeometry ? ride.route.geometry : undefined,
    },
    fare: ride.fare,
    recurringDays: ride.recurringDays,
    seriesId: ride.seriesId || null,
    notes: ride.notes || null,
    status: ride.status,
    hidden: ride.hidden,
    hiddenReason: ride.hiddenReason || null,
    startedAt: ride.startedAt || null,
    completedAt: ride.completedAt || null,
    cancelledAt: ride.cancelledAt || null,
    cancelReason: ride.cancelReason || null,
  };
}

/** Free-cancel deadline: departure minus the cutoff (config.booking.freeCancelCutoffHours). */
function cancellationInfo(booking, ride, now = new Date()) {
  const freeCancelUntil = new Date(ride.departureAt.getTime() - config.booking.freeCancelCutoffHours * 3600 * 1000);
  const canCancel = booking.status === 'CONFIRMED' && ride.status === 'SCHEDULED';
  return { canCancel, freeCancelUntil, quotaWillBeRefunded: canCancel && now <= freeCancelUntil };
}

/**
 * viewer: 'RIDER' (owner of the booking - sees the PIN) or 'DRIVER' (sees the rider, not the PIN)
 */
function toBookingResponse(booking, { ride, viewer, rider, driver, rated } = {}) {
  const response = {
    id: booking._id.toString(),
    rideId: booking.rideId,
    riderId: booking.riderId,
    driverId: booking.driverId,
    seats: booking.seats,
    status: booking.status,
    fare: booking.fare,
    distanceKm: booking.distanceKm,
    planCode: booking.planCode || null,
    boarded: Boolean(booking.boardedAt),
    boardedAt: booking.boardedAt || null,
    riderPickup: place(booking.riderPickup),
    riderDrop: place(booking.riderDrop),
    createdAt: booking.createdAt,
    completedAt: booking.completedAt || null,
    cancelledAt: booking.cancelledAt || null,
    cancelReason: booking.cancelReason || null,
    quotaRefunded: booking.quotaRefunded,
  };
  if (viewer === 'RIDER') {
    // The PIN is only useful before boarding
    response.pin = booking.status === 'CONFIRMED' && !booking.boardedAt ? booking.pin : null;
    if (driver) response.driver = { id: driver.id, name: driver.name, phone: booking.status === 'CONFIRMED' ? driver.phone : undefined };
  }
  if (viewer === 'DRIVER' && rider) response.rider = { id: rider.id, name: rider.name, phone: booking.status === 'CONFIRMED' ? rider.phone : undefined };
  if (ride) {
    response.ride = toRideResponse(ride, { includeGeometry: false });
    response.cancellation = cancellationInfo(booking, ride);
  }
  if (rated !== undefined) response.canRate = booking.status === 'COMPLETED' && !rated;
  return response;
}

module.exports = { toRideResponse, toBookingResponse, cancellationInfo, place };
