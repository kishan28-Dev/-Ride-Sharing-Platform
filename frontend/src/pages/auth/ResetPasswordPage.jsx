import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { AuthCard } from '../../components/layout/PublicLayout';
import { Button, Input, Alert } from '../../components/ui';
import { authApi } from '../../api/authApi';
import { resetPasswordSchema } from '../../validation/schemas';
import { handleFormError } from '../../utils/forms';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const navigate = useNavigate();
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(resetPasswordSchema) });

  async function onSubmit({ password }) {
    try {
      await authApi.resetPassword({ token, password });
      toast.success('Password changed. Please log in with your new password.');
      navigate('/login', { replace: true });
    } catch (error) {
      handleFormError(error, setError);
    }
  }

  return (
    <AuthCard title="Choose a new password" subtitle="You will be logged out on all devices.">
      {!token ? (
        <Alert tone="error" title="This link is incomplete">
          Open the link from your email again, or <Link to="/forgot-password" className="font-medium underline">request a new one</Link>.
        </Alert>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Input label="New password" type="password" autoComplete="new-password" hint="At least 8 characters with a letter and a number" {...register('password')} error={errors.password?.message} />
          <Input label="Confirm new password" type="password" autoComplete="new-password" {...register('confirmPassword')} error={errors.confirmPassword?.message} />
          <Button type="submit" className="w-full" loading={isSubmitting}>
            Change password
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
