/**
 * Turn documents into the objects we send to clients.
 * The file is never exposed by its storage key, only by an API URL that
 * checks who is asking.
 */
const { dates } = require('@rs/shared');
const config = require('../config');

const { inIndia } = dates;

function toDocumentResponse(doc, { forAdmin = false } = {}) {
  const response = {
    id: doc._id.toString(),
    vehicleId: doc.vehicleId.toString(),
    docType: doc.docType,
    version: doc.version,
    fileUrl: doc.file?.key ? `/api/vehicles/documents/${doc._id}/file` : null,
    fileType: doc.file?.fileType,
    originalName: doc.file?.originalName,
    uploadedAt: doc.createdAt,
    ai: {
      status: doc.ai?.status,
      extracted: doc.ai?.extracted || null,
      ruleResults: doc.ai?.ruleResults || [],
      confidenceScore: doc.ai?.confidenceScore ?? null,
      ocrConfidence: doc.ai?.ocrConfidence ?? null,
      note: doc.ai?.note || null,
      processedAt: doc.ai?.processedAt || null,
    },
    reviewStatus: doc.reviewStatus,
    review: doc.review?.reviewedAt
      ? { reviewedAt: doc.review.reviewedAt, reason: doc.review.reason || null, ruleResults: doc.review.ruleResults || [] }
      : null,
    finalFields: doc.finalFields || null,
    expiresAt: doc.expiresAt || null,
  };
  if (forAdmin && doc.review?.reviewedAt) {
    response.review.reviewedBy = doc.review.reviewedBy;
    response.review.editedFields = doc.review.editedFields;
  }
  return response;
}

/**
 * Per type: the newest upload + the document currently in use (approved).
 * Adds a warning when the document in use expires within expiryWarningDays.
 */
function summarizeDocuments(docs, now = new Date()) {
  const summary = {};
  for (const type of config.documents.types) {
    const ofType = docs.filter((d) => d.docType === type).sort((a, b) => b.version - a.version);
    const latest = ofType[0];
    const inUse = ofType.find((d) => d.reviewStatus === 'APPROVED');
    // whole Indian calendar days left (0 = last valid day is today)
    const daysLeft = inUse?.expiresAt ? inIndia(inUse.expiresAt).startOf('day').diff(inIndia(now).startOf('day'), 'day') : null;

    summary[type] = {
      latest: latest ? { id: latest._id.toString(), version: latest.version, aiStatus: latest.ai?.status, reviewStatus: latest.reviewStatus } : null,
      approved: inUse ? { id: inUse._id.toString(), version: inUse.version, expiresAt: inUse.expiresAt } : null,
      daysLeft,
      expiryWarning:
        daysLeft !== null && daysLeft < config.rules.expiryWarningDays
          ? daysLeft < 0
            ? `${type} has expired`
            : `${type} expires in ${daysLeft} day(s)`
          : null,
    };
  }
  return summary;
}

function toVehicleResponse(vehicle, docs) {
  const response = {
    id: vehicle._id.toString(),
    driverId: vehicle.driverId,
    vehicleNumber: vehicle.vehicleNumber,
    make: vehicle.make,
    model: vehicle.model,
    color: vehicle.color || null,
    type: vehicle.type,
    seats: vehicle.seats,
    maxOfferSeats: vehicle.seats - 1, // the driver takes one seat
    fuelType: vehicle.fuelType,
    registrationYear: vehicle.registrationYear,
    status: vehicle.status,
    statusReason: vehicle.statusReason || null,
    activatedAt: vehicle.activatedAt || null,
    createdAt: vehicle.createdAt,
  };
  if (docs) response.documents = summarizeDocuments(docs);
  return response;
}

module.exports = { toDocumentResponse, toVehicleResponse, summarizeDocuments };
