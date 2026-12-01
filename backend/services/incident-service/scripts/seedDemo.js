/**
 * DEMO DATA for incident-service (run via `npm run seed:demo`).
 * Three tickets: an OPEN lost item, an IN_PROGRESS safety report that has
 * breached its 24 h SLA, and a RESOLVED payment question.
 */
const { runSeed, dates } = require('@rs/shared');
const { Incident } = require('../src/models');
const { nextTicketId } = require('../src/services/ticketId');
const config = require('../src/config');
const logger = require('../src/utils/logger');

const { dayjs } = dates;

runSeed({
  config,
  logger,
  seed: async (plan) => {
    const admin = plan.users.admin.id;
    for (const inc of plan.incidents) {
      const booking = plan.bookings[inc.booking];
      const ride = plan.rides[booking.ride];
      const reporter = plan.users[inc.reporter];
      const riderId = plan.users[booking.rider].id;
      const driverId = plan.users[ride.driver].id;
      const reporterRole = reporter.id === riderId ? 'RIDER' : 'DRIVER';
      const createdAt = new Date(inc.createdAt);
      const slaHours = config.slaHours[inc.type];
      const etaAt = dayjs(createdAt).add(slaHours, 'hour').toDate();
      const open = ['OPEN', 'IN_PROGRESS'].includes(inc.status);

      const timeline = [{ at: createdAt, action: 'CREATED', by: reporter.id, byRole: reporterRole, toStatus: 'OPEN', comment: `${inc.type} reported` }];
      if (inc.status !== 'OPEN') {
        timeline.push({ at: dayjs(createdAt).add(2, 'hour').toDate(), action: 'STATUS_CHANGED', by: admin, byRole: 'ADMIN', fromStatus: 'OPEN', toStatus: 'IN_PROGRESS', comment: 'Looking into it' });
      }
      if (inc.status === 'RESOLVED') {
        timeline.push({ at: dayjs(createdAt).add(6, 'hour').toDate(), action: 'STATUS_CHANGED', by: admin, byRole: 'ADMIN', fromStatus: 'IN_PROGRESS', toStatus: 'RESOLVED', comment: 'Explained the plan discount to the rider' });
      }
      const breached = open && etaAt < new Date();
      if (breached) timeline.push({ at: etaAt, action: 'SLA_BREACHED', by: 'system', byRole: 'SYSTEM', comment: 'Deadline passed without resolution' });

      await Incident.create({
        ticketId: await nextTicketId(createdAt),
        reporterId: reporter.id,
        reporterRole,
        reportedUserId: reporterRole === 'RIDER' ? driverId : riderId,
        bookingId: booking.id,
        rideId: ride.id,
        rideInfo: {
          pickup: ride.from.address,
          drop: ride.to.address,
          departureAt: new Date(ride.departureAt),
          endedAt: dayjs(ride.departureAt).add(ride.durationMin, 'minute').toDate(),
          vehicleNumber: plan.vehicles[ride.vehicle].vehicleNumber,
        },
        type: inc.type,
        description: inc.description,
        priority: inc.priority,
        priorityRank: config.priorityRank[inc.priority],
        summary: inc.summary,
        aiSuggestion: { status: 'DONE', priority: inc.priority, summary: inc.summary, at: createdAt },
        status: inc.status,
        slaHours,
        etaAt,
        slaBreached: breached,
        breachedAt: breached ? etaAt : undefined,
        resolvedAt: inc.status === 'RESOLVED' ? dayjs(createdAt).add(6, 'hour').toDate() : undefined,
        timeline,
        createdAt,
      });
    }
    return `${plan.incidents.length} incidents`;
  },
});
