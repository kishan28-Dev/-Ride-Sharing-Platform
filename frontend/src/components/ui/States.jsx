/**
 * Loading / empty / error states. EVERY page that loads data shows one of these.
 *
 *   <QueryState query={myQuery} skeleton={<SkeletonList />} isEmpty={(d) => d.items.length === 0}
 *               empty={<EmptyState title="No rides yet" ... />}>
 *     {(data) => <List items={data.items} />}
 *   </QueryState>
 */
import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';
import Button from './Button';
import { getErrorMessage } from '../../api/client';

export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-lg bg-slate-200/70 ${className}`} aria-hidden="true" />;
}

/** A few grey card shapes while a list loads. */
export function SkeletonList({ rows = 3, height = 'h-24' }) {
  return (
    <div className="space-y-3" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={`w-full ${height}`} />
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, message, action }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </span>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      {message && <p className="mt-1 max-w-sm text-sm text-slate-500">{message}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, title = 'Could not load this', onRetry, retrying }) {
  return (
    <div role="alert" className="flex flex-col items-center rounded-2xl border border-red-200 bg-red-50/60 px-6 py-10 text-center">
      <AlertTriangle className="mb-3 h-8 w-8 text-red-500" aria-hidden="true" />
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-600">{getErrorMessage(error)}</p>
      {onRetry && (
        <Button variant="secondary" className="mt-5" icon={RefreshCw} onClick={onRetry} loading={retrying}>
          Try again
        </Button>
      )}
    </div>
  );
}

/** Picks the right state for a React Query result. */
export function QueryState({ query, skeleton = <SkeletonList />, isEmpty, empty, errorTitle, children }) {
  if (query.isPending) return skeleton;
  if (query.isError) return <ErrorState error={query.error} title={errorTitle} onRetry={() => query.refetch()} retrying={query.isFetching} />;
  if (isEmpty && empty && isEmpty(query.data)) return empty;
  return children(query.data);
}
