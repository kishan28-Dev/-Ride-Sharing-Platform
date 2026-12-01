/**
 * Rider / driver: my incident tickets (newest first) with status and the live SLA timer.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LifeBuoy, Plus, ChevronRight } from 'lucide-react';
import { useMyIncidents } from '../../hooks/useQueries';
import { Card, Button, PageHeader, QueryState, EmptyState, Pagination, SkeletonList } from '../../components/ui';
import StatusBadge from '../../components/shared/StatusBadge';
import SlaTimer from '../../components/shared/SlaTimer';
import { incidentTypeLabel, INCIDENT_REPORTING_WINDOW_DAYS } from '../../utils/constants';
import { formatDateTime } from '../../utils/format';

export default function MyIncidentsPage() {
  const [page, setPage] = useState(1);
  const query = useMyIncidents({ page, limit: 10 });

  return (
    <>
      <PageHeader
        title="Help & safety"
        subtitle={`Report a problem with a ride within ${INCIDENT_REPORTING_WINDOW_DAYS} days of it ending. Safety issues are handled first.`}
        actions={
          <Button as={Link} to="/app/incidents/new" icon={Plus}>
            Report an incident
          </Button>
        }
      />
      <QueryState
        query={query}
        skeleton={<SkeletonList rows={3} height="h-24" />}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyState
            icon={LifeBuoy}
            title="No tickets"
            message="If something goes wrong on a ride - safety, a lost item, a payment problem - report it here and our team will follow up."
            action={<Button as={Link} to="/app/incidents/new">Report an incident</Button>}
          />
        }
      >
        {(data) => (
          <>
            <ul className="space-y-3">
              {data.items.map((incident) => (
                <li key={incident.id}>
                  <Card as={Link} to={`/app/incidents/${incident.id}`} className="block transition-shadow hover:shadow-md">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-slate-900">#{incident.ticketId}</span>
                          <span className="text-sm font-medium text-slate-800">{incidentTypeLabel(incident.type)}</span>
                          <StatusBadge status={incident.status} />
                        </div>
                        <p className="mt-1 truncate text-sm text-slate-600">{incident.description}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {incident.rideInfo?.pickup} → {incident.rideInfo?.drop} · reported {formatDateTime(incident.createdAt)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-2">
                        <SlaTimer sla={incident.sla} status={incident.status} compact />
                        <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                      </div>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
            <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} disabled={query.isFetching} />
          </>
        )}
      </QueryState>
    </>
  );
}
