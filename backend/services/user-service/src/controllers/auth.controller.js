/**
 * /api/auth handlers: read the request, call authService, send the response.
 * Login/register/refresh return { user, accessToken } and set the
 * refresh token as an httpOnly cookie.
 */
const { sendSuccess } = require('@rs/shared');
const authService = require('../services/authService');
const tokenService = require('../services/tokenService');
const { toUserResponse } = require('../utils/userResponse');
const config = require('../config');

const requestMeta = (req) => ({ userAgent: req.get('user-agent'), ip: req.ip });

function sendSession(res, { user, accessToken, refreshToken }, statusCode = 200) {
  res.cookie(config.auth.refreshCookieName, refreshToken, tokenService.refreshCookieOptions());
  return sendSuccess(res, { user: toUserResponse(user), accessToken }, statusCode);
}

function clearRefreshCookie(res) {
  const { maxAge, ...options } = tokenService.refreshCookieOptions(); // eslint-disable-line no-unused-vars
  res.clearCookie(config.auth.refreshCookieName, options);
}

async function register(req, res) {
  const session = await authService.register(req.body, requestMeta(req));
  return sendSession(res, session, 201);
}

async function login(req, res) {
  const session = await authService.login(req.body, requestMeta(req));
  return sendSession(res, session);
}

async function refresh(req, res) {
  try {
    const session = await authService.refresh(req.cookies[config.auth.refreshCookieName], requestMeta(req));
    return sendSession(res, session);
  } catch (err) {
    clearRefreshCookie(res); // a bad cookie is useless, remove it
    throw err;
  }
}

async function logout(req, res) {
  await authService.logout(req.cookies[config.auth.refreshCookieName]);
  clearRefreshCookie(res);
  return sendSuccess(res, { message: 'Logged out' });
}

async function verifyEmail(req, res) {
  const user = await authService.verifyEmail(req.body.token);
  return sendSuccess(res, { message: 'Email verified', user: toUserResponse(user) });
}

async function forgotPassword(req, res) {
  await authService.forgotPassword(req.body.email);
  return sendSuccess(res, { message: 'If an account exists for this email, a reset link has been sent' });
}

async function resetPassword(req, res) {
  await authService.resetPassword(req.body.token, req.body.password);
  clearRefreshCookie(res);
  return sendSuccess(res, { message: 'Password changed. Please log in with your new password' });
}

module.exports = { register, login, refresh, logout, verifyEmail, forgotPassword, resetPassword, sendSession, requestMeta };
