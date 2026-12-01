/**
 * Daily document expiry job (06:00 IST, config.expiryJob.schedule).
 *
 *  1. Approved documents expiring in the next 7 days -> email the driver (once).
 *  2. Approved documents that have expired -> recalculate the vehicle status
 *     (becomes INACTIVE, ride-service hides its future rides) + email the driver.
 *
 * Exported as a plain function so tests (and the admin "run now" API) can call it.
 */
const { emailService, scheduleJob, dates } = require('@rs/shared');
const { VehicleDocument, REVIEW_STATUS } = require('../models/VehicleDocument');
const { Vehicle } = require('../models/Vehicle');
const vehicleStatusService = require('../services/vehicleStatusService');
const emailTemplates = require('../services/emailTemplates');
const clients = require('../clients');
const config = require('../config');
const logger = require('../utils/logger');

async function emailDriver(doc, template) {
  const [driver, vehicle] = await Promise.all([clients.getUser(doc.driverId), Vehicle.findById(doc.vehicleId)]);
  if (!driver?.email || !vehicle) return false;
  const mail = template(driver.name, vehicle.vehicleNumber, doc.docType, doc.expiresAt);
  return emailService.sendEmail({ to: driver.email, ...mail }, logger);
}

async function runExpiryCheck(now = new Date()) {
  const reminderLimit = dates.dayjs(now).add(config.expiryJob.reminderDaysBefore, 'day').toDate();

  // 1. Reminders
  const expiringSoon = await VehicleDocument.find({
    reviewStatus: REVIEW_STATUS.APPROVED,
    expiresAt: { $gt: now, $lte: reminderLimit },
    expiryReminderSentAt: null,
  });
  for (const doc of expiringSoon) {
    await emailDriver(doc, emailTemplates.documentExpiringSoon);
    doc.expiryReminderSentAt = now;
    await doc.save();
  }

  // 2. Expired
  const expired = await VehicleDocument.find({ reviewStatus: REVIEW_STATUS.APPROVED, expiresAt: { $lte: now }, expiredAt: null });
  const vehicleIds = new Set();
  for (const doc of expired) {
    doc.expiredAt = now;
    await doc.save();
    vehicleIds.add(doc.vehicleId.toString());
    await emailDriver(doc, emailTemplates.documentExpired);
  }
  for (const vehicleId of vehicleIds) await vehicleStatusService.refreshVehicleStatus(vehicleId, now);

  return { remindersSent: expiringSoon.length, documentsExpired: expired.length, vehiclesUpdated: vehicleIds.size };
}

function startJobs() {
  scheduleJob({ name: 'document-expiry', schedule: config.expiryJob.schedule, task: runExpiryCheck, logger });
}

module.exports = { runExpiryCheck, startJobs };
