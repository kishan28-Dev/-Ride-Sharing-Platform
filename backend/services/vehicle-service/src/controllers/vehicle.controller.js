/**
 * Driver-facing handlers: vehicles and their documents.
 */
const { sendSuccess } = require('@rs/shared');
const vehicleService = require('../services/vehicleService');
const documentService = require('../services/documentService');
const { toVehicleResponse, toDocumentResponse, summarizeDocuments } = require('../utils/responses');

async function create(req, res) {
  const vehicle = await vehicleService.createVehicle(req.user.id, req.body);
  return sendSuccess(res, { vehicle: toVehicleResponse(vehicle, []) }, 201);
}

async function listMine(req, res) {
  const rows = await vehicleService.listMyVehicles(req.user.id);
  return sendSuccess(res, { vehicles: rows.map(({ vehicle, docs }) => toVehicleResponse(vehicle, docs)) });
}

async function getOne(req, res) {
  const vehicle = await vehicleService.getVehicleForUser(req.validated.params.id, req.user);
  const docs = await documentService.listVehicleDocuments(vehicle._id, { includeHistory: false });
  return sendSuccess(res, { vehicle: toVehicleResponse(vehicle, docs), documents: docs.map((d) => toDocumentResponse(d)) });
}

async function update(req, res) {
  const vehicle = await vehicleService.getVehicleForUser(req.validated.params.id, req.user);
  const updated = await vehicleService.updateVehicle(vehicle, req.body);
  return sendSuccess(res, { vehicle: toVehicleResponse(updated) });
}

async function remove(req, res) {
  const vehicle = await vehicleService.getVehicleForUser(req.validated.params.id, req.user);
  await vehicleService.removeVehicle(vehicle);
  return sendSuccess(res, { message: 'Vehicle removed. Its future rides are hidden.' });
}

async function uploadDocument(req, res) {
  const { id, docType } = req.validated.params;
  const vehicle = await vehicleService.getVehicleForUser(id, req.user);
  const doc = await documentService.uploadDocument(vehicle, docType, req.file);
  // 202: saved, AI check still running -> poll GET /api/vehicles/documents/:id
  return sendSuccess(res, { document: toDocumentResponse(doc) }, 202);
}

async function listDocuments(req, res) {
  const vehicle = await vehicleService.getVehicleForUser(req.validated.params.id, req.user);
  const docs = await documentService.listVehicleDocuments(vehicle._id, { includeHistory: req.validated.query.history });
  return sendSuccess(res, { summary: summarizeDocuments(docs), documents: docs.map((d) => toDocumentResponse(d)) });
}

async function getDocument(req, res) {
  const doc = await documentService.getDocumentForUser(req.validated.params.id, req.user);
  return sendSuccess(res, { document: toDocumentResponse(doc) });
}

/** Streams the file. The frontend loads it with axios (responseType: 'blob'). */
async function getDocumentFile(req, res) {
  const doc = await documentService.getDocumentForUser(req.validated.params.id, req.user);
  const { stream, mimeType, name } = await documentService.getDocumentFile(doc);
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(name || 'document')}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  stream.pipe(res);
}

module.exports = { create, listMine, getOne, update, remove, uploadDocument, listDocuments, getDocument, getDocumentFile };
