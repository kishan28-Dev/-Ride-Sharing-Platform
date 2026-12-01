/**
 * Email content for user-service. Each function returns { subject, text, html }.
 * The links point to frontend pages (CLIENT_URL), which call the API.
 */
const config = require('../config');

function layout(title, bodyHtml) {
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto">
  <h2 style="color:#0f766e">RideShare</h2><h3>${title}</h3>${bodyHtml}
  <p style="color:#6b7280;font-size:12px">If you did not request this, you can ignore this email.</p></div>`;
}

function verifyEmail(name, token) {
  const link = `${config.clientUrl}/verify-email?token=${token}`;
  return {
    subject: 'Verify your email address',
    text: `Hi ${name},\n\nVerify your email by opening this link (valid for ${config.emailVerification.tokenTtlHours} hours):\n${link}\n\nToken (for Postman testing): ${token}`,
    html: layout('Verify your email', `<p>Hi ${name},</p><p><a href="${link}">Click here to verify your email</a>. The link is valid for ${config.emailVerification.tokenTtlHours} hours.</p>`),
  };
}

function resetPassword(name, token) {
  const link = `${config.clientUrl}/reset-password?token=${token}`;
  return {
    subject: 'Reset your password',
    text: `Hi ${name},\n\nReset your password with this link (valid for ${config.passwordReset.tokenTtlMinutes} minutes):\n${link}\n\nToken (for Postman testing): ${token}`,
    html: layout('Reset your password', `<p>Hi ${name},</p><p><a href="${link}">Click here to choose a new password</a>. The link is valid for ${config.passwordReset.tokenTtlMinutes} minutes.</p>`),
  };
}

function idApproved(name) {
  return {
    subject: 'Your account is verified',
    text: `Hi ${name},\n\nYour ID has been approved. You can now book and offer rides.`,
    html: layout('You are verified!', `<p>Hi ${name},</p><p>Your ID has been approved. You can now book and offer rides.</p>`),
  };
}

function idRejected(name, reason) {
  return {
    subject: 'Your ID verification was rejected',
    text: `Hi ${name},\n\nYour ID could not be verified.\nReason: ${reason}\n\nPlease upload a clear photo of a valid ID again.`,
    html: layout('ID verification rejected', `<p>Hi ${name},</p><p>Your ID could not be verified.</p><p><b>Reason:</b> ${reason}</p><p>Please upload a clear photo of a valid ID again.</p>`),
  };
}

function accountSuspended(name, reason) {
  return {
    subject: 'Your account has been suspended',
    text: `Hi ${name},\n\nYour account has been suspended.\nReason: ${reason}\n\nContact support if you think this is a mistake.`,
    html: layout('Account suspended', `<p>Hi ${name},</p><p>Your account has been suspended.</p><p><b>Reason:</b> ${reason}</p>`),
  };
}

module.exports = { verifyEmail, resetPassword, idApproved, idRejected, accountSuspended };
