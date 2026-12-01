/**
 * Address box with autocomplete (Nominatim). Accessible combobox:
 * arrow keys move through suggestions, Enter picks, Esc closes.
 */
import { useEffect, useId, useState } from 'react';
import { MapPin, Loader2 } from 'lucide-react';
import { searchPlaces } from '../../api/geoApi';
import { useDebounce } from '../../hooks/useUtils';

export default function PlaceSearchInput({ label, value, onSelect, placeholder = 'Search a place', error, dotColor = 'bg-brand-600' }) {
  const id = useId();
  const [text, setText] = useState(value?.address || '');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const debounced = useDebounce(text, 500);

  // When the place is set from outside (map click), show its address
  useEffect(() => {
    setText(value?.address || '');
  }, [value?.address]);

  useEffect(() => {
    if (!open || debounced.trim().length < 3 || debounced === value?.address) {
      setResults([]);
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    searchPlaces(debounced, controller.signal)
      .then((places) => {
        setResults(places);
        setActive(-1);
      })
      .catch(() => setResults([]))
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [debounced, open, value?.address]);

  function choose(place) {
    onSelect({ address: place.address, lat: place.lat, lng: place.lng });
    setText(place.address);
    setOpen(false);
    setResults([]);
  }

  function onKeyDown(e) {
    if (!results.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => (a + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a - 1 + results.length) % results.length);
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      choose(results[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 flex items-center gap-2 text-sm font-medium text-slate-700">
        <span className={`h-2.5 w-2.5 rounded-full ${dotColor}`} aria-hidden="true" />
        {label}
      </label>
      <div className="relative">
        <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          id={id}
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
          aria-invalid={Boolean(error) || undefined}
          autoComplete="off"
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          className={`block h-10 w-full rounded-lg border bg-white pl-9 pr-9 text-sm focus:outline-none focus:ring-2 ${
            error ? 'border-red-400 focus:ring-red-200' : 'border-slate-300 focus:border-brand-600 focus:ring-brand-100'
          }`}
        />
        {loading && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" aria-hidden="true" />}
      </div>
      {open && results.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="absolute z-[500] mt-1 max-h-64 w-full overflow-auto rounded-lg bg-white py-1 shadow-lg ring-1 ring-slate-200">
          {results.map((place, i) => (
            <li
              key={place.id}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(place)}
              className={`cursor-pointer px-3 py-2 text-sm ${i === active ? 'bg-brand-50 text-brand-900' : 'text-slate-700 hover:bg-slate-50'}`}
            >
              <span className="block font-medium">{place.address}</span>
              <span className="block truncate text-xs text-slate-500">{place.fullAddress}</span>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
