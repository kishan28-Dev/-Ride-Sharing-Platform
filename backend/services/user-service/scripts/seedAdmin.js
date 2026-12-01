/**
 * Creates (or updates) the admin account from .env:
 *   ADMIN_NAME, ADMIN_EMAIL, ADMIN_PHONE, ADMIN_PASSWORD
 *
 *   npm run seed:admin        (from the repo root)
 *
 * Safe to run many times: if the admin exists, its password/name are updated.
 */
const bcrypt = require('bcryptjs');
const { env, connectDB, disconnectDB } = require('@rs/shared');
const { User, USER_STATUS } = require('../src/models/User');
const config = require('../src/config');
const logger = require('../src/utils/logger');

async function seedAdmin() {
  const name = env.getEnv('ADMIN_NAME', 'Platform Admin');
  const email = env.requireEnv('ADMIN_EMAIL').toLowerCase();
  const phone = env.getEnv('ADMIN_PHONE', '+919000000000');
  const password = env.requireEnv('ADMIN_PASSWORD');

  if (password.length < 8) throw new Error('ADMIN_PASSWORD must be at least 8 characters');

  await connectDB({ url: config.mongoUrl, dbName: config.dbName, logger, retries: 3 });

  const passwordHash = await bcrypt.hash(password, config.auth.bcryptRounds);
  const admin = await User.findOneAndUpdate(
    { email },
    {
      $set: {
        name,
        phone,
        passwordHash,
        roles: ['ADMIN'],
        status: USER_STATUS.VERIFIED, // admins skip the verification steps
        emailVerified: true,
        phoneVerified: true,
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  logger.info(`Admin ready: ${admin.email} (id ${admin._id}). Log in with ADMIN_EMAIL / ADMIN_PASSWORD from .env`);
}

seedAdmin()
  .catch((err) => {
    logger.error(`Seeding admin failed: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());
