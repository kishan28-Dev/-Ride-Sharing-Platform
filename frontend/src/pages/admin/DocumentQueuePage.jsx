/**
 * Admin: vehicle documents (RC / Insurance / PUC) waiting for review,
 * with filters for AI result and document type.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileCheck2 } from 'lucide-react';
import { useDocumentQueue } from '../../hooks/useQueries';
import { Card, Table, Select, PageHeader, QueryState, EmptyState, Pagination, SkeletonList } from '../../components/ui';
import StatusBadge from '../../components/shared/StatusBadge';
import { DOCUMENT_TYPES } from '../../utils/constants';
import { fromNow } from '../../utils/format';

const AI_FILTERS = [
  { value: '', label: 'All AI results' },
  { value: 'AI_FLAGGED', label: 'AI flagged' },
  { value: 'NEEDS_MANUAL_REVIEW', label: 'Manual review' },
  { value: 'AI_PASSED', label: 'AI passed' },
  { value: 'PROCESSING', label: 'AI still checking' },
];
const REVIEW_FILTERS = [
  { value: 'PENDING_REVIEW', label: 'Waiting for review' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
];

export default function DocumentQueuePage() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState({ reviewStatus: 'PENDING_REVIEW', aiStatus: '', docType: '' });
  const [page, setPage] = useState(1);
  // Empty filters are left out of the request
  const params = { ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), page, limit: 20 };
  const query = useDocumentQueue(params);

  const setFilter = (name) => (e) => {
    setFilters((f) => ({ ...f, [name]: e.target.value }));
    setPage(1);
  };

  return (
    <>
      <PageHeader title="Vehicle documents" subtitle="Check what the AI read against the file, fix any field, then approve or reject." />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Select label="Review" value={filters.reviewStatus} onChange={setFilter('reviewStatus')} options={REVIEW_FILTERS} />
        <Select label="AI result" value={filters.aiStatus} onChange={setFilter('aiStatus')} options={AI_FILTERS} />
        <Select label="Type" value={filters.docType} onChange={setFilter('docType')} options={[{ value: '', label: 'All types' }, ...DOCUMENT_TYPES.map((t) => ({ value: t.value, label: t.short }))]} />
      </div>
      <QueryState
        query={query}
        skeleton={<SkeletonList rows={5} height="h-12" />}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState icon={FileCheck2} title="Nothing here" message="No documents match these filters." />}
      >
        {(data) => (
          <Card padding="p-0">
            <Table
              caption="Vehicle documents"
              rows={data.items}
              onRowClick={(d) => navigate(`/app/admin/documents/${d.id}`)}
              columns={[
                {
                  key: 'vehicle',
                  header: 'Vehicle',
                  render: (d) => (
                    <span>
                      <span className="block font-medium text-slate-900">{d.vehicle?.vehicleNumber || '-'}</span>
                      <span className="text-xs text-slate-500">{d.vehicle ? `${d.vehicle.make} ${d.vehicle.model}` : ''}</span>
                    </span>
                  ),
                },
                { key: 'type', header: 'Document', render: (d) => `${d.docType} v${d.version}` },
                { key: 'ai', header: 'AI result', render: (d) => <StatusBadge status={d.ai.status} /> },
                { key: 'score', header: 'Confidence', render: (d) => d.ai.confidenceScore ?? '-' },
                { key: 'review', header: 'Review', render: (d) => <StatusBadge status={d.reviewStatus} /> },
                { key: 'uploaded', header: 'Uploaded', render: (d) => fromNow(d.uploadedAt) },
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
