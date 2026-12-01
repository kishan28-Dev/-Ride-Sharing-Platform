const request = require('supertest');
const memoryDb = require('@rs/shared/testing/memoryDb');
const { dates } = require('@rs/shared');
const app = require('../app');
const { Ride, Booking } = require('../src/models');
const fareService = require('../src/services/fareService');
const { departureTimes } = require('../src/services/rideService');
const { newId, tokenFor, auth, minutesFromNow, PLACES, mockServices, plan } = require('./helpers');

const driverId = newId();
const driverToken = tokenFor(driverId, ['DRIVER', 'RIDER']);
const riderIds = [newId(), newId(), newId(), newId(), newId()];
const riderToken = (i = 0) => tokenFor(riderIds[i], ['RIDER']);
const service = { 'x-service-token': 'test-service-token' };

const vehicle = { id: newId(), driverId, vehicleNumber: 'MH12AB1234', make: 'Maruti', model: 'Swift', color: 'White', type: 'HATCHBACK', seats: 5, isActive: true, status: 'ACTIVE' };

let state;
beforeAll(async () => {
  await memoryDb.start();
  await Promise.all([Ride.init(), Booking.init()]); // build 2dsphere + unique indexes
});
afterAll(memoryDb.stop);
beforeEach(() => {
  state = mockServices({ vehicle, quota: Object.fromEntries(riderIds.map((id) => [id, plan()])) });
});
afterEach(async () => {
  await memoryDb.clear();
  jest.restoreAllMocks();
});

async function offer(body = {}) {
  const res = await request(app)
    .post('/api/rides')
    .set(auth(driverToken))
    .send({ vehicleId: vehicle.id, pickup: PLACES.hinjewadi, drop: PLACES.shivajinagar, departureAt: minutesFromNow(180), seats: 3, ...body });
  return res;
}
async function offerOne(body) {
  const res = await offer(body);
  expect(res.status).toBe(201);
  return res.body.data.rides[0];
}
const book = (rideId, i = 0, seats = 1) => request(app).post('/api/bookings').set(auth(riderToken(i))).send({ rideId, seats });

describe('fare calculation (pure)', () => {
  test('baseFare + km x rate per vehicle type, rounded', () => {
    expect(fareService.calculateFare(18.2, 'HATCHBACK').perSeat).toBe(129); // 20 + 109.2
    expect(fareService.calculateFare(18.2, 'SEDAN').perSeat).toBe(166); // 20 + 145.6
    expect(fareService.calculateFare(18.2, 'SUV').perSeat).toBe(202);
    expect(fareService.calculateFare(18.2, 'BIKE').perSeat).toBe(93);
  });

  test('rider price: seats x fare - plan discount', () => {
    expect(fareService.priceForRider(129, 2, 10)).toEqual({ perSeat: 129, seats: 2, gross: 258, discountPercent: 10, discount: 26, total: 232 });
  });

  test('recurring MON-FRI from a Wednesday -> 10 rides in 2 weeks at the same time', () => {
    const wednesday = dates.dayjs.tz('2026-12-02 08:30', 'YYYY-MM-DD HH:mm', dates.TIMEZONE).toDate();
    const times = departureTimes(wednesday, ['MON', 'TUE', 'WED', 'THU', 'FRI']);
    expect(times).toHaveLength(10);
    expect(times.every((t) => dates.inIndia(t).format('HH:mm') === '08:30')).toBe(true);
  });
});

describe('offer ride', () => {
  test('creates a ride with OSRM distance and fare', async () => {
    const ride = await offerOne();
    expect(ride).toMatchObject({ status: 'SCHEDULED', seatsAvailable: 3, route: { distanceKm: 18.2, source: 'OSRM' }, fare: { perSeat: 129 } });
    expect(ride.pickup).toMatchObject({ lat: 18.5913, lng: 73.7389 });
  });

  test('not VERIFIED -> 403 NOT_VERIFIED', async () => {
    jest.restoreAllMocks();
    mockServices({ vehicle, users: { [driverId]: { id: driverId, name: 'D', status: 'PHONE_VERIFIED' } } });
    const res = await offer();
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('NOT_VERIFIED');
  });

  test('vehicle not ACTIVE -> 409; too many seats -> 400; departure too soon -> 400', async () => {
    jest.restoreAllMocks();
    mockServices({ vehicle: { ...vehicle, isActive: false, status: 'PENDING' } });
    expect((await offer()).body.code).toBe('VEHICLE_NOT_ACTIVE');

    jest.restoreAllMocks();
    mockServices({ vehicle });
    const seats = await offer({ seats: 5 });
    expect(seats.status).toBe(400);
    expect(seats.body.errors[0].message).toMatch(/at most 4/);
    expect((await offer({ departureAt: minutesFromNow(5) })).status).toBe(400);
  });

  test('recurring offer creates a series; overlapping ride -> 409 RIDE_OVERLAP', async () => {
    const res = await offer({ recurringDays: ['MON', 'TUE', 'WED', 'THU', 'FRI'] });
    expect(res.body.data.count).toBeGreaterThanOrEqual(9);
    expect(new Set(res.body.data.rides.map((r) => r.seriesId)).size).toBe(1);

    const clash = await offer({ departureAt: minutesFromNow(200) }); // 20 min after the first one
    expect(clash.status).toBe(409);
    expect(clash.body.code).toBe('RIDE_OVERLAP');
  });

  test('fare preview', async () => {
    const res = await request(app).post('/api/rides/fare-preview').set(auth(riderToken())).send({ pickup: PLACES.hinjewadi, drop: PLACES.shivajinagar, vehicleType: 'SEDAN' });
    expect(res.body.data.fare.perSeat).toBe(166);
    expect(res.body.data.route.geometry.type).toBe('LineString');
  });
});

describe('search', () => {
  const search = (params, i = 0) =>
    request(app)
      .get('/api/rides/search')
      .set(auth(riderToken(i)))
      .query({
        pickupLat: PLACES.nearHinjewadi.lat,
        pickupLng: PLACES.nearHinjewadi.lng,
        dropLat: PLACES.nearShivajinagar.lat,
        dropLng: PLACES.nearShivajinagar.lng,
        date: dates.inIndia(minutesFromNow(180)).format('YYYY-MM-DD'),
        ...params,
      });

  test('finds rides whose pickup AND drop are near mine, with distances and my discounted price', async () => {
    const ride = await offerOne();
    const res = await search();
    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(1);
    const [item] = res.body.data.items;
    expect(item.id).toBe(ride.id);
    expect(item.match.pickupDistanceKm).toBeGreaterThan(1);
    expect(item.match.pickupDistanceKm).toBeLessThan(3);
    expect(item.yourPrice).toMatchObject({ perSeat: 129, discountPercent: 5, total: 123 });
    expect(item.driver.name).toBeDefined();
  });

  test('drop too far away, small radius, other date, vehicle type filter -> no results', async () => {
    await offerOne();
    expect((await search({ dropLat: PLACES.hadapsar.lat, dropLng: PLACES.hadapsar.lng })).body.data.total).toBe(0);
    expect((await search({ radiusKm: 1 })).body.data.total).toBe(0);
    expect((await search({ date: dates.inIndia(minutesFromNow(60 * 24 * 3)).format('YYYY-MM-DD') })).body.data.total).toBe(0);
    expect((await search({ vehicleType: 'SUV' })).body.data.total).toBe(0);
  });

  test('sort by price', async () => {
    await offerOne({ departureAt: minutesFromNow(180) });
    jest.spyOn(fareService, 'getRoute').mockResolvedValue({ distanceKm: 10, durationMin: 20, source: 'OSRM', geometry: { type: 'LineString', coordinates: [] } });
    await offerOne({ departureAt: minutesFromNow(300) });
    const res = await search({ sort: 'price' });
    const prices = res.body.data.items.map((r) => r.fare.perSeat);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  test('the driver does not see their own rides', async () => {
    await offerOne();
    const res = await request(app)
      .get('/api/rides/search')
      .set(auth(driverToken))
      .query({ pickupLat: 18.5913, pickupLng: 73.7389, dropLat: 18.5308, dropLng: 73.8475, date: dates.inIndia(minutesFromNow(180)).format('YYYY-MM-DD') });
    expect(res.body.data.total).toBe(0);
  });
});

describe('booking', () => {
  test('books a seat: PIN, discounted fare, seat taken, quota used', async () => {
    const ride = await offerOne();
    const res = await book(ride.id);
    expect(res.status).toBe(201);
    const { booking } = res.body.data;
    expect(booking.pin).toMatch(/^\d{4}$/);
    expect(booking.fare).toMatchObject({ perSeat: 129, total: 123 });
    expect(booking.cancellation.quotaWillBeRefunded).toBe(true);
    expect((await Ride.findById(ride.id)).seatsAvailable).toBe(2);
    expect(state.quota[riderIds[0]].ridesLeft).toBe(9);
  });

  test('NO DOUBLE BOOKING: 5 riders race for the last seat -> exactly 1 wins, the others get their quota back', async () => {
    const ride = await offerOne({ seats: 1 });
    const results = await Promise.all(riderIds.map((_, i) => book(ride.id, i)));

    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    const losers = results.filter((r) => r.status === 409);
    expect(losers).toHaveLength(4);
    expect(losers.every((r) => r.body.code === 'NO_SEATS')).toBe(true);

    expect((await Ride.findById(ride.id)).seatsAvailable).toBe(0);
    expect(await Booking.countDocuments({ rideId: ride.id })).toBe(1);
    // Losers that already used quota got it back (compensating action); a loser
    // stopped by the early seat check never used any. Net quota used = 1 ride.
    const consumed = require('../src/clients').consumeQuota.mock.calls.length;
    expect(consumed - state.refunds.length).toBe(1);
  });

  test('same rider double-clicks Book -> only one booking', async () => {
    const ride = await offerOne();
    const results = await Promise.all([book(ride.id), book(ride.id), book(ride.id)]);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409).every((r) => r.body.code === 'ALREADY_BOOKED')).toBe(true);
    expect((await Ride.findById(ride.id)).seatsAvailable).toBe(2);
  });

  test('quota errors come through with their code and nothing is reserved', async () => {
    const ride = await offerOne();
    state.quota[riderIds[0]].ridesLeft = 0;
    const res = await book(ride.id);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('NO_RIDES_LEFT');
    expect((await Ride.findById(ride.id)).seatsAvailable).toBe(3);
  });

  test('ride details tell the rider why they cannot book', async () => {
    const ride = await offerOne();
    delete state.quota[riderIds[0]];
    const res = await request(app).get(`/api/rides/${ride.id}`).set(auth(riderToken()));
    expect(res.body.data.bookingCheck).toMatchObject({ canBook: false, code: 'NO_ACTIVE_PLAN' });
  });

  test('cancel early -> quota refunded; cancel after the 2 h cutoff -> not refunded; seat always returned', async () => {
    const early = await offerOne({ departureAt: minutesFromNow(180) });
    const b1 = (await book(early.id)).body.data.booking;
    const c1 = await request(app).post(`/api/bookings/${b1.id}/cancel`).set(auth(riderToken())).send({});
    expect(c1.body.data.quotaRefunded).toBe(true);
    expect((await Ride.findById(early.id)).seatsAvailable).toBe(3);

    const late = await offerOne({ departureAt: minutesFromNow(60) });
    const b2 = (await book(late.id, 1)).body.data.booking;
    const c2 = await request(app).post(`/api/bookings/${b2.id}/cancel`).set(auth(riderToken(1))).send({});
    expect(c2.body.data.quotaRefunded).toBe(false);
    expect(state.refunds.map((r) => r.bookingId)).toEqual([b1.id]);
  });

  test('my bookings: upcoming shows the PIN', async () => {
    const ride = await offerOne();
    await book(ride.id);
    const res = await request(app).get('/api/bookings/me?tab=upcoming').set(auth(riderToken()));
    expect(res.body.data.items[0].pin).toMatch(/^\d{4}$/);
  });
});

describe('start with PIN, end, rate', () => {
  async function bookedRide(departInMinutes = 20) {
    const ride = await offerOne({ departureAt: minutesFromNow(departInMinutes) });
    const b1 = (await book(ride.id, 0)).body.data.booking;
    const b2 = (await book(ride.id, 1)).body.data.booking;
    return { ride, b1, b2 };
  }
  const start = (rideId, bookingId, pin) => request(app).post(`/api/rides/${rideId}/start`).set(auth(driverToken)).send({ bookingId, pin });

  test('cannot start more than 30 min early', async () => {
    const { ride, b1 } = await bookedRide(120);
    const res = await start(ride.id, b1.id, b1.pin);
    expect(res.body.code).toBe('TOO_EARLY');
  });

  test('wrong PIN -> 400 with tries left; right PIN starts the ride', async () => {
    const { ride, b1 } = await bookedRide();
    const wrong = b1.pin === '0000' ? '1111' : '0000';
    const bad = await start(ride.id, b1.id, wrong);
    expect(bad.status).toBe(400);
    expect(bad.body).toMatchObject({ code: 'WRONG_PIN', message: 'Wrong PIN. 4 tries left' });

    const ok = await start(ride.id, b1.id, b1.pin);
    expect(ok.status).toBe(200);
    expect(ok.body.data.ride.status).toBe('STARTED');
  });

  test('end: boarded rider COMPLETED + earning recorded, other rider NO_SHOW; then rating', async () => {
    const { ride, b1, b2 } = await bookedRide();
    await start(ride.id, b1.id, b1.pin);

    const end = await request(app).post(`/api/rides/${ride.id}/end`).set(auth(driverToken));
    expect(end.body.data.summary).toEqual({ completed: 1, noShows: 1, earningsRecorded: 1 });
    expect(state.earnings[0]).toMatchObject({ driverId, bookingId: b1.id, amount: 123, grossFare: 129 });
    expect((await Booking.findById(b2.id)).status).toBe('NO_SHOW');

    const rate = await request(app).post('/api/ratings').set(auth(riderToken(0))).send({ bookingId: b1.id, stars: 5, comment: 'Safe driver' });
    expect(rate.status).toBe(201);
    expect(rate.body.data.rating.direction).toBe('RIDER_TO_DRIVER');
    const again = await request(app).post('/api/ratings').set(auth(riderToken(0))).send({ bookingId: b1.id, stars: 4 });
    expect(again.body.code).toBe('ALREADY_RATED');
    const driverRates = await request(app).post('/api/ratings').set(auth(driverToken)).send({ bookingId: b1.id, stars: 4 });
    expect(driverRates.body.data.rating.direction).toBe('DRIVER_TO_RIDER');

    const summary = await request(app).get(`/api/ratings/users/${driverId}`).set(auth(riderToken()));
    expect(summary.body.data).toMatchObject({ average: 5, count: 1 });

    const noShowRate = await request(app).post('/api/ratings').set(auth(riderToken(1))).send({ bookingId: b2.id, stars: 1 });
    expect(noShowRate.status).toBe(409);
  });

  test('driver ride list shows riderRated so the UI can hide the Rate button', async () => {
    const { ride, b1 } = await bookedRide();
    await start(ride.id, b1.id, b1.pin);
    await request(app).post(`/api/rides/${ride.id}/end`).set(auth(driverToken));

    const mine = () => request(app).get('/api/rides/mine?tab=completed').set(auth(driverToken));
    const findBooking = (res) => res.body.data.items.find((r) => r.id === ride.id).bookings.find((b) => b.id === b1.id);

    const before = findBooking(await mine());
    expect(before).toMatchObject({ status: 'COMPLETED', riderRated: false, canRate: true });

    await request(app).post('/api/ratings').set(auth(driverToken)).send({ bookingId: b1.id, stars: 5 }).expect(201);

    const after = findBooking(await mine());
    expect(after).toMatchObject({ riderRated: true, canRate: false });
  });

  test('driver cancels the ride -> all bookings CANCELLED_BY_DRIVER and refunded', async () => {
    const { ride } = await bookedRide(180);
    const res = await request(app).post(`/api/rides/${ride.id}/cancel`).set(auth(driverToken)).send({ reason: 'Car breakdown' });
    expect(res.body.data.cancelledBookings).toBe(2);
    expect(await Booking.countDocuments({ status: 'CANCELLED_BY_DRIVER', quotaRefunded: true })).toBe(2);
  });
});

describe('internal', () => {
  test('vehicle becomes INACTIVE -> future rides hidden from search and not bookable; ACTIVE -> shown again', async () => {
    const ride = await offerOne();
    const hide = await request(app).post(`/internal/vehicles/${vehicle.id}/status`).set(service).send({ status: 'INACTIVE' });
    expect(hide.body.data.ridesUpdated).toBe(1);
    expect((await book(ride.id)).body.code).toBe('RIDE_NOT_BOOKABLE');

    await request(app).post(`/internal/vehicles/${vehicle.id}/status`).set(service).send({ status: 'ACTIVE' });
    expect((await book(ride.id)).status).toBe(201);
  });

  test('booking summary for incident-service includes when the ride ended', async () => {
    const ride = await offerOne({ departureAt: minutesFromNow(20) });
    const b = (await book(ride.id)).body.data.booking;
    await request(app).post(`/api/rides/${ride.id}/start`).set(auth(driverToken)).send({ bookingId: b.id, pin: b.pin });
    await request(app).post(`/api/rides/${ride.id}/end`).set(auth(driverToken));

    const res = await request(app).get(`/internal/bookings/${b.id}`).set(service);
    expect(res.body.data).toMatchObject({ id: b.id, riderId: riderIds[0], driverId, status: 'COMPLETED' });
    expect(res.body.data.endedAt).toBeDefined();
    expect((await request(app).get(`/internal/bookings/${b.id}`)).status).toBe(401);
  });

  test('stats', async () => {
    await offerOne({ departureAt: minutesFromNow(20) });
    const res = await request(app).get('/internal/stats').set(service);
    expect(res.body.data.ridesPerDay).toHaveLength(14);
    expect(res.body.data.ridesByStatus.SCHEDULED).toBe(1);
  });
});
