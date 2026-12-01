/**
 * SMS sending. Only "mock" exists for now: it prints the message in the
 * terminal. A real provider (MSG91, Twilio, Fast2SMS...) can be added here
 * later without touching otpService.
 */
const { env, maskPhone } = require('@rs/shared');
const logger = require('../../utils/logger');

const mockProvider = {
  async send(phone, message) {
    if (env.isTest) return; // tests read the OTP from otpService.lastMockOtp
    logger.warn(`[MOCK SMS] to ${maskPhone(phone)}: ${message}`);
  },
};

function getSmsProvider(mode) {
  if (mode === 'mock') return mockProvider;
  // Add real providers here, e.g. if (mode === 'msg91') return msg91Provider;
  return null;
}

module.exports = { getSmsProvider };
