/**
 * Works out a vehicle's status from its documents:
 *
 *   For each type (RC, INSURANCE, PUC) take the newest APPROVED document.
 *     - all 3 exist and are not expired     -> ACTIVE
 *     - one of them has expired              -> INACTIVE ("PUC expired on ...")
 *     - otherwise (missing / under review)   -> PENDING ("Waiting for: RC, PUC")
 *
 * When the vehicle becomes ACTIVE or stops being ACTIVE, ride-service is told
 * so it can show or hide that vehicle's future rides.
 */
const { dates } = require('@rs/shared');
const { Vehicle, VEHICLE_STATUS } = require('../models/Vehicle');
const { VehicleDocument, REVIEW_STATUS } = require('../models/VehicleDocument');
const clients = require('../clients');
const config = require('../config');

/** Newest APPROVED document of each type: { RC: doc, INSURANCE: doc, PUC: doc } */
async function getApprovedDocuments(vehicleId) {
  const approved = await VehicleDocument.find({ vehicleId, reviewStatus: REVIEW_STATUS.APPROVED }).sort({ version: -1 });
  const byType = {};
  for (const doc of approved) if (!byType[doc.docType]) byType[doc.docType] = doc;
  return byType;
}

function calculateStatus(approvedByType, now) {
  const missing = [];
  const expired = [];
  for (const type of config.documents.types) {
    const doc = approvedByType[type];
    if (!doc) missing.push(type);
    else if (!doc.expiresAt || doc.expiresAt <= now) expired.push(`${type} expired on ${dates.inIndia(doc.expiresAt).format('DD MMM YYYY')}`);
  }
  if (expired.length > 0) return { status: VEHICLE_STATUS.INACTIVE, reason: expired.join(', ') };
  if (missing.length > 0) return { status: VEHICLE_STATUS.PENDING, reason: `Waiting for approved: ${missing.join(', ')}` };
  return { status: VEHICLE_STATUS.ACTIVE, reason: 'All documents approved' };
}

async function refreshVehicleStatus(vehicleId, now = new Date()) {
  const vehicle = await Vehicle.findById(vehicleId);
  if (!vehicle) return null;

  const before = vehicle.status;
  const { status, reason } = vehicle.isDeleted
    ? { status: VEHICLE_STATUS.INACTIVE, reason: 'Vehicle removed by the driver' }
    : calculateStatus(await getApprovedDocuments(vehicleId), now);

  vehicle.status = status;
  vehicle.statusReason = reason;
  if (status === VEHICLE_STATUS.ACTIVE && before !== VEHICLE_STATUS.ACTIVE) vehicle.activatedAt = now;
  await vehicle.save();

  // Only ACTIVE <-> not-ACTIVE matters to ride-service
  const wasActive = before === VEHICLE_STATUS.ACTIVE;
  const isActive = status === VEHICLE_STATUS.ACTIVE;
  if (wasActive !== isActive) await clients.notifyVehicleStatus(vehicle._id.toString(), status);

  return vehicle;
}

module.exports = { refreshVehicleStatus, getApprovedDocuments, calculateStatus };
