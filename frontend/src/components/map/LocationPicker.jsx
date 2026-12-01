/**
 * Pick pickup + drop: type an address (autocomplete) OR click on the map.
 * The radio buttons choose which point a map click sets.
 *   value = { pickup: { address, lat, lng } | null, drop: ... }
 */
import { useState } from 'react';
import { ArrowDownUp } from 'lucide-react';
import PlaceSearchInput from './PlaceSearchInput';
import RouteMap from './RouteMap';
import { reverseGeocode } from '../../api/geoApi';

export default function LocationPicker({ value, onChange, geometry, errors = {}, mapHeight = 'h-72 sm:h-80', pickupLabel = 'Pickup', dropLabel = 'Drop' }) {
  const [clickSets, setClickSets] = useState(value.pickup ? 'drop' : 'pickup');

  async function onMapClick({ lat, lng }) {
    const field = clickSets;
    onChange({ ...value, [field]: { address: 'Finding address…', lat, lng } });
    const address = await reverseGeocode(lat, lng);
    onChange({ ...value, [field]: { address, lat, lng } });
    if (field === 'pickup' && !value.drop) setClickSets('drop');
  }

  const swap = () => onChange({ pickup: value.drop, drop: value.pickup });

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <PlaceSearchInput label={pickupLabel} value={value.pickup} onSelect={(p) => onChange({ ...value, pickup: p })} error={errors.pickup} dotColor="bg-emerald-600" placeholder="e.g. Hinjewadi Phase 1" />
        <button type="button" onClick={swap} className="hidden h-10 w-10 items-center justify-center rounded-lg text-slate-500 ring-1 ring-slate-300 hover:bg-slate-50 sm:flex" aria-label="Swap pickup and drop">
          <ArrowDownUp className="h-4 w-4 sm:rotate-90" />
        </button>
        <PlaceSearchInput label={dropLabel} value={value.drop} onSelect={(p) => onChange({ ...value, drop: p })} error={errors.drop} dotColor="bg-red-600" placeholder="e.g. Shivajinagar" />
      </div>

      <fieldset className="flex flex-wrap items-center gap-4 text-sm text-slate-600">
        <legend className="sr-only">A map click sets</legend>
        <span>Click on the map to set:</span>
        {['pickup', 'drop'].map((f) => (
          <label key={f} className="flex cursor-pointer items-center gap-1.5">
            <input type="radio" name="clickSets" value={f} checked={clickSets === f} onChange={() => setClickSets(f)} className="accent-brand-700" />
            {f === 'pickup' ? 'Pickup' : 'Drop'}
          </label>
        ))}
      </fieldset>

      <RouteMap pickup={value.pickup} drop={value.drop} geometry={geometry} onMapClick={onMapClick} height={mapHeight} />
    </div>
  );
}
