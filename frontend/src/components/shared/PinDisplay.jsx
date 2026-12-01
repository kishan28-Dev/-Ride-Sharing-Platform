/** The rider's 4-digit ride PIN, shown big so it can be read out to the driver. */
import { KeyRound } from 'lucide-react';

export default function PinDisplay({ pin }) {
  if (!pin) return null;
  return (
    <div className="flex items-center gap-3 rounded-xl bg-brand-50 p-3 ring-1 ring-brand-200">
      <KeyRound className="h-5 w-5 text-brand-700" aria-hidden="true" />
      <div>
        <p className="text-xs font-medium text-brand-800">Ride PIN - tell it to the driver to start the ride</p>
        <p className="font-mono text-2xl font-bold tracking-[0.4em] text-brand-900" aria-label={`PIN ${pin.split('').join(' ')}`}>
          {pin}
        </p>
      </div>
    </div>
  );
}
