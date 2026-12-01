/**
 * Document rules - PURE functions (no database, no AI), so they are easy
 * to test and to explain. All numbers come from config.rules.
 *
 *   evaluateDocument({ docType, fields, vehicleNumber, driverName, now })
 *     -> { ruleResults, expiresAt, completeness }
 *
 * Every rule returns { rule, passed, severity, reason }.
 *   severity ERROR   -> a failed rule flags the document
 *   severity WARNING -> only informs the admin (e.g. "expires in 12 days")
 *
 * Rules:
 *   all      DOC_TYPE_MATCH, VEHICLE_NUMBER_MATCH
 *   RC       OWNER_NAME_MATCH, VEHICLE_AGE (<= 15 years from registration)
 *   INSURANCE OWNER_NAME_MATCH, VALID_TODAY, POLICY_PERIOD (>= 1 year), EXPIRING_SOON (warning, < 30 days)
 *   PUC      VALID_TODAY, PUC_PERIOD (<= 6 months), EXPIRING_SOON (warning)
 */
const { nameSimilarity, dates } = require('@rs/shared');
const config = require('../config');

const RULES = config.rules;

// Fields the AI should find on each document type (used for the confidence score)
const REQUIRED_FIELDS = {
  RC: ['vehicleNumber', 'ownerName', 'registrationDate'],
  INSURANCE: ['vehicleNumber', 'ownerName', 'validFrom', 'validTill', 'policyNumber'],
  PUC: ['vehicleNumber', 'validTill'],
};

/** "mh 12 ab-1234" -> "MH12AB1234" */
function normalizeVehicleNumber(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// All day logic in Indian time (the server may run in UTC, e.g. in Docker)
const ist = (date) => dates.inIndia(date);
const fmt = (date) => (date ? ist(date).format('DD MMM YYYY') : 'unknown');
/** A document "valid till 15 Mar" is valid for the whole of 15 Mar (Indian time). */
const endOfDay = (date) => (date ? ist(date).endOf('day').toDate() : null);
const result = (rule, passed, reason, severity = 'ERROR') => ({ rule, passed, severity, reason });

// ---------- individual rules ----------

function docTypeRule(expected, found) {
  if (!found) return null; // admin-entered fields have no AI docType: rule not needed
  return result('DOC_TYPE_MATCH', found === expected, `Document looks like ${found}, uploaded as ${expected}`);
}

function vehicleNumberRule(onDocument, entered) {
  if (!onDocument) return result('VEHICLE_NUMBER_MATCH', false, 'Vehicle number not found on the document');
  const a = normalizeVehicleNumber(onDocument);
  const b = normalizeVehicleNumber(entered);
  return result('VEHICLE_NUMBER_MATCH', a === b, `Document: ${a}, vehicle: ${b}`);
}

function ownerNameRule(onDocument, driverName) {
  if (!onDocument) return result('OWNER_NAME_MATCH', false, 'Owner name not found on the document');
  if (!driverName) return result('OWNER_NAME_MATCH', false, 'Could not load the driver profile name to compare');
  const score = nameSimilarity(onDocument, driverName);
  return result(
    'OWNER_NAME_MATCH',
    score >= RULES.ownerNameMatchThreshold,
    `"${onDocument}" vs driver "${driverName}": similarity ${score} (need ${RULES.ownerNameMatchThreshold})`
  );
}

function validTodayRule(validFrom, validTill, now) {
  if (!validTill) return result('VALID_TODAY', false, 'Expiry date not found on the document');
  if (validFrom && ist(now).isBefore(ist(validFrom).startOf('day'))) {
    return result('VALID_TODAY', false, `Not valid yet: starts on ${fmt(validFrom)}`);
  }
  const valid = !ist(now).isAfter(endOfDay(validTill));
  return result('VALID_TODAY', valid, valid ? `Valid till ${fmt(validTill)}` : `Expired on ${fmt(validTill)}`);
}

function expiringSoonRule(validTill, now) {
  if (!validTill || ist(now).isAfter(endOfDay(validTill))) return null; // expired is already a VALID_TODAY failure
  const daysLeft = ist(validTill).startOf('day').diff(ist(now).startOf('day'), 'day');
  const soon = daysLeft < RULES.expiryWarningDays;
  return result(
    'EXPIRING_SOON',
    !soon,
    soon ? `Only ${daysLeft} day(s) left (warning below ${RULES.expiryWarningDays} days)` : `${daysLeft} days left`,
    'WARNING'
  );
}

// ---------- per document type ----------

function rcRules(fields, now) {
  if (!fields.registrationDate) {
    return { results: [result('VEHICLE_AGE', false, 'Registration date not found on the document')], expiresAt: null };
  }
  const ageYears = ist(now).diff(ist(fields.registrationDate), 'year', true);
  const maxAge = RULES.rcMaxVehicleAgeYears;
  const expiresAt = endOfDay(ist(fields.registrationDate).add(maxAge, 'year'));
  return {
    results: [
      result(
        'VEHICLE_AGE',
        ageYears <= maxAge,
        `Registered ${fmt(fields.registrationDate)}: ${ageYears.toFixed(1)} years old (max ${maxAge})`
      ),
    ],
    expiresAt, // the RC stops counting when the vehicle reaches the age limit
  };
}

function insuranceRules(fields, now) {
  const { validFrom, validTill } = fields;
  const results = [validTodayRule(validFrom, validTill, now)];

  if (validFrom && validTill) {
    // "At least 1 year": a policy from 1 Jan to 31 Dec counts as one year, so allow 1 day less
    const minimumEnd = ist(validFrom).startOf('day').add(RULES.insuranceMinPolicyYears, 'year').subtract(1, 'day');
    const ok = !ist(validTill).startOf('day').isBefore(minimumEnd);
    results.push(
      result('POLICY_PERIOD', ok, `Policy ${fmt(validFrom)} to ${fmt(validTill)} (need at least ${RULES.insuranceMinPolicyYears} year)`)
    );
  } else {
    results.push(result('POLICY_PERIOD', false, 'Policy start or end date not found'));
  }

  results.push(expiringSoonRule(validTill, now));
  return { results, expiresAt: endOfDay(validTill) };
}

function pucRules(fields, now) {
  const { validFrom } = fields;
  const months = RULES.pucValidityMonths;
  // If only the issue date is printed, the certificate is valid for the standard period
  const validTill = fields.validTill || (validFrom ? ist(validFrom).startOf('day').add(months, 'month').subtract(1, 'day').toDate() : null);

  const results = [validTodayRule(validFrom, validTill, now)];
  if (validFrom && fields.validTill) {
    const maxEnd = ist(validFrom).startOf('day').add(months, 'month');
    const ok = !ist(fields.validTill).startOf('day').isAfter(maxEnd);
    results.push(result('PUC_PERIOD', ok, `Certificate ${fmt(validFrom)} to ${fmt(fields.validTill)} (PUC period is ${months} months)`));
  }
  results.push(expiringSoonRule(validTill, now));
  return { results, expiresAt: endOfDay(validTill) };
}

// ---------- main ----------

function evaluateDocument({ docType, fields, vehicleNumber, driverName, now = new Date() }) {
  const results = [docTypeRule(docType, fields.docType), vehicleNumberRule(fields.vehicleNumber, vehicleNumber)];
  if (docType === 'RC' || docType === 'INSURANCE') results.push(ownerNameRule(fields.ownerName, driverName));

  const typeCheck = { RC: rcRules, INSURANCE: insuranceRules, PUC: pucRules }[docType](fields, now);
  results.push(...typeCheck.results);

  const required = REQUIRED_FIELDS[docType];
  const found = required.filter((f) => fields[f]).length;

  return {
    ruleResults: results.filter(Boolean),
    expiresAt: typeCheck.expiresAt,
    completeness: found / required.length, // 0-1, how many expected fields were found
  };
}

/**
 * Confidence score (0-100):
 *   50 points * share of ERROR rules that passed
 *   30 points * share of expected fields found
 *   20 points * OCR confidence
 */
function confidenceScore({ ruleResults, completeness, ocrConfidence }) {
  const errorRules = ruleResults.filter((r) => r.severity === 'ERROR');
  const passRate = errorRules.length ? errorRules.filter((r) => r.passed).length / errorRules.length : 0;
  return Math.round(passRate * 50 + completeness * 30 + (ocrConfidence / 100) * 20);
}

/** AI_PASSED only if every ERROR rule passed AND the confidence is high enough. */
function decideAiStatus(ruleResults, score) {
  const allPassed = ruleResults.filter((r) => r.severity === 'ERROR').every((r) => r.passed);
  return allPassed && score >= RULES.minConfidenceToPass ? 'AI_PASSED' : 'AI_FLAGGED';
}

module.exports = { evaluateDocument, confidenceScore, decideAiStatus, normalizeVehicleNumber, REQUIRED_FIELDS };
