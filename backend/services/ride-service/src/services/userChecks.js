/**
 * "Only VERIFIED users can book or offer rides."
 * We ask user-service for the CURRENT status (not the token), so a user
 * suspended a minute ago is blocked immediately.
 */
const { ApiError } = require('@rs/shared');
const clients = require('../clients');

async function requireVerifiedUser(userId) {
  const user = await clients.getUser(userId);
  if (!user) throw ApiError.notFound('User not found');
  if (user.status === 'SUSPENDED') throw ApiError.forbidden('Your account is suspended').withCode('SUSPENDED');
  if (user.status !== 'VERIFIED') {
    throw ApiError.forbidden('Complete your verification (email, phone, ID) before booking or offering rides').withCode('NOT_VERIFIED');
  }
  return user;
}

module.exports = { requireVerifiedUser };
