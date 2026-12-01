/**
 * SLA countdown helpers (pure functions, unit-tested in utils.test.js).
 *   slaCountdown('2026-11-25T12:00:00Z', new Date('2026-11-25T09:30:00Z'))
 *     -> { overdue: false, ms: 9000000, text: '2h 30m 0s', level: 'ok' }
 */

/** 3725000 ms -> "1h 2m 5s" (days are shown as "2d 3h 4m") */
export function formatSpan(ms) {
  const total = Math.floor(Math.abs(ms) / 1000);
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  return `${m}m ${s}s`;
}

/**
 * level: 'ok' (more than 25% of the SLA left), 'warning' (less), 'overdue'.
 * slaHours is used to work out the 25%; without it the warning starts at 2 hours.
 */
export function slaCountdown(etaAt, now = new Date(), slaHours) {
  const ms = new Date(etaAt).getTime() - now.getTime();
  const overdue = ms < 0;
  const warnBelowMs = slaHours ? slaHours * 3600 * 1000 * 0.25 : 2 * 3600 * 1000;
  const level = overdue ? 'overdue' : ms < warnBelowMs ? 'warning' : 'ok';
  return { overdue, ms, text: formatSpan(ms), level };
}
