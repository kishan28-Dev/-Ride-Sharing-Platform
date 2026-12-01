/**
 * One uploaded document (RC / INSURANCE / PUC) for a vehicle.
 * Every upload is a new "version"; old versions are kept as history.
 *
 * reviewStatus:
 *   PENDING_REVIEW - waiting for the admin (after the AI check)
 *   APPROVED       - admin approved (this is what makes the vehicle ACTIVE)
 *   REJECTED       - admin rejected (reason given)
 *   SUPERSEDED     - replaced by a newer version (its file is removed)
 *
 * An APPROVED document stays in use until a NEWER version of the same type
 * is approved, so a driver renewing their PUC is not blocked meanwhile.
 */
const mongoose = require('mongoose');
const config = require('../config');

const AI_STATUS = Object.freeze({
  PROCESSING: 'PROCESSING',
  AI_PASSED: 'AI_PASSED',
  AI_FLAGGED: 'AI_FLAGGED',
  NEEDS_MANUAL_REVIEW: 'NEEDS_MANUAL_REVIEW',
});
const REVIEW_STATUS = Object.freeze({
  PENDING_REVIEW: 'PENDING_REVIEW',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  SUPERSEDED: 'SUPERSEDED',
});

// The fields we read from a document (by AI, possibly corrected by the admin)
const fieldsSchema = new mongoose.Schema(
  {
    docType: String,
    vehicleNumber: String,
    ownerName: String,
    registrationDate: Date,
    validFrom: Date,
    validTill: Date,
    policyNumber: String,
  },
  { _id: false }
);

// One rule result. severity WARNING = shown to the admin but does not fail the document
const ruleResultSchema = new mongoose.Schema(
  { rule: String, passed: Boolean, severity: { type: String, enum: ['ERROR', 'WARNING'] }, reason: String },
  { _id: false }
);

const vehicleDocumentSchema = new mongoose.Schema(
  {
    vehicleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', required: true, index: true },
    driverId: { type: String, required: true, index: true },
    docType: { type: String, enum: config.documents.types, required: true },
    version: { type: Number, required: true },

    file: {
      key: String, // storage key (removed when SUPERSEDED)
      fileType: String, // jpg | png | webp | pdf
      mimeType: String,
      originalName: String,
      size: Number,
    },

    ai: {
      status: { type: String, enum: Object.values(AI_STATUS) },
      extracted: fieldsSchema,
      ruleResults: [ruleResultSchema],
      ocrConfidence: Number, // 0-100
      confidenceScore: Number, // 0-100
      note: String, // why it needs manual review, if it does
      processedAt: Date,
    },
    reviewPriority: { type: Number, default: 0 }, // higher = earlier in the admin queue

    reviewStatus: { type: String, enum: Object.values(REVIEW_STATUS), default: REVIEW_STATUS.PENDING_REVIEW, index: true },
    review: {
      reviewedBy: String,
      reviewedAt: Date,
      reason: String,
      editedFields: [String], // which fields the admin corrected
      ruleResults: [ruleResultSchema], // rules re-checked on the final fields
    },

    // Fields used after approval (AI fields + admin corrections) and the expiry date
    finalFields: fieldsSchema,
    expiresAt: { type: Date, index: true },
    expiryReminderSentAt: Date,
    expiredAt: Date, // set by the daily job when it processed the expiry
  },
  { timestamps: true }
);

vehicleDocumentSchema.index({ vehicleId: 1, docType: 1, version: -1 });
vehicleDocumentSchema.index({ reviewStatus: 1, reviewPriority: -1, createdAt: 1 });

const VehicleDocument = mongoose.model('VehicleDocument', vehicleDocumentSchema);

module.exports = { VehicleDocument, AI_STATUS, REVIEW_STATUS };
