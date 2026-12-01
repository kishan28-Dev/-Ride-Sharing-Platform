/**
 * Stars. Read-only: <RatingStars value={4.5} />
 * Input: <RatingStars value={stars} onChange={setStars} /> (radio group, keyboard friendly)
 */
import { Star } from 'lucide-react';

export default function RatingStars({ value = 0, onChange, size = 'md', count }) {
  const px = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-8 w-8' : 'h-5 w-5';

  if (!onChange) {
    return (
      <span className="inline-flex items-center gap-1" aria-label={value ? `Rated ${value} out of 5` : 'No ratings yet'}>
        <span className="inline-flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <Star key={n} className={`${px} ${value >= n - 0.25 ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} aria-hidden="true" />
          ))}
        </span>
        {value ? <span className="text-sm font-medium text-slate-700">{Number(value).toFixed(1)}</span> : <span className="text-xs text-slate-500">New</span>}
        {count !== undefined && count > 0 && <span className="text-xs text-slate-500">({count})</span>}
      </span>
    );
  }

  return (
    <div role="radiogroup" aria-label="Your rating" className="inline-flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          onClick={() => onChange(n)}
          className="rounded p-0.5 transition-transform hover:scale-110"
        >
          <Star className={`${px} ${value >= n ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
