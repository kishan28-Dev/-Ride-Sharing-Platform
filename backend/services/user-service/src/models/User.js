/**
 * User model.
 *
 * Status flow:
 *   PENDING -> EMAIL_VERIFIED -> PHONE_VERIFIED -> ID_SUBMITTED -> VERIFIED
 *                                                               -> REJECTED (can upload again)
 *   Any non-admin user can be SUSPENDED by an admin (and unsuspended later).
 *
 * Secrets are never stored in plain text:
 *   password -> bcrypt hash, email/reset tokens and OTP -> SHA-256 hash,
 *   government ID -> only the last 4 characters.
 */
const mongoose = require('mongoose');

const ROLES = ['RIDER', 'DRIVER', 'ADMIN'];
const USER_STATUS = Object.freeze({
  PENDING: 'PENDING',
  EMAIL_VERIFIED: 'EMAIL_VERIFIED',
  PHONE_VERIFIED: 'PHONE_VERIFIED',
  ID_SUBMITTED: 'ID_SUBMITTED',
  VERIFIED: 'VERIFIED',
  REJECTED: 'REJECTED',
  SUSPENDED: 'SUSPENDED',
});
const ID_DOC_TYPES = ['AADHAAR', 'DRIVING_LICENCE', 'PAN'];
const AI_STATUS = Object.freeze({
  PROCESSING: 'PROCESSING',
  AI_PASSED: 'AI_PASSED',
  AI_FLAGGED: 'AI_FLAGGED',
  NEEDS_MANUAL_REVIEW: 'NEEDS_MANUAL_REVIEW',
});

// One rule result, e.g. { rule: 'NAME_MATCH', passed: false, reason: 'Name similarity 0.55 < 0.8' }
const ruleResultSchema = new mongoose.Schema(
  { rule: String, passed: Boolean, reason: String },
  { _id: false }
);

const idVerificationSchema = new mongoose.Schema(
  {
    docType: { type: String, enum: ID_DOC_TYPES },
    idLast4: String, // ONLY the last 4 characters of the ID number
    fileKey: String, // storage key of the uploaded image (deleted after review)
    fileMimeType: String,
    submittedAt: Date,

    // Result of the AI check
    ai: {
      status: { type: String, enum: Object.values(AI_STATUS) },
      extracted: {
        docType: String,
        fullName: String,
        idNumberLast4: String,
      },
      checks: [ruleResultSchema],
      nameMatchScore: Number, // 0-1
      ocrConfidence: Number, // 0-100
      confidenceScore: Number, // 0-100
      note: String, // why it went to manual review, if it did
      processedAt: Date,
    },
    // Higher = shown first in the admin queue (flagged / manual review first)
    reviewPriority: { type: Number, default: 0 },

    // Admin decision
    reviewedAt: Date,
    reviewedBy: String,
    rejectionReason: String,
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, unique: true }, // stored as +91XXXXXXXXXX
    passwordHash: { type: String, required: true },
    roles: { type: [{ type: String, enum: ROLES }], default: ['RIDER'] },
    status: { type: String, enum: Object.values(USER_STATUS), default: USER_STATUS.PENDING, index: true },

    emailVerified: { type: Boolean, default: false },
    phoneVerified: { type: Boolean, default: false },

    emailVerification: { tokenHash: String, expiresAt: Date },
    passwordReset: { tokenHash: String, expiresAt: Date },
    otp: {
      codeHash: String,
      expiresAt: Date,
      attempts: { type: Number, default: 0 },
      lastSentAt: Date,
    },

    idVerification: idVerificationSchema,

    suspension: {
      reason: String,
      suspendedAt: Date,
      suspendedBy: String,
      statusBeforeSuspension: String, // restored on unsuspend
    },

    lastLoginAt: Date,
  },
  { timestamps: true }
);

// Fast lookups for the admin verification queue
userSchema.index({ status: 1, 'idVerification.reviewPriority': -1, 'idVerification.submittedAt': 1 });

const User = mongoose.model('User', userSchema);

module.exports = { User, ROLES, USER_STATUS, ID_DOC_TYPES, AI_STATUS };
