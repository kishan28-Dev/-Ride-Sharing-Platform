/**
 * aiClient - the ONLY file that talks to the LLM provider.
 *
 * Today: Google Gemini through the official "@google/genai" SDK.
 * To switch provider (OpenAI, a local model, ...) only this file changes;
 * the rest of the code calls extractJson() and does not care who answers.
 *
 * Without GEMINI_API_KEY the app still runs: isAiConfigured() returns false
 * and callers fall back to NEEDS_MANUAL_REVIEW.
 */
const { getEnv } = require('../config/env');

let client = null;
let warned = false;

function isAiConfigured() {
  return Boolean(getEnv('GEMINI_API_KEY'));
}

/** Print the "AI disabled" warning once at start-up. */
function warnIfAiDisabled(logger) {
  if (!isAiConfigured() && !warned) {
    warned = true;
    logger.warn('GEMINI_API_KEY is not set: AI checks are disabled and every document goes to NEEDS_MANUAL_REVIEW.');
  }
}

function getClient() {
  if (!client) {
    // Loaded lazily, so tests and key-less setups never load the SDK
    const { GoogleGenAI } = require('@google/genai');
    client = new GoogleGenAI({ apiKey: getEnv('GEMINI_API_KEY') });
  }
  return client;
}

/**
 * Send a prompt and get back a parsed JSON object.
 * Throws if the AI is not configured, the call fails, or the reply is not JSON.
 */
async function extractJson(prompt) {
  if (!isAiConfigured()) throw new Error('AI is not configured (GEMINI_API_KEY missing)');

  const response = await getClient().models.generateContent({
    model: getEnv('GEMINI_MODEL', 'gemini-2.5-flash'),
    contents: prompt,
    config: {
      temperature: 0, // same input -> same answer, no creativity
      responseMimeType: 'application/json', // ask Gemini for pure JSON
    },
  });

  const text = (response.text || '').trim();
  // Some models still wrap JSON in ```json ... ``` - strip it to be safe
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  return JSON.parse(cleaned);
}

module.exports = { isAiConfigured, warnIfAiDisabled, extractJson };
