/**
 * A ticket created just before a restart keeps aiSuggestion PENDING; at start-up
 * resumePendingTriage() finishes it (here without an AI key -> UNAVAILABLE).
 */
const mongoose = require('mongoose');
const memoryDb = require('@rs/shared/testing/memoryDb');
const { aiClient } = require('@rs/shared');
const { Incident } = require('../src/models');
const { resumePendingTriage } = require('../src/services/aiTriage');

beforeAll(memoryDb.start);
afterAll(memoryDb.stop);
afterEach(async () => {
  await memoryDb.clear();
  jest.restoreAllMocks();
});

test('pending AI triage is finished at start-up', async () => {
  jest.spyOn(aiClient, 'isAiConfigured').mockReturnValue(false);
  const id = () => new mongoose.Types.ObjectId().toString();
  const ticket = await Incident.create({
    ticketId: '2026-0001',
    reporterId: id(),
    reporterRole: 'RIDER',
    bookingId: id(),
    type: 'SAFETY',
    description: 'Driver was speeding on the highway',
    priority: 'CRITICAL',
    priorityRank: 4,
    aiSuggestion: { status: 'PENDING' },
    slaHours: 24,
    etaAt: new Date(Date.now() + 24 * 3600 * 1000),
  });

  await resumePendingTriage();

  const after = await Incident.findById(ticket._id);
  expect(after.aiSuggestion.status).toBe('UNAVAILABLE');
  expect(after.priority).toBe('CRITICAL'); // default priority for SAFETY kept
});
