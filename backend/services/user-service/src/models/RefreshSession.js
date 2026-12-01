/**
 * One row per login session (per refresh token).
 *
 * The refresh token is a JWT that carries a random id (jti). We store the
 * jti here so we can:
 *  - log out (revoke the session),
 *  - rotate: every /refresh revokes the old token and issues a new one,
 *  - detect theft: if an already-revoked token is used again, someone copied
 *    it, so we revoke ALL sessions of that user.
 */
const mongoose = require('mongoose');

const refreshSessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    jti: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    revokedAt: Date,
    replacedBy: String, // jti of the token that replaced this one
    userAgent: String,
    ip: String,
  },
  { timestamps: true }
);

// MongoDB deletes expired sessions automatically (TTL index)
refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('RefreshSession', refreshSessionSchema);
