/**
 * Public API of ride-service (forwarded by the gateway). All need a token.
 *   /api/rides     offer, search, fare preview, driver's rides, start/end/cancel
 *   /api/bookings  book, my bookings, cancel
 *   /api/ratings   rate after a ride, rating summary of a user
 */
const express = require('express');
const { validate, authenticate, authorize, ROLES } = require('@rs/shared');
const c = require('../controllers');
const v = require('../validators');

const driverOnly = authorize(ROLES.DRIVER);
const riderOnly = authorize(ROLES.RIDER);
const validateId = validate(v.idParamSchema, 'params');

// ======================= Rides =======================
const rides = express.Router();
rides.use(authenticate);

/**
 * @openapi
 * components:
 *   schemas:
 *     Place:
 *       type: object
 *       required: [address, lat, lng]
 *       properties:
 *         address: { type: string, example: 'Hinjewadi Phase 1, Pune' }
 *         lat: { type: number, example: 18.5913 }
 *         lng: { type: number, example: 73.7389 }
 * /api/rides/fare-preview:
 *   post:
 *     tags: [Rides]
 *     summary: Route distance (OSRM) + fare per seat, before offering a ride
 *     description: 'fare per seat = baseFare (20) + distanceKm x perKmRate (HATCHBACK 6, SEDAN 8, SUV 10, BIKE 4). Returns the route geometry for the map.'
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [pickup, drop]
 *             properties:
 *               pickup: { $ref: '#/components/schemas/Place' }
 *               drop: { $ref: '#/components/schemas/Place' }
 *               vehicleId: { type: string }
 *               vehicleType: { type: string, enum: [HATCHBACK, SEDAN, SUV, BIKE] }
 *     responses:
 *       200: { description: '{ route: { distanceKm, durationMin, source, geometry }, fare: { baseFare, perKmRate, distanceKm, perSeat } }' }
 */
rides.post('/fare-preview', validate(v.farePreviewSchema), c.rides.farePreview);

/**
 * @openapi
 * /api/rides:
 *   post:
 *     tags: [Rides]
 *     summary: Offer a ride (VERIFIED driver, ACTIVE vehicle). With recurringDays, rides are created for the next 2 weeks.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [vehicleId, pickup, drop, departureAt, seats]
 *             properties:
 *               vehicleId: { type: string }
 *               pickup: { $ref: '#/components/schemas/Place' }
 *               drop: { $ref: '#/components/schemas/Place' }
 *               departureAt: { type: string, format: date-time, example: '2026-11-27T09:00:00+05:30' }
 *               seats: { type: integer, example: 3, description: 'At most vehicle seats - 1' }
 *               recurringDays: { type: array, items: { type: string, enum: [MON, TUE, WED, THU, FRI, SAT, SUN] }, example: [MON, TUE, WED, THU, FRI] }
 *               notes: { type: string, example: 'AC car, no smoking' }
 *     responses:
 *       201: { description: '{ count, rides }' }
 *       403: { description: NOT_VERIFIED }
 *       409: { description: 'VEHICLE_NOT_ACTIVE / RIDE_OVERLAP' }
 */
rides.post('/', driverOnly, validate(v.offerRideSchema), c.rides.offer);

/**
 * @openapi
 * /api/rides/search:
 *   get:
 *     tags: [Rides]
 *     summary: Find rides whose pickup AND drop are within radiusKm of yours, on a date (Indian time)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: pickupLat, required: true, schema: { type: number, example: 18.5913 } }
 *       - { in: query, name: pickupLng, required: true, schema: { type: number, example: 73.7389 } }
 *       - { in: query, name: dropLat, required: true, schema: { type: number, example: 18.5204 } }
 *       - { in: query, name: dropLng, required: true, schema: { type: number, example: 73.8567 } }
 *       - { in: query, name: date, required: true, schema: { type: string, example: '2026-11-27' } }
 *       - { in: query, name: seats, schema: { type: integer, default: 1 } }
 *       - { in: query, name: radiusKm, schema: { type: number, default: 3 } }
 *       - { in: query, name: timeFrom, schema: { type: string, example: '08:00' } }
 *       - { in: query, name: timeTo, schema: { type: string, example: '10:00' } }
 *       - { in: query, name: maxPrice, schema: { type: number } }
 *       - { in: query, name: vehicleType, schema: { type: string, enum: [HATCHBACK, SEDAN, SUV, BIKE] } }
 *       - { in: query, name: sort, schema: { type: string, enum: [price, time, distance], default: time } }
 *     responses:
 *       200: { description: '{ items: [ride + driver + match { pickupDistanceKm, dropDistanceKm } + yourPrice], plan, total }' }
 */
rides.get('/search', validate(v.searchQuerySchema, 'query'), c.rides.search);

/**
 * @openapi
 * /api/rides/mine:
 *   get:
 *     tags: [Rides]
 *     summary: Driver's rides with their bookings (rider names, seats, boarded, riderRated = driver already rated this rider)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: query, name: tab, schema: { type: string, enum: [upcoming, ongoing, completed, cancelled] } }]
 *     responses:
 *       200: { description: Paged list }
 */
rides.get('/mine', driverOnly, validate(v.driverRidesQuerySchema, 'query'), c.rides.mine);

/**
 * @openapi
 * /api/rides/{id}:
 *   get:
 *     tags: [Rides]
 *     summary: Ride details. Driver sees bookings; others see driver rating, yourPrice (plan discount), bookingCheck and myBooking (with PIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *       - { in: query, name: seats, schema: { type: integer, default: 1 } }
 *     responses:
 *       200: { description: Details }
 * /api/rides/{id}/start:
 *   post:
 *     tags: [Rides]
 *     summary: Driver enters a rider's 4-digit PIN. The first correct PIN starts the ride; later ones mark more riders as boarded.
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [bookingId, pin], properties: { bookingId: { type: string }, pin: { type: string, example: '4821' } } }
 *     responses:
 *       200: { description: Started / boarded }
 *       400: { description: WRONG_PIN }
 *       409: { description: TOO_EARLY / RIDE_ON_HOLD }
 * /api/rides/{id}/end:
 *   post:
 *     tags: [Rides]
 *     summary: End the ride. Boarded riders -> COMPLETED (earning recorded), others -> NO_SHOW
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: '{ ride, summary: { completed, noShows, earningsRecorded } }' }
 * /api/rides/{id}/cancel:
 *   post:
 *     tags: [Rides]
 *     summary: Driver cancels a scheduled ride; every rider gets their ride quota back
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [reason], properties: { reason: { type: string, example: 'Car breakdown' } } }
 *     responses:
 *       200: { description: Cancelled }
 */
rides.get('/:id', validateId, validate(v.rideDetailsQuerySchema, 'query'), c.rides.details);
rides.post('/:id/start', driverOnly, validateId, validate(v.startRideSchema), c.rides.start);
rides.post('/:id/end', driverOnly, validateId, c.rides.end);
rides.post('/:id/cancel', driverOnly, validateId, validate(v.reasonSchema), c.rides.cancel);

// ======================= Bookings =======================
const bookings = express.Router();
bookings.use(authenticate);

/**
 * @openapi
 * /api/bookings:
 *   post:
 *     tags: [Bookings]
 *     summary: Book seat(s). VERIFIED rider + active plan (quota) + atomic seat reservation (no double booking)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [rideId]
 *             properties:
 *               rideId: { type: string }
 *               seats: { type: integer, default: 1 }
 *               pickup: { $ref: '#/components/schemas/Place' }
 *               drop: { $ref: '#/components/schemas/Place' }
 *     responses:
 *       201: { description: '{ booking (with pin), ridesLeft }' }
 *       403: { description: 'NOT_VERIFIED / NO_ACTIVE_PLAN / DISTANCE_OVER_LIMIT / NO_RIDES_LEFT' }
 *       409: { description: 'NO_SEATS / ALREADY_BOOKED / RIDE_NOT_BOOKABLE' }
 * /api/bookings/me:
 *   get:
 *     tags: [Bookings]
 *     summary: My bookings (upcoming show the ride PIN and the free-cancel deadline)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: query, name: tab, schema: { type: string, enum: [upcoming, completed, cancelled] } }]
 *     responses:
 *       200: { description: Paged list }
 * /api/bookings/{id}:
 *   get:
 *     tags: [Bookings]
 *     summary: One booking (its rider or driver)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Booking }
 * /api/bookings/{id}/cancel:
 *   post:
 *     tags: [Bookings]
 *     summary: Rider cancels. Quota refunded only if at least 2 h before departure.
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     requestBody:
 *       content:
 *         application/json:
 *           schema: { type: object, properties: { reason: { type: string } } }
 *     responses:
 *       200: { description: '{ booking, quotaRefunded }' }
 */
bookings.post('/', riderOnly, validate(v.createBookingSchema), c.bookings.create);
bookings.get('/me', riderOnly, validate(v.myBookingsQuerySchema, 'query'), c.bookings.mine);
bookings.get('/:id', validateId, c.bookings.getOne);
bookings.post('/:id/cancel', riderOnly, validateId, validate(v.optionalReasonSchema), c.bookings.cancel);

// ======================= Ratings =======================
const ratings = express.Router();
ratings.use(authenticate);

/**
 * @openapi
 * /api/ratings:
 *   post:
 *     tags: [Ratings]
 *     summary: Rate the other person of a COMPLETED booking (rider -> driver or driver -> rider), once
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [bookingId, stars]
 *             properties: { bookingId: { type: string }, stars: { type: integer, minimum: 1, maximum: 5 }, comment: { type: string } }
 *     responses:
 *       201: { description: Saved }
 *       409: { description: 'Not completed / ALREADY_RATED' }
 * /api/ratings/users/{userId}:
 *   get:
 *     tags: [Ratings]
 *     summary: Average rating, count and recent comments of a user
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: userId, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Summary }
 */
ratings.post('/', validate(v.ratingSchema), c.ratings.create);
ratings.get('/users/:userId', validate(v.userIdParamSchema, 'params'), c.ratings.forUser);

module.exports = { rides, bookings, ratings };
