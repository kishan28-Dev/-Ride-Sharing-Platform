import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { Mail, Lock } from 'lucide-react';
import { AuthCard } from '../../components/layout/PublicLayout';
import { Button, Input } from '../../components/ui';
import { useAuth, homePath, resolveMode } from '../../context/AuthContext';
import { loginSchema } from '../../validation/schemas';
import { handleFormError } from '../../utils/forms';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values) {
    try {
      const user = await login(values);
      toast.success(`Welcome back, ${user.name.split(' ')[0]}!`);
      // Go back to the page the user wanted, or to their home page
      navigate(location.state?.from?.pathname || homePath(resolveMode(user)), { replace: true });
    } catch (error) {
      handleFormError(error, setError);
    }
  }

  return (
    <AuthCard
      title="Log in"
      subtitle="Welcome back to RideShare"
      footer={
        <>
          New here?{' '}
          <Link to="/register" className="font-medium text-brand-700 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input label="Email" type="email" autoComplete="email" leftIcon={Mail} {...register('email')} error={errors.email?.message} />
        <Input label="Password" type="password" autoComplete="current-password" leftIcon={Lock} {...register('password')} error={errors.password?.message} />
        <div className="text-right">
          <Link to="/forgot-password" className="text-sm font-medium text-brand-700 hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" className="w-full" loading={isSubmitting}>
          Log in
        </Button>
      </form>
    </AuthCard>
  );
}
