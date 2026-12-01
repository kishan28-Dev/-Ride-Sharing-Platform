/**
 * AI document verification pipeline (runs in the background after upload):
 *
 *   1. OCR the file with tesseract.js (PDF: first page -> image first)
 *   2. Send the OCR text to the LLM with a strict "JSON only" prompt
 *   3. Validate the JSON with Zod. Invalid -> retry once -> NEEDS_MANUAL_REVIEW
 *   4. Cross-check + rules (documentRules.js): vehicle number, owner name,
 *      vehicle age / validity / policy period
 *   5. Confidence score 0-100 and status AI_PASSED / AI_FLAGGED / NEEDS_MANUAL_REVIEW
 *
 * The admin ALWAYS makes the final decision; the AI only helps.
 */
const { z } = require('zod');
const { storage, aiClient, ocr, dates } = require('@rs/shared');
const { VehicleDocument, AI_STATUS, REVIEW_STATUS } = require('../models/VehicleDocument');
const { Vehicle } = require('../models/Vehicle');
const documentRules = require('./documentRules');
const clients = require('../clients');
const config = require('../config');
const logger = require('../utils/logger');

const nullableString = z
  .string()
  .nullable()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : null));
// The LLM returns dates as text; turn them into Date objects (invalid -> null)
const nullableDate = nullableString.transform((v) => dates.parseDocumentDate(v));

const aiAnswerSchema = z.object({
  docType: z.enum(['RC', 'INSURANCE', 'PUC', 'UNKNOWN']),
  vehicleNumber: nullableString,
  ownerName: nullableString,
  registrationDate: nullableDate,
  validFrom: nullableDate,
  validTill: nullableDate,
  policyNumber: nullableString,
});

function buildPrompt(docType, ocrText) {
  return `You read OCR text from an Indian vehicle document.
Document types: RC = registration certificate, INSURANCE = motor insurance policy/certificate,
PUC = pollution under control certificate. The driver says this is a ${docType}.

Return ONLY a JSON object with exactly these keys:
{
  "docType": "RC" | "INSURANCE" | "PUC" | "UNKNOWN",
  "vehicleNumber": registration number like "MH12AB1234", or null,
  "ownerName": registered owner (RC) or insured name (INSURANCE), or null,
  "registrationDate": "YYYY-MM-DD" or null,
  "validFrom": "YYYY-MM-DD" (policy start / PUC test date) or null,
  "validTill": "YYYY-MM-DD" (policy end / PUC valid upto) or null,
  "policyNumber": insurance policy number or PUC certificate number, or null
}
Use null when a value is not clearly present. Do not guess. Dates must be YYYY-MM-DD.

OCR TEXT:
"""
${ocrText}
"""`;
}

async function extractFieldsWithAi(docType, ocrText) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const raw = await aiClient.extractJson(buildPrompt(docType, ocrText));
      return aiAnswerSchema.parse(raw);
    } catch (err) {
      logger.warn(`Vehicle doc AI extraction attempt ${attempt} failed: ${err.message}`);
    }
  }
  return null; // both attempts failed
}

async function saveResult(documentId, ai) {
  // Flagged / manual-review documents are shown first in the admin queue
  const reviewPriority = ai.status === AI_STATUS.AI_PASSED ? 1 : 2;
  await VehicleDocument.updateOne(
    { _id: documentId, 'ai.status': AI_STATUS.PROCESSING },
    { ai: { ...ai, processedAt: new Date() }, reviewPriority }
  );
}

const manualReview = (note, extra = {}) => ({ status: AI_STATUS.NEEDS_MANUAL_REVIEW, ruleResults: [], note, ...extra });

async function runDocumentCheck(documentId) {
  try {
    const doc = await VehicleDocument.findById(documentId);
    if (!doc || doc.ai?.status !== AI_STATUS.PROCESSING || doc.reviewStatus !== REVIEW_STATUS.PENDING_REVIEW) return;

    if (!aiClient.isAiConfigured()) {
      return await saveResult(doc._id, manualReview('AI is not configured (GEMINI_API_KEY missing)'));
    }

    const buffer = await storage.readFile(doc.file.key);
    const { text, confidence } = await ocr.recognizeDocument(buffer, doc.file.fileType);
    if (text.trim().length < config.rules.minOcrTextLength) {
      return await saveResult(doc._id, manualReview('Could not read enough text from the file', { ocrConfidence: confidence }));
    }

    const extracted = await extractFieldsWithAi(doc.docType, text);
    if (!extracted) {
      return await saveResult(doc._id, manualReview('AI answer was not valid JSON (after 1 retry)', { ocrConfidence: confidence }));
    }

    const [vehicle, driver] = await Promise.all([Vehicle.findById(doc.vehicleId), clients.getUser(doc.driverId)]);
    const evaluation = documentRules.evaluateDocument({
      docType: doc.docType,
      fields: extracted,
      vehicleNumber: vehicle.vehicleNumber,
      driverName: driver?.name,
    });
    const score = documentRules.confidenceScore({ ...evaluation, ocrConfidence: confidence });
    const status = documentRules.decideAiStatus(evaluation.ruleResults, score);

    await saveResult(doc._id, {
      status,
      extracted,
      ruleResults: evaluation.ruleResults,
      ocrConfidence: confidence,
      confidenceScore: score,
    });
    logger.info(`AI check ${doc.docType} ${doc._id}: ${status} (confidence ${score})`);
  } catch (err) {
    logger.error(`AI check crashed for document ${documentId}: ${err.message}`);
    await saveResult(documentId, manualReview(`AI check failed: ${err.message}`)).catch(() => {});
  }
}

/** On start-up: finish checks that were interrupted by a restart. */
async function resumePendingChecks() {
  const pending = await VehicleDocument.find({ 'ai.status': AI_STATUS.PROCESSING }, '_id');
  if (pending.length > 0) logger.info(`Resuming ${pending.length} unfinished document AI check(s)`);
  for (const doc of pending) await runDocumentCheck(doc._id);
}

module.exports = { runDocumentCheck, resumePendingChecks, aiAnswerSchema };
