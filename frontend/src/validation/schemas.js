/**
 * Zod schemas for the forms. They use the SAME rules as the backend
 * validators, so most mistakes are caught before the request is sent.
 * (The backend still validates everything.)
 */
import { z } from 'zod';

export const email = z.string().trim().toLowerCase().email('Enter a valid email address');

export const password = z
  .string()
  .min(8, 'At least 8 characters')
  .max(72, 'At most 72 characters')
  .regex(/[A-Za-z]/, 'Must contain a letter')
  .regex(/\d/, 'Must contain a number');

export const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .pipe(z.string().regex(/^(?:\+91|91|0)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'));

export const name = z
  .string()
  .trim()
  .min(2, 'At least 2 characters')
  .max(60, 'At most 60 characters')
  .regex(/^[A-Za-z][A-Za-z .'-]*$/, 'Only letters, spaces, dots and hyphens');

export const loginSchema = z.object({ email, password: z.string().min(1, 'Password is required') });

export const registerSchema = z
  .object({
    name,
    email,
    phone,
    password,
    confirmPassword: z.string(),
    roles: z.array(z.enum(['RIDER', 'DRIVER'])).min(1, 'Choose at least one'),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({ password, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

export const profileSchema = z.object({ name, phone });

export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, 'Current password is required'), newPassword: password, confirmPassword: z.string() })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

const ID_RULES = {
  AADHAAR: { regex: /^[2-9]\d{11}$/, message: 'Aadhaar number must be 12 digits' },
  PAN: { regex: /^[A-Z]{5}\d{4}[A-Z]$/, message: 'PAN must look like ABCDE1234F' },
  DRIVING_LICENCE: { regex: /^[A-Z]{2}\d{2}\d{4}\d{7}$/, message: 'Driving licence must look like MH1220110012345' },
};
export const idDocumentSchema = z
  .object({
    docType: z.enum(['AADHAAR', 'DRIVING_LICENCE', 'PAN']),
    idNumber: z.string().trim().min(1, 'ID number is required'),
    file: z.instanceof(File, { message: 'Choose a photo of your ID' }),
  })
  .superRefine((v, ctx) => {
    const clean = v.idNumber.toUpperCase().replace(/[\s-]/g, '');
    const rule = ID_RULES[v.docType];
    if (rule && !rule.regex.test(clean)) ctx.addIssue({ code: 'custom', path: ['idNumber'], message: rule.message });
  });

/** "mh 12 ab-1234" -> "MH12AB1234" */
export const normalizeVehicleNumber = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export const vehicleSchema = z
  .object({
    vehicleNumber: z
      .string()
      .trim()
      .transform(normalizeVehicleNumber)
      .pipe(z.string().regex(/^([A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}|\d{2}BH\d{4}[A-Z]{1,2})$/, 'Enter a valid number like MH12AB1234')),
    make: z.string().trim().min(1, 'Make is required').max(40),
    model: z.string().trim().min(1, 'Model is required').max(40),
    color: z.string().trim().max(30).optional(),
    type: z.enum(['HATCHBACK', 'SEDAN', 'SUV', 'BIKE']),
    seats: z.coerce.number().int(),
    fuelType: z.enum(['PETROL', 'DIESEL', 'CNG', 'ELECTRIC', 'HYBRID']),
    registrationYear: z.coerce.number().int().min(1990, '1990 or later').max(new Date().getFullYear(), 'Cannot be in the future'),
  })
  .superRefine((v, ctx) => {
    const limits = { HATCHBACK: [4, 5], SEDAN: [4, 5], SUV: [5, 8], BIKE: [2, 2] }[v.type];
    if (limits && (v.seats < limits[0] || v.seats > limits[1])) {
      ctx.addIssue({ code: 'custom', path: ['seats'], message: `A ${v.type.toLowerCase()} has ${limits[0] === limits[1] ? limits[0] : `${limits[0]}-${limits[1]}`} seats (with the driver)` });
    }
  });

// Same rules as incident-service createIncidentSchema
export const incidentSchema = z.object({
  bookingId: z.string().min(1, 'Choose the ride this is about'),
  type: z.string().min(1, 'Choose what happened'),
  description: z.string().trim().min(10, 'Please describe what happened (at least 10 characters)').max(2000, 'At most 2000 characters'),
});

// Admin: edit a plan (same limits as subscription-service updatePlanSchema)
export const planSchema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(40),
  description: z.string().trim().max(200).optional().or(z.literal('')),
  price: z.coerce.number().int('Whole rupees only').min(1, 'At least ₹1').max(100000),
  ridesPerMonth: z.coerce.number().int().min(1).max(500),
  maxDistancePerRideKm: z.coerce.number().min(1).max(500),
  discountPercent: z.coerce.number().min(0).max(100),
});
