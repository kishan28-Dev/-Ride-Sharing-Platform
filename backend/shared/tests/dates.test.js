/**
 * Time zone rules: calendar days, "today" and document dates are Indian days
 * (Asia/Kolkata, UTC+5:30), even though MongoDB stores UTC.
 */
const { dates } = require('..');

const { dayRange, inIndia, parseDocumentDate, TIMEZONE } = dates;

test('the default time zone is Asia/Kolkata', () => {
  expect(TIMEZONE).toBe('Asia/Kolkata');
});

test('an Indian calendar day starts at 18:30 UTC the day before', () => {
  const { start, end } = dayRange('2026-11-25');
  expect(start.toISOString()).toBe('2026-11-24T18:30:00.000Z');
  expect(end.toISOString()).toBe('2026-11-25T18:29:59.999Z');
});

test('around midnight IST: 18:29 UTC is still "today", 18:30 UTC is already "tomorrow"', () => {
  expect(inIndia(new Date('2026-11-25T18:29:00Z')).format('YYYY-MM-DD HH:mm')).toBe('2026-11-25 23:59');
  expect(inIndia(new Date('2026-11-25T18:30:00Z')).format('YYYY-MM-DD HH:mm')).toBe('2026-11-26 00:00');
});

test('month and year boundaries use the Indian date', () => {
  expect(inIndia(new Date('2026-11-30T19:00:00Z')).month()).toBe(11); // 1 Dec in India
  expect(inIndia(new Date('2026-12-31T19:00:00Z')).year()).toBe(2027);
});

test('document dates are read as Indian dates in every common format', () => {
  for (const text of ['2026-03-15', '15/03/2026', '15-03-2026', '15.03.2026', '15-Mar-2026']) {
    expect(parseDocumentDate(text).toISOString()).toBe('2026-03-14T18:30:00.000Z');
  }
  expect(parseDocumentDate('not a date')).toBeNull();
  expect(parseDocumentDate('')).toBeNull();
});
