/**
 * /api/users/me/... handlers (the logged-in user's own account).
 *
 * Requests that change the user's status or roles also return a NEW access
 * token, so the frontend immediately sees the new status/roles.
 */
const { sendSuccess } = require('@rs/shared');
const userService = require('../services/userService');
const authService = require('../services/authService');
const otpService = require('../services/otpService');
const idVerificationService = require('../services/idVerificationService');
const tokenService = require('../services/tokenService');
const { sendSession, requestMeta } = require('./auth.controller');
const { toUserResponse } = require('../utils/userResponse');

function sendUserWithToken(res, user, statusCode = 200) {
  return sendSuccess(res, { user: toUserResponse(user), accessToken: tokenService.signAccessToken(user) }, statusCode);
}

async function getMe(req, res) {
  const user = await userService.getUserOrThrow(req.user.id);
  return sendSuccess(res, { user: toUserResponse(user) });
}

async function updateMe(req, res) {
  const user = await userService.updateProfile(req.user.id, req.body);
  return sendSuccess(res, { user: toUserResponse(user) });
}

async function changePassword(req, res) {
  await authService.changePassword(req.user.id, req.body);
  // All sessions were ended; start a fresh one for THIS device
  const user = await userService.getUserOrThrow(req.user.id);
  const session = await authService.issueSession(user, requestMeta(req));
  return sendSession(res, { user, ...session });
}

async function addRole(req, res) {
  const user = await userService.addRole(req.user.id, req.body.role);
  return sendUserWithToken(res, user);
}

async function getVerification(req, res) {
  return sendSuccess(res, await userService.getVerificationProgress(req.user.id));
}

async function resendVerificationEmail(req, res) {
  await authService.resendVerificationEmail(req.user.id);
  return sendSuccess(res, { message: 'Verification email sent' });
}

async function sendOtp(req, res) {
  const user = await userService.getUserOrThrow(req.user.id);
  const otp = await otpService.sendOtp(user);
  return sendSuccess(res, { message: 'OTP sent to your phone', otp });
}

async function verifyOtp(req, res) {
  const user = await otpService.verifyOtp(req.user.id, req.body.otp);
  return sendUserWithToken(res, user);
}

async function uploadIdDocument(req, res) {
  const user = await idVerificationService.submitIdDocument(req.user.id, req.body, req.file);
  // 202 Accepted: saved, the AI check is still running. Poll GET /api/users/me/verification
  return sendUserWithToken(res, user, 202);
}

module.exports = {
  getMe,
  updateMe,
  changePassword,
  addRole,
  getVerification,
  resendVerificationEmail,
  sendOtp,
  verifyOtp,
  uploadIdDocument,
};
