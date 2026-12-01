/**
 * Simple invoice PDF with pdfkit, streamed straight to the response.
 * (pdfkit's built-in fonts have no rupee sign, so amounts are written as "INR".)
 */
const PDFDocument = require('pdfkit');
const { dates } = require('@rs/shared');
const config = require('../config');

const fmtDate = (d) => (d ? dates.inIndia(d).format('DD MMM YYYY, hh:mm A') : '-');
const inr = (paise) => `INR ${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

function writeInvoice(payment, stream) {
  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  doc.pipe(stream);

  doc.fontSize(20).fillColor('#0f766e').text('RideShare', { continued: true }).fillColor('#111').text('  Invoice');
  doc.moveDown(0.3).fontSize(9).fillColor('#555').text(config.invoice.companyName).text(config.invoice.companyAddress);
  doc.moveDown();

  const row = (label, value) => doc.fontSize(11).fillColor('#555').text(label, { continued: true, width: 500 }).fillColor('#111').text(`  ${value}`);
  row('Invoice number:', payment.invoiceNumber);
  row('Invoice date:', fmtDate(payment.paidAt));
  row('Billed to:', [payment.billedTo?.name, payment.billedTo?.email].filter(Boolean).join(' - ') || payment.riderId);
  doc.moveDown();

  // Line item
  const purpose = { NEW: 'New subscription', UPGRADE: 'Plan upgrade (prorated)', RENEWAL: 'Subscription renewal' }[payment.purpose];
  doc.fontSize(12).fillColor('#111').text('Description', 50, doc.y, { continued: true }).text('Amount', { align: 'right' });
  doc.moveTo(50, doc.y + 2).lineTo(545, doc.y + 2).strokeColor('#ccc').stroke().moveDown(0.5);
  doc.fontSize(11).text(`${payment.plan.name} plan - ${purpose}`, 50, doc.y, { continued: true }).text(inr(payment.amountPaise), { align: 'right' });
  doc.fontSize(9).fillColor('#555').text(
    `${payment.plan.ridesPerMonth} rides / ${config.subscription.periodDays} days, up to ${payment.plan.maxDistancePerRideKm} km per ride, ${payment.plan.discountPercent}% fare discount`
  );
  if (payment.proration?.fromPlanCode) {
    doc.text(`Upgrade from ${payment.proration.fromPlanCode}: price difference INR ${payment.proration.priceDifference} x ${payment.proration.remainingDays} remaining day(s) / ${config.subscription.periodDays}`);
  }
  doc.moveDown();
  doc.fontSize(13).fillColor('#111').text(`Total paid: ${inr(payment.amountPaise)}`, { align: 'right' });
  doc.moveDown(2);

  doc.fontSize(9).fillColor('#555');
  doc.text(`Payment id: ${payment.razorpayPaymentId}`);
  doc.text(`Order id: ${payment.razorpayOrderId}`);
  doc.text(`Payment gateway: ${payment.gateway === 'mock' ? 'Razorpay (MOCK mode - not a real payment)' : 'Razorpay (test mode)'}`);
  doc.moveDown().text('This is a computer generated invoice for a student project. No signature required.');

  doc.end();
}

module.exports = { writeInvoice };
