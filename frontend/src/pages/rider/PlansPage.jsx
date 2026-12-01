/**
 * Rider: plans + my subscription.
 *   - current plan highlighted, rides used / left bar, expiry date, auto-renew
 *   - Subscribe / Upgrade (pay the difference for the remaining days now)
 *   - Downgrade (starts at the next renewal - explained before confirming)
 *   - pending renewal payment (auto-renew)
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Check, CalendarClock, RefreshCw, ArrowDownCircle, PartyPopper } from 'lucide-react';
import { usePlans, useMySubscription } from '../../hooks/useQueries';
import { useCheckout } from '../../hooks/useCheckout';
import { subscriptionApi } from '../../api/subscriptionApi';
import { Card, CardHeader, Button, Badge, Toggle, Alert, PageHeader, QueryState, Skeleton, ConfirmDialog, Modal } from '../../components/ui';
import { formatCurrency, formatDate } from '../../utils/format';
import { toastError } from '../../utils/forms';

function UsageBar({ used, total }) {
  const pct = Math.min(100, Math.round((used / total) * 100));
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="text-slate-600">{used} of {total} rides used</span>
        <span className="font-semibold text-slate-900">{total - used} left</span>
      </div>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={used} aria-label="Rides used" className="h-2.5 overflow-hidden rounded-full bg-slate-200">
        <div className={`h-full rounded-full ${pct > 85 ? 'bg-amber-500' : 'bg-brand-600'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function CurrentPlan({ subscription, pendingRenewal, checkout }) {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['subscription'] });
  const autoRenew = useMutation({ mutationFn: subscriptionApi.setAutoRenew, onSuccess: invalidate, onError: toastError });
  const cancelDowngrade = useMutation({ mutationFn: subscriptionApi.cancelDowngrade, onSuccess: () => { invalidate(); toast.success('Downgrade cancelled'); }, onError: toastError });

  if (!subscription) {
    return (
      <div className="space-y-3">
        {pendingRenewal && (
          <Alert tone="warning" icon={RefreshCw} title="Your renewal is waiting for payment" action={<Button size="sm" onClick={() => checkout.open(pendingRenewal)} loading={checkout.busy}>Pay {formatCurrency(pendingRenewal.payment.amount)}</Button>}>
            Auto-renew created an order for the {pendingRenewal.payment.plan.name} plan.
          </Alert>
        )}
        <Alert tone="info" title="You have no active plan">
          Choose a plan below to start booking rides.
        </Alert>
      </div>
    );
  }
  return (
    <Card>
      <CardHeader icon={CalendarClock} title={`${subscription.plan.name} plan`} subtitle={`Active until ${formatDate(subscription.endAt)} (${subscription.daysLeft} days left)`} action={<Badge tone="green">Active</Badge>} />
      <div className="grid gap-6 md:grid-cols-2">
        <UsageBar used={subscription.ridesUsed} total={subscription.ridesPerMonth} />
        <Toggle
          label="Auto-renew"
          description="When the plan ends we create a renewal payment for you"
          checked={subscription.autoRenew}
          disabled={autoRenew.isPending}
          onChange={(v) => autoRenew.mutate(v)}
        />
      </div>
      {subscription.scheduledDowngrade && (
        <div className="mt-4">
          <Alert tone="info" icon={ArrowDownCircle} title={`Switching to ${subscription.scheduledDowngrade.name} at renewal`} action={<Button size="sm" variant="secondary" onClick={() => cancelDowngrade.mutate()} loading={cancelDowngrade.isPending}>Keep {subscription.plan.name}</Button>}>
            Your {subscription.plan.name} benefits stay until {formatDate(subscription.endAt)}.
          </Alert>
        </div>
      )}
    </Card>
  );
}

export default function PlansPage() {
  const plansQuery = usePlans();
  const subQuery = useMySubscription();
  const queryClient = useQueryClient();
  const [downgradeTo, setDowngradeTo] = useState(null);
  const [paid, setPaid] = useState(null);
  const checkout = useCheckout({ onPaid: setPaid });

  const createOrder = useMutation({
    mutationFn: subscriptionApi.createOrder,
    onSuccess: (order) => checkout.open(order),
    onError: toastError,
  });
  const downgrade = useMutation({
    mutationFn: subscriptionApi.scheduleDowngrade,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subscription'] });
      toast.success('Downgrade scheduled for your next renewal');
      setDowngradeTo(null);
    },
    onError: toastError,
  });

  const sub = subQuery.data?.subscription;

  function action(plan) {
    if (!sub) return { label: `Subscribe · ${formatCurrency(plan.price)}`, onClick: () => createOrder.mutate(plan.id) };
    if (plan.code === sub.plan.code) return { current: true };
    if (sub.scheduledDowngrade?.code === plan.code) return { label: 'Starts at renewal', disabled: true, variant: 'secondary' };
    if (plan.price > sub.plan.price) {
      // Same formula as the backend: price difference x remaining days / 30 (shown as an estimate)
      const estimate = Math.max(1, Math.round(((plan.price - sub.plan.price) * sub.daysLeft) / 30));
      return { label: `Upgrade now · about ${formatCurrency(estimate)}`, onClick: () => createOrder.mutate(plan.id) };
    }
    return { label: 'Downgrade at renewal', variant: 'secondary', onClick: () => setDowngradeTo(plan) };
  }

  return (
    <>
      <PageHeader title="Plans" subtitle="One monthly plan, many rides. Upgrade any time - you only pay the difference for the days left." />
      <div className="mb-8">
        <QueryState query={subQuery} skeleton={<Skeleton className="h-40" />}>
          {(data) => <CurrentPlan subscription={data.subscription} pendingRenewal={data.pendingRenewal} checkout={checkout} />}
        </QueryState>
      </div>

      <QueryState query={plansQuery} skeleton={<div className="grid gap-4 md:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-72" />)}</div>}>
        {(data) => (
          <div className="grid gap-4 md:grid-cols-3">
            {data.plans.map((plan) => {
              const a = subQuery.isSuccess ? action(plan) : { label: 'Loading…', disabled: true };
              const busy = (createOrder.isPending && createOrder.variables === plan.id) || (checkout.busy && !a.current);
              return (
                <Card key={plan.id} className={`flex flex-col ${a.current ? 'ring-2 ring-brand-600' : ''}`}>
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-semibold text-slate-900">{plan.name}</h2>
                    {a.current && <Badge tone="brand">Your plan</Badge>}
                  </div>
                  <p className="text-sm text-slate-500">{plan.description}</p>
                  <p className="mt-4">
                    <span className="text-3xl font-bold text-slate-900">{formatCurrency(plan.price)}</span>
                    <span className="text-sm text-slate-500"> / {plan.periodDays} days</span>
                  </p>
                  <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-600">
                    {[`${plan.ridesPerMonth} rides`, `Each ride up to ${plan.maxDistancePerRideKm} km`, plan.discountPercent ? `${plan.discountPercent}% off every fare` : 'No fare discount'].map((f) => (
                      <li key={f} className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-brand-600" aria-hidden="true" />
                        {f}
                      </li>
                    ))}
                  </ul>
                  {a.current ? (
                    <Button variant="secondary" className="mt-6" disabled>
                      Current plan
                    </Button>
                  ) : (
                    <Button className="mt-6" variant={a.variant || 'primary'} disabled={a.disabled || createOrder.isPending || checkout.busy} loading={busy && createOrder.variables === plan.id} onClick={a.onClick}>
                      {a.label}
                    </Button>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </QueryState>

      {checkout.modal}

      <ConfirmDialog
        open={Boolean(downgradeTo)}
        onClose={() => setDowngradeTo(null)}
        onConfirm={() => downgrade.mutate(downgradeTo.id)}
        loading={downgrade.isPending}
        title={`Downgrade to ${downgradeTo?.name}?`}
        message={`Nothing changes today. You keep your ${sub?.plan.name} plan until ${formatDate(sub?.endAt)}; the ${downgradeTo?.name} plan starts at your next renewal.`}
        confirmLabel="Schedule downgrade"
      />

      <Modal open={Boolean(paid)} onClose={() => setPaid(null)} size="sm" title="Payment successful" footer={<Button as={Link} to="/app/rider/billing">See invoice</Button>}>
        {paid && (
          <div className="text-center">
            <PartyPopper className="mx-auto h-10 w-10 text-brand-600" aria-hidden="true" />
            <p className="mt-3 font-medium text-slate-900">
              {paid.subscription?.plan.name} plan is active · {paid.subscription?.ridesLeft} rides left
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Paid {formatCurrency(paid.payment.amount)} · Invoice {paid.payment.invoiceNumber}
            </p>
          </div>
        )}
      </Modal>
    </>
  );
}
