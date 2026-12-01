/**
 * Email sending with Nodemailer. Every service uses this for its emails.
 *
 * EMAIL_MODE (in .env):
 *   console  - (default in development) prints the email in the terminal. No account needed.
 *   ethereal - sends to a free fake inbox at ethereal.email and prints a preview link.
 *   smtp     - real sending (e.g. Gmail) using SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS.
 * In tests, emails are only stored in `outbox` so tests can read them.
 */
const nodemailer = require('nodemailer');
const { getEnv, getEnvNumber, isTest, isProduction } = require('../config/env');

const outbox = []; // test mode only
let transporterPromise = null;

function getMode() {
  if (isTest) return 'test';
  return getEnv('EMAIL_MODE', 'console');
}

async function createTransporter(mode) {
  if (mode === 'smtp') {
    return nodemailer.createTransport({
      host: getEnv('SMTP_HOST'),
      port: getEnvNumber('SMTP_PORT', 587),
      secure: getEnv('SMTP_SECURE', 'false') === 'true', // true for port 465
      auth: { user: getEnv('SMTP_USER'), pass: getEnv('SMTP_PASS') },
    });
  }
  // ethereal: create a throw-away test account
  const account = await nodemailer.createTestAccount();
  return nodemailer.createTransport({
    host: account.smtp.host,
    port: account.smtp.port,
    secure: account.smtp.secure,
    auth: { user: account.user, pass: account.pass },
  });
}

/** Warn at start-up about how emails will be delivered. */
function checkEmailConfig(logger) {
  const mode = getMode();
  if (mode === 'smtp' && (!getEnv('SMTP_HOST') || !getEnv('SMTP_USER') || !getEnv('SMTP_PASS'))) {
    logger.warn('EMAIL_MODE=smtp but SMTP_HOST / SMTP_USER / SMTP_PASS are missing: emails will fail.');
  }
  if (mode === 'console') {
    if (isProduction) logger.warn('EMAIL_MODE=console in production: emails are NOT being sent.');
    else logger.info('EMAIL_MODE=console: emails are printed in this terminal instead of being sent.');
  }
}

/**
 * Send an email. Returns true on success. Never throws, because a failed
 * email should not break the request (e.g. registration still succeeds).
 */
async function sendEmail({ to, subject, text, html }, logger) {
  const mode = getMode();
  const from = getEnv('EMAIL_FROM', 'RideShare <no-reply@rideshare.local>');

  try {
    if (mode === 'test') {
      outbox.push({ to, subject, text, html });
      return true;
    }
    if (mode === 'console') {
      logger.info(`\n----- EMAIL (console mode) -----\nTo: ${to}\nSubject: ${subject}\n\n${text}\n--------------------------------`);
      return true;
    }

    transporterPromise = transporterPromise || createTransporter(mode);
    const transporter = await transporterPromise;
    const info = await transporter.sendMail({ from, to, subject, text, html });
    if (mode === 'ethereal') logger.info(`Email preview: ${nodemailer.getTestMessageUrl(info)}`);
    return true;
  } catch (err) {
    logger.error(`Failed to send email "${subject}": ${err.message}`);
    return false;
  }
}

module.exports = { sendEmail, checkEmailConfig, outbox };
