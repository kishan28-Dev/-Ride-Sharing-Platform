/**
 * Values that mirror the backend (enums + rules shown to the user).
 * If a backend config value changes, change it here too.
 */
export const ROLES = { RIDER: 'RIDER', DRIVER: 'DRIVER', ADMIN: 'ADMIN' };

export const VEHICLE_TYPES = [
  { value: 'HATCHBACK', label: 'Hatchback', seats: [4, 5] },
  { value: 'SEDAN', label: 'Sedan', seats: [4, 5] },
  { value: 'SUV', label: 'SUV', seats: [5, 8] },
  { value: 'BIKE', label: 'Bike', seats: [2, 2] },
];
export const FUEL_TYPES = ['PETROL', 'DIESEL', 'CNG', 'ELECTRIC', 'HYBRID'];

export const DOCUMENT_TYPES = [
  { value: 'RC', label: 'Registration Certificate (RC)', short: 'RC', hint: 'Vehicle must be at most 15 years old' },
  { value: 'INSURANCE', label: 'Insurance', short: 'Insurance', hint: 'Valid today, policy period of at least 1 year' },
  { value: 'PUC', label: 'Pollution Under Control (PUC)', short: 'PUC', hint: 'Valid today, 6-month certificate' },
];
export const DOCUMENT_UPLOAD = { accept: '.jpg,.jpeg,.png,.webp,.pdf', types: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'], maxSizeMb: 5 };

export const ID_DOC_TYPES = [
  { value: 'AADHAAR', label: 'Aadhaar card', placeholder: '2345 6789 0123' },
  { value: 'DRIVING_LICENCE', label: 'Driving licence', placeholder: 'MH1220110012345' },
  { value: 'PAN', label: 'PAN card', placeholder: 'ABCDE1234F' },
];
export const ID_UPLOAD = { accept: '.jpg,.jpeg,.png,.webp', types: ['image/jpeg', 'image/png', 'image/webp'], maxSizeMb: 5 };

export const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

// Same as incident-service config: SLA = hours the support team has to resolve it
export const INCIDENT_TYPES = [
  { value: 'SAFETY', label: 'Safety concern', slaHours: 24 },
  { value: 'HARASSMENT', label: 'Harassment', slaHours: 24 },
  { value: 'ACCIDENT', label: 'Accident', slaHours: 24 },
  { value: 'VEHICLE_ISSUE', label: 'Vehicle issue', slaHours: 72 },
  { value: 'PAYMENT', label: 'Payment / fare', slaHours: 72 },
  { value: 'LOST_ITEM', label: 'Lost item', slaHours: 120 },
  { value: 'OTHER', label: 'Something else', slaHours: 120 },
];
export const incidentTypeLabel = (value) => INCIDENT_TYPES.find((t) => t.value === value)?.label || value;
export const INCIDENT_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED', 'CLOSED'];
export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
// Allowed admin status changes (same as the backend's transitions)
export const INCIDENT_TRANSITIONS = {
  OPEN: ['IN_PROGRESS', 'REJECTED'],
  IN_PROGRESS: ['RESOLVED', 'REJECTED'],
  RESOLVED: ['CLOSED'],
  REJECTED: ['CLOSED'],
  CLOSED: [],
};
export const INCIDENT_PHOTOS = { accept: '.jpg,.jpeg,.png,.webp', types: ['image/jpeg', 'image/png', 'image/webp'], maxSizeMb: 5, maxCount: 3 };
export const INCIDENT_REPORTING_WINDOW_DAYS = 2;

export const RULES = {
  maxSeatsPerBooking: 3,
  freeCancelCutoffHours: 2,
  otpLength: 6,
  pinLength: 4,
  searchRadiusKm: { default: 3, max: 10 },
};
