/** "● Hinjewadi → ● Shivajinagar" with time, distance and duration. */
import { Clock } from 'lucide-react';
import { formatDateTime, formatDistance, formatDuration } from '../../utils/format';

export default function RouteSummary({ pickup, drop, departureAt, route, compact = false }) {
  return (
    <div className="min-w-0">
      {departureAt && (
        <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <Clock className="h-4 w-4 text-brand-700" aria-hidden="true" />
          {formatDateTime(departureAt)}
        </p>
      )}
      <ol className="relative space-y-2 border-l-2 border-dashed border-slate-200 pl-4">
        <li className="relative text-sm text-slate-700">
          <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-emerald-600 ring-2 ring-white" aria-hidden="true" />
          <span className="sr-only">From </span>
          {pickup?.address || pickup}
        </li>
        <li className="relative text-sm text-slate-700">
          <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-white" aria-hidden="true" />
          <span className="sr-only">To </span>
          {drop?.address || drop}
        </li>
      </ol>
      {route && !compact && (
        <p className="mt-2 text-xs text-slate-500">
          {formatDistance(route.distanceKm)} · about {formatDuration(route.durationMin)}
          {route.source === 'ESTIMATE' && ' (estimated)'}
        </p>
      )}
    </div>
  );
}
