/**
 * GET /api/admin/dashboard (ADMIN) - one call for the whole admin dashboard.
 *
 * The gateway asks every service's /internal/stats at the same time and
 * combines the answers into stat cards + chart data. If one service is down,
 * the rest of the dashboard still works and that service is listed in
 * `unavailable` (Promise.allSettled never fails as a whole).
 */
const express = require('express');
const { authenticate, authorize, ROLES, sendSuccess, createServiceClient } = require('@rs/shared');
const SERVICES = require('../config/services');
const logger = require('../utils/logger');

const router = express.Router();
const statsClients = Object.fromEntries(SERVICES.map((s) => [s.key, createServiceClient(s.url, 'gateway', { timeoutMs: 4000 })]));

/** { users: {...} | null, vehicles: ..., rides: ..., subscriptions: ..., incidents: ... } */
async function collectStats() {
  const results = await Promise.allSettled(SERVICES.map((s) => statsClients[s.key].get('/internal/stats')));
  const stats = {};
  const unavailable = [];
  results.forEach((result, i) => {
    const { key, name } = SERVICES[i];
    if (result.status === 'fulfilled') stats[key] = result.value.data.data;
    else {
      stats[key] = null;
      unavailable.push(name);
      logger.warn(`Dashboard: ${name} stats unavailable (${result.reason.message})`);
    }
  });
  return { stats, unavailable };
}

/**
 * @openapi
 * /api/admin/dashboard:
 *   get:
 *     tags: [Admin dashboard]
 *     summary: All dashboard numbers in one call (stat cards + charts). Services that are down are listed in `unavailable`.
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: '{ cards, charts, unavailable, generatedAt }' }
 */
router.get('/api/admin/dashboard', authenticate, authorize(ROLES.ADMIN), async (req, res) => {
  const { stats, unavailable } = await collectStats();
  const { users, vehicles, rides, subscriptions, incidents } = stats;

  sendSuccess(res, {
    cards: {
      totalUsers: users?.total ?? null,
      pendingVerifications: users?.pendingIdReview ?? null,
      flaggedVerifications: users?.flaggedIdReview ?? null,
      activeVehicles: vehicles?.active ?? null,
      documentsPendingReview: vehicles?.documentsPendingReview ?? null,
      ridesToday: rides?.ridesToday ?? null,
      activeSubscriptions: subscriptions?.activeSubscriptions ?? null,
      revenueThisMonth: subscriptions?.revenueThisMonth ?? null,
      openIncidents: incidents?.open ?? null,
      slaBreaches: incidents?.slaBreachedOpen ?? null,
    },
    charts: {
      ridesPerDay: rides?.ridesPerDay ?? [], // [{ date, rides }] last 14 days
      planSplit: subscriptions?.byPlan ?? {}, // { BASIC: 3, STANDARD: 5, PREMIUM: 1 }
      incidentsByType: incidents?.byType ?? {}, // { SAFETY: 2, LOST_ITEM: 1 }
      usersByStatus: users?.byStatus ?? {},
      vehiclesByStatus: vehicles?.byStatus ?? {},
      bookingsByStatus: rides?.bookingsByStatus ?? {},
    },
    details: stats,
    unavailable,
    generatedAt: new Date().toISOString(),
  });
});

module.exports = router;
