/**
 * Helper for each service's scripts/seedDemo.js (called by `npm run seed:demo`).
 * Reads the demo plan file, empties THIS service's database, runs the seed
 * function, rebuilds the indexes and disconnects.
 */
const fs = require('fs');
const mongoose = require('mongoose');
const { connectDB, disconnectDB } = require('./connectDB');

async function runSeed({ config, logger, seed }) {
  const planFile = process.argv[2];
  if (!planFile) throw new Error('Run this through "npm run seed:demo" from the repo root');
  const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));

  try {
    await connectDB({ url: config.mongoUrl, dbName: config.dbName, logger, retries: 2, retryDelayMs: 1000 });
    await mongoose.connection.dropDatabase();
    const summary = await seed(plan);
    await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));
    logger.info(`Seeded ${config.dbName}: ${summary}`);
  } catch (err) {
    logger.error(`Seeding ${config.dbName} failed: ${err.stack || err.message}`);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

module.exports = { runSeed };
