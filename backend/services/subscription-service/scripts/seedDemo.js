/**
 * DEMO DATA for subscription-service (run via `npm run seed:demo`).
 * Default plans, an active plan + paid invoice for each demo rider, and the
 * driver earnings for the completed demo bookings.
 */
const { runSeed, dates } = require('@rs/shared');
const { Plan, Subscription, Payment, QuotaUsage, Earning } = require('../src/models');
const planService = require('../src/services/planService');
const { nextInvoiceNumber } = require('../src/services/subscriptionService');
const config = require('../src/config');
const logger = require('../src/utils/logger');

const { dayjs } = dates;

runSeed({
  config,
  logger,
  seed: async (plan) => {
    await planService.ensureDefaultPlans();
    const plans = Object.fromEntries((await Plan.find()).map((p) => [p.code, p]));

    for (const [riderKey, s] of Object.entries(plan.subscriptions)) {
      const rider = plan.users[riderKey];
      const snapshot = planService.snapshot(plans[s.planCode]);
      const startAt = new Date(s.startAt);
      const sub = await Subscription.create({
        riderId: rider.id,
        plan: snapshot,
        startAt,
        endAt: dayjs(startAt).add(config.subscription.periodDays, 'day').toDate(),
        ridesUsed: s.ridesUsed,
        autoRenew: Boolean(s.autoRenew),
      });
      await Payment.create({
        riderId: rider.id,
        purpose: 'NEW',
        plan: snapshot,
        amountPaise: snapshot.price * 100,
        gateway: 'mock',
        razorpayOrderId: `order_demo_${riderKey}`,
        razorpayPaymentId: `pay_demo_${riderKey}`,
        status: 'PAID',
        paidAt: startAt,
        invoiceNumber: await nextInvoiceNumber(startAt),
        billedTo: { name: rider.name, email: rider.email, phone: rider.phone },
        createdAt: startAt,
      });

      // Quota rows for this rider's demo bookings (so a cancel can refund them)
      for (const [, b] of Object.entries(plan.bookings).filter(([, b]) => b.rider === riderKey)) {
        await QuotaUsage.create({ bookingId: b.id, riderId: rider.id, subscriptionId: sub._id.toString(), rides: b.seats, distanceKm: b.distanceKm });
      }
    }

    // Earnings ledger for completed bookings
    let earnings = 0;
    for (const b of Object.values(plan.bookings).filter((x) => x.status === 'COMPLETED')) {
      const ride = plan.rides[b.ride];
      await Earning.create({
        driverId: plan.users[ride.driver].id,
        bookingId: b.id,
        rideId: ride.id,
        riderId: plan.users[b.rider].id,
        seats: b.seats,
        distanceKm: b.distanceKm,
        grossFare: b.fare.gross,
        discountPercent: b.fare.discountPercent,
        amount: b.fare.total,
        rideDate: dayjs(ride.departureAt).add(ride.durationMin, 'minute').toDate(),
        route: { from: ride.from.address, to: ride.to.address },
      });
      earnings++;
    }
    return `3 plans, ${Object.keys(plan.subscriptions).length} subscriptions + invoices, ${earnings} earnings`;
  },
});
