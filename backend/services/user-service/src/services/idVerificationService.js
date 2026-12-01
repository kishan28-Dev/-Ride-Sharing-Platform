/**
 * Government ID verification.
 *
 *  1. User uploads an ID image + types the ID number.
 *     We keep ONLY the last 4 characters of the number.
 *  2. AI check runs in the background (the upload request returns at once):
 *       OCR (tesseract) -> mask long numbers -> Gemini extracts JSON
 *       -> Zod validates it -> rule checks -> confidence score -> status
 *  3. Admin approves or rejects (final decision). The image is then deleted.
 *
 * If AI is not configured or anything fails, the result is
 * NEEDS_MANUAL_REVIEW - the admin can always decide manually.
 */
const { z } = require('zod');
const { ApiError, storage, aiClient, ocr, nameSimilarity, maskLongNumbers, emailService, MIME_BY_TYPE } = require('@rs/shared');
const { User, USER_STATUS, AI_STATUS } = require('../models/User');
const emailTemplates = require('./emailTemplates');
const config = require('../config');
const logger = require('../utils/logger');

const RULES = config.idVerification;

// ---------- 1. Upload ----------

async function submitIdDocument(userId, { docType, idNumber }, file) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.notFound('User not found');

  const allowed = [USER_STATUS.PHONE_VERIFIED, USER_STATUS.REJECTED];
  if (!allowed.includes(user.status)) {
    if (user.status === USER_STATUS.ID_SUBMITTED) throw ApiError.conflict('Your ID is already under review');
    if (user.status === USER_STATUS.VERIFIED) throw ApiError.conflict('Your account is already verified');
    throw ApiError.conflict('Please verify your email and phone number first');
  }

  // Replace any earlier (rejected) upload
  if (user.idVerification?.fileKey) await storage.deleteFile(user.idVerification.fileKey);

  const fileKey = await storage.saveFile(file.buffer, { folder: 'id-documents', extension: file.detectedType });

  user.idVerification = {
    docType,
    idLast4: idNumber.slice(-4), // the full number is never stored
    fileKey,
    fileMimeType: MIME_BY_TYPE[file.detectedType],
    submittedAt: new Date(),
    ai: { status: AI_STATUS.PROCESSING },
    reviewPriority: 0,
  };
  user.status = USER_STATUS.ID_SUBMITTED;
  await user.save();

  // Start the AI check without making the user wait for it
  setImmediate(() => runAiCheck(user._id));
  return user;
}

// ---------- 2. AI check ----------

// What we expect back from the LLM. Anything else = invalid answer.
const aiAnswerSchema = z.object({
  docType: z.enum(['AADHAAR', 'DRIVING_LICENCE', 'PAN', 'UNKNOWN']),
  fullName: z.string().nullable(),
  idNumberLast4: z
    .string()
    .nullable()
    .transform((v) => (v ? v.replace(/\s/g, '').toUpperCase().slice(-4) : null)),
});

function buildPrompt(maskedText) {
  return `You read text extracted by OCR from an Indian government ID card.
Return ONLY a JSON object, no explanation, with exactly these keys:
{
  "docType": "AADHAAR" | "DRIVING_LICENCE" | "PAN" | "UNKNOWN",
  "fullName": the card holder's full name as printed (not father's/husband's name), or null,
  "idNumberLast4": the last 4 characters of the ID number, or null
}
Some digits are replaced by X for privacy; that is expected.
If a value is not clearly present, use null. Do not guess.

OCR TEXT:
"""
${maskedText}
"""`;
}

/** Ask the LLM; if the answer is not valid JSON in our format, try once more. */
async function extractFieldsWithAi(maskedText) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const raw = await aiClient.extractJson(buildPrompt(maskedText));
      return aiAnswerSchema.parse(raw);
    } catch (err) {
      logger.warn(`ID AI extraction attempt ${attempt} failed: ${err.message}`);
    }
  }
  return null;
}

/**
 * Rule checks + confidence score (0-100):
 *   name similarity   40 points (scaled by the score)
 *   doc type matches  20 points
 *   last 4 match      20 points
 *   OCR confidence    20 points (scaled)
 */
function evaluate(user, extracted, ocrConfidence) {
  const idv = user.idVerification;
  const nameScore = extracted.fullName ? nameSimilarity(extracted.fullName, user.name) : 0;

  const checks = [
    {
      rule: 'NAME_MATCH',
      passed: nameScore >= RULES.nameMatchThreshold,
      reason: extracted.fullName
        ? `"${extracted.fullName}" vs profile "${user.name}": similarity ${nameScore} (need ${RULES.nameMatchThreshold})`
        : 'No name found on the document',
    },
    {
      rule: 'DOC_TYPE_MATCH',
      passed: extracted.docType === idv.docType,
      reason: `Document looks like ${extracted.docType}, user selected ${idv.docType}`,
    },
    {
      rule: 'ID_LAST4_MATCH',
      passed: extracted.idNumberLast4 === idv.idLast4,
      reason: extracted.idNumberLast4
        ? `Last 4 on document: ${extracted.idNumberLast4}, entered: ${idv.idLast4}`
        : 'ID number not readable on the document',
    },
  ];

  const confidenceScore = Math.round(
    nameScore * 40 + (checks[1].passed ? 20 : 0) + (checks[2].passed ? 20 : 0) + (ocrConfidence / 100) * 20
  );
  const allPassed = checks.every((c) => c.passed);
  const status = allPassed && confidenceScore >= RULES.minConfidenceToPass ? AI_STATUS.AI_PASSED : AI_STATUS.AI_FLAGGED;

  return { checks, nameScore, confidenceScore, status };
}

async function saveAiResult(userId, ai) {
  // Flagged / manual-review documents get a higher priority in the admin queue
  const reviewPriority = ai.status === AI_STATUS.AI_PASSED ? 1 : 2;
  await User.updateOne(
    { _id: userId, status: USER_STATUS.ID_SUBMITTED },
    { 'idVerification.ai': { ...ai, processedAt: new Date() }, 'idVerification.reviewPriority': reviewPriority }
  );
}

function manualReview(note, extra = {}) {
  return { status: AI_STATUS.NEEDS_MANUAL_REVIEW, checks: [], note, ...extra };
}

async function runAiCheck(userId) {
  try {
    const user = await User.findById(userId);
    if (!user?.idVerification?.fileKey || user.status !== USER_STATUS.ID_SUBMITTED) return;

    if (!aiClient.isAiConfigured()) {
      return await saveAiResult(userId, manualReview('AI is not configured (GEMINI_API_KEY missing)'));
    }

    const imageBuffer = await storage.readFile(user.idVerification.fileKey);
    const { text, confidence } = await ocr.recognizeImage(imageBuffer);

    if (text.trim().length < RULES.minOcrTextLength) {
      return await saveAiResult(userId, manualReview('Could not read enough text from the image', { ocrConfidence: confidence }));
    }

    // Privacy: the full ID number never leaves our server and is never saved
    const extracted = await extractFieldsWithAi(maskLongNumbers(text));
    if (!extracted) {
      return await saveAiResult(userId, manualReview('AI answer was not valid JSON (after 1 retry)', { ocrConfidence: confidence }));
    }

    const result = evaluate(user, extracted, confidence);
    await saveAiResult(userId, {
      status: result.status,
      extracted,
      checks: result.checks,
      nameMatchScore: result.nameScore,
      ocrConfidence: confidence,
      confidenceScore: result.confidenceScore,
    });
    logger.info(`ID AI check for user ${userId}: ${result.status} (confidence ${result.confidenceScore})`);
  } catch (err) {
    logger.error(`ID AI check crashed for user ${userId}: ${err.message}`);
    await saveAiResult(userId, manualReview(`AI check failed: ${err.message}`)).catch(() => {});
  }
}

/** On start-up: re-run checks that were still PROCESSING when the server stopped. */
async function resumePendingAiChecks() {
  const pending = await User.find({ status: USER_STATUS.ID_SUBMITTED, 'idVerification.ai.status': AI_STATUS.PROCESSING }, '_id');
  if (pending.length > 0) logger.info(`Resuming ${pending.length} unfinished ID AI check(s)`);
  for (const user of pending) await runAiCheck(user._id);
}

// ---------- 3. Admin decision ----------

async function decide(userId, { decision, reason }, adminId) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.notFound('User not found');
  if (user.status !== USER_STATUS.ID_SUBMITTED) throw ApiError.conflict('This user has no ID waiting for review');
  if (user.idVerification.ai?.status === AI_STATUS.PROCESSING) {
    throw ApiError.conflict('The AI check is still running, try again in a few seconds');
  }

  user.idVerification.reviewedAt = new Date();
  user.idVerification.reviewedBy = adminId;

  if (decision === 'APPROVE') {
    user.status = USER_STATUS.VERIFIED;
    user.idVerification.rejectionReason = undefined;
  } else {
    user.status = USER_STATUS.REJECTED;
    user.idVerification.rejectionReason = reason;
  }

  // Privacy: the image is no longer needed once a human has decided
  if (RULES.deleteImageAfterReview && user.idVerification.fileKey) {
    await storage.deleteFile(user.idVerification.fileKey);
    user.idVerification.fileKey = undefined;
  }
  await user.save();

  const mail = decision === 'APPROVE' ? emailTemplates.idApproved(user.name) : emailTemplates.idRejected(user.name, reason);
  await emailService.sendEmail({ to: user.email, ...mail }, logger);
  return user;
}

/** Admin: get the uploaded ID image (for the review screen). */
async function getIdFile(userId) {
  const user = await User.findById(userId);
  const key = user?.idVerification?.fileKey;
  if (!key || !(await storage.fileExists(key))) throw ApiError.notFound('No ID image for this user');
  return { stream: storage.createReadStream(key), mimeType: user.idVerification.fileMimeType };
}

module.exports = { submitIdDocument, runAiCheck, resumePendingAiChecks, decide, getIdFile, evaluate };
