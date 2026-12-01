/**
 * Vehicle CRUD for drivers + lists/stats for admins.
 */
const { ApiError, ROLES } = require('@rs/shared');
const { Vehicle, VEHICLE_STATUS } = require('../models/Vehicle');
const { VehicleDocument } = require('../models/VehicleDocument');
const vehicleStatusService = require('./vehicleStatusService');
const config = require('../config');

function checkSeats(type, seats) {
  const [min, max] = config.vehicle.seatLimits[type];
  if (seats < min || seats > max) {
    throw ApiError.badRequest('Validation failed', [{ field: 'seats', message: `A ${type} must have ${min === max ? min : `${min}-${max}`} seats (including the driver)` }]);
  }
}

/** Load a vehicle and check the caller may see it (owner or admin). */
async function getVehicleForUser(vehicleId, user) {
  const vehicle = await Vehicle.findOne({ _id: vehicleId, isDeleted: false });
  if (!vehicle) throw ApiError.notFound('Vehicle not found');
  const isAdmin = user.roles.includes(ROLES.ADMIN);
  if (!isAdmin && vehicle.driverId !== user.id) throw ApiError.forbidden('This is not your vehicle');
  return vehicle;
}

async function createVehicle(driverId, data) {
  checkSeats(data.type, data.seats);
  if (await Vehicle.exists({ vehicleNumber: data.vehicleNumber, isDeleted: false })) {
    throw ApiError.conflict('A vehicle with this number is already registered');
  }
  return Vehicle.create({ ...data, driverId, status: VEHICLE_STATUS.PENDING, statusReason: 'Waiting for approved: RC, INSURANCE, PUC' });
}

async function listMyVehicles(driverId) {
  const vehicles = await Vehicle.find({ driverId, isDeleted: false }).sort({ createdAt: -1 });
  const docs = await VehicleDocument.find({ vehicleId: { $in: vehicles.map((v) => v._id) } });
  return vehicles.map((v) => ({ vehicle: v, docs: docs.filter((d) => d.vehicleId.equals(v._id)) }));
}

/**
 * Number, type and registration year are checked against the documents, so
 * they can only change before any document is uploaded.
 */
async function updateVehicle(vehicle, changes) {
  const lockedFields = ['vehicleNumber', 'type', 'registrationYear'].filter((f) => changes[f] !== undefined && changes[f] !== vehicle[f]);
  if (lockedFields.length > 0 && (await VehicleDocument.exists({ vehicleId: vehicle._id }))) {
    throw ApiError.conflict(`${lockedFields.join(', ')} cannot be changed after documents are uploaded. Add a new vehicle instead`);
  }
  if (changes.vehicleNumber && changes.vehicleNumber !== vehicle.vehicleNumber) {
    if (await Vehicle.exists({ vehicleNumber: changes.vehicleNumber, isDeleted: false })) {
      throw ApiError.conflict('A vehicle with this number is already registered');
    }
  }
  Object.assign(vehicle, changes);
  checkSeats(vehicle.type, vehicle.seats);
  await vehicle.save();
  return vehicle;
}

/** Soft delete: the vehicle disappears for the driver, its future rides are hidden. Documents are kept. */
async function removeVehicle(vehicle) {
  vehicle.isDeleted = true;
  vehicle.deletedAt = new Date();
  await vehicle.save();
  return vehicleStatusService.refreshVehicleStatus(vehicle._id);
}

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function listAllVehicles({ status, type, search, page, limit }) {
  const filter = { isDeleted: false };
  if (status) filter.status = status;
  if (type) filter.type = type;
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ vehicleNumber: regex }, { make: regex }, { model: regex }];
  }
  const [items, total] = await Promise.all([
    Vehicle.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Vehicle.countDocuments(filter),
  ]);
  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

async function getStats() {
  const [byStatus, byType, pendingDocs, flaggedDocs] = await Promise.all([
    Vehicle.aggregate([{ $match: { isDeleted: false } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Vehicle.aggregate([{ $match: { isDeleted: false } }, { $group: { _id: '$type', count: { $sum: 1 } } }]),
    VehicleDocument.countDocuments({ reviewStatus: 'PENDING_REVIEW' }),
    VehicleDocument.countDocuments({ reviewStatus: 'PENDING_REVIEW', 'ai.status': { $in: ['AI_FLAGGED', 'NEEDS_MANUAL_REVIEW'] } }),
  ]);
  const statusCounts = Object.fromEntries(byStatus.map((s) => [s._id, s.count]));
  return {
    total: byStatus.reduce((sum, s) => sum + s.count, 0),
    active: statusCounts.ACTIVE || 0,
    byStatus: statusCounts,
    byType: Object.fromEntries(byType.map((t) => [t._id, t.count])),
    documentsPendingReview: pendingDocs,
    documentsFlagged: flaggedDocs,
  };
}

module.exports = { createVehicle, listMyVehicles, getVehicleForUser, updateVehicle, removeVehicle, listAllVehicles, getStats };
