/**
 * Ride details, shaped for whoever is looking:
 *   driver of the ride -> the ride + every booking with rider names
 *   anyone else        -> the ride + driver name/rating + "your price" with
 *                         the plan discount + can-I-book hints + my booking (with PIN)
 */
const { Booking, BOOKING_STATUS } = require('../models');
const rideService = require('./rideService');
const ratingService = require('./ratingService');
const fareService = require('./fareService');
const clients = require('../clients');
const { toRideResponse, toBookingResponse } = require('../utils/responses');

async function getRideDetails(rideId, user, seats = 1) {
  const ride = await rideService.getRide(rideId);
  const isDriver = ride.driverId === user.id;

  if (isDriver) {
    const bookings = await Booking.find({ rideId }).sort({ createdAt: 1 });
    const riders = await clients.lookupUsers(bookings.map((b) => b.riderId));
    return {
      ride: toRideResponse(ride),
      viewer: 'DRIVER',
      bookings: bookings.map((b) => toBookingResponse(b, { viewer: 'DRIVER', rider: riders[b.riderId] })),
    };
  }

  const [drivers, ratings, subscription, myBooking] = await Promise.all([
    clients.lookupUsers([ride.driverId]),
    ratingService.summaries([ride.driverId]),
    clients.getActiveSubscription(user.id),
    Booking.findOne({ rideId, riderId: user.id }).sort({ createdAt: -1 }),
  ]);

  // Hints so the frontend can explain BEFORE the rider presses "Book"
  let bookingCheck;
  if (!subscription) bookingCheck = { canBook: false, code: 'NO_ACTIVE_PLAN', message: 'Buy a plan to book rides' };
  else if (ride.route.distanceKm > subscription.plan.maxDistancePerRideKm) {
    bookingCheck = { canBook: false, code: 'DISTANCE_OVER_LIMIT', message: `Your ${subscription.plan.name} plan allows rides up to ${subscription.plan.maxDistancePerRideKm} km` };
  } else if (subscription.ridesLeft < seats) bookingCheck = { canBook: false, code: 'NO_RIDES_LEFT', message: `You have ${subscription.ridesLeft} ride(s) left this period` };
  else if (ride.seatsAvailable < seats) bookingCheck = { canBook: false, code: 'NO_SEATS', message: 'Not enough seats left' };
  else if (myBooking?.status === BOOKING_STATUS.CONFIRMED) bookingCheck = { canBook: false, code: 'ALREADY_BOOKED', message: 'You have booked this ride' };
  else if (ride.status !== 'SCHEDULED' || ride.hidden) bookingCheck = { canBook: false, code: 'RIDE_NOT_BOOKABLE', message: 'This ride can no longer be booked' };
  else bookingCheck = { canBook: true, code: null, message: null };

  return {
    ride: toRideResponse(ride, { driver: drivers[ride.driverId], rating: ratings[ride.driverId] }),
    viewer: 'RIDER',
    yourPrice: fareService.priceForRider(ride.fare.perSeat, seats, subscription?.plan?.discountPercent || 0),
    plan: subscription ? { code: subscription.plan.code, name: subscription.plan.name, ridesLeft: subscription.ridesLeft, maxDistancePerRideKm: subscription.plan.maxDistancePerRideKm } : null,
    bookingCheck,
    myBooking: myBooking ? toBookingResponse(myBooking, { viewer: 'RIDER', ride }) : null,
  };
}

module.exports = { getRideDetails };
