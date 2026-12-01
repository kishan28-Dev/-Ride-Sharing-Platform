/**
 * /internal handlers - only other services call these.
 */
const { sendSuccess, ApiError } = require('@rs/shared');
const vehicleStatusService = require('../services/vehicleStatusService');
const vehicleService = require('../services/vehicleService');

/**
 * Vehicle summary for ride-service. The status is recalculated first, so a
 * document that expired since the last daily job is already taken into account.
 */
async function getVehicle(req, res) {
  const vehicle = await vehicleStatusService.refreshVehicleStatus(req.validated.params.id);
  if (!vehicle || vehicle.isDeleted) throw ApiError.notFound('Vehicle not found');
  return sendSuccess(res, {
    id: vehicle._id.toString(),
    driverId: vehicle.driverId,
    vehicleNumber: vehicle.vehicleNumber,
    make: vehicle.make,
    model: vehicle.model,
    color: vehicle.color || null,
    type: vehicle.type,
    seats: vehicle.seats,
    status: vehicle.status,
    statusReason: vehicle.statusReason,
    isActive: vehicle.status === 'ACTIVE',
  });
}

async function stats(req, res) {
  return sendSuccess(res, await vehicleService.getStats());
}

module.exports = { getVehicle, stats };
