/**
 * MongoDB connection with a simple retry loop.
 * (MongoDB in Docker can take a few seconds to start, so we retry.)
 *
 * Each service passes its own database name (rs_users, rs_vehicles, ...),
 * so all services can share one MONGO_URL but keep separate databases.
 */
const os = require('os');
const mongoose = require('mongoose');

/**
 * Options passed to every mongoose.connect().
 * runtimeAdapters.os: the MongoDB driver (v7.8+) otherwise loads 'os' with a
 * dynamic import(), which fails inside Jest and makes the connection handshake
 * fail. Giving it Node's os module directly avoids that.
 */
const BASE_CONNECT_OPTIONS = { runtimeAdapters: { os } };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Hide the password if the URL contains one (e.g. MongoDB Atlas). */
function redactMongoUrl(url) {
  return url.replace(/\/\/([^@/]+)@/, '//***:***@');
}

async function connectDB({ url, dbName, logger, retries = 10, retryDelayMs = 3000 }) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await mongoose.connect(url, { ...BASE_CONNECT_OPTIONS, dbName, serverSelectionTimeoutMS: 5000 });
      logger.info(`MongoDB connected: ${redactMongoUrl(url)} (db: ${dbName})`);
      return mongoose.connection;
    } catch (err) {
      logger.warn(`MongoDB connection attempt ${attempt}/${retries} failed: ${err.message}`);
      if (attempt === retries) throw err;
      await sleep(retryDelayMs);
    }
  }
  return null;
}

async function disconnectDB() {
  await mongoose.disconnect();
}

/** 'connected' | 'connecting' | 'disconnected' | 'disconnecting' */
function getDbStatus() {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  return states[mongoose.connection.readyState] || 'unknown';
}

module.exports = { connectDB, disconnectDB, getDbStatus, redactMongoUrl, BASE_CONNECT_OPTIONS };
