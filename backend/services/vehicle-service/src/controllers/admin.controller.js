/**
 * Admin handlers: document review queue, review decision, vehicle list, stats.
 */
const { sendSuccess } = require('@rs/shared');
const documentService = require('../services/documentService');
const vehicleService = require('../services/vehicleService');
const { Vehicle } = require('../models/Vehicle');
const { VehicleDocument } = require('../models/VehicleDocument');
const { runExpiryCheck } = require('../jobs/expiryJob');
const clients = require('../clients');
const { toDocumentResponse, toVehicleResponse } = require('../utils/responses');

async function reviewQueue(req, res) {
  const result = await documentService.listForReview(req.validated.query);
  const vehicleById = Object.fromEntries(result.vehicles.map((v) => [v._id.toString(), v]));
  const items = result.items.map((doc) => {
    const vehicle = vehicleById[doc.vehicleId.toString()];
    return {
      ...toDocumentResponse(doc, { forAdmin: true }),
      vehicle: vehicle ? { id: vehicle._id.toString(), vehicleNumber: vehicle.vehicleNumber, make: vehicle.make, model: vehicle.model, type: vehicle.type } : null,
    };
  });
  return sendSuccess(res, { items, page: result.page, limit: result.limit, total: result.total, totalPages: result.totalPages });
}

/**
 * Everything the review screen needs: the file URL (left side),
 * the AI fields + rule results (right side), the vehicle and the driver.
 */
async function reviewDetail(req, res) {
  const doc = await documentService.getDocumentForUser(req.validated.params.id, req.user);
  const [vehicle, driver, otherVersions] = await Promise.all([
    Vehicle.findById(doc.vehicleId),
    clients.getUser(doc.driverId),
    VehicleDocument.find({ vehicleId: doc.vehicleId, docType: doc.docType, _id: { $ne: doc._id } }).sort({ version: -1 }),
  ]);
  return sendSuccess(res, {
    document: toDocumentResponse(doc, { forAdmin: true }),
    vehicle: vehicle ? toVehicleResponse(vehicle) : null,
    driver: driver ? { id: driver.id, name: driver.name, email: driver.email, phone: driver.phone, status: driver.status } : null,
    previousVersions: otherVersions.map((d) => ({ id: d._id.toString(), version: d.version, reviewStatus: d.reviewStatus, expiresAt: d.expiresAt })),
  });
}

async function review(req, res) {
  const body = { ...req.body, fields: req.body.fields ? documentService.parseFieldDates(req.body.fields) : {} };
  const { doc, vehicle } = await documentService.reviewDocument(req.validated.params.id, body, req.user.id);
  return sendSuccess(res, { document: toDocumentResponse(doc, { forAdmin: true }), vehicle: toVehicleResponse(vehicle) });
}

async function listVehicles(req, res) {
  const result = await vehicleService.listAllVehicles(req.validated.query);
  return sendSuccess(res, { ...result, items: result.items.map((v) => toVehicleResponse(v)) });
}

async function stats(req, res) {
  return sendSuccess(res, await vehicleService.getStats());
}

/** Run the daily expiry job now (handy for demos and testing). */
async function runExpiryJob(req, res) {
  return sendSuccess(res, await runExpiryCheck(new Date()));
}

module.exports = { reviewQueue, reviewDetail, review, listVehicles, stats, runExpiryJob };
