/**
 * Emails sent by vehicle-service. Each returns { subject, text, html }.
 */
const { dates } = require('@rs/shared');

const fmt = (date) => dates.inIndia(date).format('DD MMM YYYY'); // Indian date, whatever the server time zone
const wrap = (title, body) => `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto"><h2 style="color:#0f766e">RideShare</h2><h3>${title}</h3>${body}</div>`;

function documentExpiringSoon(name, vehicleNumber, docType, expiresAt) {
  const text = `Hi ${name},\n\nThe ${docType} of your vehicle ${vehicleNumber} expires on ${fmt(expiresAt)}.\nPlease upload the renewed document before then, otherwise the vehicle will become inactive and its rides will be hidden.`;
  return { subject: `${docType} for ${vehicleNumber} expires on ${fmt(expiresAt)}`, text, html: wrap('Document expiring soon', `<p>${text.replace(/\n/g, '<br>')}</p>`) };
}

function documentExpired(name, vehicleNumber, docType, expiresAt) {
  const text = `Hi ${name},\n\nThe ${docType} of your vehicle ${vehicleNumber} expired on ${fmt(expiresAt)}.\nThe vehicle is now INACTIVE and its future rides are hidden. Upload the renewed document to activate it again.`;
  return { subject: `${docType} for ${vehicleNumber} has expired`, text, html: wrap('Document expired', `<p>${text.replace(/\n/g, '<br>')}</p>`) };
}

function documentReviewed(name, vehicleNumber, docType, decision, reason) {
  const text =
    decision === 'APPROVE'
      ? `Hi ${name},\n\nYour ${docType} for ${vehicleNumber} has been approved.`
      : `Hi ${name},\n\nYour ${docType} for ${vehicleNumber} was rejected.\nReason: ${reason}\nPlease upload a clear, valid document again.`;
  return {
    subject: `${docType} for ${vehicleNumber} ${decision === 'APPROVE' ? 'approved' : 'rejected'}`,
    text,
    html: wrap(`Document ${decision === 'APPROVE' ? 'approved' : 'rejected'}`, `<p>${text.replace(/\n/g, '<br>')}</p>`),
  };
}

module.exports = { documentExpiringSoon, documentExpired, documentReviewed };
