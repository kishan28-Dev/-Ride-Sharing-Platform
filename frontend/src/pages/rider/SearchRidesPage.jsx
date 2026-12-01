/**
 * Rider: search rides. The search is kept in the URL (?pickupLat=...), so the
 * browser back button returns to the same results.
 * Results: list + map. Clicking a card highlights that ride's route on the map.
 */
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, MapIcon, List, Car, CreditCard, Users } from 'lucide-react';
import { useSearchRides } from '../../hooks/useQueries';
import { Card, Button, Input, Select, PageHeader, EmptyState, ErrorState, SkeletonList, Alert, Pagination, Badge } from '../../components/ui';
import PlaceSearchInput from '../../components/map/PlaceSearchInput';
import RouteMap from '../../components/map/RouteMap';
import RideMarkers from '../../components/map/RideMarkers';
import RatingStars from '../../components/shared/RatingStars';
import { VEHICLE_TYPES, RULES } from '../../utils/constants';
import { formatCurrency, formatTime, formatDistance, toDateInput } from '../../utils/format';

const num = (v) => (v === null || v === '' || v === undefined ? undefined : Number(v));

/** Read the search from the URL. */
function readParams(sp) {
  const pickup = sp.get('pickupLat') ? { lat: num(sp.get('pickupLat')), lng: num(sp.get('pickupLng')), address: sp.get('pickup') || 'Pickup' } : null;
  const drop = sp.get('dropLat') ? { lat: num(sp.get('dropLat')), lng: num(sp.get('dropLng')), address: sp.get('drop') || 'Drop' } : null;
  return {
    pickup,
    drop,
    date: sp.get('date') || toDateInput(),
    seats: sp.get('seats') || '1',
    maxPrice: sp.get('maxPrice') || '',
    timeFrom: sp.get('timeFrom') || '',
    timeTo: sp.get('timeTo') || '',
    vehicleType: sp.get('vehicleType') || '',
    radiusKm: sp.get('radiusKm') || String(RULES.searchRadiusKm.default),
    sort: sp.get('sort') || 'time',
    page: Number(sp.get('page') || 1),
  };
}

function ResultCard({ ride, index, selected, onSelect, seats }) {
  return (
    <Card padding="p-4" className={`cursor-pointer transition-shadow ${selected ? 'ring-2 ring-amber-400' : 'hover:shadow-md'}`} onClick={() => onSelect(ride.id)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${selected ? 'bg-amber-500' : 'bg-brand-700'}`}>{index}</span>
          <div className="min-w-0">
            <p className="font-semibold text-slate-900">{formatTime(ride.departureAt)}</p>
            <p className="truncate text-sm text-slate-700">{ride.pickup.address}</p>
            <p className="truncate text-sm text-slate-500">→ {ride.drop.address}</p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-lg font-semibold text-slate-900">{formatCurrency(ride.yourPrice.total)}</p>
          {ride.yourPrice.discount > 0 && <p className="text-xs text-slate-400 line-through">{formatCurrency(ride.yourPrice.gross)}</p>}
          <p className="text-xs text-slate-500">{seats > 1 ? `${seats} seats` : 'per seat'}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
        <span>{ride.driver?.name}</span>
        <RatingStars value={ride.driver?.rating?.average} count={ride.driver?.rating?.count} size="sm" />
        <span className="flex items-center gap-1">
          <Car className="h-3.5 w-3.5" aria-hidden="true" /> {ride.vehicle.make} {ride.vehicle.model}
        </span>
        <span className="flex items-center gap-1">
          <Users className="h-3.5 w-3.5" aria-hidden="true" /> {ride.seatsAvailable} left
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          Walk {formatDistance(ride.match.pickupDistanceKm)} to pickup · {formatDistance(ride.match.dropDistanceKm)} from drop · ride {formatDistance(ride.route.distanceKm)}
        </p>
        {ride.withinPlanDistance === false && <Badge tone="amber">Over your plan's distance</Badge>}
      </div>
      <div className="mt-3 flex justify-end">
        <Button as={Link} to={`/app/rides/${ride.id}?seats=${seats}`} size="sm" onClick={(e) => e.stopPropagation()}>
          View & book
        </Button>
      </div>
    </Card>
  );
}

export default function SearchRidesPage() {
  const [sp, setSp] = useSearchParams();
  const current = readParams(sp);
  const [form, setForm] = useState(current);
  const [showFilters, setShowFilters] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [formError, setFormError] = useState('');

  // API params come only from the URL (what was actually searched)
  const apiParams = useMemo(() => {
    if (!current.pickup || !current.drop) return null;
    const p = {
      pickupLat: current.pickup.lat,
      pickupLng: current.pickup.lng,
      dropLat: current.drop.lat,
      dropLng: current.drop.lng,
      date: current.date,
      seats: current.seats,
      radiusKm: current.radiusKm,
      sort: current.sort,
      page: current.page,
      limit: 10,
    };
    for (const k of ['maxPrice', 'timeFrom', 'timeTo', 'vehicleType']) if (current[k]) p[k] = current[k];
    return p;
  }, [sp]); // eslint-disable-line react-hooks/exhaustive-deps

  const query = useSearchRides(apiParams);
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  function writeParams(values, page = 1) {
    const next = new URLSearchParams();
    next.set('pickupLat', values.pickup.lat);
    next.set('pickupLng', values.pickup.lng);
    next.set('pickup', values.pickup.address);
    next.set('dropLat', values.drop.lat);
    next.set('dropLng', values.drop.lng);
    next.set('drop', values.drop.address);
    for (const k of ['date', 'seats', 'maxPrice', 'timeFrom', 'timeTo', 'vehicleType', 'radiusKm', 'sort']) if (values[k]) next.set(k, values[k]);
    if (page > 1) next.set('page', page);
    setSp(next);
    setSelectedId(null);
  }

  function submit(e) {
    e.preventDefault();
    if (!form.pickup || !form.drop) {
      setFormError('Choose both a pickup and a drop place');
      return;
    }
    setFormError('');
    writeParams(form);
  }

  const data = query.data;
  const rides = data?.items || [];

  return (
    <>
      <PageHeader title="Find a ride" subtitle={`Rides whose pickup and drop are within ${current.radiusKm} km of yours.`} />

      <Card as="form" onSubmit={submit} className="mb-6" noValidate>
        <div className="grid gap-3 md:grid-cols-2">
          <PlaceSearchInput label="From" value={form.pickup} onSelect={(p) => setForm((f) => ({ ...f, pickup: p }))} dotColor="bg-emerald-600" placeholder="Where are you starting?" />
          <PlaceSearchInput label="To" value={form.drop} onSelect={(p) => setForm((f) => ({ ...f, drop: p }))} dotColor="bg-red-600" placeholder="Where are you going?" />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-[1fr_1fr_auto_auto]">
          <Input label="Date" type="date" min={toDateInput()} value={form.date} onChange={set('date')} />
          <Select label="Seats" value={form.seats} onChange={set('seats')} options={Array.from({ length: RULES.maxSeatsPerBooking }, (_, i) => ({ value: String(i + 1), label: `${i + 1}` }))} />
          <div className="flex items-end">
            <Button variant="secondary" icon={SlidersHorizontal} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters} className="w-full">
              Filters
            </Button>
          </div>
          <div className="flex items-end">
            <Button type="submit" icon={Search} className="w-full" loading={query.isFetching && Boolean(apiParams)}>
              Search
            </Button>
          </div>
        </div>
        {showFilters && (
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 md:grid-cols-5">
            <Input label="Max price (₹)" type="number" min="1" inputMode="numeric" value={form.maxPrice} onChange={set('maxPrice')} />
            <Input label="From time" type="time" value={form.timeFrom} onChange={set('timeFrom')} />
            <Input label="To time" type="time" value={form.timeTo} onChange={set('timeTo')} />
            <Select label="Vehicle" value={form.vehicleType} onChange={set('vehicleType')} placeholder="Any" options={VEHICLE_TYPES.map((t) => ({ value: t.value, label: t.label }))} />
            <Select
              label="Walking distance"
              value={form.radiusKm}
              onChange={set('radiusKm')}
              options={[1, 2, 3, 5, 10].map((km) => ({ value: String(km), label: `Within ${km} km` }))}
            />
          </div>
        )}
        {formError && <p className="mt-3 text-sm text-red-600" role="alert">{formError}</p>}
      </Card>

      {!apiParams ? (
        <EmptyState icon={Search} title="Where do you want to go?" message="Enter your pickup and drop places to see rides on your route." />
      ) : query.isPending ? (
        <SkeletonList rows={3} height="h-36" />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={query.refetch} retrying={query.isFetching} />
      ) : (
        <>
          {data.plan ? (
            <p className="mb-4 text-sm text-slate-600">
              Your {data.plan.code.toLowerCase()} plan: <b>{data.plan.ridesLeft}</b> rides left · {data.plan.discountPercent}% off · rides up to {data.plan.maxDistancePerRideKm} km.
            </p>
          ) : (
            <div className="mb-4">
              <Alert tone="warning" icon={CreditCard} title="You have no active plan" action={<Button as={Link} to="/app/rider/plans" size="sm">See plans</Button>}>
                You can look at rides, but you need a plan to book one.
              </Alert>
            </div>
          )}

          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-slate-700" aria-live="polite">
              {data.total} ride{data.total === 1 ? '' : 's'} found
            </p>
            <div className="flex items-center gap-2">
              <Select
                aria-label="Sort by"
                value={current.sort}
                onChange={(e) => writeParams({ ...current, sort: e.target.value })}
                options={[
                  { value: 'time', label: 'Earliest first' },
                  { value: 'price', label: 'Cheapest first' },
                  { value: 'distance', label: 'Closest first' },
                ]}
              />
              <Button variant="secondary" size="md" className="lg:hidden" icon={showMap ? List : MapIcon} onClick={() => setShowMap((s) => !s)}>
                {showMap ? 'List' : 'Map'}
              </Button>
            </div>
          </div>

          {rides.length === 0 ? (
            <EmptyState
              icon={Car}
              title="No rides on this route"
              message="Try another date or time, more walking distance, or remove filters."
              action={<Button variant="secondary" onClick={() => writeParams({ ...current, radiusKm: '10', maxPrice: '', timeFrom: '', timeTo: '', vehicleType: '' })}>Widen the search</Button>}
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-[1fr_420px]">
              <div className={`space-y-3 ${showMap ? 'hidden lg:block' : ''}`}>
                {rides.map((ride, i) => (
                  <ResultCard key={ride.id} ride={ride} index={(current.page - 1) * 10 + i + 1} selected={ride.id === selectedId} onSelect={setSelectedId} seats={Number(current.seats)} />
                ))}
                <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => writeParams(current, p)} disabled={query.isFetching} />
              </div>
              <div className={`${showMap ? '' : 'hidden lg:block'}`}>
                <div className="lg:sticky lg:top-20">
                  <RouteMap pickup={current.pickup} drop={current.drop} height="h-[60vh] lg:h-[calc(100vh-7rem)]" fitTo={[[current.pickup.lat, current.pickup.lng], [current.drop.lat, current.drop.lng], ...rides.map((r) => [r.pickup.lat, r.pickup.lng])]}>
                    <RideMarkers rides={rides} selectedId={selectedId} onSelect={setSelectedId} />
                  </RouteMap>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
