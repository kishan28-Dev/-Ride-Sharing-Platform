/**
 * Calls to other services (internal REST + x-service-token).
 * Kept in one file so tests can mock them easily with jest.spyOn.
 */
const { createServiceClient } = require('@rs/shared');
const config = require('../config');
const logger = require('../utils/logger');

const userService = createServiceClient(config.userServiceUrl, 'vehicle-service');
const rideService = createServiceClient(config.rideServiceUrl, 'vehicle-service');

/** { id, name, email, phone, roles, status, isVerified } or null if user-service is unreachable */
async function getUser(userId) {
  try {
    const { data } = await userService.get(`/internal/users/${userId}`);
    return data.data;
  } catch (err) {
    logger.warn(`Could not load user ${userId} from user-service: ${err.message}`);
    return null;
  }
}

/**
 * Tell ride-service the vehicle became ACTIVE / not ACTIVE, so it can hide or
 * show that vehicle's future rides. A failure is only logged (the daily job
 * will notify again).
 */
async function notifyVehicleStatus(vehicleId, status) {
  try {
    await rideService.post(`/internal/vehicles/${vehicleId}/status`, { status });
    return true;
  } catch (err) {
    logger.warn(`Could not notify ride-service about vehicle ${vehicleId} (${status}): ${err.message}`);
    return false;
  }
}

module.exports = { getUser, notifyVehicleStatus };
