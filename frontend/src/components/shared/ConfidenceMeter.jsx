/**
 * AI confidence score 0-100 as a bar: red < 50, amber < 70, green >= 70
 * (70 = the backend's minimum for AI_PASSED). role="meter" for screen readers.
 */
export default function ConfidenceMeter({ score, label = 'AI confidence' }) {
  if (score === null || score === undefined) {
    return <p className="text-sm text-slate-500">{label}: not available</p>;
  }
  const color = score >= 70 ? 'bg-emerald-500' : score >= 50 ? 'bg-amber-500' : 'bg-red-500';
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-sm">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="font-semibold text-slate-900">{score}/100</span>
      </div>
      <div role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score} aria-label={label} className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${Math.max(2, score)}%` }} />
      </div>
    </div>
  );
}
