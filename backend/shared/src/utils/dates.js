/**
 * Date helpers. All "calendar" logic (today, this month, a date picked by the
 * user) uses Indian time (TIMEZONE, default Asia/Kolkata), while MongoDB
 * stores everything in UTC.
 */
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');
const customParseFormat = require('dayjs/plugin/customParseFormat');
const { getEnv } = require('../config/env');

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);

const TIMEZONE = getEnv('TIMEZONE', 'Asia/Kolkata');

/** dayjs object in Indian time */
function inIndia(date = new Date()) {
  return dayjs(date).tz(TIMEZONE);
}

/** 'YYYY-MM-DD' (Indian calendar day) -> { start, end } as JS Dates */
function dayRange(dateString) {
  const start = dayjs.tz(dateString, 'YYYY-MM-DD', TIMEZONE).startOf('day');
  return { start: start.toDate(), end: start.endOf('day').toDate() };
}

const DOCUMENT_DATE_FORMATS = ['YYYY-MM-DD', 'DD/MM/YYYY', 'DD-MM-YYYY', 'DD.MM.YYYY', 'D/M/YYYY', 'D-M-YYYY', 'DD-MMM-YYYY', 'DD MMM YYYY'];

/**
 * Parse a date written on a document: '2026-03-15', '15/03/2026', '15-03-2026',
 * '15.03.2026', '15-Mar-2026' -> midnight of that day in Indian time.
 *
 * Each format is tried on its own (strict). Note: dayjs.tz() with an ARRAY of
 * formats applies the time-zone offset twice (the date ended up 5.5 h early,
 * i.e. on the previous day) - so we never pass it a list.
 */
function parseDocumentDate(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const text = String(value).trim();
  const format = DOCUMENT_DATE_FORMATS.find((f) => dayjs(text, f, true).isValid());
  return format ? dayjs.tz(text, format, TIMEZONE).toDate() : null;
}

module.exports = { dayjs, TIMEZONE, inIndia, dayRange, parseDocumentDate };
