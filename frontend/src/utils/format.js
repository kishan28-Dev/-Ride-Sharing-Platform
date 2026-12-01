/**
 * Formatting helpers used on every page.
 *   formatCurrency(1234.5) -> "₹1,234.50"  (Indian grouping: ₹1,23,456)
 *   formatDateTime(date)    -> "24 Nov 2026, 9:30 AM"
 */
import dayjs from 'dayjs';
import relativeTimePlugin from 'dayjs/plugin/relativeTime';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

dayjs.extend(relativeTimePlugin);
dayjs.extend(utc);
dayjs.extend(timezone);

/** Every date is shown and entered in Indian time, whatever the viewer's computer is set to. */
export const TIMEZONE = 'Asia/Kolkata';
const ist = (date) => dayjs(date).tz(TIMEZONE);

/** "2026-11-25" + "09:30" typed in the form -> that moment in Indian time */
export const fromIstInput = (date, time = '00:00') => dayjs.tz(`${date} ${time}`, 'YYYY-MM-DD HH:mm', TIMEZONE);

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const rupeesWhole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

export function formatCurrency(amount, { whole = false } = {}) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return '-';
  const value = Number(amount);
  return (whole || Number.isInteger(value) ? rupeesWhole : rupees).format(value);
}

export const formatDate = (date) => (date ? ist(date).format('D MMM YYYY') : '-');
export const formatDateTime = (date) => (date ? ist(date).format('D MMM YYYY, h:mm A') : '-');
export const formatTime = (date) => (date ? ist(date).format('h:mm A') : '-');
export const fromNow = (date) => (date ? dayjs(date).fromNow() : '-');

/** For <input type="date"> and API date params: "2026-11-24" (the Indian calendar day) */
export const toDateInput = (date = new Date()) => ist(date).format('YYYY-MM-DD');

export const formatDistance = (km) => (km === null || km === undefined ? '-' : `${Number(km).toFixed(1)} km`);

export function formatDuration(minutes) {
  if (minutes === null || minutes === undefined) return '-';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}

/** "SUSPENDED" -> "Suspended", "AI_FLAGGED" -> "AI flagged" */
export function humanize(value) {
  if (!value) return '';
  const text = String(value).replace(/_/g, ' ').toLowerCase();
  return text.replace(/^ai /, 'AI ').replace(/^\w/, (c) => c.toUpperCase());
}

/** "Rahul Sharma" -> "RS" (avatar initials) */
export const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

export { dayjs };
