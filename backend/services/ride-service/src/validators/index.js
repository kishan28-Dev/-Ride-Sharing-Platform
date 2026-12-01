/**
 * Zod schemas for ride-service.
 */
const { z } = require('zod');
const config = require('../config');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const idParamSchema = z.object({ id: objectId });

const lat = z.coerce.number().min(-90).max(90);
const lng = z.coerce.number().min(-180).max(180);

// A place picked on the map: address text + coordinates
const place = z.object({
  address: z.string().trim().min(3, 'Address is required').max(200),
  lat,
  lng,
});

const vehicleType = z.enum(Object.keys(config.fare.perKmRate));
const weekday = z.enum(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']);

const farePreviewSchema = z
  .object({ pickup: place, drop: place, vehicleId: objectId.optional(), vehicleType: vehicleType.optional() })
  .refine((b) => b.vehicleId || b.vehicleType, { message: 'Send vehicleId or vehicleType', path: ['vehicleId'] });

const offerRideSchema = z
  .object({
    vehicleId: objectId,
    pickup: place,
    drop: place,
    departureAt: z.coerce.date({ message: 'departureAt must be a date-time like 2026-11-26T09:00:00+05:30' }),
    seats: z.coerce.number().int().min(1).max(7),
    recurringDays: z.array(weekday).max(7).default([]).transform((days) => [...new Set(days)]),
    notes: z.string().trim().max(300).optional(),
  })
  .refine((b) => b.pickup.lat !== b.drop.lat || b.pickup.lng !== b.drop.lng, { message: 'Pickup and drop must be different', path: ['drop'] });

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm, e.g. 08:30');

// GET /api/rides/search?pickupLat=..&pickupLng=..&dropLat=..&dropLng=..&date=2026-11-26
const searchQuerySchema = z
  .object({
    pickupLat: lat,
    pickupLng: lng,
    dropLat: lat,
    dropLng: lng,
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD'),
    seats: z.coerce.number().int().min(1).max(config.booking.maxSeatsPerBooking).default(1),
    radiusKm: z.coerce.number().min(0.5).max(config.search.maxRadiusKm).optional(),
    timeFrom: hhmm.optional(),
    timeTo: hhmm.optional(),
    maxPrice: z.coerce.number().min(1).optional(),
    vehicleType: vehicleType.optional(),
    sort: z.enum(['price', 'time', 'distance']).default('time'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .transform((q) => ({ ...q, pickup: { lat: q.pickupLat, lng: q.pickupLng }, drop: { lat: q.dropLat, lng: q.dropLng } }));

const rideDetailsQuerySchema = z.object({ seats: z.coerce.number().int().min(1).max(config.booking.maxSeatsPerBooking).default(1) });

const listQuery = (tabs) =>
  z.object({
    tab: z.enum(tabs).default(tabs[0]),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  });
const driverRidesQuerySchema = listQuery(['upcoming', 'ongoing', 'completed', 'cancelled']);
const myBookingsQuerySchema = listQuery(['upcoming', 'completed', 'cancelled']);

const startRideSchema = z.object({
  bookingId: objectId,
  pin: z.string().trim().regex(/^\d{4}$/, 'PIN must be 4 digits'),
});

const reasonSchema = z.object({ reason: z.string().trim().min(3, 'Please give a reason').max(300) });
const optionalReasonSchema = z.object({ reason: z.string().trim().max(300).optional() });

const createBookingSchema = z.object({
  rideId: objectId,
  seats: z.coerce.number().int().min(1).max(config.booking.maxSeatsPerBooking).default(1),
  pickup: place.optional(),
  drop: place.optional(),
});

const ratingSchema = z.object({
  bookingId: objectId,
  stars: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
});

// ----- internal -----
const vehicleStatusSchema = z.object({ status: z.enum(['PENDING', 'ACTIVE', 'INACTIVE']) });
const vehicleIdParamSchema = z.object({ vehicleId: objectId });
const userIdParamSchema = z.object({ userId: objectId });
const userBookingsQuerySchema = z.object({ days: z.coerce.number().int().min(1).max(60).default(7) });

module.exports = {
  idParamSchema,
  farePreviewSchema,
  offerRideSchema,
  searchQuerySchema,
  rideDetailsQuerySchema,
  driverRidesQuerySchema,
  myBookingsQuerySchema,
  startRideSchema,
  reasonSchema,
  optionalReasonSchema,
  createBookingSchema,
  ratingSchema,
  vehicleStatusSchema,
  vehicleIdParamSchema,
  userIdParamSchema,
  userBookingsQuerySchema,
};
