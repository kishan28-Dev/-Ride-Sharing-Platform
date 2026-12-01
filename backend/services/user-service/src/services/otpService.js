/**
 * Mobile OTP rules (numbers live in config.otp):
 *   - 6 digits, valid for 5 minutes
 *   - max 3 wrong tries, then a new OTP must be requested
 *   - a new OTP can be requested only 60 seconds after the last one
 * Only a SHA-256 hash of the OTP is stored.
 */
const { ApiError, env } = require('@rs/shared');
const { User, USER_STATUS } = require('../models/User');
const { sha256, generateOtp } = require('../utils/crypto');
const { getSmsProvider } = require('./sms/smsProvider');
const config = require('../config');
const logger = require('../utils/logger');

const OTP_RULES = config.otp;

// Test-only: lets tests read the OTP that the mock provider "sent"
const testHooks = { lastMockOtp: null };

/** Warn at start-up if OTP delivery is not real. */
function checkOtpConfig() {
  if (!getSmsProvider(OTP_RULES.mode)) {
    logger.error(`OTP_MODE="${OTP_RULES.mode}" has no SMS provider. Use OTP_MODE=mock for development.`);
  } else if (OTP_RULES.mode === 'mock') {
    if (env.isProduction) logger.warn('OTP_MODE=mock in production: OTPs are only printed in the server log!');
    else logger.info('OTP_MODE=mock: OTPs are printed in this terminal.');
  }
}

/** Seconds until a new OTP may be requested (0 = now). */
function secondsUntilResend(user) {
  if (!user.otp?.lastSentAt) return 0;
  const elapsed = (Date.now() - user.otp.lastSentAt.getTime()) / 1000;
  return Math.max(0, Math.ceil(OTP_RULES.resendAfterSeconds - elapsed));
}

/** OTP state for the frontend (timer + tries left). Never includes the OTP itself. */
function getOtpState(user) {
  if (!user.otp?.codeHash) return { active: false, resendAfterSeconds: secondsUntilResend(user) };
  return {
    active: user.otp.expiresAt > new Date(),
    expiresAt: user.otp.expiresAt,
    attemptsLeft: Math.max(0, OTP_RULES.maxAttempts - user.otp.attempts),
    resendAfterSeconds: secondsUntilResend(user),
  };
}

async function sendOtp(user) {
  if (user.phoneVerified) throw ApiError.conflict('Phone number is already verified');
  if (!user.emailVerified) throw ApiError.conflict('Please verify your email first');

  const wait = secondsUntilResend(user);
  if (wait > 0) throw ApiError.tooManyRequests(`Please wait ${wait} seconds before requesting a new OTP`);

  const provider = getSmsProvider(OTP_RULES.mode);
  if (!provider) throw ApiError.serviceUnavailable('SMS service is not configured');

  const otp = generateOtp(OTP_RULES.length);
  user.otp = {
    codeHash: sha256(otp),
    expiresAt: new Date(Date.now() + OTP_RULES.ttlMinutes * 60 * 1000),
    attempts: 0,
    lastSentAt: new Date(),
  };
  await user.save();

  if (env.isTest) testHooks.lastMockOtp = otp;
  await provider.send(user.phone, `Your RideShare OTP is ${otp}. It is valid for ${OTP_RULES.ttlMinutes} minutes.`);

  return getOtpState(user);
}

async function verifyOtp(userId, otp) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.notFound('User not found');
  if (user.phoneVerified) throw ApiError.conflict('Phone number is already verified');
  if (!user.otp?.codeHash) throw ApiError.badRequest('Please request an OTP first');
  if (user.otp.expiresAt < new Date()) throw ApiError.badRequest('OTP has expired, please request a new one');

  // Use up one try ATOMICALLY before comparing. Even if someone sends many
  // guesses at the same moment, MongoDB lets only maxAttempts of them through.
  const updated = await User.findOneAndUpdate(
    { _id: user._id, 'otp.attempts': { $lt: OTP_RULES.maxAttempts } },
    { $inc: { 'otp.attempts': 1 } },
    { returnDocument: 'after' }
  );
  if (!updated) throw ApiError.tooManyRequests('Too many wrong attempts, please request a new OTP');

  if (sha256(otp) !== updated.otp.codeHash) {
    const left = OTP_RULES.maxAttempts - updated.otp.attempts;
    throw ApiError.badRequest(
      left > 0 ? `Wrong OTP. ${left} ${left === 1 ? 'try' : 'tries'} left` : 'Wrong OTP. No tries left, please request a new OTP'
    );
  }

  // Correct OTP
  updated.phoneVerified = true;
  updated.otp = { lastSentAt: updated.otp.lastSentAt, attempts: 0 };
  if (updated.status === USER_STATUS.EMAIL_VERIFIED) updated.status = USER_STATUS.PHONE_VERIFIED;
  await updated.save();
  return updated;
}

module.exports = { sendOtp, verifyOtp, getOtpState, checkOtpConfig, testHooks };
