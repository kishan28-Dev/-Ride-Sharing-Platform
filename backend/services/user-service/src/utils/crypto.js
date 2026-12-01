/**
 * Small crypto helpers.
 */
const crypto = require('crypto');

/** Random URL-safe token for email/reset links (the user gets this). */
function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

/** SHA-256 hash. We store only hashes of tokens/OTPs, so a DB leak does not leak them. */
function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

/** Random numeric OTP, e.g. "048213" (crypto.randomInt is cryptographically secure). */
function generateOtp(length) {
  const max = 10 ** length;
  return String(crypto.randomInt(0, max)).padStart(length, '0');
}

module.exports = { generateToken, sha256, generateOtp };
