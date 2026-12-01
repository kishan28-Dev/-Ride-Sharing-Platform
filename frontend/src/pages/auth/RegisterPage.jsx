import { Link, useNavigate } from 'react-router-dom';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { Search, Car } from 'lucide-react';
import { AuthCard } from '../../components/layout/PublicLayout';
import { Button, Input } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { registerSchema } from '../../validation/schemas';
import { handleFormError } from '../../utils/forms';

const ROLE_OPTIONS = [
  { value: 'RIDER', label: 'Find rides', text: 'Book seats with a monthly plan', icon: Search },
  { value: 'DRIVER', label: 'Offer rides', text: 'Share empty seats in your car', icon: Car },
];

export default function RegisterPage() {
  const { register: registerUser, setMode } = useAuth();
  const navigate = useNavigate();
  const { register, control, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { roles: ['RIDER'] },
  });

  async function onSubmit({ confirmPassword, ...values }) {
    try {
      await registerUser(values);
      if (values.roles.length === 1) setMode(values.roles[0]);
      toast.success('Account created! Check your email to verify it.');
      navigate('/app/verification', { replace: true });
    } catch (error) {
      handleFormError(error, setError);
    }
  }

  return (
    <AuthCard
      title="Create your account"
      subtitle="It takes a minute. You will verify your email, phone and ID next."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-brand-700 hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input label="Full name (as on your ID)" autoComplete="name" required {...register('name')} error={errors.name?.message} />
        <Input label="Email" type="email" autoComplete="email" required {...register('email')} error={errors.email?.message} />
        <Input label="Mobile number" type="tel" inputMode="numeric" autoComplete="tel" placeholder="98765 43210" required {...register('phone')} error={errors.phone?.message} />
        <Input label="Password" type="password" autoComplete="new-password" hint="At least 8 characters with a letter and a number" required {...register('password')} error={errors.password?.message} />
        <Input label="Confirm password" type="password" autoComplete="new-password" required {...register('confirmPassword')} error={errors.confirmPassword?.message} />

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-slate-700">I want to</legend>
          <Controller
            control={control}
            name="roles"
            render={({ field }) => (
              <div className="grid gap-2 sm:grid-cols-2">
                {ROLE_OPTIONS.map(({ value, label, text, icon: Icon }) => {
                  const checked = field.value.includes(value);
                  return (
                    <label key={value} className={`flex cursor-pointer gap-3 rounded-xl p-3 ring-1 ${checked ? 'bg-brand-50 ring-brand-600' : 'ring-slate-300 hover:bg-slate-50'}`}>
                      <input
                        type="checkbox"
                        className="mt-1 accent-brand-700"
                        checked={checked}
                        onChange={() => field.onChange(checked ? field.value.filter((r) => r !== value) : [...field.value, value])}
                      />
                      <span>
                        <span className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                          {label}
                        </span>
                        <span className="text-xs text-slate-500">{text}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          />
          {errors.roles && <p className="mt-1 text-xs text-red-600">{errors.roles.message}</p>}
        </fieldset>

        <Button type="submit" className="w-full" loading={isSubmitting}>
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}
