/**
 * Ride details. The backend tells us who is looking (viewer):
 *   DRIVER -> the ride, its bookings and the start / end / cancel actions
 *   RIDER  -> driver + rating, vehicle, route map, price with plan discount,
 *             booking check (no plan / no rides left / too far) and Book button
 */
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft, Car, Users, ShieldAlert, CreditCard, CheckCircle2, StickyNote } from 'lucide-react';
import { useRide } from '../../hooks/useQueries';
import { useAuth } from '../../context/AuthContext';
import { bookingApi } from '../../api/rideApi';
import { getErrorCode } from '../../api/client';
import { Card, CardHeader, Button, Select, Alert, QueryState, Skeleton, Modal, Badge } from '../../components/ui';
import RouteMap from '../../components/map/RouteMap';
import RouteSummary from '../../components/shared/RouteSummary';
import RatingStars from '../../components/shared/RatingStars';
import StatusBadge from '../../components/shared/StatusBadge';
import PinDisplay from '../../components/shared/PinDisplay';
import CancelBookingButton from '../../components/shared/CancelBookingButton';
import DriverRideActions from '../../components/shared/DriverRideActions';
import { RULES } from '../../utils/constants';
import { formatCurrency, humanize } from '../../utils/format';
import { toastError } from '../../utils/forms';

const CHECK_ACTIONS = {
  NO_ACTIVE_PLAN: { to: '/app/rider/plans', label: 'Buy a plan' },
  NO_RIDES_LEFT: { to: '/app/rider/plans', label: 'Upgrade plan' },
  DISTANCE_OVER_LIMIT: { to: '/app/rider/plans', label: 'Upgrade plan' },
  ALREADY_BOOKED: { to: '/app/rider/bookings', label: 'My bookings' },
};

function PriceBox({ price }) {
  return (
    <dl className="space-y-1.5 text-sm">
      <div className="flex justify-between">
        <dt className="text-slate-500">
          {formatCurrency(price.perSeat)} × {price.seats} seat{price.seats > 1 ? 's' : ''}
        </dt>
        <dd>{formatCurrency(price.gross)}</dd>
      </div>
      {price.discount > 0 && (
        <div className="flex justify-between text-emerald-700">
          <dt>Plan discount ({price.discountPercent}%)</dt>
          <dd>− {formatCurrency(price.discount)}</dd>
        </div>
      )}
      <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-semibold text-slate-900">
        <dt>You pay the driver</dt>
        <dd>{formatCurrency(price.total)}</dd>
      </div>
    </dl>
  );
}

function RiderView({ data, seats, setSeats }) {
  const { ride, yourPrice, bookingCheck, myBooking, plan } = data;
  const { isVerified } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [booked, setBooked] = useState(null);

  const book = useMutation({
    mutationFn: () => bookingApi.create({ rideId: ride.id, seats }),
    onSuccess: (res) => {
      setBooked(res);
      queryClient.invalidateQueries({ queryKey: ['rides'] });
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.invalidateQueries({ queryKey: ['subscription'] });
    },
    onError: (error) => {
      toastError(error);
      if (['NO_SEATS', 'ALREADY_BOOKED', 'RIDE_NOT_BOOKABLE'].includes(getErrorCode(error))) queryClient.invalidateQueries({ queryKey: ['rides'] });
    },
  });

  const active = myBooking && myBooking.status === 'CONFIRMED';
  const maxSeats = Math.max(1, Math.min(RULES.maxSeatsPerBooking, ride.seatsAvailable));
  const action = CHECK_ACTIONS[bookingCheck.code];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Price" subtitle={plan ? `${plan.name} plan · ${plan.ridesLeft} ride(s) left` : 'No active plan'} />
        <PriceBox price={yourPrice} />
        <div className="mt-5 space-y-3">
          {active ? (
            <>
              <Alert tone="success" icon={CheckCircle2} title="You have booked this ride" />
              <PinDisplay pin={myBooking.pin} />
              <CancelBookingButton booking={myBooking} size="md" />
            </>
          ) : !isVerified ? (
            <Alert tone="warning" icon={ShieldAlert} title="Verify your account to book" action={<Button as={Link} to="/app/verification" size="sm">Verify</Button>} />
          ) : (
            <>
              {ride.seatsAvailable > 0 && ride.status === 'SCHEDULED' && (
                <Select label="Seats" value={String(seats)} onChange={(e) => setSeats(Number(e.target.value))} options={Array.from({ length: maxSeats }, (_, i) => ({ value: String(i + 1), label: `${i + 1} seat${i ? 's' : ''}` }))} />
              )}
              {!bookingCheck.canBook && (
                <Alert tone="warning" icon={CreditCard} title={bookingCheck.message} action={action && <Button as={Link} to={action.to} size="sm">{action.label}</Button>} />
              )}
              <Button size="lg" className="w-full" disabled={!bookingCheck.canBook} loading={book.isPending} onClick={() => book.mutate()}>
                Book {seats} seat{seats > 1 ? 's' : ''} · {formatCurrency(yourPrice.total)}
              </Button>
              <p className="text-xs text-slate-500">Uses {seats} ride{seats > 1 ? 's' : ''} from your plan. Free cancellation until {RULES.freeCancelCutoffHours} hours before departure.</p>
            </>
          )}
        </div>
      </Card>

      <Modal
        open={Boolean(booked)}
        onClose={() => navigate('/app/rider/bookings')}
        title="Booking confirmed!"
        size="sm"
        footer={<Button onClick={() => navigate('/app/rider/bookings')}>Go to my bookings</Button>}
      >
        {booked && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {booked.booking.seats} seat(s) booked for {formatCurrency(booked.booking.fare.total)}. You have {booked.ridesLeft} ride(s) left in your plan.
            </p>
            <PinDisplay pin={booked.booking.pin} />
          </div>
        )}
      </Modal>
    </div>
  );
}

function DriverView({ data }) {
  const ride = { ...data.ride, bookings: data.bookings };
  const active = data.bookings.filter((b) => !b.status.startsWith('CANCELLED'));
  return (
    <Card>
      <CardHeader title="Bookings" subtitle={`${active.reduce((s, b) => s + b.seats, 0)} of ${ride.seatsOffered} seats booked`} />
      {active.length === 0 ? (
        <p className="text-sm text-slate-500">No bookings yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {active.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
              <span className="min-w-0">
                <span className="block font-medium text-slate-800">{b.rider?.name || 'Rider'}</span>
                <span className="text-xs text-slate-500">
                  {b.seats} seat(s) · {formatCurrency(b.fare.total)} {b.rider?.phone ? `· ${b.rider.phone}` : ''}
                </span>
              </span>
              <StatusBadge status={b.boarded && b.status === 'CONFIRMED' ? 'STARTED' : b.status} label={b.boarded && b.status === 'CONFIRMED' ? 'On board' : undefined} />
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4">
        <DriverRideActions ride={ride} />
      </div>
    </Card>
  );
}

export default function RideDetailsPage() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const [seats, setSeats] = useState(Number(sp.get('seats') || 1));
  const query = useRide(id, seats);

  return (
    <>
      <button type="button" onClick={() => window.history.back()} className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
      </button>
      <h1 className="mb-4 text-2xl font-semibold tracking-tight text-slate-900">Ride details</h1>
      <QueryState query={query} skeleton={<div className="grid gap-6 lg:grid-cols-[1fr_360px]"><Skeleton className="h-96" /><Skeleton className="h-72" /></div>} errorTitle="This ride could not be loaded">
        {(data) => {
          const { ride } = data;
          return (
            <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
              <div className="min-w-0 space-y-6">
                <Card>
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                    <RouteSummary pickup={ride.pickup} drop={ride.drop} departureAt={ride.departureAt} route={ride.route} />
                    <div className="flex flex-col items-end gap-1">
                      <StatusBadge status={ride.status} />
                      {ride.hidden && <Badge tone="red">On hold</Badge>}
                    </div>
                  </div>
                  <RouteMap pickup={ride.pickup} drop={ride.drop} geometry={ride.route.geometry} height="h-72 sm:h-96" />
                </Card>
                <Card>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {ride.driver && (
                      <div>
                        <p className="text-xs text-slate-500">Driver</p>
                        <p className="font-medium text-slate-900">{ride.driver.name}</p>
                        <RatingStars value={ride.driver.rating?.average} count={ride.driver.rating?.count} size="sm" />
                      </div>
                    )}
                    <div>
                      <p className="text-xs text-slate-500">Vehicle</p>
                      <p className="flex items-center gap-1.5 font-medium text-slate-900">
                        <Car className="h-4 w-4 text-slate-500" aria-hidden="true" />
                        {ride.vehicle.make} {ride.vehicle.model} {ride.vehicle.color ? `(${ride.vehicle.color})` : ''}
                      </p>
                      <p className="text-sm text-slate-500">
                        {humanize(ride.vehicle.type)} · {ride.vehicle.vehicleNumber}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Seats</p>
                      <p className="flex items-center gap-1.5 font-medium text-slate-900">
                        <Users className="h-4 w-4 text-slate-500" aria-hidden="true" />
                        {ride.seatsAvailable} of {ride.seatsOffered} left
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Fare</p>
                      <p className="font-medium text-slate-900">{formatCurrency(ride.fare.perSeat)} per seat</p>
                    </div>
                  </div>
                  {ride.notes && (
                    <p className="mt-4 flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                      <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      {ride.notes}
                    </p>
                  )}
                  {ride.cancelReason && <p className="mt-3 text-sm text-red-700">Cancelled by the driver: {ride.cancelReason}</p>}
                </Card>
              </div>
              <div>{data.viewer === 'DRIVER' ? <DriverView data={data} /> : <RiderView data={data} seats={seats} setSeats={setSeats} />}</div>
            </div>
          );
        }}
      </QueryState>
    </>
  );
}
