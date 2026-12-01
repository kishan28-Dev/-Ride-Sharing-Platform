/**
 * Plans: seeded on first start, editable by admins.
 */
const { ApiError } = require('@rs/shared');
const { Plan } = require('../models');
const config = require('../config');
const logger = require('../utils/logger');

/** Create the default plans if there are none yet (first start). */
async function ensureDefaultPlans() {
  if ((await Plan.estimatedDocumentCount()) > 0) return;
  await Plan.insertMany(config.defaultPlans);
  logger.info(`Created default plans: ${config.defaultPlans.map((p) => p.code).join(', ')}`);
}

function listPlans({ includeInactive = false } = {}) {
  return Plan.find(includeInactive ? {} : { isActive: true }).sort({ sortOrder: 1, price: 1 });
}

async function getPlan(planId, { mustBeActive = true } = {}) {
  const plan = await Plan.findById(planId);
  if (!plan || (mustBeActive && !plan.isActive)) throw ApiError.notFound('Plan not found');
  return plan;
}

/** Edits apply to NEW purchases only; running subscriptions keep their snapshot. */
async function updatePlan(planId, changes) {
  const plan = await getPlan(planId, { mustBeActive: false });
  Object.assign(plan, changes);
  await plan.save();
  return plan;
}

/** The plan values we copy into a subscription/payment. */
function snapshot(plan) {
  return {
    planId: plan._id.toString(),
    code: plan.code,
    name: plan.name,
    price: plan.price,
    ridesPerMonth: plan.ridesPerMonth,
    maxDistancePerRideKm: plan.maxDistancePerRideKm,
    discountPercent: plan.discountPercent,
  };
}

function toPlanResponse(plan) {
  return {
    id: plan._id.toString(),
    code: plan.code,
    name: plan.name,
    description: plan.description || null,
    price: plan.price,
    ridesPerMonth: plan.ridesPerMonth,
    maxDistancePerRideKm: plan.maxDistancePerRideKm,
    discountPercent: plan.discountPercent,
    periodDays: config.subscription.periodDays,
    isActive: plan.isActive,
  };
}

module.exports = { ensureDefaultPlans, listPlans, getPlan, updatePlan, snapshot, toPlanResponse };
