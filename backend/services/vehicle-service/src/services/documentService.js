/**
 * Upload documents, read them, and the admin review (approve / reject).
 */
const { ApiError, ROLES, storage, emailService, MIME_BY_TYPE, dates } = require('@rs/shared');
const { VehicleDocument, AI_STATUS, REVIEW_STATUS } = require('../models/VehicleDocument');
const { Vehicle } = require('../models/Vehicle');
const aiVerification = require('./aiVerification');
const documentRules = require('./documentRules');
const vehicleStatusService = require('./vehicleStatusService');
const emailTemplates = require('./emailTemplates');
const clients = require('../clients');
const logger = require('../utils/logger');

// ---------- driver ----------

async function uploadDocument(vehicle, docType, file) {
  const last = await VehicleDocument.findOne({ vehicleId: vehicle._id, docType }).sort({ version: -1 });
  const key = await storage.saveFile(file.buffer, { folder: 'vehicle-documents', extension: file.detectedType });

  const doc = await VehicleDocument.create({
    vehicleId: vehicle._id,
    driverId: vehicle.driverId,
    docType,
    version: (last?.version || 0) + 1,
    file: { key, fileType: file.detectedType, mimeType: MIME_BY_TYPE[file.detectedType], originalName: file.originalname, size: file.size },
    ai: { status: AI_STATUS.PROCESSING },
    reviewStatus: REVIEW_STATUS.PENDING_REVIEW,
  });

  // Older versions that were never approved are replaced by this one.
  // (An APPROVED older version stays in use until this one is approved.)
  await supersede({ vehicleId: vehicle._id, docType, _id: { $ne: doc._id }, reviewStatus: { $in: [REVIEW_STATUS.PENDING_REVIEW, REVIEW_STATUS.REJECTED] } });

  setImmediate(() => aiVerification.runDocumentCheck(doc._id));
  return doc;
}

/** Mark documents SUPERSEDED and delete their files (a newer version replaced them). */
async function supersede(filter) {
  const oldDocs = await VehicleDocument.find(filter);
  for (const old of oldDocs) {
    await storage.deleteFile(old.file?.key);
    old.reviewStatus = REVIEW_STATUS.SUPERSEDED;
    old.file.key = undefined;
    await old.save();
  }
}

async function listVehicleDocuments(vehicleId, { includeHistory }) {
  const filter = { vehicleId };
  if (!includeHistory) filter.reviewStatus = { $ne: REVIEW_STATUS.SUPERSEDED };
  return VehicleDocument.find(filter).sort({ docType: 1, version: -1 });
}

/** Load a document and check the caller is its driver or an admin. */
async function getDocumentForUser(documentId, user) {
  const doc = await VehicleDocument.findById(documentId);
  if (!doc) throw ApiError.notFound('Document not found');
  if (!user.roles.includes(ROLES.ADMIN) && doc.driverId !== user.id) throw ApiError.forbidden('This is not your document');
  return doc;
}

async function getDocumentFile(doc) {
  if (!doc.file?.key || !(await storage.fileExists(doc.file.key))) throw ApiError.notFound('File is no longer available');
  return { stream: storage.createReadStream(doc.file.key), mimeType: doc.file.mimeType, name: doc.file.originalName };
}

// ---------- admin ----------

async function listForReview({ reviewStatus, aiStatus, docType, page, limit }) {
  const filter = { reviewStatus: reviewStatus || REVIEW_STATUS.PENDING_REVIEW };
  if (aiStatus) filter['ai.status'] = aiStatus;
  if (docType) filter.docType = docType;

  // Flagged / manual review first, then oldest first (first come, first served)
  const [items, total] = await Promise.all([
    VehicleDocument.find(filter).sort({ reviewPriority: -1, createdAt: 1 }).skip((page - 1) * limit).limit(limit),
    VehicleDocument.countDocuments(filter),
  ]);
  const vehicles = await Vehicle.find({ _id: { $in: items.map((d) => d.vehicleId) } });
  return { items, vehicles, page, limit, total, totalPages: Math.ceil(total / limit) };
}

/**
 * Admin decision. The admin may correct the AI fields first; the rules are
 * re-checked on the final fields. An expired document cannot be approved.
 */
async function reviewDocument(documentId, { decision, reason, fields = {} }, adminId) {
  const doc = await VehicleDocument.findById(documentId);
  if (!doc) throw ApiError.notFound('Document not found');
  if (doc.reviewStatus !== REVIEW_STATUS.PENDING_REVIEW) throw ApiError.conflict(`This document is already ${doc.reviewStatus}`);
  if (doc.ai?.status === AI_STATUS.PROCESSING) throw ApiError.conflict('The AI check is still running, try again in a few seconds');

  const vehicle = await Vehicle.findById(doc.vehicleId);
  const driver = await clients.getUser(doc.driverId);

  // Final fields = what the AI read + what the admin corrected
  const aiFields = doc.ai?.extracted ? doc.ai.extracted.toObject() : {};
  const finalFields = { ...aiFields, ...fields, docType: doc.docType };
  const evaluation = documentRules.evaluateDocument({
    docType: doc.docType,
    fields: finalFields,
    vehicleNumber: vehicle.vehicleNumber,
    driverName: driver?.name,
  });

  if (decision === 'APPROVE') {
    if (!evaluation.expiresAt || evaluation.expiresAt <= new Date()) {
      throw ApiError.conflict(
        'Cannot approve: the document is expired or its dates are missing. Correct the dates in "fields" or reject it'
      ).withCode('DOCUMENT_EXPIRED');
    }
    doc.reviewStatus = REVIEW_STATUS.APPROVED;
    doc.expiresAt = evaluation.expiresAt;
  } else {
    doc.reviewStatus = REVIEW_STATUS.REJECTED;
  }

  doc.finalFields = finalFields;
  doc.review = {
    reviewedBy: adminId,
    reviewedAt: new Date(),
    reason: reason || undefined,
    editedFields: Object.keys(fields),
    ruleResults: evaluation.ruleResults,
  };
  await doc.save();

  // A newly approved version replaces the previously approved one
  if (decision === 'APPROVE') {
    await supersede({ vehicleId: doc.vehicleId, docType: doc.docType, _id: { $ne: doc._id }, reviewStatus: REVIEW_STATUS.APPROVED });
  }

  const updatedVehicle = await vehicleStatusService.refreshVehicleStatus(doc.vehicleId);

  if (driver?.email) {
    const mail = emailTemplates.documentReviewed(driver.name, vehicle.vehicleNumber, doc.docType, decision, reason);
    await emailService.sendEmail({ to: driver.email, ...mail }, logger);
  }
  return { doc, vehicle: updatedVehicle };
}

/** Parse admin-entered dates ('2026-03-15' or '15/03/2026'). */
function parseFieldDates(fields) {
  const parsed = { ...fields };
  for (const key of ['registrationDate', 'validFrom', 'validTill']) {
    if (fields[key] !== undefined) {
      parsed[key] = fields[key] === null ? null : dates.parseDocumentDate(fields[key]);
      if (fields[key] !== null && !parsed[key]) {
        throw ApiError.badRequest('Validation failed', [{ field: `fields.${key}`, message: 'Use a date like 2026-03-15' }]);
      }
    }
  }
  return parsed;
}

module.exports = {
  uploadDocument,
  listVehicleDocuments,
  getDocumentForUser,
  getDocumentFile,
  listForReview,
  reviewDocument,
  parseFieldDates,
};
