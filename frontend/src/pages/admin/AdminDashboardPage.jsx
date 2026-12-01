/**
 * Admin dashboard: one call (GET /admin/dashboard) - the gateway collects every
 * service's stats in parallel. If a service is down its numbers show "-" and a
 * warning names it; the rest of the dashboard still works.
 * Refreshes every 60 s.
 */
import { Link } from 'react-router-dom';
import { Users, ShieldCheck, FileCheck2, Car, Route as RouteIcon, CreditCard, IndianRupee, Siren, AlarmClock, RefreshCw } from 'lucide-react';
import { useAdminDashboard } from '../../hooks/useQueries';
import { Card, CardHeader, StatCard, PageHeader, QueryState, Skeleton, Alert, Button } from '../../components/ui';
import { RidesPerDayChart, CountBarChart } from '../../components/admin/DashboardCharts';
import { formatCurrency, formatDateTime } from '../../utils/format';
import { INCIDENT_TYPES } from '../../utils/constants';

const show = (value) => (value === null || value === undefined ? '-' : value);

function DashboardSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-24" />)}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-80" />
        <Skeleton className="h-80" />
      </div>
    </div>
  );
}

/** A stat tile that links to the page where the admin acts on it. */
function LinkedStat({ to, ...props }) {
  return (
    <Link to={to} className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-brand-600 [&>div]:transition-shadow [&>div]:hover:shadow-md">
      <StatCard {...props} />
    </Link>
  );
}

export default function AdminDashboardPage() {
  const query = useAdminDashboard();

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={query.data ? `Updated ${formatDateTime(query.data.generatedAt)}` : 'Platform overview'}
        actions={
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => query.refetch()} loading={query.isFetching && !query.isPending}>
            Refresh
          </Button>
        }
      />
      <QueryState query={query} skeleton={<DashboardSkeleton />}>
        {({ cards, charts, unavailable }) => (
          <div className="space-y-6">
            {unavailable.length > 0 && (
              <Alert tone="warning" title="Some numbers are missing">
                Not reachable right now: {unavailable.join(', ')}. Their numbers show “-”.
              </Alert>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <LinkedStat to="/app/admin/users" icon={Users} label="Users" value={show(cards.totalUsers)} />
              <LinkedStat
                to="/app/admin/verifications"
                icon={ShieldCheck}
                label="ID checks waiting"
                value={show(cards.pendingVerifications)}
                hint={cards.flaggedVerifications ? `${cards.flaggedVerifications} flagged by AI` : undefined}
                tone="amber"
              />
              <LinkedStat to="/app/admin/documents" icon={FileCheck2} label="Documents to review" value={show(cards.documentsPendingReview)} tone="amber" />
              <StatCard icon={Car} label="Active vehicles" value={show(cards.activeVehicles)} />
              <StatCard icon={RouteIcon} label="Rides today" value={show(cards.ridesToday)} tone="sky" />
              <StatCard icon={CreditCard} label="Active subscriptions" value={show(cards.activeSubscriptions)} tone="sky" />
              <StatCard icon={IndianRupee} label="Revenue this month" value={cards.revenueThisMonth === null ? '-' : formatCurrency(cards.revenueThisMonth, { whole: true })} />
              <LinkedStat
                to="/app/admin/incidents"
                icon={cards.slaBreaches ? AlarmClock : Siren}
                label="Open incidents"
                value={show(cards.openIncidents)}
                hint={cards.slaBreaches ? `${cards.slaBreaches} past SLA` : 'None past SLA'}
                tone={cards.slaBreaches ? 'red' : 'brand'}
              />
            </div>

            <Card>
              <CardHeader title="Rides per day" subtitle="Last 14 days (cancelled rides not counted)" />
              <RidesPerDayChart days={charts.ridesPerDay} />
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader title="Active subscriptions by plan" />
                <CountBarChart counts={charts.planSplit} order={['BASIC', 'STANDARD', 'PREMIUM']} valueName="Subscribers" emptyText="No active subscriptions yet." />
              </Card>
              <Card>
                <CardHeader title="Incidents by type" subtitle="All time" />
                <CountBarChart
                  counts={charts.incidentsByType}
                  order={INCIDENT_TYPES.map((t) => t.value)}
                  labels={Object.fromEntries(INCIDENT_TYPES.map((t) => [t.value, t.label]))}
                  valueName="Tickets"
                  emptyText="No incidents reported."
                />
              </Card>
              <Card>
                <CardHeader title="Users by status" />
                <CountBarChart
                  counts={charts.usersByStatus}
                  order={['PENDING', 'EMAIL_VERIFIED', 'PHONE_VERIFIED', 'ID_SUBMITTED', 'VERIFIED', 'REJECTED', 'SUSPENDED']}
                  valueName="Users"
                />
              </Card>
              <Card>
                <CardHeader title="Bookings by status" subtitle="All time" />
                <CountBarChart
                  counts={charts.bookingsByStatus}
                  order={['CONFIRMED', 'COMPLETED', 'NO_SHOW', 'CANCELLED_BY_RIDER', 'CANCELLED_BY_DRIVER']}
                  valueName="Bookings"
                  emptyText="No bookings yet."
                />
              </Card>
            </div>
          </div>
        )}
      </QueryState>
    </>
  );
}
