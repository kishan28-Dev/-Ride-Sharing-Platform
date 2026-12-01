/**
 * HTTP handlers of ride-service. Business rules live in src/services.
 */
const { sendSuccess } = require('@rs/shared');
const rideService = require('../services/rideService');
const searchService = require('../services/searchService');
const bookingService = require('../services/bookingService');
const detailsService = require('../services/detailsService');
const ratingService = require('../services/ratingService');
const internalService = require('../services/internalService');
const clients = require('../clients');
const { toRideResponse, toBookingResponse } = require('../utils/responses');

// ---------- rides ----------
const rides = {
  async farePreview(req, res) {
    return sendSuccess(res, await rideService.farePreview(req.body));
  },
  async offer(req, res) {
    const created = await rideService.offerRide(req.user.id, req.body);
    return sendSuccess(res, { count: created.length, rides: created.map((r) => toRideResponse(r)) }, 201);
  },
  async search(req, res) {
    return sendSuccess(res, await searchService.searchRides(req.user.id, req.validated.query));
  },
  async mine(req, res) {
    const result = await rideService.listDriverRides(req.user.id, req.validated.query);
    const riders = await clients.lookupUsers(result.bookings.map((b) => b.riderId));
    // Which riders has this driver already rated? (so the UI shows "Rated" instead of a Rate button)
    const rated = await ratingService.ratedBookingIds(req.user.id, result.bookings.map((b) => b._id.toString()));
    const items = result.rides.map((ride) => {
      const bookings = result.bookings.filter((b) => b.rideId === ride._id.toString());
      return {
        ...toRideResponse(ride, { includeGeometry: false }),
        bookings: bookings.map((b) => ({
          ...toBookingResponse(b, { viewer: 'DRIVER', rider: riders[b.riderId], rated: rated.has(b._id.toString()) }),
          riderRated: rated.has(b._id.toString()),
        })),
        seatsBooked: bookings.filter((b) => ['CONFIRMED', 'COMPLETED'].includes(b.status)).reduce((sum, b) => sum + b.seats, 0),
      };
    });
    return sendSuccess(res, { items, page: result.page, limit: result.limit, total: result.total, totalPages: result.totalPages });
  },
  async details(req, res) {
    return sendSuccess(res, await detailsService.getRideDetails(req.validated.params.id, req.user, req.validated.query.seats));
  },
  async start(req, res) {
    const { ride, booking } = await rideService.startRide(req.validated.params.id, req.user.id, req.body);
    return sendSuccess(res, { ride: toRideResponse(ride, { includeGeometry: false }), booking: toBookingResponse(booking, { viewer: 'DRIVER' }) });
  },
  async end(req, res) {
    const { ride, summary } = await rideService.endRide(req.validated.params.id, req.user.id);
    return sendSuccess(res, { ride: toRideResponse(ride, { includeGeometry: false }), summary });
  },
  async cancel(req, res) {
    const { ride, cancelledBookings } = await rideService.cancelRide(req.validated.params.id, req.user.id, req.body.reason);
    return sendSuccess(res, { ride: toRideResponse(ride, { includeGeometry: false }), cancelledBookings });
  },
};

// ---------- bookings ----------
const bookings = {
  async create(req, res) {
    const { booking, ride, ridesLeft } = await bookingService.createBooking(req.user.id, req.body);
    return sendSuccess(res, { booking: toBookingResponse(booking, { viewer: 'RIDER', ride }), ridesLeft }, 201);
  },
  async mine(req, res) {
    const result = await bookingService.listMyBookings(req.user.id, req.validated.query);
    const drivers = await clients.lookupUsers(result.bookings.map((b) => b.driverId));
    const rated = await ratingService.ratedBookingIds(req.user.id, result.bookings.map((b) => b._id.toString()));
    const items = result.bookings.map((b) =>
      toBookingResponse(b, { viewer: 'RIDER', ride: result.rideById[b.rideId], driver: drivers[b.driverId], rated: rated.has(b._id.toString()) })
    );
    return sendSuccess(res, { items, page: result.page, limit: result.limit, total: result.total, totalPages: result.totalPages });
  },
  async getOne(req, res) {
    const { booking, ride, viewer } = await bookingService.getBookingForUser(req.validated.params.id, req.user.id);
    const users = await clients.lookupUsers([booking.riderId, booking.driverId]);
    const rated = await ratingService.ratedBookingIds(req.user.id, [booking._id.toString()]);
    return sendSuccess(res, {
      booking: toBookingResponse(booking, { viewer, ride, rider: users[booking.riderId], driver: users[booking.driverId], rated: rated.size > 0 }),
    });
  },
  async cancel(req, res) {
    const { booking, ride, quotaRefunded } = await bookingService.cancelBooking(req.user.id, req.validated.params.id, req.body.reason);
    return sendSuccess(res, {
      booking: toBookingResponse(booking, { viewer: 'RIDER', ride }),
      quotaRefunded,
      message: quotaRefunded ? 'Booking cancelled. The ride was added back to your plan.' : 'Booking cancelled after the free-cancel time, so the ride was not added back.',
    });
  },
};

// ---------- ratings ----------
const ratings = {
  async create(req, res) {
    const rating = await ratingService.rate(req.user.id, req.body);
    return sendSuccess(res, { rating: { id: rating._id.toString(), bookingId: rating.bookingId, stars: rating.stars, comment: rating.comment || null, direction: rating.direction } }, 201);
  },
  async forUser(req, res) {
    return sendSuccess(res, await ratingService.getUserRatings(req.validated.params.userId));
  },
};

// ---------- internal ----------
const internal = {
  async vehicleStatus(req, res) {
    return sendSuccess(res, await rideService.setVehicleVisibility(req.validated.params.vehicleId, req.body.status));
  },
  async booking(req, res) {
    return sendSuccess(res, await internalService.getBookingSummary(req.validated.params.id));
  },
  async userBookings(req, res) {
    return sendSuccess(res, await internalService.listUserBookings(req.validated.params.userId, req.validated.query));
  },
  async stats(req, res) {
    return sendSuccess(res, await internalService.getStats());
  },
};

module.exports = { rides, bookings, ratings, internal };
