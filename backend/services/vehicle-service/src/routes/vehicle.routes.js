/**
 * /api/vehicles - all routes need a valid access token.
 * Specific paths (/mine, /admin/..., /documents/...) are declared before /:id.
 */
const express = require('express');
const { validate, authenticate, authorize, uploadSingle, ROLES } = require('@rs/shared');
const vehicleController = require('../controllers/vehicle.controller');
const adminController = require('../controllers/admin.controller');
const schemas = require('../validators/vehicle.validators');
const config = require('../config');

const router = express.Router();
router.use(authenticate);

const driverOnly = authorize(ROLES.DRIVER);
const adminOnly = authorize(ROLES.ADMIN);
const validateId = validate(schemas.idParamSchema, 'params');

// ======================= Driver =======================

/**
 * @openapi
 * /api/vehicles:
 *   post:
 *     tags: [Vehicles]
 *     summary: Add a vehicle (DRIVER). Starts as PENDING until RC, Insurance and PUC are approved.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [vehicleNumber, make, model, type, seats, fuelType, registrationYear]
 *             properties:
 *               vehicleNumber: { type: string, example: MH 12 AB 1234 }
 *               make: { type: string, example: Maruti Suzuki }
 *               model: { type: string, example: Swift }
 *               color: { type: string, example: White }
 *               type: { type: string, enum: [HATCHBACK, SEDAN, SUV, BIKE] }
 *               seats: { type: integer, example: 5, description: 'Total seats including the driver (BIKE = 2)' }
 *               fuelType: { type: string, enum: [PETROL, DIESEL, CNG, ELECTRIC, HYBRID] }
 *               registrationYear: { type: integer, example: 2021 }
 *     responses:
 *       201: { description: Created }
 *       409: { description: Number already registered }
 */
router.post('/', driverOnly, validate(schemas.createVehicleSchema), vehicleController.create);

/**
 * @openapi
 * /api/vehicles/mine:
 *   get:
 *     tags: [Vehicles]
 *     summary: My vehicles with a per-document summary and expiry warnings
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: '{ vehicles: [{ ..., status, statusReason, documents: { RC: { latest, approved, daysLeft, expiryWarning }, ... } }] }' }
 */
router.get('/mine', driverOnly, vehicleController.listMine);

// ======================= Admin =======================

/**
 * @openapi
 * /api/vehicles/admin/documents:
 *   get:
 *     tags: [Admin - vehicles]
 *     summary: Document review queue (AI_FLAGGED / NEEDS_MANUAL_REVIEW first, then oldest)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: reviewStatus, schema: { type: string, enum: [PENDING_REVIEW, APPROVED, REJECTED], default: PENDING_REVIEW } }
 *       - { in: query, name: aiStatus, schema: { type: string, enum: [PROCESSING, AI_PASSED, AI_FLAGGED, NEEDS_MANUAL_REVIEW] } }
 *       - { in: query, name: docType, schema: { type: string, enum: [RC, INSURANCE, PUC] } }
 *       - { in: query, name: page, schema: { type: integer } }
 *       - { in: query, name: limit, schema: { type: integer } }
 *     responses:
 *       200: { description: Paged list }
 */
router.get('/admin/documents', adminOnly, validate(schemas.reviewQueueQuerySchema, 'query'), adminController.reviewQueue);

/**
 * @openapi
 * /api/vehicles/admin/documents/{id}:
 *   get:
 *     tags: [Admin - vehicles]
 *     summary: Review screen data - fileUrl (left) + AI extracted fields, rule results, confidence (right), vehicle, driver
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Review detail }
 */
router.get('/admin/documents/:id', adminOnly, validateId, adminController.reviewDetail);

/**
 * @openapi
 * /api/vehicles/admin/documents/{id}/review:
 *   patch:
 *     tags: [Admin - vehicles]
 *     summary: Approve or reject a document. Optionally correct the AI fields first (rules are re-checked).
 *     description: The vehicle becomes ACTIVE when its RC, Insurance and PUC are all approved. Expired documents cannot be approved (409 DOCUMENT_EXPIRED).
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [decision]
 *             properties:
 *               decision: { type: string, enum: [APPROVE, REJECT] }
 *               reason: { type: string, example: 'Policy number not readable', description: Required for REJECT }
 *               fields:
 *                 type: object
 *                 properties:
 *                   vehicleNumber: { type: string }
 *                   ownerName: { type: string }
 *                   registrationDate: { type: string, example: '2021-04-10' }
 *                   validFrom: { type: string, example: '2026-01-01' }
 *                   validTill: { type: string, example: '2026-12-31' }
 *                   policyNumber: { type: string }
 *     responses:
 *       200: { description: Decision saved; returns the document and the updated vehicle }
 *       409: { description: Already reviewed / AI still running / expired }
 */
router.patch('/admin/documents/:id/review', adminOnly, validateId, validate(schemas.reviewSchema), adminController.review);

/**
 * @openapi
 * /api/vehicles/admin/list:
 *   get:
 *     tags: [Admin - vehicles]
 *     summary: All vehicles (filter by status / type, search number, make, model)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: status, schema: { type: string, enum: [PENDING, ACTIVE, INACTIVE] } }
 *       - { in: query, name: type, schema: { type: string, enum: [HATCHBACK, SEDAN, SUV, BIKE] } }
 *       - { in: query, name: search, schema: { type: string } }
 *     responses:
 *       200: { description: Paged list }
 * /api/vehicles/admin/stats:
 *   get:
 *     tags: [Admin - vehicles]
 *     summary: Vehicle and document counts
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Counts }
 * /api/vehicles/admin/expiry-check/run:
 *   post:
 *     tags: [Admin - vehicles]
 *     summary: Run the daily document-expiry job now (demo / testing)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: '{ remindersSent, documentsExpired, vehiclesUpdated }' }
 */
router.get('/admin/list', adminOnly, validate(schemas.listVehiclesQuerySchema, 'query'), adminController.listVehicles);
router.get('/admin/stats', adminOnly, adminController.stats);
router.post('/admin/expiry-check/run', adminOnly, adminController.runExpiryJob);

// ======================= Documents (owner or admin) =======================

/**
 * @openapi
 * /api/vehicles/documents/{id}:
 *   get:
 *     tags: [Vehicle documents]
 *     summary: One document with its AI result. Poll this until ai.status is not PROCESSING.
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Document }
 * /api/vehicles/documents/{id}/file:
 *   get:
 *     tags: [Vehicle documents]
 *     summary: The uploaded file (image or PDF) - owner or admin only
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: File }
 */
router.get('/documents/:id', validateId, vehicleController.getDocument);
router.get('/documents/:id/file', validateId, vehicleController.getDocumentFile);

// ======================= One vehicle =======================

/**
 * @openapi
 * /api/vehicles/{id}:
 *   get:
 *     tags: [Vehicles]
 *     summary: One vehicle with its current documents (owner or admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Vehicle }
 *   patch:
 *     tags: [Vehicles]
 *     summary: Update a vehicle (number, type and year are locked once documents exist)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     requestBody:
 *       content:
 *         application/json:
 *           schema: { type: object, properties: { color: { type: string }, seats: { type: integer } } }
 *     responses:
 *       200: { description: Updated }
 *   delete:
 *     tags: [Vehicles]
 *     summary: Remove a vehicle (its future rides are hidden; documents are kept)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Removed }
 */
router.get('/:id', validateId, vehicleController.getOne);
router.patch('/:id', driverOnly, validateId, validate(schemas.updateVehicleSchema), vehicleController.update);
router.delete('/:id', driverOnly, validateId, vehicleController.remove);

/**
 * @openapi
 * /api/vehicles/{id}/documents:
 *   get:
 *     tags: [Vehicle documents]
 *     summary: Documents of a vehicle (add ?history=true for replaced versions too)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *       - { in: query, name: history, schema: { type: boolean } }
 *     responses:
 *       200: { description: '{ summary, documents }' }
 * /api/vehicles/{id}/documents/{docType}:
 *   post:
 *     tags: [Vehicle documents]
 *     summary: Upload RC / INSURANCE / PUC (JPG, PNG, WEBP or PDF, max 5 MB). Returns 202; the AI check runs in the background.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *       - { in: path, name: docType, required: true, schema: { type: string, enum: [RC, INSURANCE, PUC] } }
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema: { type: object, required: [file], properties: { file: { type: string, format: binary } } }
 *     responses:
 *       202: { description: 'Saved, ai.status = PROCESSING' }
 *       400: { description: Wrong file type / too large }
 */
router.get('/:id/documents', validateId, validate(schemas.listDocumentsQuerySchema, 'query'), vehicleController.listDocuments);
router.post(
  '/:id/documents/:docType',
  driverOnly,
  validate(schemas.docUploadParamsSchema, 'params'),
  uploadSingle('file', { types: config.documents.allowedFileTypes, maxSizeMb: config.documents.maxFileSizeMb }),
  vehicleController.uploadDocument
);

module.exports = router;
