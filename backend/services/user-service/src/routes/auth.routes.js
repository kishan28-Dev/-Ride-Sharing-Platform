/**
 * /api/auth - public routes (the gateway does not require a token here).
 */
const express = require('express');
const { validate } = require('@rs/shared');
const controller = require('../controllers/auth.controller');
const schemas = require('../validators/auth.validators');

const router = express.Router();

/**
 * @openapi
 * /api/auth/register:
 *   post:
 *     tags: [Auth]
 *     summary: Register a new user (also logs them in)
 *     description: Creates the user with status PENDING, emails a verification link (printed in the terminal in console mode) and returns tokens.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, phone, password]
 *             properties:
 *               name: { type: string, example: Rahul Sharma }
 *               email: { type: string, example: rahul@example.com }
 *               phone: { type: string, example: '9876543210' }
 *               password: { type: string, example: Password123 }
 *               roles: { type: array, items: { type: string, enum: [RIDER, DRIVER] }, example: [RIDER, DRIVER] }
 *     responses:
 *       201: { description: Registered, content: { application/json: { schema: { $ref: '#/components/schemas/AuthResponse' } } } }
 *       400: { description: Validation failed, content: { application/json: { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
 *       409: { description: Email or phone already registered }
 */
router.post('/register', validate(schemas.registerSchema), controller.register);

/**
 * @openapi
 * /api/auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Log in
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string, example: rahul@example.com }
 *               password: { type: string, example: Password123 }
 *     responses:
 *       200: { description: Logged in, content: { application/json: { schema: { $ref: '#/components/schemas/AuthResponse' } } } }
 *       401: { description: Invalid email or password }
 *       403: { description: Account suspended }
 */
router.post('/login', validate(schemas.loginSchema), controller.login);

/**
 * @openapi
 * /api/auth/refresh:
 *   post:
 *     tags: [Auth]
 *     summary: Get a new access token using the refresh-token cookie
 *     description: The old refresh token stops working (rotation). Re-using an old token logs out all sessions.
 *     responses:
 *       200: { description: New tokens, content: { application/json: { schema: { $ref: '#/components/schemas/AuthResponse' } } } }
 *       401: { description: No / invalid / expired session }
 */
router.post('/refresh', controller.refresh);

/**
 * @openapi
 * /api/auth/logout:
 *   post:
 *     tags: [Auth]
 *     summary: Log out (ends this session and clears the cookie)
 *     responses:
 *       200: { description: Logged out }
 */
router.post('/logout', controller.logout);

/**
 * @openapi
 * /api/auth/verify-email:
 *   post:
 *     tags: [Auth]
 *     summary: Verify email with the token from the email link (valid 24 h)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [token], properties: { token: { type: string } } }
 *     responses:
 *       200: { description: Email verified (status becomes EMAIL_VERIFIED) }
 *       400: { description: Invalid or expired link }
 */
router.post('/verify-email', validate(schemas.verifyEmailSchema), controller.verifyEmail);

/**
 * @openapi
 * /api/auth/forgot-password:
 *   post:
 *     tags: [Auth]
 *     summary: Email a password reset link (same response whether or not the email exists)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [email], properties: { email: { type: string, example: rahul@example.com } } }
 *     responses:
 *       200: { description: Always OK }
 */
router.post('/forgot-password', validate(schemas.forgotPasswordSchema), controller.forgotPassword);

/**
 * @openapi
 * /api/auth/reset-password:
 *   post:
 *     tags: [Auth]
 *     summary: Set a new password with the reset token (valid 60 min). Logs out all sessions.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token, password]
 *             properties: { token: { type: string }, password: { type: string, example: NewPassword123 } }
 *     responses:
 *       200: { description: Password changed }
 *       400: { description: Invalid or expired token }
 */
router.post('/reset-password', validate(schemas.resetPasswordSchema), controller.resetPassword);

module.exports = router;
