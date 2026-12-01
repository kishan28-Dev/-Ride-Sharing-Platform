import { describe, expect, test } from 'vitest';
import { formatCurrency, formatDateTime, humanize, initials, formatDuration, toDateInput, fromIstInput } from './format';
import { registerSchema, vehicleSchema, normalizeVehicleNumber, incidentSchema, planSchema } from '../validation/schemas';
import { slaCountdown, formatSpan } from './sla';

describe('format', () => {
  test('rupees with Indian grouping', () => {
    expect(formatCurrency(123456)).toBe('₹1,23,456');
    expect(formatCurrency(99.5)).toBe('₹99.50');
    expect(formatCurrency(null)).toBe('-');
  });
  test('date like "24 Nov 2026, 9:30 AM"', () => {
    expect(formatDateTime(new Date('2026-11-24T09:30:00+05:30'))).toBe('24 Nov 2026, 9:30 AM');
  });
  test('dates are shown in IST whatever the computer time zone is (04:00 UTC = 9:30 AM IST)', () => {
    expect(formatDateTime('2026-11-24T04:00:00Z')).toBe('24 Nov 2026, 9:30 AM');
    expect(toDateInput('2026-11-24T19:00:00Z')).toBe('2026-11-25'); // already the next day in India
    expect(fromIstInput('2026-11-25', '09:30').toISOString()).toBe('2026-11-25T04:00:00.000Z');
  });
  test('humanize statuses', () => {
    expect(humanize('NEEDS_MANUAL_REVIEW')).toBe('Needs manual review');
    expect(humanize('AI_FLAGGED')).toBe('AI flagged');
  });
  test('initials and durations', () => {
    expect(initials('Rahul Kumar Sharma')).toBe('RK');
    expect(formatDuration(95)).toBe('1 h 35 min');
  });
});

describe('form schemas mirror the backend rules', () => {
  const base = { name: 'Asha Patel', email: 'ASHA@example.com', phone: '98765 43210', password: 'Password1', confirmPassword: 'Password1', roles: ['RIDER'] };
  test('valid registration (email lower-cased)', () => {
    const result = registerSchema.safeParse(base);
    expect(result.success).toBe(true);
    expect(result.data.email).toBe('asha@example.com');
  });
  test('weak password, bad phone, mismatched confirm', () => {
    const result = registerSchema.safeParse({ ...base, password: 'short', confirmPassword: 'x', phone: '12345' });
    const fields = result.error.issues.map((i) => i.path.join('.'));
    expect(fields).toEqual(expect.arrayContaining(['password', 'phone']));
  });
  test('vehicle number normalised; seat limits per type', () => {
    expect(normalizeVehicleNumber('mh 12 ab-1234')).toBe('MH12AB1234');
    const ok = vehicleSchema.safeParse({ vehicleNumber: 'MH12AB1234', make: 'Maruti', model: 'Swift', type: 'HATCHBACK', seats: 5, fuelType: 'PETROL', registrationYear: 2021 });
    expect(ok.success).toBe(true);
    const bike = vehicleSchema.safeParse({ vehicleNumber: 'MH12AB1234', make: 'Hero', model: 'Splendor', type: 'BIKE', seats: 4, fuelType: 'PETROL', registrationYear: 2021 });
    expect(bike.error.issues[0].path).toEqual(['seats']);
  });
});

describe('SLA countdown', () => {
  const now = new Date('2026-11-25T09:30:00Z');
  test('time left, with a warning in the last 25% of the SLA', () => {
    expect(slaCountdown('2026-11-25T12:00:00Z', now, 24)).toMatchObject({ overdue: false, text: '2h 30m 0s', level: 'warning' });
    expect(slaCountdown('2026-11-26T08:00:00Z', now, 24).level).toBe('ok');
  });
  test('overdue tickets', () => {
    expect(slaCountdown('2026-11-25T08:25:00Z', now, 24)).toMatchObject({ overdue: true, text: '1h 5m 0s', level: 'overdue' });
  });
  test('long spans show days', () => {
    expect(formatSpan((2 * 86400 + 3 * 3600 + 4 * 60) * 1000)).toBe('2d 3h 4m');
    expect(formatSpan(65 * 1000)).toBe('1m 5s');
  });
});

describe('incident and plan forms', () => {
  test('incident needs a ride, a type and 10+ characters', () => {
    const bad = incidentSchema.safeParse({ bookingId: '', type: '', description: 'short' });
    expect(bad.error.issues.map((i) => i.path[0]).sort()).toEqual(['bookingId', 'description', 'type']);
    expect(incidentSchema.safeParse({ bookingId: 'b1', type: 'LOST_ITEM', description: 'Left my bag in the car' }).success).toBe(true);
  });
  test('plan numbers come from inputs as strings and are coerced', () => {
    const result = planSchema.safeParse({ name: 'Basic', description: '', price: '499', ridesPerMonth: '10', maxDistancePerRideKm: '15', discountPercent: '0' });
    expect(result.success).toBe(true);
    expect(result.data.price).toBe(499);
    expect(planSchema.safeParse({ name: 'Basic', price: '49.5', ridesPerMonth: '10', maxDistancePerRideKm: '15', discountPercent: '0' }).success).toBe(false);
  });
});