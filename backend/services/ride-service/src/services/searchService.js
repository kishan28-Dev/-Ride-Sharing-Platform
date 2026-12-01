/**
 * Ride search for riders.
 *
 * A ride matches when:
 *   - its pickup is within `radiusKm` of the rider's pickup   ($geoNear, uses the 2dsphere index)
 *   - its drop   is within `radiusKm` of the rider's drop     ($geoWithin $centerSphere)
 *   - it departs on the chosen date (Indian time), optional time window
 *   - SCHEDULED, not hidden, enough free seats, not the rider's own ride
 *   - optional filters: max price, vehicle type
 * Sorting: price, time, or distance (= how far the rider must travel to
 * the pickup + from the drop).
 */
const { dates } = require('@rs/shared');
const { Ride, RIDE_STATUS } = require('../models');
const fareService = require('./fareService');
const ratingService = require('./ratingService');
const clients = require('../clients');
const config = require('../config');
const { toPoint, fromPoint, haversineKm, round1 } = require('../utils/geo');
const { toRideResponse } = require('../utils/responses');

const EARTH_RADIUS_KM = 6378.1;

/** 'YYYY-MM-DD' + optional 'HH:mm' window (Indian time) -> { start, end } Dates */
function timeWindow(date, timeFrom, timeTo, now) {
  const day = dates.dayRange(date);
  const at = (hhmm) => dates.dayjs.tz(`${date} ${hhmm}`, 'YYYY-MM-DD HH:mm', dates.TIMEZONE).toDate();
  let start = timeFrom ? at(timeFrom) : day.start;
  const end = timeTo ? at(timeTo) : day.end;
  if (start < now) start = now; // never show rides that already left
  return { start, end };
}

async function searchRides(riderId, q, now = new Date()) {
  const radiusKm = q.radiusKm || config.search.defaultRadiusKm;
  const { start, end } = timeWindow(q.date, q.timeFrom, q.timeTo, now);

  const match = {
    status: RIDE_STATUS.SCHEDULED,
    hidden: false,
    seatsAvailable: { $gte: q.seats },
    departureAt: { $gte: start, $lte: end },
    driverId: { $ne: riderId },
  };
  if (q.vehicleType) match['vehicle.type'] = q.vehicleType;
  if (q.maxPrice) match['fare.perSeat'] = { $lte: q.maxPrice };

  const rides = await Ride.aggregate([
    {
      $geoNear: {
        near: toPoint(q.pickup),
        key: 'pickup.location',
        distanceField: 'pickupDistanceM',
        maxDistance: radiusKm * 1000, // metres
        spherical: true,
        query: match,
      },
    },
    { $match: { 'drop.location': { $geoWithin: { $centerSphere: [[q.drop.lng, q.drop.lat], radiusKm / EARTH_RADIUS_KM] } } } },
    { $limit: config.search.maxResults },
  ]);

  // Distances the rider has to cover to reach the pickup and from the drop
  const results = rides.map((ride) => {
    const pickupDistanceKm = round1(ride.pickupDistanceM / 1000);
    const dropDistanceKm = round1(haversineKm(q.drop, fromPoint(ride.drop.location)));
    return { ride, pickupDistanceKm, dropDistanceKm, walkKm: round1(pickupDistanceKm + dropDistanceKm) };
  });

  const sorters = {
    price: (a, b) => a.ride.fare.perSeat - b.ride.fare.perSeat || a.ride.departureAt - b.ride.departureAt,
    time: (a, b) => a.ride.departureAt - b.ride.departureAt,
    distance: (a, b) => a.walkKm - b.walkKm,
  };
  results.sort(sorters[q.sort]);

  const total = results.length;
  const pageItems = results.slice((q.page - 1) * q.limit, q.page * q.limit);

  // Driver names + ratings, and the rider's plan discount for "your price"
  const driverIds = pageItems.map((r) => r.ride.driverId);
  const [drivers, ratings, subscription] = await Promise.all([
    clients.lookupUsers(driverIds),
    ratingService.summaries(driverIds),
    clients.getActiveSubscription(riderId),
  ]);
  const discountPercent = subscription?.plan?.discountPercent || 0;

  return {
    items: pageItems.map(({ ride, pickupDistanceKm, dropDistanceKm, walkKm }) => ({
      ...toRideResponse(ride, { driver: drivers[ride.driverId], rating: ratings[ride.driverId] }),
      match: { pickupDistanceKm, dropDistanceKm, walkKm },
      yourPrice: fareService.priceForRider(ride.fare.perSeat, q.seats, discountPercent),
      withinPlanDistance: subscription ? ride.route.distanceKm <= subscription.plan.maxDistancePerRideKm : null,
    })),
    page: q.page,
    limit: q.limit,
    total,
    totalPages: Math.ceil(total / q.limit),
    search: { radiusKm, from: start, to: end, sort: q.sort },
    plan: subscription ? { code: subscription.plan.code, ridesLeft: subscription.ridesLeft, discountPercent, maxDistancePerRideKm: subscription.plan.maxDistancePerRideKm } : null,
  };
}

module.exports = { searchRides, timeWindow };
