/**
 * Admin: users whose ID is waiting for a human decision.
 * The backend sorts AI-flagged / manual-review IDs first, then the oldest.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAdminUsers } from '../../hooks/useQueries';
import { Card, Table, PageHeader, QueryState, EmptyState, Pagination, SkeletonList } from '../../components/ui';
import StatusBadge from '../../components/shared/StatusBadge';
import { ID_DOC_TYPES } from '../../utils/constants';
import { fromNow } from '../../utils/format';

const docLabel = (type) => ID_DOC_TYPES.find((d) => d.value === type)?.label || type;

export default function VerificationQueuePage() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const query = useAdminUsers({ status: 'ID_SUBMITTED', page, limit: 20 });

  return (
    <>
      <PageHeader title="ID checks" subtitle="Flagged and manual-review IDs are at the top. Click a row to review it." />
      <QueryState
        query={query}
        skeleton={<SkeletonList rows={5} height="h-12" />}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState icon={ShieldCheck} title="All caught up" message="No IDs are waiting for review." />}
      >
        {(data) => (
          <Card padding="p-0">
            <Table
              caption="IDs waiting for review"
              rows={data.items}
              onRowClick={(u) => navigate(`/app/admin/verifications/${u.id}`)}
              columns={[
                {
                  key: 'name',
                  header: 'User',
                  render: (u) => (
                    <span>
                      <span className="block font-medium text-slate-900">{u.name}</span>
                      <span className="text-xs text-slate-500">{u.email}</span>
                    </span>
                  ),
                },
                { key: 'doc', header: 'Document', render: (u) => `${docLabel(u.idVerification?.docType)} ••${u.idVerification?.idLast4 || ''}` },
                { key: 'ai', header: 'AI result', render: (u) => <StatusBadge status={u.idVerification?.aiStatus} /> },
                { key: 'score', header: 'Confidence', render: (u) => (u.idVerification?.ai?.confidenceScore ?? '-') },
                { key: 'submitted', header: 'Submitted', render: (u) => fromNow(u.idVerification?.submittedAt) },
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
