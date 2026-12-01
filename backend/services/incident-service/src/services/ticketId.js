/**
 * Ticket ids: YYYY-XXXX, e.g. 2026-0042.
 *
 * One counter document per year ("incident-2026"). findOneAndUpdate with
 * $inc is atomic, so two tickets created at the same moment always get
 * different numbers. A new year uses a new counter -> numbering restarts at 0001.
 * (After 9999 tickets in a year the number simply gets a 5th digit.)
 */
const { dates } = require('@rs/shared');
const { Counter } = require('../models');

async function nextTicketId(now = new Date()) {
  const year = dates.inIndia(now).year();
  const counter = await Counter.findOneAndUpdate(
    { _id: `incident-${year}` },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' }
  );
  return `${year}-${String(counter.seq).padStart(4, '0')}`;
}

module.exports = { nextTicketId };
