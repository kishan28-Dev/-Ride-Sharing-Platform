import { Link } from 'react-router-dom';
import { CarFront } from 'lucide-react';

export default function Logo({ to = '/', className = '' }) {
  return (
    <Link to={to} className={`inline-flex items-center gap-2 font-semibold text-slate-900 ${className}`}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-700 text-white">
        <CarFront className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="text-lg tracking-tight">
        Ride<span className="text-brand-700">Share</span>
      </span>
    </Link>
  );
}
