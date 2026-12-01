/**
 * Vehicle owned by a driver.
 *
 * Status:
 *   PENDING  - not all 3 documents (RC, Insurance, PUC) are approved yet
 *   ACTIVE   - all 3 approved and not expired -> driver can offer rides
 *   INACTIVE - an approved document expired (or the vehicle was removed)
 * The status is always recalculated from the documents (vehicleStatusService).
 */
const mongoose = require('mongoose');
const config = require('../config');

const VEHICLE_STATUS = Object.freeze({ PENDING: 'PENDING', ACTIVE: 'ACTIVE', INACTIVE: 'INACTIVE' });

const vehicleSchema = new mongoose.Schema(
  {
    driverId: { type: String, required: true, index: true },
    vehicleNumber: { type: String, required: true }, // normalised: MH12AB1234
    make: { type: String, required: true, trim: true },
    model: { type: String, required: true, trim: true },
    color: { type: String, trim: true },
    type: { type: String, enum: config.vehicle.types, required: true },
    seats: { type: Number, required: true }, // total seats including the driver
    fuelType: { type: String, enum: config.vehicle.fuelTypes, required: true },
    registrationYear: { type: Number, required: true },

    status: { type: String, enum: Object.values(VEHICLE_STATUS), default: VEHICLE_STATUS.PENDING, index: true },
    statusReason: String, // e.g. "Waiting for: RC, PUC" or "INSURANCE expired on 2026-11-30"
    activatedAt: Date,

    isDeleted: { type: Boolean, default: false },
    deletedAt: Date,
  },
  { timestamps: true }
);

// The same number cannot be registered twice (removed vehicles do not count)
vehicleSchema.index({ vehicleNumber: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });

const Vehicle = mongoose.model('Vehicle', vehicleSchema);

module.exports = { Vehicle, VEHICLE_STATUS };
