/**
 * The ONE way to show a status. Colours are fixed per status (utils/statusColors.js),
 * e.g. VERIFIED green, PENDING amber, REJECTED red, AI_FLAGGED orange, NEEDS_MANUAL_REVIEW purple.
 */
import { statusColor, STATUS_LABELS } from '../../utils/statusColors';
import { humanize } from '../../utils/format';

export default function StatusBadge({ status, label, className = '' }) {
  if (!status) return null;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${statusColor(status)} ${className}`}>
      {status === 'PROCESSING' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" aria-hidden="true" />}
      {label || STATUS_LABELS[status] || humanize(status)}
    </span>
  );
}
