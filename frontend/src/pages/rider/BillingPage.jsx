/** Rider: payment history with invoice PDF download. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Receipt, Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { usePayments } from '../../hooks/useQueries';
import { downloadFile } from '../../api/fileApi';
import { getErrorMessage } from '../../api/client';
import { Card, Button, Table, Pagination, PageHeader, QueryState, EmptyState, SkeletonList } from '../../components/ui';
import StatusBadge from '../../components/shared/StatusBadge';
import { formatCurrency, formatDateTime, humanize } from '../../utils/format';

function InvoiceButton({ payment }) {
  const [loading, setLoading] = useState(false);
  if (!payment.invoiceUrl) return <span className="text-xs text-slate-400">-</span>;
  async function download() {
    setLoading(true);
    try {
      await downloadFile(payment.invoiceUrl, `${payment.invoiceNumber}.pdf`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }
  return (
    <Button size="sm" variant="secondary" icon={Download} onClick={download} loading={loading} aria-label={`Download invoice ${payment.invoiceNumber}`}>
      PDF
    </Button>
  );
}

export default function BillingPage() {
  const [page, setPage] = useState(1);
  const query = usePayments({ page, limit: 10 });
  return (
    <>
      <PageHeader title="Billing" subtitle="All your plan payments. Download an invoice for any paid payment." />
      <Card>
        <QueryState
          query={query}
          skeleton={<SkeletonList rows={4} height="h-12" />}
          isEmpty={(d) => d.items.length === 0}
          empty={<EmptyState icon={Receipt} title="No payments yet" message="When you buy or upgrade a plan, the payment and its invoice appear here." action={<Button as={Link} to="/app/rider/plans">See plans</Button>} />}
        >
          {(data) => (
            <>
              <Table
                caption="Payment history"
                rows={data.items}
                columns={[
                  { key: 'date', header: 'Date', render: (p) => formatDateTime(p.paidAt || p.createdAt) },
                  { key: 'plan', header: 'Plan', render: (p) => p.plan.name },
                  { key: 'purpose', header: 'Type', render: (p) => humanize(p.purpose) },
                  { key: 'amount', header: 'Amount', className: 'font-medium', render: (p) => formatCurrency(p.amount) },
                  { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
                  { key: 'invoice', header: 'Invoice', render: (p) => (p.invoiceNumber ? <span className="flex items-center gap-2"><span className="text-xs text-slate-500">{p.invoiceNumber}</span><InvoiceButton payment={p} /></span> : <span className="text-xs text-slate-400">-</span>) },
                ]}
              />
              <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} disabled={query.isFetching} />
            </>
          )}
        </QueryState>
      </Card>
    </>
  );
}
