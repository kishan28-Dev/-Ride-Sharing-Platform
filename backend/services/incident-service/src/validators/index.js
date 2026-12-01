/**
 * Zod schemas for incident-service.
 */
const { z } = require('zod');
const config = require('../config');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const idParamSchema = z.object({ id: objectId });
const photoParamSchema = z.object({ id: objectId, index: z.coerce.number().int().min(0).max(config.photos.maxCount - 1) });

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

// Sent as multipart/form-data (because of the photos)
const createIncidentSchema = z.object({
  bookingId: objectId,
  type: z.enum(config.types),
  description: z.string().trim().min(10, 'Please describe what happened (at least 10 characters)').max(2000),
});

const myIncidentsQuerySchema = z.object(pagination);

const queueQuerySchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED', 'CLOSED']).optional(),
  type: z.enum(config.types).optional(),
  priority: z.enum(config.priorities).optional(),
  breached: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  ...pagination,
});

const statusSchema = z.object({
  status: z.enum(['IN_PROGRESS', 'RESOLVED', 'REJECTED', 'CLOSED']),
  comment: z.string().trim().max(1000).optional(),
});

const triageSchema = z
  .object({ priority: z.enum(config.priorities).optional(), summary: z.string().trim().min(3).max(160).optional() })
  .refine((b) => b.priority || b.summary, 'Send priority and/or summary');

const commentSchema = z.object({ comment: z.string().trim().min(1).max(1000) });
const suspendSchema = z.object({ reason: z.string().trim().min(3).max(500) });

module.exports = {
  idParamSchema,
  photoParamSchema,
  createIncidentSchema,
  myIncidentsQuerySchema,
  queueQuerySchema,
  statusSchema,
  triageSchema,
  commentSchema,
  suspendSchema,
};
