/**
 * Incident tickets: report, view, comment, and admin actions
 * (status changes, triage, suspend the reported user).
 */
const { ApiError, ROLES, storage, MIME_BY_TYPE, dates } = require('@rs/shared');
const { Incident, INCIDENT_STATUS } = require('../models');
const { nextTicketId } = require('./ticketId');
const aiTriage = require('./aiTriage');
const clients = require('../clients');
const config = require('../config');

const { dayjs } = dates;
const CLOSED_STATES = [INCIDENT_STATUS.RESOLVED, INCIDENT_STATUS.REJECTED, INCIDENT_STATUS.CLOSED];

// ---------- 2-day reporting window ----------

/**
 * Can this booking be reported now?
 *   ride in progress            -> yes
 *   ride ended / was cancelled  -> yes, until endedAt + 2 days
 *   ride not started yet        -> no
 */
function reportingWindow(booking, now = new Date()) {
  if (booking.ride.status === 'STARTED') return { canReport: true, windowEndsAt: null, reason: null };
  if (!booking.endedAt) {
    return { canReport: false, windowEndsAt: null, reason: 'The ride has not started yet', code: 'RIDE_NOT_STARTED' };
  }
  const windowEndsAt = dayjs(booking.endedAt).add(config.reportingWindowDays, 'day').toDate();
  if (now > windowEndsAt) {
    return {
      canReport: false,
      windowEndsAt,
      reason: `Incidents must be reported within ${config.reportingWindowDays} days of the ride's end`,
      code: 'REPORTING_WINDOW_CLOSED',
    };
  }
  return { canReport: true, windowEndsAt, reason: null };
}

/** The user's recent bookings, each marked reportable or not (for the "pick a booking" list). */
async function eligibleBookings(userId, now = new Date()) {
  const bookings = await clients.listUserBookings(userId, config.reportingWindowDays + 7);
  return bookings.map((b) => ({ ...b, ...reportingWindow(b, now) }));
}

// ---------- create ----------

async function createIncident(user, { bookingId, type, description }, photos = [], now = new Date()) {
  const booking = await clients.getBooking(bookingId);

  let reporterRole;
  let reportedUserId;
  if (booking.riderId === user.id) {
    reporterRole = 'RIDER';
    reportedUserId = booking.driverId;
  } else if (booking.driverId === user.id) {
    reporterRole = 'DRIVER';
    reportedUserId = booking.riderId;
  } else {
    throw ApiError.forbidden('You can only report incidents for your own bookings');
  }

  const window = reportingWindow(booking, now);
  if (!window.canReport) throw ApiError.badRequest(window.reason).withCode(window.code);

  const duplicate = await Incident.exists({ reporterId: user.id, bookingId, type, status: { $nin: CLOSED_STATES } });
  if (duplicate) throw ApiError.conflict('You already have an open ticket of this type for this booking').withCode('DUPLICATE_INCIDENT');

  const savedPhotos = [];
  for (const photo of photos) {
    const key = await storage.saveFile(photo.buffer, { folder: 'incident-photos', extension: photo.detectedType });
    savedPhotos.push({ key, mimeType: MIME_BY_TYPE[photo.detectedType] });
  }

  const priority = config.defaultPriority[type];
  const slaHours = config.slaHours[type];
  const incident = await Incident.create({
    ticketId: await nextTicketId(now),
    reporterId: user.id,
    reporterRole,
    reportedUserId,
    bookingId,
    rideId: booking.rideId,
    rideInfo: { pickup: booking.ride.pickup, drop: booking.ride.drop, departureAt: booking.ride.departureAt, endedAt: booking.endedAt, vehicleNumber: booking.ride.vehicleNumber },
    type,
    description,
    photos: savedPhotos,
    priority,
    priorityRank: config.priorityRank[priority],
    summary: aiTriage.fallbackSummary(description),
    aiSuggestion: { status: 'PENDING' },
    slaHours,
    etaAt: dayjs(now).add(slaHours, 'hour').toDate(), // saved when the ticket is created
    timeline: [{ at: now, action: 'CREATED', by: user.id, byRole: reporterRole, toStatus: INCIDENT_STATUS.OPEN, comment: `${type} reported` }],
  });

  setImmediate(() => aiTriage.runTriage(incident._id)); // AI suggestion in the background
  return incident;
}

// ---------- read ----------

const isAdmin = (user) => user.roles.includes(ROLES.ADMIN);

async function getIncidentForUser(incidentId, user) {
  const incident = await Incident.findById(incidentId);
  if (!incident) throw ApiError.notFound('Incident not found');
  if (!isAdmin(user) && incident.reporterId !== user.id) throw ApiError.forbidden('This is not your ticket');
  return incident;
}

async function listMine(userId, { page, limit }) {
  const filter = { reporterId: userId };
  const [items, total] = await Promise.all([
    Incident.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Incident.countDocuments(filter),
  ]);
  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

async function getPhoto(incident, index) {
  const photo = incident.photos[index];
  if (!photo || !(await storage.fileExists(photo.key))) throw ApiError.notFound('Photo not found');
  return { stream: storage.createReadStream(photo.key), mimeType: photo.mimeType };
}

// ---------- comments ----------

async function addComment(incidentId, user, comment) {
  const incident = await getIncidentForUser(incidentId, user);
  if (incident.status === INCIDENT_STATUS.CLOSED) throw ApiError.conflict('This ticket is closed');
  incident.timeline.push({ action: 'COMMENT', by: user.id, byRole: isAdmin(user) ? 'ADMIN' : incident.reporterRole, comment });
  await incident.save();
  return incident;
}

// ---------- admin ----------

/**
 * Queue order: highest priority first, then SLA-breached first, then the
 * ticket whose deadline (etaAt) is closest.
 */
async function adminQueue({ status, type, priority, breached, page, limit }) {
  const filter = { status: status ? status : { $in: [INCIDENT_STATUS.OPEN, INCIDENT_STATUS.IN_PROGRESS] } };
  if (type) filter.type = type;
  if (priority) filter.priority = priority;
  if (breached !== undefined) filter.slaBreached = breached;

  const [items, total] = await Promise.all([
    Incident.find(filter).sort({ priorityRank: -1, slaBreached: -1, etaAt: 1 }).skip((page - 1) * limit).limit(limit),
    Incident.countDocuments(filter),
  ]);
  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

async function changeStatus(incidentId, admin, { status, comment }, now = new Date()) {
  const incident = await Incident.findById(incidentId);
  if (!incident) throw ApiError.notFound('Incident not found');

  const allowed = config.transitions[incident.status];
  if (!allowed.includes(status)) {
    throw ApiError.conflict(`Cannot move a ${incident.status} ticket to ${status}. Allowed: ${allowed.join(', ') || 'none'}`).withCode('INVALID_TRANSITION');
  }
  if (config.commentRequiredFor.includes(status) && !comment) {
    throw ApiError.badRequest('Validation failed', [{ field: 'comment', message: `A comment is required to mark a ticket ${status}` }]);
  }

  const fromStatus = incident.status;
  incident.status = status;
  if (status === INCIDENT_STATUS.RESOLVED || status === INCIDENT_STATUS.REJECTED) {
    incident.resolvedAt = now;
    // Resolved after the deadline still counts as a breach
    if (now > incident.etaAt && !incident.slaBreached) {
      incident.slaBreached = true;
      incident.breachedAt = incident.etaAt;
    }
  }
  if (status === INCIDENT_STATUS.CLOSED) incident.closedAt = now;
  incident.timeline.push({ at: now, action: 'STATUS_CHANGED', by: admin.id, byRole: 'ADMIN', fromStatus, toStatus: status, comment });
  await incident.save();
  return incident;
}

async function triage(incidentId, admin, { priority, summary }) {
  const incident = await Incident.findById(incidentId);
  if (!incident) throw ApiError.notFound('Incident not found');
  if (priority && priority !== incident.priority) {
    incident.timeline.push({ action: 'PRIORITY_CHANGED', by: admin.id, byRole: 'ADMIN', comment: `${incident.priority} -> ${priority}` });
    incident.priority = priority;
    incident.priorityRank = config.priorityRank[priority];
    incident.priorityManuallySet = true;
  }
  if (summary && summary !== incident.summary) {
    incident.timeline.push({ action: 'SUMMARY_EDITED', by: admin.id, byRole: 'ADMIN', comment: summary });
    incident.summary = summary;
    incident.summaryEdited = true;
  }
  await incident.save();
  return incident;
}

/** Admin suspends the reported user (user-service does the actual suspension). */
async function suspendReportedUser(incidentId, admin, reason) {
  const incident = await Incident.findById(incidentId);
  if (!incident) throw ApiError.notFound('Incident not found');
  if (!incident.reportedUserId) throw ApiError.conflict('This ticket has no reported user');

  const user = await clients.suspendUser(incident.reportedUserId, reason, `admin ${admin.id} via ticket ${incident.ticketId}`);
  incident.timeline.push({ action: 'USER_SUSPENDED', by: admin.id, byRole: 'ADMIN', comment: `Suspended ${user.name}: ${reason}` });
  await incident.save();
  return { incident, user };
}

module.exports = {
  reportingWindow,
  eligibleBookings,
  createIncident,
  getIncidentForUser,
  listMine,
  getPhoto,
  addComment,
  adminQueue,
  changeStatus,
  triage,
  suspendReportedUser,
};
