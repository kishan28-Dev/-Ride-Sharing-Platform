/**
 * Admin incident queue. Order (from the backend): highest priority first, then
 * SLA-breached, then the closest deadline. Each row has a live SLA timer and
 * the priority (set by the AI unless an admin changed it). Refreshes every 30 s.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Siren, Sparkles } from 'lucide-react';
import { useIncidentQueue } from '../../hooks/useQueries';
import { Card, Table, Select, PageHeader, QueryState, EmptyState, Pagination, SkeletonList } from '../../components/ui';
import StatusBadge from '../../components/shared/StatusBadge';
import SlaTimer from '../../components/shared/SlaTimer';
import { INCIDENT_TYPES, INCIDENT_STATUSES, PRIORITIES, incidentTypeLabel } from '../../utils/constants';
import { fromNow, humanize } from '../../utils/format';

const all = (label) => ({ value: '', label });

function PriorityCell({ incident }) {
  const byAi = incident.aiSuggestion?.status === 'DONE' && !incident.priorityManuallySet;
  return (
    <span className="inline-flex items-center gap-1.5">
      <StatusBadge status={incident.priority} />
      {byAi && <Sparkles className="h-3.5 w-3.5 text-purple-600" aria-label="set by AI" />}
    </span>
  );
}

export default function IncidentQueuePage() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState({ status: '', type: '', priority: '', breached: '' });
  const [page, setPage] = useState(1);
  const params = { ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), page, limit: 20 };
  const query = useIncidentQueue(params);

  const setFilter = (name) => (e) => {
    setFilters((f) => ({ ...f, [name]: e.target.value }));
    setPage(1);
  };

  return (
    <>
      <PageHeader title="Incidents" subtitle="Open tickets by default. Critical and overdue tickets come first." />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select label="Status" value={filters.status} onChange={setFilter('status')} options={[all('Open + in progress'), ...INCIDENT_STATUSES.map((s) => ({ value: s, label: humanize(s) }))]} />
        <Select label="Type" value={filters.type} onChange={setFilter('type')} options={[all('All types'), ...INCIDENT_TYPES.map((t) => ({ value: t.value, label: t.label }))]} />
        <Select label="Priority" value={filters.priority} onChange={setFilter('priority')} options={[all('All priorities'), ...PRIORITIES.map((p) => ({ value: p, label: humanize(p) }))]} />
        <Select label="SLA" value={filters.breached} onChange={setFilter('breached')} options={[all('Any'), { value: 'true', label: 'Past SLA' }, { value: 'false', label: 'Within SLA' }]} />
      </div>
      <QueryState
        query={query}
        skeleton={<SkeletonList rows={5} height="h-12" />}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState icon={Siren} title="No tickets" message="Nothing matches these filters." />}
      >
        {(data) => (
          <Card padding="p-0">
            <Table
              caption="Incident queue"
              rows={data.items}
              onRowClick={(i) => navigate(`/app/admin/incidents/${i.id}`)}
              columns={[
                { key: 'ticket', header: 'Ticket', render: (i) => <span className="font-mono font-medium text-slate-900">#{i.ticketId}</span> },
                { key: 'priority', header: 'Priority', render: (i) => <PriorityCell incident={i} /> },
                {
                  key: 'summary',
                  header: 'Summary',
                  render: (i) => (
                    <span className="block max-w-[320px]">
                      <span className="block text-xs font-medium text-slate-500">{incidentTypeLabel(i.type)}</span>
                      <span className="block truncate">{i.summary}</span>
                    </span>
                  ),
                },
                { key: 'status', header: 'Status', render: (i) => <StatusBadge status={i.status} /> },
                { key: 'sla', header: 'SLA', render: (i) => <SlaTimer sla={i.sla} status={i.status} compact /> },
                { key: 'reporter', header: 'Reporter', render: (i) => `${i.reporter?.name || '-'} (${i.reporterRole.toLowerCase()})` },
                { key: 'created', header: 'Reported', render: (i) => fromNow(i.createdAt) },
              ]}
            />
            <div className="px-4 pb-4">
              <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} disabled={query.isFetching} />
            </div>
          </Card>
        )}
      </QueryState>
    </>
  );
}
