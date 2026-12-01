/**
 * Zod schemas for /api/users (profile, verification, admin) and /internal.
 */
const { z } = require('zod');
const { fields } = require('./auth.validators');
const { USER_STATUS, AI_STATUS, ROLES } = require('../models/User');

const updateProfileSchema = z
  .object({ name: fields.name.optional(), phone: fields.phone.optional() })
  .refine((body) => body.name !== undefined || body.phone !== undefined, 'Send at least one of: name, phone');

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: fields.password,
});

const verifyOtpSchema = z.object({
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
});

const addRoleSchema = z.object({
  role: z.enum(['RIDER', 'DRIVER']),
});

/**
 * ID number formats. We only check the format, then keep the last 4 characters.
 *  AADHAAR: 12 digits (first digit 2-9)      e.g. 2345 6789 0123
 *  PAN:     5 letters, 4 digits, 1 letter     e.g. ABCDE1234F
 *  DRIVING_LICENCE: state code + 13 more chars e.g. MH12 20110012345
 */
const ID_NUMBER_RULES = {
  AADHAAR: { regex: /^[2-9]\d{11}$/, message: 'Aadhaar number must be 12 digits' },
  PAN: { regex: /^[A-Z]{5}\d{4}[A-Z]$/, message: 'PAN must look like ABCDE1234F' },
  DRIVING_LICENCE: { regex: /^[A-Z]{2}\d{2}\d{4}\d{7}$/, message: 'Driving licence must look like MH1220110012345' },
};

// Sent as multipart/form-data together with the file
const idDocumentSchema = z
  .object({
    docType: z.enum(['AADHAAR', 'DRIVING_LICENCE', 'PAN'], { message: 'docType must be AADHAAR, DRIVING_LICENCE or PAN' }),
    idNumber: z
      .string()
      .trim()
      .toUpperCase()
      .transform((value) => value.replace(/[\s-]/g, '')),
  })
  .superRefine((body, ctx) => {
    const rule = ID_NUMBER_RULES[body.docType];
    if (rule && !rule.regex.test(body.idNumber)) {
      ctx.addIssue({ code: 'custom', path: ['idNumber'], message: rule.message });
    }
  });

const idDecisionSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT']),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((body) => body.decision === 'APPROVE' || (body.reason && body.reason.length >= 3), {
    path: ['reason'],
    message: 'A reason is required when rejecting',
  });

const suspendSchema = z.object({
  reason: z.string().trim().min(3, 'Reason is required').max(500),
});

const listUsersQuerySchema = z.object({
  status: z.enum(Object.values(USER_STATUS)).optional(),
  role: z.enum(ROLES).optional(),
  aiStatus: z.enum(Object.values(AI_STATUS)).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

const userIdParamSchema = z.object({ id: objectId });

const lookupUsersSchema = z.object({
  ids: z.array(objectId).min(1).max(200),
});

const internalSuspendSchema = z.object({
  reason: z.string().trim().min(3).max(500),
  by: z.string().trim().min(1).max(100), // who asked, e.g. "incident-service (ticket 2026-0042)"
});

module.exports = {
  updateProfileSchema,
  changePasswordSchema,
  verifyOtpSchema,
  addRoleSchema,
  idDocumentSchema,
  idDecisionSchema,
  suspendSchema,
  listUsersQuerySchema,
  userIdParamSchema,
  lookupUsersSchema,
  internalSuspendSchema,
};
