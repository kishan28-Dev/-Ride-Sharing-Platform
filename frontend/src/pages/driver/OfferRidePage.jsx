/**
 * Driver: offer a ride.
 * Choose an ACTIVE vehicle -> pickup/drop on the map -> date, time, seats,
 * optional repeat days. The fare preview (OSRM route + fare per seat) loads
 * as soon as both points and the vehicle are chosen.
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Car, IndianRupee, Route as RouteIcon, Repeat } from 'lucide-react';
import { useMyVehicles } from '../../hooks/useQueries';
import { keys } from '../../hooks/queryKeys';
import { rideApi } from '../../api/rideApi';
import { getErrorMessage, getFieldErrors } from '../../api/client';
import { Card, CardHeader, Button, Input, Select, Textarea, PageHeader, QueryState, EmptyState, Skeleton, Alert, SkeletonList } from '../../components/ui';
import LocationPicker from '../../components/map/LocationPicker';
import { WEEKDAYS } from '../../utils/constants';
import { formatCurrency, formatDistance, formatDuration, toDateInput, fromIstInput, dayjs } from '../../utils/format';
import { toastError } from '../../utils/forms';

function FarePreview({ preview }) {
  if (preview.isFetching && !preview.data) return <Skeleton className="h-24 w-full" />;
  if (preview.isError) return <Alert tone="error">{getErrorMessage(preview.error)}</Alert>;
  if (!preview.data) return <p className="text-sm text-slate-500">Choose a vehicle, pickup and drop to see the fare.</p>;
  const { route, fare } = preview.data;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Distance</p>
          <p className="font-semibold text-slate-900">{formatDistance(route.distanceKm)}</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Time</p>
          <p className="font-semibold text-slate-900">{formatDuration(route.durationMin)}</p>
        </div>
        <div className="rounded-xl bg-brand-50 p-3">
          <p className="text-xs text-brand-800">Fare / seat</p>
          <p className="font-semibold text-brand-900">{formatCurrency(fare.perSeat)}</p>
        </div>
      </div>
      <p className="text-xs text-slate-500">
        {formatCurrency(fare.baseFare)} base + {fare.distanceKm} km × {formatCurrency(fare.perKmRate)}/km. Riders get their plan discount on top.
        {route.source === 'ESTIMATE' && ' Routing service unavailable - distance is estimated.'}
      </p>
    </div>
  );
}

export default function OfferRidePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const vehiclesQuery = useMyVehicles();
  const [places, setPlaces] = useState({ pickup: null, drop: null });
  const [form, setForm] = useState({ vehicleId: '', date: toDateInput(dayjs().add(1, 'day')), time: '09:00', seats: '1', recurringDays: [], notes: '' });
  const [errors, setErrors] = useState({});

  const activeVehicles = vehiclesQuery.data?.vehicles.filter((v) => v.status === 'ACTIVE') || [];
  const vehicleId = form.vehicleId || activeVehicles[0]?.id || '';
  const vehicle = activeVehicles.find((v) => v.id === vehicleId);

  const previewKey = places.pickup && places.drop && vehicleId ? [places.pickup.lat, places.pickup.lng, places.drop.lat, places.drop.lng, vehicleId] : null;
  const preview = useQuery({
    queryKey: ['fare-preview', previewKey],
    queryFn: () => rideApi.farePreview({ pickup: places.pickup, drop: places.drop, vehicleId }),
    enabled: Boolean(previewKey) && places.pickup.address !== 'Finding address…' && places.drop.address !== 'Finding address…',
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const offer = useMutation({
    mutationFn: rideApi.offer,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: keys.rides.all });
      toast.success(data.count > 1 ? `${data.count} rides created for the next 2 weeks` : 'Ride offered!');
      navigate('/app/driver/rides');
    },
    onError: (error) => {
      const fieldErrors = Object.fromEntries(getFieldErrors(error).map((e) => [e.field.split('.')[0], e.message]));
      setErrors(fieldErrors);
      toastError(error);
    },
  });

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const toggleDay = (day) =>
    setForm((f) => ({ ...f, recurringDays: f.recurringDays.includes(day) ? f.recurringDays.filter((d) => d !== day) : [...f.recurringDays, day] }));

  function submit(e) {
    e.preventDefault();
    const departure = fromIstInput(form.date, form.time); // the driver types Indian time
    const next = {};
    if (!places.pickup) next.pickup = 'Choose a pickup point';
    if (!places.drop) next.drop = 'Choose a drop point';
    if (!departure.isValid()) next.departureAt = 'Choose a date and time';
    else if (departure.isBefore(dayjs().add(15, 'minute'))) next.departureAt = 'Departure must be at least 15 minutes from now';
    setErrors(next);
    if (Object.keys(next).length) return;
    offer.mutate({
      vehicleId,
      pickup: places.pickup,
      drop: places.drop,
      departureAt: departure.toISOString(),
      seats: Number(form.seats),
      recurringDays: form.recurringDays,
      notes: form.notes.trim() || undefined,
    });
  }

  return (
    <>
      <PageHeader title="Offer a ride" subtitle="Share the empty seats on your daily route." />
      <QueryState
        query={vehiclesQuery}
        skeleton={<SkeletonList rows={2} height="h-40" />}
        isEmpty={() => activeVehicles.length === 0}
        empty={
          <EmptyState
            icon={Car}
            title="You need an ACTIVE vehicle"
            message="A vehicle becomes active when its RC, insurance and PUC are approved by an admin."
            action={
              <Button as={Link} to="/app/driver/vehicles">
                Go to my vehicles
              </Button>
            }
          />
        }
      >
        {() => (
          <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_360px]" noValidate>
            <Card>
              <CardHeader icon={RouteIcon} title="Route" subtitle="Type an address or click on the map" />
              <LocationPicker value={places} onChange={setPlaces} geometry={preview.data?.route.geometry} errors={errors} />
            </Card>

            <div className="space-y-6">
              <Card>
                <div className="space-y-4">
                  <Select
                    label="Vehicle"
                    value={vehicleId}
                    onChange={set('vehicleId')}
                    options={activeVehicles.map((v) => ({ value: v.id, label: `${v.make} ${v.model} (${v.vehicleNumber})` }))}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <Input label="Date" type="date" min={toDateInput()} max={toDateInput(dayjs().add(30, 'day'))} value={form.date} onChange={set('date')} error={errors.departureAt} />
                    <Input label="Time" type="time" value={form.time} onChange={set('time')} />
                  </div>
                  <Select
                    label="Seats to offer"
                    value={form.seats}
                    onChange={set('seats')}
                    options={Array.from({ length: vehicle?.maxOfferSeats || 1 }, (_, i) => ({ value: String(i + 1), label: `${i + 1} seat${i ? 's' : ''}` }))}
                    error={errors.seats}
                    hint={vehicle ? `Up to ${vehicle.maxOfferSeats} (vehicle seats minus yours)` : undefined}
                  />
                  <fieldset>
                    <legend className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700">
                      <Repeat className="h-4 w-4" aria-hidden="true" /> Repeat every (optional)
                    </legend>
                    <div className="flex flex-wrap gap-1.5">
                      {WEEKDAYS.map((day) => {
                        const on = form.recurringDays.includes(day);
                        return (
                          <button
                            key={day}
                            type="button"
                            aria-pressed={on}
                            onClick={() => toggleDay(day)}
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ring-1 ${on ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-600 ring-slate-300 hover:bg-slate-50'}`}
                          >
                            {day.slice(0, 2)}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {form.recurringDays.length ? 'Rides are created on these days for the next 2 weeks, at the same time.' : 'Leave empty for a one-time ride.'}
                    </p>
                  </fieldset>
                  <Textarea label="Notes for riders" rows={2} placeholder="AC car, no smoking, small luggage only" value={form.notes} onChange={set('notes')} maxLength={300} />
                </div>
              </Card>

              <Card>
                <CardHeader icon={IndianRupee} title="Fare preview" />
                <FarePreview preview={preview} />
              </Card>

              <Button type="submit" size="lg" className="w-full" loading={offer.isPending}>
                Offer ride
              </Button>
            </div>
          </form>
        )}
      </QueryState>
    </>
  );
}
