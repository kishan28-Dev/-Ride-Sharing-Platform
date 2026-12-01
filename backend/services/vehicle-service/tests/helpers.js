/**
 * Test helpers for vehicle-service. Other services are mocked with jest.spyOn.
 */
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const tokenFor = (id, roles) => jwt.sign({ sub: id, roles, status: 'VERIFIED' }, process.env.JWT_ACCESS_SECRET, { expiresIn: '10m' });
const newId = () => new mongoose.Types.ObjectId().toString();
const auth = (token) => ({ Authorization: `Bearer ${token}` });

const FAKE_PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const FAKE_PDF = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(64, 1)]);

const vehicleBody = (overrides = {}) => ({
  vehicleNumber: 'MH 12 AB 1234',
  make: 'Maruti Suzuki',
  model: 'Swift',
  color: 'White',
  type: 'HATCHBACK',
  seats: 5,
  fuelType: 'PETROL',
  registrationYear: 2021,
  ...overrides,
});

async function waitFor(fn, timeoutMs = 3000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const result = await fn();
    if (result) return result;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('waitFor timed out');
}

module.exports = { tokenFor, newId, auth, FAKE_PNG, FAKE_PDF, vehicleBody, waitFor };
