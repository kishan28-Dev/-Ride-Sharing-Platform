/**
 * Admin: subscription plans. Edit price / rides / distance / discount, or hide
 * a plan from new buyers (inactive). Changes apply to NEW purchases only -
 * running subscriptions keep the values they were bought with.
 */
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Package, Pencil } from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { useAdminPlans } from '../../hooks/useQueries';
import { keys } from '../../hooks/queryKeys';
import { Card, Button, Input, Textarea, Modal, Toggle, PageHeader, QueryState, EmptyState, Skeleton, Alert, Badge } from '../../components/ui';
import { planSchema } from '../../validation/schemas';
import { formatCurrency } from '../../utils/format';
import { handleFormError, toastError } from '../../utils/forms';

function useInvalidatePlans() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: keys.admin.plans });
    queryClient.invalidateQueries({ queryKey: keys.plans }); // the public list (landing / rider plans)
  };
}

function EditPlanModal({ plan, onClose }) {
  const invalidate = useInvalidatePlans();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(planSchema),
    defaultValues: {
      name: plan.name,
      description: plan.description || '',
      price: plan.price,
      ridesPerMonth: plan.ridesPerMonth,
      maxDistancePerRideKm: plan.maxDistancePerRideKm,
      discountPercent: plan.discountPercent,
    },
  });
  const save = useMutation({
    mutationFn: (values) => adminApi.updatePlan(plan.id, { ...values, description: values.description || undefined }),
    onSuccess: () => {
      toast.success(`${plan.name} updated`);
      invalidate();
      onClose();
    },
    onError: (error) => handleFormError(error, setError),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={`Edit ${plan.name}`}
      description="Applies to new purchases and renewals bought after this change."
      closeDisabled={save.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>Cancel</Button>
          <Button type="submit" form="plan-form" loading={save.isPending} disabled={!isDirty}>Save</Button>
        </>
      }
    >
      <form id="plan-form" onSubmit={handleSubmit((values) => save.mutate(values))} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Input label="Name" required className="sm:col-span-2" error={errors.name?.message} {...register('name')} />
        <Textarea label="Description" rows={2} className="sm:col-span-2" error={errors.description?.message} {...register('description')} />
        <Input label="Price (₹ / 30 days)" type="number" min={1} required error={errors.price?.message} {...register('price')} />
        <Input label="Rides per month" type="number" min={1} required error={errors.ridesPerMonth?.message} {...register('ridesPerMonth')} />
        <Input label="Max distance per ride (km)" type="number" min={1} required error={errors.maxDistancePerRideKm?.message} {...register('maxDistancePerRideKm')} />
        <Input label="Discount on fares (%)" type="number" min={0} max={100} required error={errors.discountPercent?.message} {...register('discountPercent')} />
      </form>
    </Modal>
  );
}

function PlanCard({ plan, onEdit }) {
  const invalidate = useInvalidatePlans();
  const toggle = useMutation({
    mutationFn: (isActive) => adminApi.updatePlan(plan.id, { isActive }),
    onSuccess: (_, isActive) => {
      toast.success(isActive ? `${plan.name} is on sale again` : `${plan.name} is hidden from new buyers`);
      invalidate();
    },
    onError: toastError,
  });

  return (
    <Card className={plan.isActive ? '' : 'opacity-75'}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900">{plan.name}</h2>
            <Badge>{plan.code}</Badge>
          </div>
          {plan.description && <p className="mt-1 text-sm text-slate-500">{plan.description}</p>}
        </div>
        <Button variant="ghost" size="sm" icon={Pencil} onClick={() => onEdit(plan)}>
          Edit
        </Button>
      </div>
      <p className="mt-4 text-3xl font-semibold text-slate-900">
        {formatCurrency(plan.price)}
        <span className="text-sm font-normal text-slate-500"> / {plan.periodDays} days</span>
      </p>
      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        {[
          ['Rides', plan.ridesPerMonth],
          ['Max km', plan.maxDistancePerRideKm],
          ['Discount', `${plan.discountPercent}%`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg bg-slate-50 py-2">
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="text-sm font-semibold text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 border-t border-slate-100 pt-4">
        <Toggle label="On sale" description={plan.isActive ? 'Riders can buy this plan' : 'Hidden from new buyers'} checked={plan.isActive} disabled={toggle.isPending} onChange={(on) => toggle.mutate(on)} />
      </div>
    </Card>
  );
}

export default function PlansAdminPage() {
  const query = useAdminPlans();
  const [editing, setEditing] = useState(null);

  return (
    <>
      <PageHeader title="Plans" subtitle="Monthly subscription plans riders can buy." />
      <div className="mb-6">
        <Alert tone="info">Changes apply to new purchases. Riders who already bought a plan keep the values they paid for until it ends.</Alert>
      </div>
      <QueryState
        query={query}
        skeleton={<div className="grid gap-4 md:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-72" />)}</div>}
        isEmpty={(d) => d.plans.length === 0}
        empty={<EmptyState icon={Package} title="No plans" message="The subscription service creates the default plans on its first start." />}
      >
        {(data) => (
          <div className="grid gap-4 md:grid-cols-3">
            {data.plans.map((plan) => (
              <PlanCard key={plan.id} plan={plan} onEdit={setEditing} />
            ))}
          </div>
        )}
      </QueryState>
      {editing && <EditPlanModal plan={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
