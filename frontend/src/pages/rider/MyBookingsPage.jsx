/**
 * Rider: my bookings. Upcoming shows the ride PIN and the cancel button
 * (with the free-cancel warning); completed rides can be rated.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Ticket, Star, Search, ChevronRight, LifeBuoy } from 'lucide-react';
import { useMyBookings } from '../../hooks/useQueries';
import { Card, Button, Tabs, PageHeader, QueryState, EmptyState, Pagination, SkeletonList } from '../../components/ui';
import StatusBadge from '../../components/shared/StatusBadge';
import RouteSummary from '../../components/shared/RouteSummary';
import PinDisplay from '../../components/shared/PinDisplay';
import CancelBookingButton from '../../components/shared/CancelBookingButton';
import RateModal from '../../components/shared/RateModal';
import { formatCurrency, formatDateTime } from '../../utils/format';

const TABS = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

function BookingCard({ booking, onRate }) {
  const { ride } = booking;
  return (
    <Card>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <RouteSummary pickup={ride.pickup} drop={ride.drop} departureAt={ride.departureAt} route={ride.route} />
        <div className="flex shrink-0 flex-row items-center gap-2 sm:flex-col sm:items-end">
          <StatusBadge status={booking.status === 'CONFIRMED' && ride.status === 'STARTED' ? 'STARTED' : booking.status} label={booking.status === 'CONFIRMED' && ride.status === 'STARTED' ? 'Ride in progress' : undefined} />
          <p className="text-sm font-semibold text-slate-900">{formatCurrency(booking.fare.total)}</p>
          <p className="text-xs text-slate-500">
            {booking.seats} seat{booking.seats > 1 ? 's' : ''}
            {booking.fare.discount > 0 && ` · ${booking.fare.discountPercent}% off`}
          </p>
        </div>
      </div>

      <p className="mt-3 text-sm text-slate-600">
        {booking.driver?.name || 'Driver'} · {ride.vehicle.make} {ride.vehicle.model} · <span className="font-medium">{ride.vehicle.vehicleNumber}</span>
        {booking.driver?.phone && ` · ${booking.driver.phone}`}
      </p>

      {booking.pin && (
        <div className="mt-4">
          <PinDisplay pin={booking.pin} />
        </div>
      )}
      {booking.status === 'CONFIRMED' && booking.cancellation && (
        <p className="mt-3 text-xs text-slate-500">
          {booking.cancellation.quotaWillBeRefunded ? `Free cancellation until ${formatDateTime(booking.cancellation.freeCancelUntil)}.` : 'Free-cancel time has passed: cancelling now does not give the ride back.'}
        </p>
      )}
      {booking.cancelReason && <p className="mt-3 text-sm text-slate-600">Reason: {booking.cancelReason}</p>}
      {booking.status.startsWith('CANCELLED') && <p className="mt-1 text-xs text-slate-500">{booking.quotaRefunded ? 'The ride was added back to your plan.' : 'The ride was not added back to your plan.'}</p>}
      {booking.status === 'NO_SHOW' && <p className="mt-3 text-sm text-orange-700">You did not board this ride, so it was marked as a no-show.</p>}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <CancelBookingButton booking={booking} />
          {booking.canRate && (
            <Button size="sm" icon={Star} onClick={() => onRate(booking)}>
              Rate driver
            </Button>
          )}
          {(ride.status === 'STARTED' || booking.status !== 'CONFIRMED') && (
            <Button as={Link} to={`/app/incidents/new?bookingId=${booking.id}`} size="sm" variant="ghost" icon={LifeBuoy}>
              Report a problem
            </Button>
          )}
        </div>
        <Button as={Link} to={`/app/rides/${ride.id}`} variant="ghost" size="sm">
          Ride details <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </Card>
  );
}

export default function MyBookingsPage() {
  const [tab, setTab] = useState('upcoming');
  const [page, setPage] = useState(1);
  const [rating, setRating] = useState(null);
  const query = useMyBookings({ tab, page, limit: 10 });

  return (
    <>
      <PageHeader title="My bookings" subtitle="Show your PIN to the driver when you get in." />
      <Tabs className="mb-5" tabs={TABS} value={tab} onChange={(t) => { setTab(t); setPage(1); }} />
      <QueryState
        query={query}
        skeleton={<SkeletonList rows={3} height="h-44" />}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyState
            icon={Ticket}
            title={`No ${tab} bookings`}
            message={tab === 'upcoming' ? 'Find a ride on your route and book a seat.' : 'Your bookings will show up here.'}
            action={tab === 'upcoming' && <Button as={Link} to="/app/rider/search" icon={Search}>Find a ride</Button>}
          />
        }
      >
        {(data) => (
          <>
            <div className="space-y-4">
              {data.items.map((b) => (
                <BookingCard key={b.id} booking={b} onRate={setRating} />
              ))}
            </div>
            <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} disabled={query.isFetching} />
          </>
        )}
      </QueryState>
      {rating && <RateModal open booking={rating} personName={rating.driver?.name} onClose={() => setRating(null)} />}
    </>
  );
}
