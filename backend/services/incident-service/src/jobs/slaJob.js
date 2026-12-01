/**
 * Every 15 minutes: open / in-progress tickets past their deadline (etaAt)
 * are marked slaBreached: true, with a timeline entry.
 */
const { scheduleJob } = require('@rs/shared');
const { Incident, INCIDENT_STATUS } = require('../models');
const config = require('../config');
const logger = require('../utils/logger');

async function markSlaBreaches(now = new Date()) {
  const result = await Incident.updateMany(
    { status: { $in: [INCIDENT_STATUS.OPEN, INCIDENT_STATUS.IN_PROGRESS] }, etaAt: { $lte: now }, slaBreached: false },
    {
      $set: { slaBreached: true, breachedAt: now },
      $push: { timeline: { at: now, action: 'SLA_BREACHED', by: 'system', byRole: 'SYSTEM', comment: 'Deadline passed without resolution' } },
    }
  );
  return { breached: result.modifiedCount };
}

function startJobs() {
  scheduleJob({ name: 'incident-sla', schedule: config.jobs.slaSchedule, task: markSlaBreaches, logger });
}

module.exports = { markSlaBreaches, startJobs };
