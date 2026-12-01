/**
 * Incident -> response object, with live SLA info for the countdown timer.
 */
function slaInfo(incident, now = new Date()) {
  const open = ['OPEN', 'IN_PROGRESS'].includes(incident.status);
  const remainingMinutes = Math.round((incident.etaAt - now) / 60000);
  return {
    slaHours: incident.slaHours,
    etaAt: incident.etaAt,
    remainingMinutes: open ? remainingMinutes : null, // negative = overdue
    breached: incident.slaBreached || (open && remainingMinutes < 0),
  };
}

function toIncidentResponse(incident, { forAdmin = false, users = {} } = {}) {
  const response = {
    id: incident._id.toString(),
    ticketId: incident.ticketId,
    type: incident.type,
    description: incident.description,
    status: incident.status,
    priority: incident.priority,
    summary: incident.summary,
    bookingId: incident.bookingId,
    rideId: incident.rideId,
    rideInfo: incident.rideInfo,
    reporterRole: incident.reporterRole,
    photoUrls: incident.photos.map((_, i) => `/api/incidents/${incident._id}/photos/${i}`),
    sla: slaInfo(incident),
    resolvedAt: incident.resolvedAt || null,
    closedAt: incident.closedAt || null,
    createdAt: incident.createdAt,
    timeline: incident.timeline.map((t) => ({ at: t.at, action: t.action, byRole: t.byRole, fromStatus: t.fromStatus, toStatus: t.toStatus, comment: t.comment })),
  };
  if (forAdmin) {
    response.reporter = { id: incident.reporterId, name: users[incident.reporterId]?.name || null, role: incident.reporterRole };
    response.reportedUser = incident.reportedUserId
      ? { id: incident.reportedUserId, name: users[incident.reportedUserId]?.name || null, status: users[incident.reportedUserId]?.status || null }
      : null;
    response.aiSuggestion = incident.aiSuggestion;
    response.priorityManuallySet = incident.priorityManuallySet;
  }
  return response;
}

module.exports = { toIncidentResponse, slaInfo };
