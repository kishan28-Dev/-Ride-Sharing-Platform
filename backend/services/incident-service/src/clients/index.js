/**
 * Calls to other services. All in one file so tests can mock them.
 */
const { createServiceClient } = require('@rs/shared');
const config = require('../config');
const logger = require('../utils/logger');

const rideService = createServiceClient(config.rideServiceUrl, 'incident-service');
const userService = createServiceClient(config.userServiceUrl, 'incident-service');

/** Booking summary incl. riderId, driverId, ride status and endedAt. Throws 404/503. */
async function getBooking(bookingId) {
  const { data } = await rideService.get(`/internal/bookings/${bookingId}`);
  return data.data;
}

/** The user's recent bookings (as rider or driver). */
async function listUserBookings(userId, days) {
  const { data } = await rideService.get(`/internal/users/${userId}/bookings`, { params: { days } });
  return data.data;
}

/** { [id]: { id, name, ... } }; {} if user-service is down */
async function lookupUsers(ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return {};
  try {
    const { data } = await userService.post('/internal/users/lookup', { ids: unique });
    return Object.fromEntries(data.data.map((u) => [u.id, u]));
  } catch (err) {
    logger.warn(`User lookup failed: ${err.message}`);
    return {};
  }
}

/** Throws (e.g. 409 already suspended, 403 admin) so the admin sees why it failed. */
async function suspendUser(userId, reason, by) {
  const { data } = await userService.post(`/internal/users/${userId}/suspend`, { reason, by });
  return data.data;
}

module.exports = { getBooking, listUserBookings, lookupUsers, suspendUser };
