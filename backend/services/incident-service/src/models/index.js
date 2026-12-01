/**
 * Models of incident-service.
 *
 *   Incident - a ticket. ticketId looks like 2026-0042.
 *              status: OPEN -> IN_PROGRESS -> RESOLVED / REJECTED -> CLOSED
 *              timeline: every status change, comment, priority change, suspension
 *   Counter  - one counter per year ("incident-2026"), so ticket numbers
 *              restart at 0001 every year
 */
const mongoose = require('mongoose');
const config = require('../config');

const INCIDENT_STATUS = Object.freeze({ OPEN: 'OPEN', IN_PROGRESS: 'IN_PROGRESS', RESOLVED: 'RESOLVED', REJECTED: 'REJECTED', CLOSED: 'CLOSED' });

const timelineEntrySchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    action: { type: String, enum: ['CREATED', 'STATUS_CHANGED', 'COMMENT', 'PRIORITY_CHANGED', 'SUMMARY_EDITED', 'AI_TRIAGE', 'SLA_BREACHED', 'USER_SUSPENDED'] },
    by: String, // user id, or 'system' / 'ai'
    byRole: { type: String, enum: ['RIDER', 'DRIVER', 'ADMIN', 'SYSTEM'] },
    fromStatus: String,
    toStatus: String,
    comment: String,
  },
  { _id: false }
);

const incidentSchema = new mongoose.Schema(
  {
    ticketId: { type: String, required: true, unique: true }, // 2026-0042
    reporterId: { type: String, required: true, index: true },
    reporterRole: { type: String, enum: ['RIDER', 'DRIVER'], required: true }, // role on that booking
    reportedUserId: { type: String, index: true }, // the other person on the booking
    bookingId: { type: String, required: true, index: true },
    rideId: String,
    rideInfo: { pickup: String, drop: String, departureAt: Date, endedAt: Date, vehicleNumber: String },

    type: { type: String, enum: config.types, required: true },
    description: { type: String, required: true },
    photos: [{ key: String, mimeType: String, _id: false }],

    priority: { type: String, enum: config.priorities, required: true },
    priorityRank: { type: Number, required: true }, // 1-4, for sorting
    priorityManuallySet: { type: Boolean, default: false },
    summary: String, // one line for the admin (AI suggestion, editable)
    summaryEdited: { type: Boolean, default: false },
    aiSuggestion: {
      status: { type: String, enum: ['PENDING', 'DONE', 'UNAVAILABLE'] },
      priority: String,
      summary: String,
      note: String,
      at: Date,
    },

    status: { type: String, enum: Object.values(INCIDENT_STATUS), default: INCIDENT_STATUS.OPEN, index: true },
    slaHours: { type: Number, required: true },
    etaAt: { type: Date, required: true, index: true }, // createdAt + slaHours
    slaBreached: { type: Boolean, default: false },
    breachedAt: Date,
    resolvedAt: Date,
    closedAt: Date,

    timeline: [timelineEntrySchema],
  },
  { timestamps: true }
);
incidentSchema.index({ status: 1, priorityRank: -1, slaBreached: -1, etaAt: 1 }); // admin queue order

const counterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } });

module.exports = {
  Incident: mongoose.model('Incident', incidentSchema),
  Counter: mongoose.model('Counter', counterSchema),
  INCIDENT_STATUS,
};
