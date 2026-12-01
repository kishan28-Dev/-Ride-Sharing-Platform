/**
 * Access tokens + refresh tokens.
 *
 *  Access token  - JWT, 15 min, sent by the client as "Authorization: Bearer ...".
 *                  Kept in memory by the frontend (not localStorage).
 *  Refresh token - JWT, 7 days, stored ONLY in an httpOnly cookie (JavaScript
 *                  cannot read it). Used to get a new access token.
 */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { ApiError, env } = require('@rs/shared');
const RefreshSession = require('../models/RefreshSession');
const config = require('../config');

function signAccessToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), roles: user.roles, status: user.status },
    env.requireEnv('JWT_ACCESS_SECRET'),
    { expiresIn: config.auth.accessTokenExpiresIn }
  );
}

/** Create a new session row and a refresh JWT that points to it. */
async function createRefreshToken(user, { userAgent, ip } = {}) {
  const jti = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + config.auth.refreshTokenDays * 24 * 60 * 60 * 1000);

  await RefreshSession.create({ userId: user._id, jti, expiresAt, userAgent, ip });

  const token = jwt.sign({ sub: user._id.toString(), jti }, env.requireEnv('JWT_REFRESH_SECRET'), {
    expiresIn: `${config.auth.refreshTokenDays}d`,
  });
  return { token, jti, expiresAt };
}

/** Check a refresh token's signature and expiry. Throws 401 if invalid. */
function verifyRefreshJwt(token) {
  try {
    return jwt.verify(token, env.requireEnv('JWT_REFRESH_SECRET'));
  } catch {
    throw ApiError.unauthorized('Session expired, please log in again');
  }
}

/**
 * Rotate a refresh token: the old one stops working, a new one is issued.
 * If a token that was ALREADY rotated/revoked is used again, it was probably
 * stolen, so every session of that user is ended.
 */
async function rotateRefreshToken(oldToken) {
  const payload = verifyRefreshJwt(oldToken);
  const session = await RefreshSession.findOne({ jti: payload.jti });

  if (!session) throw ApiError.unauthorized('Session expired, please log in again');

  if (session.revokedAt) {
    await revokeAllSessions(session.userId);
    throw ApiError.unauthorized('Session was already used. For your safety all sessions were logged out');
  }

  // Revoke the old session atomically, so two parallel refreshes cannot both succeed
  const revoked = await RefreshSession.findOneAndUpdate(
    { _id: session._id, revokedAt: null },
    { revokedAt: new Date() },
    { returnDocument: 'after' }
  );
  if (!revoked) throw ApiError.unauthorized('Session was already used, please log in again');

  return { userId: session.userId, oldSession: revoked };
}

async function linkReplacement(oldSession, newJti) {
  await RefreshSession.updateOne({ _id: oldSession._id }, { replacedBy: newJti });
}

async function revokeSessionByToken(token) {
  try {
    const payload = jwt.verify(token, env.requireEnv('JWT_REFRESH_SECRET'));
    await RefreshSession.updateOne({ jti: payload.jti, revokedAt: null }, { revokedAt: new Date() });
  } catch {
    // An invalid token on logout is fine: there is nothing to revoke
  }
}

async function revokeAllSessions(userId) {
  await RefreshSession.updateMany({ userId, revokedAt: null }, { revokedAt: new Date() });
}

/** Cookie options for the refresh token. */
function refreshCookieOptions() {
  return {
    httpOnly: true, // JavaScript in the browser cannot read it (protects against XSS)
    secure: env.isProduction, // HTTPS only in production
    sameSite: 'lax', // not sent on cross-site POSTs (protects against CSRF)
    path: config.auth.refreshCookiePath,
    maxAge: config.auth.refreshTokenDays * 24 * 60 * 60 * 1000,
  };
}

module.exports = {
  signAccessToken,
  createRefreshToken,
  rotateRefreshToken,
  linkReplacement,
  revokeSessionByToken,
  revokeAllSessions,
  refreshCookieOptions,
};
