/**
 * Every 15 minutes: completed bookings whose earning could not be sent to
 * subscription-service (it was down) are sent again. Recording is idempotent
 * there (unique bookingId), so retrying is always safe.
 */
const { scheduleJob } = require('@rs/shared');
const { Booking, Ride, BOOKING_STATUS } = require('../models');
const rideService = require('../services/rideService');
const config = require('../config');
const logger = require('../utils/logger');

async function retryUnrecordedEarnings() {
  const pending = await Booking.find({ status: BOOKING_STATUS.COMPLETED, earningRecorded: false }).limit(200);
  let recorded = 0;
  for (const booking of pending) {
    const ride = await Ride.findById(booking.rideId);
    if (ride && (await rideService.recordEarningFor(booking, ride))) recorded++;
  }
  return { pending: pending.length, recorded };
}

function startJobs() {
  scheduleJob({ name: 'earnings-retry', schedule: config.jobs.earningsRetrySchedule, task: retryUnrecordedEarnings, logger });
}

module.exports = { retryUnrecordedEarnings, startJobs };
