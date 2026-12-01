/**
 * Zod schemas for /api/auth. The frontend will use the same rules.
 */
const { z } = require('zod');

const email = z.string().trim().toLowerCase().email('Enter a valid email address');

// bcrypt only uses the first 72 bytes of a password, so we cap the length at 72
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');

// Indian mobile: 10 digits starting with 6-9, optional +91 / 91 / 0 in front.
// Always stored as +91XXXXXXXXXX
const phone = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s-]/g, ''))
  .pipe(z.string().regex(/^(?:\+91|91|0)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'))
  .transform((value) => `+91${value.slice(-10)}`);

const name = z
  .string()
  .trim()
  .min(2, 'Name must be at least 2 characters')
  .max(60, 'Name must be at most 60 characters')
  .regex(/^[A-Za-z][A-Za-z .'-]*$/, 'Name can contain only letters, spaces, dots and hyphens');

const registerSchema = z.object({
  name,
  email,
  phone,
  password,
  // Users pick RIDER and/or DRIVER. ADMIN can never be chosen here.
  roles: z
    .array(z.enum(['RIDER', 'DRIVER']))
    .min(1, 'Choose at least one role')
    .default(['RIDER'])
    .transform((roles) => [...new Set(roles)]),
});

const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
});

const verifyEmailSchema = z.object({
  token: z.string().trim().min(1, 'Token is required'),
});

const forgotPasswordSchema = z.object({ email });

const resetPasswordSchema = z.object({
  token: z.string().trim().min(1, 'Token is required'),
  password,
});

module.exports = {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  // reused by user.validators.js
  fields: { email, password, phone, name },
};
