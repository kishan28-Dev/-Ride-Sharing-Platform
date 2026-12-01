/**
 * DEMO DATA for ride-service (run via `npm run seed:demo`).
 * Past (completed) and upcoming rides in Pune, bookings (one upcoming with a
 * PIN) and ratings.
 */
const { runSeed, dates } = require('@rs/shared');
const { Ride, Booking, Rating } = require('../src/models');
const { toPoint } = require('../src/utils/geo');
const config = require('../src/config');
const logger = require('../src/utils/logger');

const { dayjs } = dates;

runSeed({
  config,
  logger,
  seed: async (plan) => {
    for (const r of Object.values(plan.rides)) {
      const v = plan.vehicles[r.vehicle];
      const booked = Object.values(plan.bookings)
        .filter((b) => b.ride === Object.keys(plan.rides).find((k) => plan.rides[k] === r) && ['CONFIRMED', 'COMPLETED'].includes(b.status))
        .reduce((sum, b) => sum + b.seats, 0);
      const departureAt = new Date(r.departureAt);
      const done = r.status === 'COMPLETED';

      await Ride.create({
        _id: r.id,
        driverId: plan.users[r.driver].id,
        vehicleId: v.id,
        vehicle: { vehicleNumber: v.vehicleNumber, make: v.make, model: v.model, color: v.color, type: v.type, seats: v.seats },
        pickup: { address: r.from.address, location: toPoint(r.from) },
        drop: { address: r.to.address, location: toPoint(r.to) },
        departureAt,
        seatsOffered: r.seats,
        seatsAvailable: r.seats - booked,
        route: { distanceKm: r.distanceKm, durationMin: r.durationMin, source: 'ESTIMATE', geometry: { type: 'LineString', coordinates: [[r.from.lng, r.from.lat], [r.to.lng, r.to.lat]] } },
        fare: r.fare,
        status: r.status,
        startedAt: done ? departureAt : undefined,
        completedAt: done ? dayjs(departureAt).add(r.durationMin, 'minute').toDate() : undefined,
      });
    }

    for (const b of Object.values(plan.bookings)) {
      const r = plan.rides[b.ride];
      const done = b.status === 'COMPLETED';
      await Booking.create({
        _id: b.id,
        rideId: r.id,
        riderId: plan.users[b.rider].id,
        driverId: plan.users[r.driver].id,
        seats: b.seats,
        status: b.status,
        pin: b.pin,
        boardedAt: done ? new Date(r.departureAt) : undefined,
        fare: b.fare,
        distanceKm: b.distanceKm,
        planCode: b.planCode,
        completedAt: done ? dayjs(r.departureAt).add(r.durationMin, 'minute').toDate() : undefined,
        earningRecorded: done,
      });
    }

    const ratings = [
      ['b1', 'rider1', 'driver1', 'RIDER_TO_DRIVER', 5, 'On time and very polite'],
      ['b2', 'rider2', 'driver1', 'RIDER_TO_DRIVER', 4, 'Good ride, AC could be cooler'],
      ['b3', 'rider2', 'driver2', 'RIDER_TO_DRIVER', 5, 'Smooth drive'],
      ['b3', 'driver2', 'rider2', 'DRIVER_TO_RIDER', 5, 'Was ready at the pickup point'],
    ];
    for (const [bookingKey, from, to, direction, stars, comment] of ratings) {
      const b = plan.bookings[bookingKey];
      await Rating.create({ bookingId: b.id, rideId: plan.rides[b.ride].id, fromUserId: plan.users[from].id, toUserId: plan.users[to].id, direction, stars, comment });
    }

    return `${Object.keys(plan.rides).length} rides, ${Object.keys(plan.bookings).length} bookings, ${ratings.length} ratings`;
  },
});
