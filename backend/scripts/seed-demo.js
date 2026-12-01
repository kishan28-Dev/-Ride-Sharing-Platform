/**
 * npm run seed:demo
 *
 * Fills ALL FIVE databases with demo data (it first DELETES what is there):
 *   admin, 2 drivers with ACTIVE vehicles, 2 riders with active plans,
 *   1 user waiting for ID review, rides (past + upcoming), bookings,
 *   ratings, earnings, payments with invoices and incident tickets.
 *
 * How it works (each microservice owns its own database):
 *   1. This script builds one "plan" (all ids, names, dates) and saves it
 *      to a temp JSON file.
 *   2. It runs every service's own scripts/seedDemo.js with that file, one
 *      after another. Each one writes only to its own database.
 *
 * Demo data is ONLY created here, never in the real code paths.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const mongoose = require('mongoose');
const { env, dates } = require('../shared');

if (env.isProduction) {
  console.error('Refusing to seed demo data in production.');
  process.exit(1);
}

const { dayjs } = dates;
const id = () => new mongoose.Types.ObjectId().toString();
const at = (dayOffset, hhmm) => dayjs.tz(`${dates.inIndia().add(dayOffset, 'day').format('YYYY-MM-DD')} ${hhmm}`, 'YYYY-MM-DD HH:mm', dates.TIMEZONE).toISOString();
const hoursAgo = (h) => dayjs().subtract(h, 'hour').toISOString();

const password = env.getEnv('DEMO_PASSWORD', 'Demo@1234');

// ---------- people ----------
const users = {
  admin: { id: id(), name: env.getEnv('ADMIN_NAME', 'Platform Admin'), email: env.getEnv('ADMIN_EMAIL', 'admin@rideshare.local'), phone: env.getEnv('ADMIN_PHONE', '+919000000000'), roles: ['ADMIN'], status: 'VERIFIED', password: env.getEnv('ADMIN_PASSWORD') },
  driver1: { id: id(), name: 'Rahul Sharma', email: 'rahul.driver@demo.rideshare.local', phone: '+919876500001', roles: ['DRIVER', 'RIDER'], status: 'VERIFIED' },
  driver2: { id: id(), name: 'Priya Nair', email: 'priya.driver@demo.rideshare.local', phone: '+919876500002', roles: ['DRIVER'], status: 'VERIFIED' },
  rider1: { id: id(), name: 'Asha Patel', email: 'asha.rider@demo.rideshare.local', phone: '+919876500003', roles: ['RIDER'], status: 'VERIFIED' },
  rider2: { id: id(), name: 'Vikram Singh', email: 'vikram.rider@demo.rideshare.local', phone: '+919876500004', roles: ['RIDER'], status: 'VERIFIED' },
  pending: { id: id(), name: 'Neha Gupta', email: 'neha.new@demo.rideshare.local', phone: '+919876500005', roles: ['RIDER'], status: 'ID_SUBMITTED' },
};
if (!users.admin.password) {
  console.error('ADMIN_PASSWORD is missing in backend/.env. Run "npm run env:init" first.');
  process.exit(1);
}

// ---------- vehicles ----------
const vehicles = {
  swift: { id: id(), driver: 'driver1', vehicleNumber: 'MH12AB1234', make: 'Maruti Suzuki', model: 'Swift', color: 'White', type: 'HATCHBACK', seats: 5, fuelType: 'PETROL', registrationYear: 2021, registrationDate: '2021-04-10' },
  city: { id: id(), driver: 'driver2', vehicleNumber: 'MH14CD5678', make: 'Honda', model: 'City', color: 'Grey', type: 'SEDAN', seats: 5, fuelType: 'CNG', registrationYear: 2019, registrationDate: '2019-08-22' },
};

// ---------- places (Pune) ----------
const P = {
  hinjewadi: { address: 'Hinjewadi Phase 1, Pune', lat: 18.5913, lng: 73.7389 },
  shivajinagar: { address: 'Shivajinagar, Pune', lat: 18.5308, lng: 73.8475 },
  kharadi: { address: 'EON IT Park, Kharadi, Pune', lat: 18.5515, lng: 73.9497 },
  baner: { address: 'Baner, Pune', lat: 18.559, lng: 73.7868 },
  vimanNagar: { address: 'Viman Nagar, Pune', lat: 18.5679, lng: 73.9143 },
};

// ---------- rides + bookings ----------
const rides = {
  pastSwift: { id: id(), driver: 'driver1', vehicle: 'swift', from: P.hinjewadi, to: P.shivajinagar, departureAt: at(-1, '09:00'), seats: 3, status: 'COMPLETED' },
  pastCity: { id: id(), driver: 'driver2', vehicle: 'city', from: P.kharadi, to: P.baner, departureAt: at(-3, '18:30'), seats: 3, status: 'COMPLETED' },
  tomorrowSwift: { id: id(), driver: 'driver1', vehicle: 'swift', from: P.hinjewadi, to: P.shivajinagar, departureAt: at(1, '09:00'), seats: 3, status: 'SCHEDULED' },
  tomorrowCity: { id: id(), driver: 'driver2', vehicle: 'city', from: P.shivajinagar, to: P.kharadi, departureAt: at(1, '18:30'), seats: 3, status: 'SCHEDULED' },
  dayAfterSwift: { id: id(), driver: 'driver1', vehicle: 'swift', from: P.baner, to: P.vimanNagar, departureAt: at(2, '08:15'), seats: 2, status: 'SCHEDULED' },
};
const pin = () => String(crypto.randomInt(0, 10000)).padStart(4, '0');
const bookings = {
  b1: { id: id(), ride: 'pastSwift', rider: 'rider1', seats: 1, status: 'COMPLETED', planCode: 'STANDARD', discountPercent: 5, pin: pin() },
  b2: { id: id(), ride: 'pastSwift', rider: 'rider2', seats: 1, status: 'COMPLETED', planCode: 'PREMIUM', discountPercent: 10, pin: pin() },
  b3: { id: id(), ride: 'pastCity', rider: 'rider2', seats: 1, status: 'COMPLETED', planCode: 'PREMIUM', discountPercent: 10, pin: pin() },
  b4: { id: id(), ride: 'tomorrowSwift', rider: 'rider1', seats: 1, status: 'CONFIRMED', planCode: 'STANDARD', discountPercent: 5, pin: pin() },
};

// ---------- subscriptions (riders) ----------
const subscriptions = {
  rider1: { planCode: 'STANDARD', startAt: hoursAgo(24 * 10), ridesUsed: 2 },
  rider2: { planCode: 'PREMIUM', startAt: hoursAgo(24 * 20), ridesUsed: 2, autoRenew: true },
};

// ---------- incidents ----------
const incidents = [
  { booking: 'b1', reporter: 'rider1', type: 'LOST_ITEM', description: 'I left my blue water bottle on the back seat of the Swift.', createdAt: hoursAgo(5), status: 'OPEN', priority: 'LOW', summary: 'Rider left a water bottle in the car.' },
  { booking: 'b3', reporter: 'rider2', type: 'SAFETY', description: 'The driver was overspeeding on the highway and talking on the phone.', createdAt: hoursAgo(30), status: 'IN_PROGRESS', priority: 'CRITICAL', summary: 'Reckless driving and phone use reported.' },
  { booking: 'b2', reporter: 'driver1', type: 'PAYMENT', description: 'Rider says the discount was not applied correctly on the fare.', createdAt: hoursAgo(20), status: 'RESOLVED', priority: 'MEDIUM', summary: 'Fare discount question from booking.' },
];

// ---------- route distance + fare (same formula as ride-service; offline estimate, no OSRM call) ----------
const fareService = require('../services/ride-service/src/services/fareService');
const { haversineKm, round1 } = require('../services/ride-service/src/utils/geo');
const ROAD_FACTOR = 1.3;
for (const ride of Object.values(rides)) {
  ride.distanceKm = round1(haversineKm(ride.from, ride.to) * ROAD_FACTOR);
  ride.durationMin = Math.round((ride.distanceKm / 30) * 60);
  ride.fare = fareService.calculateFare(ride.distanceKm, vehicles[ride.vehicle].type);
}
for (const booking of Object.values(bookings)) {
  const ride = rides[booking.ride];
  booking.fare = fareService.priceForRider(ride.fare.perSeat, booking.seats, booking.discountPercent);
  booking.distanceKm = ride.distanceKm;
}

const plan = { generatedAt: new Date().toISOString(), password, users, vehicles, places: P, rides, bookings, subscriptions, incidents };

const planFile = path.join(os.tmpdir(), `rs-demo-plan-${Date.now()}.json`);
fs.writeFileSync(planFile, JSON.stringify(plan, null, 2));

const root = path.resolve(__dirname, '..');
const services = ['user-service', 'vehicle-service', 'subscription-service', 'ride-service', 'incident-service'];

console.log('Seeding demo data (existing data in rs_users, rs_vehicles, rs_subscriptions, rs_rides, rs_incidents is deleted)\n');

// The databases are emptied, so their uploaded files would be orphans: remove them too
const uploadDir = path.resolve(env.getEnv('UPLOAD_DIR', path.join(__dirname, '..', 'uploads')));
for (const folder of ['id-documents', 'vehicle-documents', 'incident-photos']) {
  fs.rmSync(path.join(uploadDir, folder), { recursive: true, force: true });
}
try {
  for (const service of services) {
    const dir = path.join(root, 'services', service);
    execFileSync(process.execPath, ['scripts/seedDemo.js', planFile], { cwd: dir, stdio: 'inherit' });
  }
} catch {
  console.error('\nSeeding failed (see the error above). Is MongoDB running?');
  process.exit(1);
} finally {
  fs.rmSync(planFile, { force: true });
}

console.log(`
Demo data ready. Log in with:
  Admin   ${users.admin.email} / (ADMIN_PASSWORD in backend/.env)
  Driver  ${users.driver1.email} / ${password}   (Swift MH12AB1234, ACTIVE, also a rider)
  Driver  ${users.driver2.email} / ${password}   (Honda City MH14CD5678, ACTIVE, renewed PUC waiting for review)
  Rider   ${users.rider1.email} / ${password}   (Standard plan, booking tomorrow 09:00 with a PIN)
  Rider   ${users.rider2.email} / ${password}   (Premium plan)
  New     ${users.pending.email} / ${password}   (ID waiting in the admin verification queue)
`);
