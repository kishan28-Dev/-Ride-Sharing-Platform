/**
 * Unit tests for the document rules (pure functions, no database).
 */
const { evaluateDocument, confidenceScore, decideAiStatus } = require('../src/services/documentRules');

const NOW = new Date('2026-11-25T10:00:00+05:30');
const d = (s) => new Date(`${s}T00:00:00+05:30`);
const rule = (results, name) => results.find((r) => r.rule === name);

const base = { vehicleNumber: 'MH12AB1234', driverName: 'Rahul Sharma', now: NOW };

describe('RC rules', () => {
  const rc = (registrationDate, extra = {}) =>
    evaluateDocument({
      ...base,
      docType: 'RC',
      fields: { docType: 'RC', vehicleNumber: 'MH 12 AB 1234', ownerName: 'RAHUL SHARMA', registrationDate, ...extra },
    });

  test('vehicle 5 years old passes; expiry = registration + 15 years', () => {
    const { ruleResults, expiresAt } = rc(d('2021-04-10'));
    expect(ruleResults.every((r) => r.passed)).toBe(true);
    expect(expiresAt.toISOString()).toBe('2036-04-10T18:29:59.999Z'); // end of 10 Apr 2036 in IST
  });

  test('vehicle older than 15 years fails VEHICLE_AGE', () => {
    const { ruleResults } = rc(d('2010-01-01'));
    expect(rule(ruleResults, 'VEHICLE_AGE').passed).toBe(false);
  });

  test('different vehicle number fails VEHICLE_NUMBER_MATCH', () => {
    const { ruleResults } = rc(d('2021-04-10'), { vehicleNumber: 'MH12XY9999' });
    expect(rule(ruleResults, 'VEHICLE_NUMBER_MATCH').passed).toBe(false);
  });

  test('owner name fuzzy match: OCR typo passes, different person fails', () => {
    expect(rule(rc(d('2021-04-10'), { ownerName: 'RAHUL SHARNA' }).ruleResults, 'OWNER_NAME_MATCH').passed).toBe(true);
    expect(rule(rc(d('2021-04-10'), { ownerName: 'PRIYA VERMA' }).ruleResults, 'OWNER_NAME_MATCH').passed).toBe(false);
  });

  test('wrong document type fails DOC_TYPE_MATCH', () => {
    const { ruleResults } = rc(d('2021-04-10'), { docType: 'PUC' });
    expect(rule(ruleResults, 'DOC_TYPE_MATCH').passed).toBe(false);
  });
});

describe('Insurance rules', () => {
  const insurance = (validFrom, validTill) =>
    evaluateDocument({
      ...base,
      docType: 'INSURANCE',
      fields: { docType: 'INSURANCE', vehicleNumber: 'MH12AB1234', ownerName: 'Rahul Sharma', validFrom, validTill, policyNumber: 'P123' },
    });

  test('valid today + 1-year policy (1 Jan - 31 Dec) passes with no warning', () => {
    const { ruleResults, expiresAt } = insurance(d('2026-01-01'), d('2026-12-31'));
    expect(rule(ruleResults, 'VALID_TODAY').passed).toBe(true);
    expect(rule(ruleResults, 'POLICY_PERIOD').passed).toBe(true);
    expect(rule(ruleResults, 'EXPIRING_SOON').passed).toBe(true);
    expect(expiresAt.toISOString()).toBe('2026-12-31T18:29:59.999Z'); // valid for the whole of 31 Dec (IST)
  });

  test('the last valid day is today -> still valid (and counts until 23:59 IST)', () => {
    const { ruleResults, expiresAt } = insurance(d('2025-11-26'), d('2026-11-25'));
    expect(rule(ruleResults, 'VALID_TODAY').passed).toBe(true);
    expect(rule(ruleResults, 'EXPIRING_SOON').reason).toMatch(/Only 0 day/);
    expect(expiresAt > NOW).toBe(true);
    const tomorrow = evaluateDocument({ ...base, now: new Date('2026-11-26T00:05:00+05:30'), docType: 'INSURANCE', fields: { docType: 'INSURANCE', vehicleNumber: 'MH12AB1234', ownerName: 'Rahul Sharma', validFrom: d('2025-11-26'), validTill: d('2026-11-25'), policyNumber: 'P1' } });
    expect(rule(tomorrow.ruleResults, 'VALID_TODAY').passed).toBe(false); // 5 minutes past midnight IST
  });

  test('does NOT require 1 year remaining: a policy in its last months still passes', () => {
    const { ruleResults } = insurance(d('2026-02-01'), d('2027-01-31'));
    expect(ruleResults.filter((r) => r.severity === 'ERROR').every((r) => r.passed)).toBe(true);
  });

  test('less than 30 days left -> WARNING only (errors still pass)', () => {
    const { ruleResults } = insurance(d('2025-12-10'), d('2026-12-09'));
    const warning = rule(ruleResults, 'EXPIRING_SOON');
    expect(warning).toMatchObject({ passed: false, severity: 'WARNING' });
    expect(warning.reason).toMatch(/14 day/); // 25 Nov -> 9 Dec (valid through 9 Dec)
    expect(decideAiStatus(ruleResults, 90)).toBe('AI_PASSED');
  });

  test('policy shorter than 1 year fails POLICY_PERIOD', () => {
    const { ruleResults } = insurance(d('2026-06-01'), d('2026-12-31'));
    expect(rule(ruleResults, 'POLICY_PERIOD').passed).toBe(false);
  });

  test('expired policy fails VALID_TODAY', () => {
    const { ruleResults } = insurance(d('2025-01-01'), d('2025-12-31'));
    expect(rule(ruleResults, 'VALID_TODAY').passed).toBe(false);
  });
});

describe('PUC rules', () => {
  const puc = (fields) =>
    evaluateDocument({ ...base, docType: 'PUC', fields: { docType: 'PUC', vehicleNumber: 'MH12AB1234', ...fields } });

  test('only issue date printed -> valid for 6 months', () => {
    const { ruleResults, expiresAt } = puc({ validFrom: d('2026-08-01') });
    expect(rule(ruleResults, 'VALID_TODAY').passed).toBe(true);
    expect(expiresAt.toISOString()).toBe('2027-01-31T18:29:59.999Z'); // 1 Aug + 6 months - 1 day, end of day IST
  });

  test('PUC older than 6 months is expired', () => {
    const { ruleResults } = puc({ validFrom: d('2026-04-01') });
    expect(rule(ruleResults, 'VALID_TODAY').passed).toBe(false);
  });

  test('declared period longer than 6 months fails PUC_PERIOD', () => {
    const { ruleResults } = puc({ validFrom: d('2026-08-01'), validTill: d('2027-07-31') });
    expect(rule(ruleResults, 'PUC_PERIOD').passed).toBe(false);
  });

  test('PUC has no owner-name rule', () => {
    const { ruleResults } = puc({ validFrom: d('2026-08-01') });
    expect(rule(ruleResults, 'OWNER_NAME_MATCH')).toBeUndefined();
  });
});

describe('confidence score + AI status', () => {
  test('all rules pass + all fields + good OCR -> high score, AI_PASSED', () => {
    const evaluation = evaluateDocument({
      ...base,
      docType: 'RC',
      fields: { docType: 'RC', vehicleNumber: 'MH12AB1234', ownerName: 'Rahul Sharma', registrationDate: d('2021-04-10') },
    });
    const score = confidenceScore({ ...evaluation, ocrConfidence: 90 });
    expect(score).toBe(98); // 50 + 30 + 18
    expect(decideAiStatus(evaluation.ruleResults, score)).toBe('AI_PASSED');
  });

  test('a failed ERROR rule -> AI_FLAGGED even with a high score', () => {
    const evaluation = evaluateDocument({
      ...base,
      docType: 'RC',
      fields: { docType: 'RC', vehicleNumber: 'MH12AB1234', ownerName: 'Rahul Sharma', registrationDate: d('2005-01-01') },
    });
    expect(decideAiStatus(evaluation.ruleResults, 95)).toBe('AI_FLAGGED');
  });
});
