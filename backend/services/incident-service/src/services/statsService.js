/**
 * Numbers for the admin dashboard.
 */
const { Incident, INCIDENT_STATUS } = require('../models');

async function getStats() {
  const open = [INCIDENT_STATUS.OPEN, INCIDENT_STATUS.IN_PROGRESS];
  const [byStatus, byType, breachedOpen, resolution] = await Promise.all([
    Incident.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Incident.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }]),
    Incident.countDocuments({ status: { $in: open }, slaBreached: true }),
    Incident.aggregate([
      { $match: { resolvedAt: { $ne: null } } },
      { $group: { _id: null, avgMs: { $avg: { $subtract: ['$resolvedAt', '$createdAt'] } }, count: { $sum: 1 } } },
    ]),
  ]);
  const statusCounts = Object.fromEntries(byStatus.map((s) => [s._id, s.count]));
  return {
    open: (statusCounts.OPEN || 0) + (statusCounts.IN_PROGRESS || 0),
    slaBreachedOpen: breachedOpen,
    byStatus: statusCounts,
    byType: Object.fromEntries(byType.map((t) => [t._id, t.count])), // for the incidents-by-type chart
    avgResolutionHours: resolution[0] ? Math.round((resolution[0].avgMs / 3600000) * 10) / 10 : null,
  };
}

module.exports = { getStats };
