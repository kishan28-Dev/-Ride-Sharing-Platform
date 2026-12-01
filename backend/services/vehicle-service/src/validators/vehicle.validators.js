/**
 * Zod schemas for vehicle-service.
 */
const { z } = require('zod');
const config = require('../config');
const { normalizeVehicleNumber } = require('../services/documentRules');

const currentYear = new Date().getFullYear();

/**
 * Indian registration numbers, after removing spaces/dashes:
 *   normal:   MH12AB1234, DL3CAB1234, KA01A1234
 *   BH series: 22BH1234AA
 */
const vehicleNumber = z
  .string()
  .trim()
  .transform(normalizeVehicleNumber)
  .pipe(z.string().regex(/^([A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}|\d{2}BH\d{4}[A-Z]{1,2})$/, 'Enter a valid vehicle number like MH12AB1234'));

const text = (label, max = 40) => z.string().trim().min(1, `${label} is required`).max(max);

const createVehicleSchema = z.object({
  vehicleNumber,
  make: text('Make'),
  model: text('Model'),
  color: z.string().trim().max(30).optional(),
  type: z.enum(config.vehicle.types),
  seats: z.coerce.number().int().min(2).max(8),
  fuelType: z.enum(config.vehicle.fuelTypes),
  registrationYear: z.coerce
    .number()
    .int()
    .min(config.vehicle.minRegistrationYear, `Registration year must be ${config.vehicle.minRegistrationYear} or later`)
    .max(currentYear, 'Registration year cannot be in the future'),
});

const updateVehicleSchema = createVehicleSchema
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to update');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const idParamSchema = z.object({ id: objectId });
const docUploadParamsSchema = z.object({ id: objectId, docType: z.enum(config.documents.types) });

const listDocumentsQuerySchema = z.object({
  history: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
});

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

const reviewQueueQuerySchema = z.object({
  reviewStatus: z.enum(['PENDING_REVIEW', 'APPROVED', 'REJECTED']).optional(),
  aiStatus: z.enum(['PROCESSING', 'AI_PASSED', 'AI_FLAGGED', 'NEEDS_MANUAL_REVIEW']).optional(),
  docType: z.enum(config.documents.types).optional(),
  ...pagination,
});

const listVehiclesQuerySchema = z.object({
  status: z.enum(['PENDING', 'ACTIVE', 'INACTIVE']).optional(),
  type: z.enum(config.vehicle.types).optional(),
  search: z.string().trim().max(50).optional(),
  ...pagination,
});

// Admin may correct what the AI read. Dates as "2026-03-15" (or null to clear).
const dateField = z.string().trim().max(20).nullable().optional();
const reviewSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT']),
    reason: z.string().trim().max(500).optional(),
    fields: z
      .object({
        vehicleNumber: z.string().trim().max(15).transform(normalizeVehicleNumber).optional(),
        ownerName: z.string().trim().max(80).optional(),
        registrationDate: dateField,
        validFrom: dateField,
        validTill: dateField,
        policyNumber: z.string().trim().max(50).optional(),
      })
      .optional(),
  })
  .refine((body) => body.decision === 'APPROVE' || (body.reason && body.reason.length >= 3), {
    path: ['reason'],
    message: 'A reason is required when rejecting',
  });

const vehicleStatusBodySchema = z.object({ status: z.enum(['PENDING', 'ACTIVE', 'INACTIVE']) });

module.exports = {
  createVehicleSchema,
  updateVehicleSchema,
  idParamSchema,
  docUploadParamsSchema,
  listDocumentsQuerySchema,
  reviewQueueQuerySchema,
  listVehiclesQuerySchema,
  reviewSchema,
  vehicleStatusBodySchema,
};
