/**
 * Zod schemas for subscription-service.
 */
const { z } = require('zod');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const idParamSchema = z.object({ id: objectId });

const pagination = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const updatePlanSchema = z
  .object({
    name: z.string().trim().min(2).max(40).optional(),
    description: z.string().trim().max(200).optional(),
    price: z.coerce.number().int().min(1).max(100000).optional(),
    ridesPerMonth: z.coerce.number().int().min(1).max(500).optional(),
    maxDistancePerRideKm: z.coerce.number().min(1).max(500).optional(),
    discountPercent: z.coerce.number().min(0).max(100).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to update');

const listPlansQuerySchema = z.object({
  includeInactive: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
});

const createOrderSchema = z.object({ planId: objectId });

// Exactly the field names Razorpay Checkout returns to the browser
const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().trim().min(1),
  razorpay_payment_id: z.string().trim().min(1),
  razorpay_signature: z.string().trim().min(1),
});

const failPaymentSchema = z.object({ reason: z.string().trim().max(300).optional() });
const orderIdParamSchema = z.object({ orderId: z.string().trim().min(1).max(60) });

const autoRenewSchema = z.object({ autoRenew: z.boolean() });
const downgradeSchema = z.object({ planId: objectId });

const adminPaymentsQuerySchema = pagination.extend({
  status: z.enum(['CREATED', 'PAID', 'FAILED']).optional(),
});

// ----- internal -----
const consumeSchema = z.object({
  riderId: objectId,
  bookingId: objectId,
  distanceKm: z.coerce.number().min(0),
  rides: z.coerce.number().int().min(1).max(10).default(1),
});
const refundSchema = z.object({ riderId: objectId, bookingId: objectId });
const riderIdParamSchema = z.object({ riderId: objectId });
const earningSchema = z.object({
  driverId: objectId,
  bookingId: objectId,
  rideId: objectId,
  riderId: objectId.optional(),
  seats: z.coerce.number().int().min(1).optional(),
  distanceKm: z.coerce.number().min(0).optional(),
  grossFare: z.coerce.number().min(0).optional(),
  discountPercent: z.coerce.number().min(0).max(100).optional(),
  amount: z.coerce.number().min(0),
  rideDate: z.coerce.date(),
  route: z.object({ from: z.string().max(200), to: z.string().max(200) }).optional(),
});

module.exports = {
  idParamSchema,
  pagination,
  updatePlanSchema,
  listPlansQuerySchema,
  createOrderSchema,
  verifyPaymentSchema,
  failPaymentSchema,
  orderIdParamSchema,
  autoRenewSchema,
  downgradeSchema,
  adminPaymentsQuerySchema,
  consumeSchema,
  refundSchema,
  riderIdParamSchema,
  earningSchema,
};
