/**
 * Report an incident:
 *   1. pick the ride (the backend says which bookings are still inside the
 *      2-day reporting window, and why the others are not)
 *   2. what happened (type -> sets the SLA) + description
 *   3. up to 3 photos (optional)
 * Opened from a booking/ride card with ?bookingId=... the ride is pre-selected.
 */
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft, Route as RouteIcon, X, Clock } from 'lucide-react';
import { incidentApi } from '../../api/incidentApi';
import { useEligibleBookings } from '../../hooks/useQueries';
import { keys } from '../../hooks/queryKeys';
import { Card, CardHeader, Button, Select, Textarea, FileUpload, PageHeader, QueryState, EmptyState, SkeletonList, Alert } from '../../components/ui';
import StatusBadge from '../../components/shared/StatusBadge';
import { incidentSchema } from '../../validation/schemas';
import { INCIDENT_TYPES, INCIDENT_PHOTOS, INCIDENT_REPORTING_WINDOW_DAYS } from '../../utils/constants';
import { formatDateTime } from '../../utils/format';
import { handleFormError } from '../../utils/forms';

function BookingOption({ booking, selected, onSelect }) {
  const disabled = !booking.canReport;
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-xl p-3 ring-1 transition-colors ${
        selected ? 'bg-brand-50 ring-brand-500' : 'ring-slate-200 hover:bg-slate-50'
      } ${disabled ? 'cursor-not-allowed opacity-60 hover:bg-transparent' : ''}`}
    >
      <input type="radio" name="booking" className="mt-1 accent-brand-700" checked={selected} disabled={disabled} onChange={() => onSelect(booking.id)} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-medium text-slate-900">
            {booking.ride.pickup} → {booking.ride.drop}
          </span>
          <StatusBadge status={booking.status} />
        </span>
        <span className="mt-0.5 block text-xs text-slate-500">
          {formatDateTime(booking.ride.departureAt)} · you were the {booking.role === 'RIDER' ? 'rider' : 'driver'}
          {booking.ride.vehicleNumber ? ` · ${booking.ride.vehicleNumber}` : ''}
        </span>
        {booking.canReport && booking.windowEndsAt && (
          <span className="mt-1 flex items-center gap-1 text-xs text-amber-700">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Report before {formatDateTime(booking.windowEndsAt)}
          </span>
        )}
        {!booking.canReport && <span className="mt-1 block text-xs text-slate-500">{booking.reason}</span>}
      </span>
    </label>
  );
}

export default function ReportIncidentPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const bookings = useEligibleBookings();
  const [photos, setPhotos] = useState([]);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(incidentSchema), defaultValues: { bookingId: params.get('bookingId') || '', type: '', description: '' } });
  const bookingId = watch('bookingId');
  const type = watch('type');

  const create = useMutation({
    mutationFn: (values) => incidentApi.create({ ...values, photos }),
    onSuccess: ({ incident }) => {
      toast.success(`Ticket #${incident.ticketId} created. Our team will get back to you.`);
      queryClient.invalidateQueries({ queryKey: keys.incidents.all });
      navigate(`/app/incidents/${incident.id}`, { replace: true });
    },
    onError: (error) => handleFormError(error, setError),
  });

  const selectedType = INCIDENT_TYPES.find((t) => t.value === type);

  return (
    <>
      <PageHeader
        back={
          <Link to="/app/incidents" className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Help & safety
          </Link>
        }
        title="Report an incident"
        subtitle={`You can report a ride while it is in progress or up to ${INCIDENT_REPORTING_WINDOW_DAYS} days after it ended.`}
      />

      <Alert tone="error" title="In an emergency, call 112 first">
        This form is not monitored around the clock. For danger to life, contact the police or an ambulance right away.
      </Alert>

      <form onSubmit={handleSubmit((values) => create.mutate(values))} className="mt-6 grid gap-6 lg:grid-cols-5" noValidate>
        {/* min-w-0: grid columns may shrink below their content, so long route names truncate on phones */}
        <Card className="min-w-0 lg:col-span-3">
          <CardHeader icon={RouteIcon} title="1. Which ride?" subtitle="Your rides from the last few days" />
          <QueryState
            query={bookings}
            skeleton={<SkeletonList rows={3} height="h-16" />}
            isEmpty={(d) => d.bookings.length === 0}
            empty={<EmptyState icon={RouteIcon} title="No recent rides" message={`Only rides from the last ${INCIDENT_REPORTING_WINDOW_DAYS} days can be reported.`} />}
          >
            {(data) => (
              <div className="space-y-2" role="radiogroup" aria-label="Ride">
                {data.bookings.map((b) => (
                  <BookingOption key={b.id} booking={b} selected={bookingId === b.id} onSelect={(id) => setValue('bookingId', id, { shouldValidate: true })} />
                ))}
              </div>
            )}
          </QueryState>
          {errors.bookingId && <p className="mt-2 text-xs text-red-600">{errors.bookingId.message}</p>}
        </Card>

        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="2. What happened?" />
            <div className="space-y-4">
              <Select
                label="Type"
                required
                placeholder="Choose a type"
                options={INCIDENT_TYPES.map((t) => ({ value: t.value, label: t.label }))}
                error={errors.type?.message}
                hint={selectedType ? `We aim to resolve this within ${selectedType.slaHours} hours.` : undefined}
                {...register('type')}
              />
              <Textarea
                label="Description"
                required
                rows={5}
                maxLength={2000}
                placeholder="What happened, when and where? Include anything that helps us understand."
                error={errors.description?.message}
                {...register('description')}
              />
            </div>
          </Card>

          <Card>
            <CardHeader title="3. Photos (optional)" subtitle={`Up to ${INCIDENT_PHOTOS.maxCount} images, ${INCIDENT_PHOTOS.maxSizeMb} MB each`} />
            {photos.length > 0 && (
              <ul className="mb-3 space-y-2">
                {photos.map((photo, i) => (
                  <li key={`${photo.name}-${i}`} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                    <span className="truncate">{photo.name}</span>
                    <button type="button" className="rounded p-1 text-slate-500 hover:bg-slate-200" aria-label={`Remove ${photo.name}`} onClick={() => setPhotos((list) => list.filter((_, j) => j !== i))}>
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {photos.length < INCIDENT_PHOTOS.maxCount && (
              <FileUpload
                accept={INCIDENT_PHOTOS.accept}
                types={INCIDENT_PHOTOS.types}
                maxSizeMb={INCIDENT_PHOTOS.maxSizeMb}
                value={null}
                onChange={(file) => file && setPhotos((list) => [...list, file])}
                disabled={create.isPending}
              />
            )}
          </Card>

          <Button type="submit" size="lg" className="w-full" loading={create.isPending}>
            Submit report
          </Button>
        </div>
      </form>
    </>
  );
}
