/**
 * Incident ticket history, oldest first: created, status changes, comments,
 * priority changes, AI triage, SLA breach, suspension.
 */
import { CirclePlus, ArrowRightLeft, MessageSquare, Flag, PencilLine, Sparkles, AlarmClock, UserX } from 'lucide-react';
import StatusBadge from './StatusBadge';
import { formatDateTime, humanize } from '../../utils/format';

const ACTIONS = {
  CREATED: { icon: CirclePlus, label: 'Ticket created', color: 'bg-brand-100 text-brand-700' },
  STATUS_CHANGED: { icon: ArrowRightLeft, label: 'Status changed', color: 'bg-sky-100 text-sky-700' },
  COMMENT: { icon: MessageSquare, label: 'Comment', color: 'bg-slate-100 text-slate-700' },
  PRIORITY_CHANGED: { icon: Flag, label: 'Priority changed', color: 'bg-orange-100 text-orange-700' },
  SUMMARY_EDITED: { icon: PencilLine, label: 'Summary edited', color: 'bg-slate-100 text-slate-700' },
  AI_TRIAGE: { icon: Sparkles, label: 'AI triage', color: 'bg-purple-100 text-purple-700' },
  SLA_BREACHED: { icon: AlarmClock, label: 'SLA breached', color: 'bg-red-100 text-red-700' },
  USER_SUSPENDED: { icon: UserX, label: 'User suspended', color: 'bg-red-100 text-red-700' },
};

const WHO = { ADMIN: 'Support team', SYSTEM: 'System', RIDER: 'Rider', DRIVER: 'Driver' };

export default function Timeline({ entries = [] }) {
  if (!entries.length) return <p className="text-sm text-slate-500">No activity yet.</p>;
  return (
    <ol className="relative space-y-5 border-l border-slate-200 pl-6">
      {entries.map((entry, i) => {
        const meta = ACTIONS[entry.action] || { icon: MessageSquare, label: humanize(entry.action), color: 'bg-slate-100 text-slate-700' };
        const Icon = meta.icon;
        return (
          <li key={`${entry.at}-${i}`} className="relative">
            <span className={`absolute -left-[37px] flex h-7 w-7 items-center justify-center rounded-full ring-4 ring-white ${meta.color}`}>
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="text-sm font-medium text-slate-900">{meta.label}</p>
              {entry.fromStatus && <StatusBadge status={entry.fromStatus} />}
              {entry.fromStatus && entry.toStatus && <span className="text-xs text-slate-400" aria-label="to">→</span>}
              {entry.toStatus && entry.action === 'STATUS_CHANGED' && <StatusBadge status={entry.toStatus} />}
            </div>
            <p className="text-xs text-slate-500">
              {WHO[entry.byRole] || 'System'} · {formatDateTime(entry.at)}
            </p>
            {entry.comment && <p className="mt-1.5 whitespace-pre-line rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">{entry.comment}</p>}
          </li>
        );
      })}
    </ol>
  );
}
