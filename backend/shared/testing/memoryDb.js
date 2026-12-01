/**
 * Test helper: starts a throw-away in-memory MongoDB so tests never touch
 * your real database. (The first run downloads a MongoDB binary, ~100 MB.)
 *
 *   const memoryDb = require('@rs/shared/testing/memoryDb');
 *   beforeAll(memoryDb.start); afterAll(memoryDb.stop); afterEach(memoryDb.clear);
 */
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { BASE_CONNECT_OPTIONS } = require('../src/db/connectDB');

let mongoServer;

async function start() {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri(), { ...BASE_CONNECT_OPTIONS, dbName: 'test' });
}

async function stop() {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}

/** Empty every collection (call between tests). */
async function clear() {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

module.exports = { start, stop, clear };
