/**
 * Small AI helper: when a ticket is created, the LLM suggests a priority and
 * a one-line summary for the admin. The admin can change both.
 *
 * If the AI is not configured or fails, the default priority for the type
 * stays and the summary is the start of the description.
 */
const { z } = require('zod');
const { aiClient } = require('@rs/shared');
const { Incident } = require('../models');
const config = require('../config');
const logger = require('../utils/logger');

const answerSchema = z.object({
  priority: z.enum(config.priorities),
  summary: z.string().trim().min(3).max(160),
});

function buildPrompt(incident) {
  return `You help the safety team of a carpooling app triage incident reports.
Return ONLY a JSON object: { "priority": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL", "summary": one neutral sentence, max 120 characters }
Guide: CRITICAL = someone is or was in danger / injured; HIGH = harassment, threats, serious misconduct;
MEDIUM = payment or vehicle problems; LOW = lost items, minor complaints.

Incident type: ${incident.type}
Reported by: the ${incident.reporterRole.toLowerCase()}
Description: """${incident.description}"""`;
}

async function askAi(incident) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      return answerSchema.parse(await aiClient.extractJson(buildPrompt(incident)));
    } catch (err) {
      logger.warn(`AI triage attempt ${attempt} failed: ${err.message}`);
    }
  }
  return null;
}

/** First ~100 characters of the description, used when there is no AI summary. */
function fallbackSummary(description) {
  const clean = description.replace(/\s+/g, ' ').trim();
  return clean.length > 100 ? `${clean.slice(0, 97)}...` : clean;
}

/**
 * Runs in the background (setImmediate), so it must never throw:
 * an uncaught error there could crash the whole service.
 */
async function runTriage(incidentId) {
  try {
    await triage(incidentId);
  } catch (err) {
    logger.error(`AI triage failed for incident ${incidentId}: ${err.message}`);
  }
}

async function triage(incidentId) {
  const incident = await Incident.findById(incidentId);
  if (!incident) return;

  const suggestion = aiClient.isAiConfigured() ? await askAi(incident) : null;
  if (!suggestion) {
    incident.aiSuggestion = {
      status: 'UNAVAILABLE',
      note: aiClient.isAiConfigured() ? 'AI answer was not valid (after 1 retry)' : 'AI is not configured (GEMINI_API_KEY missing)',
      at: new Date(),
    };
    await incident.save();
    return;
  }

  incident.aiSuggestion = { status: 'DONE', priority: suggestion.priority, summary: suggestion.summary, at: new Date() };
  // Apply the suggestion unless the admin already changed it by hand
  if (!incident.priorityManuallySet) {
    incident.priority = suggestion.priority;
    incident.priorityRank = config.priorityRank[suggestion.priority];
  }
  if (!incident.summaryEdited) incident.summary = suggestion.summary;
  incident.timeline.push({ action: 'AI_TRIAGE', by: 'ai', byRole: 'SYSTEM', comment: `AI suggested ${suggestion.priority}: ${suggestion.summary}` });
  await incident.save();
}

/**
 * At start-up: finish the AI triage of tickets that were created just before a
 * restart (their suggestion would otherwise stay PENDING for ever).
 */
async function resumePendingTriage() {
  const pending = await Incident.find({ 'aiSuggestion.status': 'PENDING' }).select('_id').limit(100);
  if (pending.length) logger.info(`Resuming AI triage for ${pending.length} ticket(s)`);
  for (const { _id } of pending) await runTriage(_id);
}

module.exports = { runTriage, resumePendingTriage, fallbackSummary, answerSchema };
