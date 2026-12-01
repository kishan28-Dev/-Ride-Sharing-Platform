/**
 * /api/users - needs a valid access token.
 *   /me/...  -> the logged-in user's own account
 *   /...     -> admin only
 */
const express = require('express');
const { validate, authenticate, authorize, uploadSingle, ROLES } = require('@rs/shared');
const userController = require('../controllers/user.controller');
const adminController = require('../controllers/admin.controller');
const schemas = require('../validators/user.validators');
const config = require('../config');

const router = express.Router();
router.use(authenticate);

// ======================= My account =======================

/**
 * @openapi
 * /api/users/me:
 *   get:
 *     tags: [My account]
 *     summary: Get my profile
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: My profile }
 *   patch:
 *     tags: [My account]
 *     summary: Update name (until ID is submitted) and/or phone (until verified)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties: { name: { type: string, example: Rahul Kumar Sharma }, phone: { type: string, example: '9876500000' } }
 *     responses:
 *       200: { description: Updated }
 *       409: { description: Field is locked }
 */
router.get('/me', userController.getMe);
router.patch('/me', validate(schemas.updateProfileSchema), userController.updateMe);

/**
 * @openapi
 * /api/users/me/change-password:
 *   post:
 *     tags: [My account]
 *     summary: Change password (other devices are logged out; returns new tokens)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [currentPassword, newPassword]
 *             properties: { currentPassword: { type: string, example: Password123 }, newPassword: { type: string, example: Password456 } }
 *     responses:
 *       200: { description: Changed }
 *       400: { description: Current password is wrong }
 */
router.post('/me/change-password', validate(schemas.changePasswordSchema), userController.changePassword);

/**
 * @openapi
 * /api/users/me/roles:
 *   post:
 *     tags: [My account]
 *     summary: Add the RIDER or DRIVER role to my account (returns a new access token)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [role], properties: { role: { type: string, enum: [RIDER, DRIVER] } } }
 *     responses:
 *       200: { description: Role added }
 */
router.post('/me/roles', validate(schemas.addRoleSchema), userController.addRole);

/**
 * @openapi
 * /api/users/me/verification:
 *   get:
 *     tags: [My account]
 *     summary: Verification progress (email -> phone -> ID -> admin), OTP timer and ID AI status
 *     description: Poll this after uploading an ID until idVerification.aiStatus is no longer PROCESSING.
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Progress
 *         content:
 *           application/json:
 *             example:
 *               success: true
 *               data:
 *                 status: EMAIL_VERIFIED
 *                 isVerified: false
 *                 currentStep: PHONE
 *                 steps: [{ key: EMAIL, label: Verify email, done: true }, { key: PHONE, label: Verify phone (OTP), done: false }]
 *                 otp: { active: true, attemptsLeft: 2, resendAfterSeconds: 35 }
 *                 idVerification: null
 */
router.get('/me/verification', userController.getVerification);

/**
 * @openapi
 * /api/users/me/email/resend:
 *   post:
 *     tags: [My account]
 *     summary: Send the email verification link again
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Sent }
 *       409: { description: Already verified }
 */
router.post('/me/email/resend', userController.resendVerificationEmail);

/**
 * @openapi
 * /api/users/me/phone/send-otp:
 *   post:
 *     tags: [My account]
 *     summary: Send a 6-digit OTP (mock mode prints it in the user-service terminal)
 *     description: Needs a verified email. Valid 5 minutes, 3 tries, resend after 60 seconds.
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Sent }
 *       409: { description: Email not verified / phone already verified }
 *       429: { description: Wait before resending }
 */
router.post('/me/phone/send-otp', userController.sendOtp);

/**
 * @openapi
 * /api/users/me/phone/verify-otp:
 *   post:
 *     tags: [My account]
 *     summary: Verify the OTP (status becomes PHONE_VERIFIED, returns a new access token)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [otp], properties: { otp: { type: string, example: '123456' } } }
 *     responses:
 *       200: { description: Verified }
 *       400: { description: Wrong / expired OTP (message says tries left) }
 *       429: { description: Too many wrong attempts }
 */
router.post('/me/phone/verify-otp', validate(schemas.verifyOtpSchema), userController.verifyOtp);

/**
 * @openapi
 * /api/users/me/id-document:
 *   post:
 *     tags: [My account]
 *     summary: Upload a government ID (JPG/PNG/WEBP, max 5 MB). Only the last 4 characters of the number are stored.
 *     description: Returns 202 at once; the AI check runs in the background. Poll /api/users/me/verification.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [docType, idNumber, file]
 *             properties:
 *               docType: { type: string, enum: [AADHAAR, DRIVING_LICENCE, PAN] }
 *               idNumber: { type: string, example: '234567890123' }
 *               file: { type: string, format: binary }
 *     responses:
 *       202: { description: Submitted, status is ID_SUBMITTED }
 *       400: { description: Bad file / ID number format }
 *       409: { description: Phone not verified / already under review }
 */
router.post(
  '/me/id-document',
  uploadSingle('file', { types: config.idVerification.allowedFileTypes, maxSizeMb: config.idVerification.maxFileSizeMb }),
  validate(schemas.idDocumentSchema),
  userController.uploadIdDocument
);

// ======================= Admin =======================

const adminOnly = authorize(ROLES.ADMIN);
const validateId = validate(schemas.userIdParamSchema, 'params');

/**
 * @openapi
 * /api/users:
 *   get:
 *     tags: [Admin - users]
 *     summary: List users. With status=ID_SUBMITTED this is the verification queue (flagged first).
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: status, schema: { type: string, enum: [PENDING, EMAIL_VERIFIED, PHONE_VERIFIED, ID_SUBMITTED, VERIFIED, REJECTED, SUSPENDED] } }
 *       - { in: query, name: role, schema: { type: string, enum: [RIDER, DRIVER, ADMIN] } }
 *       - { in: query, name: aiStatus, schema: { type: string, enum: [PROCESSING, AI_PASSED, AI_FLAGGED, NEEDS_MANUAL_REVIEW] } }
 *       - { in: query, name: search, schema: { type: string }, description: name, email or phone }
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, default: 20 } }
 *     responses:
 *       200: { description: '{ items, page, limit, total, totalPages }' }
 *       403: { description: Not an admin }
 */
router.get('/', adminOnly, validate(schemas.listUsersQuerySchema, 'query'), adminController.listUsers);

/**
 * @openapi
 * /api/users/stats:
 *   get:
 *     tags: [Admin - users]
 *     summary: User counts for the admin dashboard
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: '{ total, pendingIdReview, flaggedIdReview, byStatus }' }
 */
router.get('/stats', adminOnly, adminController.stats);

/**
 * @openapi
 * /api/users/{id}:
 *   get:
 *     tags: [Admin - users]
 *     summary: One user with full AI result of the ID check
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: User }
 *       404: { description: Not found }
 */
router.get('/:id', adminOnly, validateId, adminController.getUser);

/**
 * @openapi
 * /api/users/{id}/id-document/file:
 *   get:
 *     tags: [Admin - users]
 *     summary: The uploaded ID image (binary). Deleted after the admin decides.
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Image file }
 *       404: { description: No image }
 */
router.get('/:id/id-document/file', adminOnly, validateId, adminController.getIdFile);

/**
 * @openapi
 * /api/users/{id}/id-verification:
 *   patch:
 *     tags: [Admin - users]
 *     summary: Approve or reject the ID (final decision). Approve -> VERIFIED, reject -> REJECTED.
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
 *               reason: { type: string, example: Photo is blurry, description: Required for REJECT }
 *     responses:
 *       200: { description: Decision saved, user emailed }
 *       409: { description: Nothing to review / AI still running }
 */
router.patch('/:id/id-verification', adminOnly, validateId, validate(schemas.idDecisionSchema), adminController.decideId);

/**
 * @openapi
 * /api/users/{id}/suspend:
 *   patch:
 *     tags: [Admin - users]
 *     summary: Suspend a user (logs them out everywhere)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [reason], properties: { reason: { type: string, example: Repeated no-shows } } }
 *     responses:
 *       200: { description: Suspended }
 * /api/users/{id}/unsuspend:
 *   patch:
 *     tags: [Admin - users]
 *     summary: Unsuspend a user (restores the status they had before)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Unsuspended }
 */
router.patch('/:id/suspend', adminOnly, validateId, validate(schemas.suspendSchema), adminController.suspend);
router.patch('/:id/unsuspend', adminOnly, validateId, adminController.unsuspend);

module.exports = router;
