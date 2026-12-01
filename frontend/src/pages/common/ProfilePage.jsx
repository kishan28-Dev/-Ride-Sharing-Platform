/**
 * Profile: edit name / phone (locked once verified, as the backend rules say),
 * change password, see roles and add the rider/driver role.
 */
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { UserRound, KeyRound, BadgeCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../api/authApi';
import { keys } from '../../hooks/queryKeys';
import { Card, CardHeader, Button, Input, Badge, PageHeader } from '../../components/ui';
import StatusBadge from '../../components/shared/StatusBadge';
import { profileSchema, changePasswordSchema } from '../../validation/schemas';
import { handleFormError, toastError } from '../../utils/forms';
import { formatDate, humanize } from '../../utils/format';

function ProfileForm() {
  const { user, updateUser } = useAuth();
  const nameLocked = ['ID_SUBMITTED', 'VERIFIED', 'SUSPENDED'].includes(user.status);
  const phoneLocked = user.phoneVerified;
  const { register, handleSubmit, setError, reset, formState: { errors, isSubmitting, isDirty } } = useForm({
    resolver: zodResolver(profileSchema),
    values: { name: user.name, phone: user.phone.replace(/^\+91/, '') },
  });

  async function onSubmit(values) {
    try {
      const body = {};
      if (!nameLocked && values.name !== user.name) body.name = values.name;
      if (!phoneLocked && `+91${values.phone.slice(-10)}` !== user.phone) body.phone = values.phone;
      if (!Object.keys(body).length) return;
      const { user: updated } = await authApi.updateMe(body);
      updateUser(updated);
      reset({ name: updated.name, phone: updated.phone.replace(/^\+91/, '') });
      toast.success('Profile updated');
    } catch (error) {
      handleFormError(error, setError);
    }
  }

  return (
    <Card>
      <CardHeader icon={UserRound} title="Personal details" />
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input label="Full name" disabled={nameLocked} hint={nameLocked ? 'Locked after ID submission (it must match your ID). Contact support to change it.' : undefined} {...register('name')} error={errors.name?.message} />
        <Input label="Email" value={user.email} disabled readOnly hint={user.emailVerified ? 'Verified' : 'Not verified yet'} />
        <Input label="Mobile number" disabled={phoneLocked} hint={phoneLocked ? 'Verified numbers cannot be changed.' : 'Changing it cancels any OTP already sent.'} {...register('phone')} error={errors.phone?.message} />
        <Button type="submit" loading={isSubmitting} disabled={!isDirty || (nameLocked && phoneLocked)}>
          Save changes
        </Button>
      </form>
    </Card>
  );
}

function PasswordForm() {
  const { applySession } = useAuth();
  const { register, handleSubmit, setError, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(changePasswordSchema) });

  async function onSubmit({ currentPassword, newPassword }) {
    try {
      const session = await authApi.changePassword({ currentPassword, newPassword });
      applySession(session); // other devices are logged out; this one gets a new session
      reset();
      toast.success('Password changed. Other devices were logged out.');
    } catch (error) {
      handleFormError(error, setError);
    }
  }

  return (
    <Card>
      <CardHeader icon={KeyRound} title="Change password" />
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input label="Current password" type="password" autoComplete="current-password" {...register('currentPassword')} error={errors.currentPassword?.message} />
        <Input label="New password" type="password" autoComplete="new-password" {...register('newPassword')} error={errors.newPassword?.message} />
        <Input label="Confirm new password" type="password" autoComplete="new-password" {...register('confirmPassword')} error={errors.confirmPassword?.message} />
        <Button type="submit" loading={isSubmitting}>
          Change password
        </Button>
      </form>
    </Card>
  );
}

function RolesCard() {
  const { user, applySession } = useAuth();
  const queryClient = useQueryClient();
  const addRole = useMutation({
    mutationFn: authApi.addRole,
    onSuccess: (session, role) => {
      applySession(session);
      queryClient.invalidateQueries({ queryKey: keys.verification });
      toast.success(`${humanize(role)} role added`);
    },
    onError: toastError,
  });
  const missing = ['RIDER', 'DRIVER'].filter((r) => !user.roles.includes(r));

  return (
    <Card>
      <CardHeader icon={BadgeCheck} title="Account" />
      <dl className="space-y-3 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-slate-500">Status</dt>
          <dd><StatusBadge status={user.status} /></dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-slate-500">Roles</dt>
          <dd className="flex flex-wrap justify-end gap-1">{user.roles.map((r) => <Badge key={r} tone="brand">{humanize(r)}</Badge>)}</dd>
        </div>
        {user.idVerification && (
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Government ID</dt>
            <dd>{humanize(user.idVerification.docType)} ending {user.idVerification.idLast4}</dd>
          </div>
        )}
        <div className="flex justify-between gap-4">
          <dt className="text-slate-500">Member since</dt>
          <dd>{formatDate(user.createdAt)}</dd>
        </div>
      </dl>
      {!user.roles.includes('ADMIN') && missing.length > 0 && (
        <div className="mt-5 border-t border-slate-100 pt-4">
          {missing.map((role) => (
            <Button key={role} variant="secondary" size="sm" loading={addRole.isPending && addRole.variables === role} onClick={() => addRole.mutate(role)}>
              {role === 'DRIVER' ? 'I also want to offer rides' : 'I also want to book rides'}
            </Button>
          ))}
        </div>
      )}
    </Card>
  );
}

export default function ProfilePage() {
  return (
    <>
      <PageHeader title="Profile" subtitle="Your details and security settings" />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <ProfileForm />
          <PasswordForm />
        </div>
        <div>
          <RolesCard />
        </div>
      </div>
    </>
  );
}
