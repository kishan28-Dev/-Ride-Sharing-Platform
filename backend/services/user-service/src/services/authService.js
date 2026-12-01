/**
 * Auth business logic: register, login, refresh, logout,
 * email verification and forgot/reset password.
 * Controllers only handle HTTP; the rules live here.
 */
const bcrypt = require('bcryptjs');
const { ApiError, emailService } = require('@rs/shared');
const { User, USER_STATUS } = require('../models/User');
const tokenService = require('./tokenService');
const emailTemplates = require('./emailTemplates');
const { generateToken, sha256 } = require('../utils/crypto');
const config = require('../config');
const logger = require('../utils/logger');

// Used when the email does not exist, so a failed login takes the same time
// either way (an attacker cannot tell which emails are registered).
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', config.auth.bcryptRounds);

function hashPassword(password) {
  return bcrypt.hash(password, config.auth.bcryptRounds);
}

/** Create the access + refresh tokens for a logged-in user. */
async function issueSession(user, meta) {
  const accessToken = tokenService.signAccessToken(user);
  const refresh = await tokenService.createRefreshToken(user, meta);
  return { accessToken, refreshToken: refresh.token, refreshJti: refresh.jti };
}

function assertNotSuspended(user) {
  if (user.status === USER_STATUS.SUSPENDED) {
    throw ApiError.forbidden(`Your account is suspended: ${user.suspension?.reason || 'contact support'}`);
  }
}

/** Create a new email-verification token, save its hash and email the link. */
async function sendVerificationEmail(user) {
  const token = generateToken();
  user.emailVerification = {
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + config.emailVerification.tokenTtlHours * 60 * 60 * 1000),
  };
  await user.save();
  await emailService.sendEmail({ to: user.email, ...emailTemplates.verifyEmail(user.name, token) }, logger);
}

async function register({ name, email, phone, password, roles }, meta) {
  // Friendly messages for duplicates (the unique index is the real guarantee)
  if (await User.exists({ email })) throw ApiError.conflict('An account with this email already exists');
  if (await User.exists({ phone })) throw ApiError.conflict('An account with this phone number already exists');

  const user = await User.create({
    name,
    email,
    phone,
    roles,
    passwordHash: await hashPassword(password),
    status: USER_STATUS.PENDING,
  });

  await sendVerificationEmail(user);

  // Log the user in straight away so they can continue with the verification steps
  const session = await issueSession(user, meta);
  return { user, ...session };
}

async function login({ email, password }, meta) {
  const user = await User.findOne({ email });
  const passwordOk = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !passwordOk) throw ApiError.unauthorized('Invalid email or password');

  assertNotSuspended(user);

  user.lastLoginAt = new Date();
  await user.save();

  const session = await issueSession(user, meta);
  return { user, ...session };
}

async function refresh(refreshToken, meta) {
  if (!refreshToken) throw ApiError.unauthorized('No session, please log in');

  const { userId, oldSession } = await tokenService.rotateRefreshToken(refreshToken);
  const user = await User.findById(userId);
  if (!user) throw ApiError.unauthorized('Account no longer exists');
  assertNotSuspended(user);

  // The new access token carries the CURRENT roles/status, so the frontend
  // calls /refresh after verification steps to get an up-to-date token.
  const session = await issueSession(user, meta);
  await tokenService.linkReplacement(oldSession, session.refreshJti);
  return { user, ...session };
}

async function logout(refreshToken) {
  if (refreshToken) await tokenService.revokeSessionByToken(refreshToken);
}

async function verifyEmail(token) {
  const user = await User.findOne({
    'emailVerification.tokenHash': sha256(token),
    'emailVerification.expiresAt': { $gt: new Date() },
  });
  if (!user) throw ApiError.badRequest('This verification link is invalid or has expired');

  user.emailVerified = true;
  user.emailVerification = undefined; // one-time use
  if (user.status === USER_STATUS.PENDING) user.status = USER_STATUS.EMAIL_VERIFIED;
  await user.save();
  return user;
}

async function resendVerificationEmail(userId) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.notFound('User not found');
  if (user.emailVerified) throw ApiError.conflict('Email is already verified');
  await sendVerificationEmail(user);
}

/**
 * Always "succeeds" (same response whether the email exists or not),
 * so this endpoint cannot be used to find out who has an account.
 */
async function forgotPassword(email) {
  const user = await User.findOne({ email });
  if (!user || user.status === USER_STATUS.SUSPENDED) return;

  const token = generateToken();
  user.passwordReset = {
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + config.passwordReset.tokenTtlMinutes * 60 * 1000),
  };
  await user.save();
  await emailService.sendEmail({ to: user.email, ...emailTemplates.resetPassword(user.name, token) }, logger);
}

async function resetPassword(token, newPassword) {
  const user = await User.findOne({
    'passwordReset.tokenHash': sha256(token),
    'passwordReset.expiresAt': { $gt: new Date() },
  });
  if (!user) throw ApiError.badRequest('This reset link is invalid or has expired');

  user.passwordHash = await hashPassword(newPassword);
  user.passwordReset = undefined;
  await user.save();

  // Log out everywhere: someone may have known the old password
  await tokenService.revokeAllSessions(user._id);
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.notFound('User not found');

  const ok = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!ok) throw ApiError.badRequest('Current password is incorrect', [{ field: 'currentPassword', message: 'Incorrect password' }]);

  user.passwordHash = await hashPassword(newPassword);
  await user.save();
  await tokenService.revokeAllSessions(user._id); // other devices must log in again
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  verifyEmail,
  resendVerificationEmail,
  forgotPassword,
  resetPassword,
  changePassword,
  issueSession,
};
