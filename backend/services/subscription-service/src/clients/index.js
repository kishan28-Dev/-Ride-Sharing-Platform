/**
 * Calls to other services. Kept in one file so tests can mock them.
 */
const { createServiceClient } = require('@rs/shared');
const config = require('../config');
const logger = require('../utils/logger');

const userService = createServiceClient(config.userServiceUrl, 'subscription-service');

/** { id, name, email, phone, roles, status } or null if user-service is unreachable */
async function getUser(userId) {
  try {
    const { data } = await userService.get(`/internal/users/${userId}`);
    return data.data;
  } catch (err) {
    logger.warn(`Could not load user ${userId}: ${err.message}`);
    return null;
  }
}

module.exports = { getUser };
