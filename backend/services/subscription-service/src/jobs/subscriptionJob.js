/**
 * Hourly subscription job:
 *  1. Remind riders 3 days before their subscription ends (once).
 *  2. Mark ended subscriptions EXPIRED.
 *  3. Auto-renew ON -> create a pending RENEWAL order (with the scheduled
 *     downgrade plan if there is one) and email the rider to complete the
 *     payment. (Test mode cannot charge a card automatically.)
 */
const { emailService, scheduleJob, dates } = require('@rs/shared');
const { Subscription, Plan, SUBSCRIPTION_STATUS, PAYMENT_PURPOSE } = require('../models');
const subscriptionService = require('../services/subscriptionService');
const planService = require('../services/planService');
const clients = require('../clients');
const config = require('../config');
const logger = require('../utils/logger');

const { dayjs } = dates;
const fmt = (d) => dates.inIndia(d).format('DD MMM YYYY');

async function email(riderId, subject, text) {
  const rider = await clients.getUser(riderId);
  if (!rider?.email) return;
  await emailService.sendEmail({ to: rider.email, subject, text, html: `<p>${text.replace(/\n/g, '<br>')}</p>` }, logger);
}

/** Plan for the renewal: the scheduled downgrade if any, else the same plan (current values). */
async function renewalPlan(sub) {
  const planId = sub.scheduledDowngrade?.planId || sub.plan.planId;
  const plan = await Plan.findById(planId);
  return plan && plan.isActive ? planService.snapshot(plan) : sub.plan;
}

async function runSubscriptionJob(now = new Date()) {
  // 1. Reminders
  const reminderLimit = dayjs(now).add(config.subscription.reminderDaysBefore, 'day').toDate();
  const endingSoon = await Subscription.find({
    status: SUBSCRIPTION_STATUS.ACTIVE,
    endAt: { $gt: now, $lte: reminderLimit },
    reminderSentAt: null,
  });
  for (const sub of endingSoon) {
    const renewText = sub.autoRenew ? 'Auto-renew is ON: we will create a renewal payment for you.' : 'Renew it from the Plans page to keep booking rides.';
    await email(sub.riderId, `Your ${sub.plan.name} plan ends on ${fmt(sub.endAt)}`, `Your ${sub.plan.name} plan ends on ${fmt(sub.endAt)}.\n${renewText}`);
    sub.reminderSentAt = now;
    await sub.save();
  }

  // 2 + 3. Expire (and create renewal orders)
  const ended = await Subscription.find({ status: SUBSCRIPTION_STATUS.ACTIVE, endAt: { $lte: now } });
  let renewalOrders = 0;
  for (const sub of ended) {
    sub.status = SUBSCRIPTION_STATUS.EXPIRED;
    sub.expiredAt = now;
    await sub.save();

    if (sub.autoRenew) {
      const plan = await renewalPlan(sub);
      const payment = await subscriptionService.createPayment({
        riderId: sub.riderId,
        plan,
        purpose: PAYMENT_PURPOSE.RENEWAL,
        amountRupees: plan.price,
      });
      sub.renewalPaymentId = payment._id.toString();
      await sub.save();
      renewalOrders++;
      await email(
        sub.riderId,
        'Complete your subscription renewal',
        `Your plan has ended. A renewal order for the ${plan.name} plan (INR ${plan.price}) is ready.\nOpen Plans > Billing in the app to complete the payment.`
      );
    } else {
      await email(sub.riderId, `Your ${sub.plan.name} plan has expired`, 'Your plan has expired. Buy a new plan to keep booking rides.');
    }
  }

  return { remindersSent: endingSoon.length, expired: ended.length, renewalOrders };
}

function startJobs() {
  scheduleJob({ name: 'subscription-expiry', schedule: config.jobs.subscriptionSchedule, task: runSubscriptionJob, logger });
}

module.exports = { runSubscriptionJob, startJobs };
