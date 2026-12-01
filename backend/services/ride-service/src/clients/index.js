/**
 * Calls to other services (internal REST + x-service-token).
 * All in one file so tests can mock them with jest.spyOn.
 */
const { createServiceClient } = require('@rs/shared');
const config = require('../config');
const logger = require('../utils/logger');

const userService = createServiceClient(config.userServiceUrl, 'ride-service');
const vehicleService = createServiceClient(config.vehicleServiceUrl, 'ride-service');
const subscriptionService = createServiceClient(config.subscriptionServiceUrl, 'ride-service', { timeoutMs: 8000 });

// ----- user-service -----

/** User summary. Throws (503/404) if it cannot be loaded - used for the VERIFIED check. */
async function getUser(userId) {
  const { data } = await userService.get(`/internal/users/${userId}`);
  return data.data;
}

/** { [id]: { id, name, ... } } - names for lists. Returns {} if user-service is down. */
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

// ----- vehicle-service -----

async function getVehicle(vehicleId) {
  const { data } = await vehicleService.get(`/internal/vehicles/${vehicleId}`);
  return data.data;
}

// ----- subscription-service -----

/** Throws 403 with code NO_ACTIVE_PLAN / DISTANCE_OVER_LIMIT / NO_RIDES_LEFT when not allowed. */
async function consumeQuota({ riderId, bookingId, distanceKm, rides }) {
  const { data } = await subscriptionService.post('/internal/quota/consume', { riderId, bookingId, distanceKm, rides });
  return data.data;
}

async function refundQuota({ riderId, bookingId }) {
  try {
    const { data } = await subscriptionService.post('/internal/quota/refund', { riderId, bookingId });
    return data.data;
  } catch (err) {
    logger.error(`Quota refund failed for booking ${bookingId}: ${err.message}`);
    return { refunded: false, error: err.message };
  }
}

/** Active subscription or null (also null if subscription-service is down). */
async function getActiveSubscription(riderId) {
  try {
    const { data } = await subscriptionService.get(`/internal/subscriptions/active/${riderId}`);
    return data.data;
  } catch (err) {
    logger.warn(`Could not load subscription of ${riderId}: ${err.message}`);
    return null;
  }
}

/** Returns true if recorded (or already recorded). */
async function recordEarning(earning) {
  try {
    await subscriptionService.post('/internal/earnings', earning);
    return true;
  } catch (err) {
    logger.warn(`Could not record earning for booking ${earning.bookingId}: ${err.message} (will retry)`);
    return false;
  }
}

module.exports = { getUser, lookupUsers, getVehicle, consumeQuota, refundQuota, getActiveSubscription, recordEarning };
