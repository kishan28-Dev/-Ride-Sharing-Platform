/**
 * Driver: my rides in tabs. Each ride shows its bookings (rider, seats,
 * boarded) and the start / end / cancel actions.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Route as RouteIcon, Plus, Users, CheckCircle2, ChevronRight, Star, LifeBuoy } from 'lucide-react';
import RateModal from '../../components/shared/RateModal';
import { useMyRides } from '../../hooks/useQueries';
import { Card, Button, Tabs, PageHeader, QueryState, EmptyState, Pagination, SkeletonList, Badge } from '../../components/ui';
import StatusBadge from '../../components/shared/StatusBadge';
import RouteSummary from '../../components/shared/RouteSummary';
import DriverRideActions from '../../components/shared/DriverRideActions';
import { formatCurrency } from '../../utils/format';

const TABS = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

function RideCard({ ride, onRate }) {
  const active = ride.bookings.filter((b) => b.status !== 'CANCELLED_BY_RIDER' && b.status !== 'CANCELLED_BY_DRIVER');
  return (
    <Card>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <RouteSummary pickup={ride.pickup} drop={ride.drop} departureAt={ride.departureAt} route={ride.route} />
        <div className="flex shrink-0 flex-row items-center gap-2 sm:flex-col sm:items-end">
          <StatusBadge status={ride.status} />
          {ride.hidden && <Badge tone="red">Hidden: vehicle not active</Badge>}
          <p className="text-sm text-slate-600">
            {formatCurrency(ride.fare.perSeat)}/seat · {ride.seatsBooked}/{ride.seatsOffered} booked
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-xl bg-slate-50 p-3">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <Users className="h-3.5 w-3.5" aria-hidden="true" /> Bookings
        </p>
        {active.length === 0 ? (
          <p className="text-sm text-slate-500">No bookings yet.</p>
        ) : (
          <ul className="space-y-1.5">
            {active.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-1.5 text-slate-800">
                  {b.boarded && <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-label="On board" />}
                  {b.rider?.name || 'Rider'} · {b.seats} seat{b.seats > 1 ? 's' : ''}
                </span>
                <span className="flex items-center gap-2">
                  {b.status === 'COMPLETED' && b.riderRated && (
                    <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" /> Rated
                    </span>
                  )}
                  {b.status === 'COMPLETED' && !b.riderRated && (
                    <Button size="sm" variant="ghost" icon={Star} onClick={() => onRate(b)}>
                      Rate
                    </Button>
                  )}
                  {(ride.status === 'STARTED' || ride.status === 'COMPLETED') && (
                    <Button as={Link} to={`/app/incidents/new?bookingId=${b.id}`} size="sm" variant="ghost" icon={LifeBuoy} aria-label={`Report a problem with ${b.rider?.name || 'this rider'}`}>
                      <span className="hidden sm:inline">Report</span>
                    </Button>
                  )}
                  <StatusBadge status={b.boarded && b.status === 'CONFIRMED' ? 'STARTED' : b.status} label={b.boarded && b.status === 'CONFIRMED' ? 'On board' : undefined} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <DriverRideActions ride={ride} />
        <Button as={Link} to={`/app/rides/${ride.id}`} variant="ghost" size="sm">
          Details <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
      {ride.cancelReason && <p className="mt-2 text-sm text-slate-500">Cancelled: {ride.cancelReason}</p>}
    </Card>
  );
}

export default function MyRidesPage() {
  const [tab, setTab] = useState('upcoming');
  const [page, setPage] = useState(1);
  const [rating, setRating] = useState(null); // booking whose rider is being rated
  const query = useMyRides({ tab, page, limit: 10 });

  return (
    <>
      <PageHeader
        title="My rides"
        subtitle="Start each ride with the rider's PIN and end it at the drop."
        actions={
          <Button as={Link} to="/app/driver/offer" icon={Plus}>
            Offer a ride
          </Button>
        }
      />
      <Tabs className="mb-5" tabs={TABS} value={tab} onChange={(t) => { setTab(t); setPage(1); }} />
      <QueryState
        query={query}
        skeleton={<SkeletonList rows={3} height="h-44" />}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyState
            icon={RouteIcon}
            title={`No ${tab} rides`}
            message={tab === 'upcoming' ? 'Offer a ride on your daily route and riders can book your empty seats.' : 'Rides will show up here.'}
            action={tab === 'upcoming' && <Button as={Link} to="/app/driver/offer">Offer a ride</Button>}
          />
        }
      >
        {(data) => (
          <>
            <div className="space-y-4">
              {data.items.map((ride) => (
                <RideCard key={ride.id} ride={ride} onRate={setRating} />
              ))}
            </div>
            <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} disabled={query.isFetching} />
          </>
        )}
      </QueryState>
      {rating && <RateModal open booking={rating} personName={rating.rider?.name} onClose={() => setRating(null)} />}
    </>
  );
}
