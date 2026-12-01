/**
 * Live SLA countdown for an incident ticket. Ticks every second.
 *   open ticket   -> "2h 30m 10s left" (green, amber when < 25% of the SLA is left)
 *                    "Overdue by 1h 5m 0s" (red)
 *   closed ticket -> "Resolved in time" / "Resolved late"
 */
import { useEffect, useState } from 'react';
import { Timer, TimerOff } from 'lucide-react';
import { slaCountdown } from '../../utils/sla';

const OPEN = ['OPEN', 'IN_PROGRESS'];
const COLORS = {
  ok: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  warning: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  overdue: 'bg-red-50 text-red-700 ring-red-600/20',
  done: 'bg-slate-100 text-slate-700 ring-slate-500/20',
};

/** Current time that updates every `ms` milliseconds (only while `active`). */
function useNow(active, ms = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(timer);
  }, [active, ms]);
  return now;
}

export default function SlaTimer({ sla, status, compact = false }) {
  const open = OPEN.includes(status);
  const now = useNow(open);
  if (!sla?.etaAt) return null;

  let text;
  let level;
  if (open) {
    const countdown = slaCountdown(sla.etaAt, now, sla.slaHours);
    level = countdown.level;
    text = countdown.overdue ? `Overdue by ${countdown.text}` : `${countdown.text} left`;
  } else {
    level = sla.breached ? 'overdue' : 'done';
    text = sla.breached ? 'Resolved late' : 'Within SLA';
  }
  const Icon = open ? Timer : TimerOff;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ring-1 ring-inset ${COLORS[level]}`}
      title={`SLA ${sla.slaHours} h`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {compact ? text : `SLA ${sla.slaHours}h · ${text}`}
    </span>
  );
}
