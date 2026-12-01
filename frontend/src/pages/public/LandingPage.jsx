/**
 * Landing page: what RideShare is, how it works, plans (live from the API), call to action.
 */
import { Link } from 'react-router-dom';
import { ShieldCheck, ScanText, Route, Leaf, UserPlus, Search, Car, Check } from 'lucide-react';
import { usePlans } from '../../hooks/useQueries';
import { Button, Card, Skeleton, ErrorState } from '../../components/ui';
import { formatCurrency } from '../../utils/format';

const STEPS = [
  { icon: UserPlus, title: 'Sign up & get verified', text: 'Verify your email, phone and a government ID. Every user is checked before their first ride.' },
  { icon: Search, title: 'Find a ride on your route', text: 'Search by pickup, drop and time. We match rides that start and end close to you.' },
  { icon: Car, title: 'Ride with a PIN', text: 'Share your 4-digit PIN with the driver to start the trip. Rate each other after the ride.' },
];

const FEATURES = [
  { icon: ScanText, title: 'AI-verified vehicles', text: 'RC, insurance and PUC are read by OCR + AI and checked against the rules before an admin approves them.' },
  { icon: ShieldCheck, title: 'Safety first', text: 'ID-verified members, ride PINs and incident reports handled within a fixed time limit.' },
  { icon: Route, title: 'Fair, transparent fares', text: 'A small base fare + per-km rate, with your plan discount applied automatically.' },
  { icon: Leaf, title: 'Fewer cars on the road', text: 'Share the empty seats of your daily commute and cut traffic and pollution.' },
];

function PlansPreview() {
  const plans = usePlans();
  if (plans.isPending) return <div className="grid gap-4 md:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-64" />)}</div>;
  if (plans.isError) return <ErrorState error={plans.error} title="Plans could not be loaded" onRetry={plans.refetch} />;
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {plans.data.plans.map((plan) => {
        const popular = plan.code === 'STANDARD';
        return (
          <Card key={plan.id} className={`relative flex flex-col ${popular ? 'ring-2 ring-brand-600' : ''}`}>
            {popular && <span className="absolute -top-3 left-5 rounded-full bg-brand-700 px-3 py-0.5 text-xs font-semibold text-white">Most popular</span>}
            <h3 className="text-lg font-semibold text-slate-900">{plan.name}</h3>
            <p className="text-sm text-slate-500">{plan.description}</p>
            <p className="mt-4">
              <span className="text-3xl font-bold text-slate-900">{formatCurrency(plan.price)}</span>
              <span className="text-sm text-slate-500"> / {plan.periodDays} days</span>
            </p>
            <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-600">
              {[`${plan.ridesPerMonth} rides`, `Rides up to ${plan.maxDistancePerRideKm} km`, plan.discountPercent ? `${plan.discountPercent}% off every fare` : 'Standard fares'].map((f) => (
                <li key={f} className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-brand-600" aria-hidden="true" />
                  {f}
                </li>
              ))}
            </ul>
            <Button as={Link} to="/register" variant={popular ? 'primary' : 'secondary'} className="mt-6">
              Get started
            </Button>
          </Card>
        );
      })}
    </div>
  );
}

export default function LandingPage() {
  return (
    <>
      <section className="bg-gradient-to-b from-brand-50 to-slate-50">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
          <div>
            <p className="mb-3 inline-flex rounded-full bg-brand-100 px-3 py-1 text-xs font-semibold text-brand-800">Carpooling for offices, colleges and cities</p>
            <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">Your daily commute, shared.</h1>
            <p className="mt-4 text-lg text-slate-600">
              Drivers offer the empty seats on their daily route. Riders book them with a simple monthly plan. Every person and vehicle is verified - with AI help.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button as={Link} to="/register" size="lg">
                Start commuting
              </Button>
              <Button as={Link} to="/register" size="lg" variant="secondary" icon={Car}>
                Offer your seats
              </Button>
            </div>
          </div>
          <Card className="hidden md:block">
            <p className="mb-4 text-sm font-semibold text-slate-900">Every ride on RideShare has</p>
            <ul className="space-y-3">
              {[
                [ShieldCheck, 'An ID-verified driver and rider', 'Email, phone and government ID checked'],
                [ScanText, 'An AI-checked vehicle', 'RC, insurance and PUC read and validated'],
                [Car, 'A 4-digit ride PIN', 'The trip starts only with the right rider'],
              ].map(([Icon, title, text]) => (
                <li key={title} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-sm font-medium text-slate-800">{title}</span>
                    <span className="block text-xs text-slate-500">{text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-center text-2xl font-semibold text-slate-900">How it works</h2>
        <ol className="mt-10 grid gap-6 md:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-700 text-white">
                <Icon className="h-7 w-7" aria-hidden="true" />
              </span>
              <p className="mt-4 text-sm font-semibold text-brand-700">Step {i + 1}</p>
              <h3 className="mt-1 font-semibold text-slate-900">{title}</h3>
              <p className="mt-2 text-sm text-slate-600">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-white py-16">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title}>
              <Icon className="h-8 w-8 text-brand-700" aria-hidden="true" />
              <h3 className="mt-3 font-semibold text-slate-900">{title}</h3>
              <p className="mt-1 text-sm text-slate-600">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-center text-2xl font-semibold text-slate-900">Simple monthly plans</h2>
        <p className="mb-10 mt-2 text-center text-slate-600">Pick the plan that fits your commute. Upgrade any time.</p>
        <PlansPreview />
      </section>

      <section className="bg-brand-800">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-14 text-center">
          <h2 className="text-2xl font-semibold text-white">Ready to share your next ride?</h2>
          <Button as={Link} to="/register" size="lg" variant="secondary">
            Create a free account
          </Button>
        </div>
      </section>
    </>
  );
}
