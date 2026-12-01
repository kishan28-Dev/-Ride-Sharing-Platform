/**
 * Models of ride-service.
 *
 *   Ride     - a trip offered by a driver (status SCHEDULED -> STARTED -> COMPLETED / CANCELLED)
 *   Booking  - a rider's seat(s) on a ride
 *              (CONFIRMED -> COMPLETED / CANCELLED_BY_RIDER / CANCELLED_BY_DRIVER / NO_SHOW)
 *   Rating   - rider <-> driver rating after a completed booking
 *
 * Locations are GeoJSON points: { type: 'Point', coordinates: [lng, lat] }
 * (MongoDB wants longitude FIRST).
 */
const mongoose = require('mongoose');
const config = require('../config');

const pointSchema = new mongoose.Schema(
  { type: { type: String, enum: ['Point'], default: 'Point' }, coordinates: { type: [Number], required: true } },
  { _id: false }
);
const placeSchema = new mongoose.Schema({ address: { type: String, required: true }, location: { type: pointSchema, required: true } }, { _id: false });

// ---------- Ride ----------
const RIDE_STATUS = Object.freeze({ SCHEDULED: 'SCHEDULED', STARTED: 'STARTED', COMPLETED: 'COMPLETED', CANCELLED: 'CANCELLED' });

const rideSchema = new mongoose.Schema(
  {
    driverId: { type: String, required: true, index: true },
    vehicleId: { type: String, required: true, index: true },
    vehicle: { vehicleNumber: String, make: String, model: String, color: String, type: { type: String, enum: Object.keys(config.fare.perKmRate) }, seats: Number },

    pickup: { type: placeSchema, required: true },
    drop: { type: placeSchema, required: true },
    departureAt: { type: Date, required: true, index: true },

    seatsOffered: { type: Number, required: true, min: 1 },
    seatsAvailable: { type: Number, required: true, min: 0 }, // changed only with atomic $inc

    route: {
      distanceKm: Number,
      durationMin: Number,
      source: { type: String, enum: ['OSRM', 'ESTIMATE'] }, // ESTIMATE = OSRM was unreachable
      geometry: { type: { type: String }, coordinates: [[Number]] }, // GeoJSON LineString for the map
    },
    fare: { baseFare: Number, perKmRate: Number, distanceKm: Number, perSeat: Number },

    recurringDays: [{ type: String, enum: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] }],
    seriesId: String, // rides created together from one recurring offer
    notes: String,

    status: { type: String, enum: Object.values(RIDE_STATUS), default: RIDE_STATUS.SCHEDULED, index: true },
    startedAt: Date,
    completedAt: Date,
    cancelledAt: Date,
    cancelReason: String,

    // Hidden from search while the vehicle is not ACTIVE (e.g. a document expired)
    hidden: { type: Boolean, default: false },
    hiddenReason: String,
  },
  { timestamps: true }
);
// 2dsphere indexes make the geo search ($geoNear) fast
rideSchema.index({ 'pickup.location': '2dsphere' });
rideSchema.index({ 'drop.location': '2dsphere' });

// ---------- Booking ----------
const BOOKING_STATUS = Object.freeze({
  CONFIRMED: 'CONFIRMED',
  COMPLETED: 'COMPLETED',
  CANCELLED_BY_RIDER: 'CANCELLED_BY_RIDER',
  CANCELLED_BY_DRIVER: 'CANCELLED_BY_DRIVER',
  NO_SHOW: 'NO_SHOW', // rider never boarded (PIN not entered) when the ride ended
});

const bookingSchema = new mongoose.Schema(
  {
    rideId: { type: String, required: true, index: true },
    riderId: { type: String, required: true, index: true },
    driverId: { type: String, required: true, index: true },
    seats: { type: Number, required: true, min: 1 },
    status: { type: String, enum: Object.values(BOOKING_STATUS), default: BOOKING_STATUS.CONFIRMED },

    pin: { type: String, required: true }, // 4 digits, shown only to the rider
    pinAttempts: { type: Number, default: 0 },
    boardedAt: Date,

    fare: { perSeat: Number, seats: Number, gross: Number, discountPercent: Number, discount: Number, total: Number },
    distanceKm: Number,
    subscriptionId: String,
    planCode: String,

    riderPickup: placeSchema, // where the rider searched from (optional)
    riderDrop: placeSchema,

    completedAt: Date,
    cancelledAt: Date,
    cancelReason: String,
    quotaRefunded: { type: Boolean, default: false },
    earningRecorded: { type: Boolean, default: false },
  },
  { timestamps: true }
);
// One CONFIRMED booking per rider per ride (MongoDB enforces it)
bookingSchema.index({ rideId: 1, riderId: 1 }, { unique: true, partialFilterExpression: { status: 'CONFIRMED' }, name: 'one_active_booking_per_ride' });

// ---------- Rating ----------
const ratingSchema = new mongoose.Schema(
  {
    bookingId: { type: String, required: true },
    rideId: String,
    fromUserId: { type: String, required: true },
    toUserId: { type: String, required: true, index: true },
    direction: { type: String, enum: ['RIDER_TO_DRIVER', 'DRIVER_TO_RIDER'], required: true },
    stars: { type: Number, required: true, min: 1, max: 5 },
    comment: String,
  },
  { timestamps: true }
);
ratingSchema.index({ bookingId: 1, fromUserId: 1 }, { unique: true }); // rate once per booking

module.exports = {
  Ride: mongoose.model('Ride', rideSchema),
  Booking: mongoose.model('Booking', bookingSchema),
  Rating: mongoose.model('Rating', ratingSchema),
  RIDE_STATUS,
  BOOKING_STATUS,
};
