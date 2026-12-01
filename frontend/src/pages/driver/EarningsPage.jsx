/**
 * Driver earnings: totals, a 12-month bar chart (Recharts) and a per-ride table.
 */
import { useState } from 'react';
import { Wallet, CalendarDays, Route as RouteIcon } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { useEarningsSummary, useEarningsList } from '../../hooks/useQueries';
import { Card, CardHeader, StatCard, Table, Pagination, PageHeader, QueryState, EmptyState, Skeleton, SkeletonList } from '../../components/ui';
import { formatCurrency, formatDate, formatDistance, dayjs } from '../../utils/format';

function MonthlyChart({ months }) {
  const data = months.map((m) => ({ ...m, label: dayjs(`${m.month}-01`).format('MMM') }));
  return (
    <div className="h-64" role="img" aria-label="Earnings per month for the last 12 months">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
          <YAxis tickLine={false} axisLine={false} fontSize={12} width={48} tickFormatter={(v) => `₹${v}`} />
          <Tooltip formatter={(v) => [formatCurrency(v), 'Earned']} labelFormatter={(_, p) => (p?.[0] ? dayjs(`${p[0].payload.month}-01`).format('MMMM YYYY') : '')} cursor={{ fill: '#f0fdfa' }} />
          <Bar dataKey="amount" fill="#0f766e" radius={[6, 6, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function EarningsPage() {
  const summary = useEarningsSummary();
  const [page, setPage] = useState(1);
  const list = useEarningsList({ page, limit: 10 });

  return (
    <>
      <PageHeader title="Earnings" subtitle="What riders paid for your completed rides (after their plan discount). No real payouts - this is a record." />

      <QueryState query={summary} skeleton={<div className="grid gap-4 sm:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>}>
        {(s) => (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard icon={Wallet} label="Total earned" value={formatCurrency(s.totalEarnings)} />
              <StatCard icon={CalendarDays} label="This month" value={formatCurrency(s.thisMonth.amount)} hint={`${s.thisMonth.rides} ride(s)`} tone="sky" />
              <StatCard icon={RouteIcon} label="Paid rides" value={s.totalRides} tone="amber" />
            </div>
            <Card className="mt-6">
              <CardHeader title="Last 12 months" />
              {s.totalRides === 0 ? <p className="py-10 text-center text-sm text-slate-500">Complete your first ride to see the chart.</p> : <MonthlyChart months={s.monthly} />}
            </Card>
          </>
        )}
      </QueryState>

      <Card className="mt-6">
        <CardHeader title="Per ride" />
        <QueryState
          query={list}
          skeleton={<SkeletonList rows={4} height="h-10" />}
          isEmpty={(d) => d.items.length === 0}
          empty={<EmptyState icon={Wallet} title="No earnings yet" message="Each rider who completes a ride with you adds an entry here." />}
        >
          {(data) => (
            <>
              <Table
                caption="Earnings per ride"
                rows={data.items}
                columns={[
                  { key: 'date', header: 'Date', render: (r) => formatDate(r.rideDate) },
                  { key: 'route', header: 'Route', render: (r) => <span className="block max-w-[260px] truncate">{r.route ? `${r.route.from} → ${r.route.to}` : '-'}</span> },
                  { key: 'distance', header: 'Distance', render: (r) => formatDistance(r.distanceKm) },
                  { key: 'seats', header: 'Seats', render: (r) => r.seats ?? '-' },
                  { key: 'discount', header: 'Rider discount', render: (r) => (r.discountPercent ? `${r.discountPercent}%` : '-') },
                  { key: 'amount', header: 'Earned', className: 'text-right font-medium', render: (r) => formatCurrency(r.amount) },
                ]}
              />
              <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} disabled={list.isFetching} />
            </>
          )}
        </QueryState>
      </Card>
    </>
  );
}
