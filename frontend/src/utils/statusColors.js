/**
 * ONE fixed colour per status, used by <StatusBadge> everywhere.
 *   green = good / done, amber = waiting, red = bad, orange = AI flagged,
 *   purple = needs a human, blue = in progress, slate = neutral / finished
 */
const GREEN = 'bg-emerald-50 text-emerald-700 ring-emerald-600/20';
const AMBER = 'bg-amber-50 text-amber-800 ring-amber-600/25';
const RED = 'bg-red-50 text-red-700 ring-red-600/20';
const ORANGE = 'bg-orange-50 text-orange-700 ring-orange-600/25';
const PURPLE = 'bg-purple-50 text-purple-700 ring-purple-600/20';
const BLUE = 'bg-sky-50 text-sky-700 ring-sky-600/20';
const SLATE = 'bg-slate-100 text-slate-700 ring-slate-500/20';

export const STATUS_COLORS = {
  // users
  VERIFIED: GREEN,
  PENDING: AMBER,
  EMAIL_VERIFIED: AMBER,
  PHONE_VERIFIED: AMBER,
  ID_SUBMITTED: BLUE,
  REJECTED: RED,
  SUSPENDED: RED,
  // AI results
  PROCESSING: BLUE,
  AI_PASSED: GREEN,
  AI_FLAGGED: ORANGE,
  NEEDS_MANUAL_REVIEW: PURPLE,
  // documents
  PENDING_REVIEW: AMBER,
  APPROVED: GREEN,
  SUPERSEDED: SLATE,
  // vehicles
  ACTIVE: GREEN,
  INACTIVE: RED,
  // rides
  SCHEDULED: BLUE,
  STARTED: AMBER,
  COMPLETED: GREEN,
  CANCELLED: SLATE,
  // bookings
  CONFIRMED: BLUE,
  CANCELLED_BY_RIDER: SLATE,
  CANCELLED_BY_DRIVER: RED,
  NO_SHOW: ORANGE,
  // payments + subscriptions
  CREATED: AMBER,
  PAID: GREEN,
  FAILED: RED,
  EXPIRED: SLATE,
  // incidents
  OPEN: AMBER,
  IN_PROGRESS: BLUE,
  RESOLVED: GREEN,
  CLOSED: SLATE,
  // priorities
  LOW: SLATE,
  MEDIUM: BLUE,
  HIGH: ORANGE,
  CRITICAL: RED,
};

// Friendlier text for some statuses
export const STATUS_LABELS = {
  NEEDS_MANUAL_REVIEW: 'Manual review',
  PENDING_REVIEW: 'Waiting for review',
  CANCELLED_BY_RIDER: 'Cancelled by rider',
  CANCELLED_BY_DRIVER: 'Cancelled by driver',
  NO_SHOW: 'No show',
  ID_SUBMITTED: 'ID under review',
  PROCESSING: 'AI checking…',
};

export const statusColor = (status) => STATUS_COLORS[status] || SLATE;
