import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MailCheck } from 'lucide-react';
import { AuthCard } from '../../components/layout/PublicLayout';
import { Button, Input, Alert } from '../../components/ui';
import { authApi } from '../../api/authApi';
import { forgotPasswordSchema } from '../../validation/schemas';
import { handleFormError } from '../../utils/forms';

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(forgotPasswordSchema) });

  async function onSubmit({ email }) {
    try {
      await authApi.forgotPassword(email);
      setSent(true);
    } catch (error) {
      handleFormError(error, setError);
    }
  }

  return (
    <AuthCard
      title="Forgot your password?"
      subtitle="Enter your email and we will send you a reset link."
      footer={
        <Link to="/login" className="font-medium text-brand-700 hover:underline">
          Back to log in
        </Link>
      }
    >
      {sent ? (
        <Alert tone="success" icon={MailCheck} title="Check your inbox">
          If an account exists for this email, a reset link is on its way. It is valid for 60 minutes.
        </Alert>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Input label="Email" type="email" autoComplete="email" {...register('email')} error={errors.email?.message} />
          <Button type="submit" className="w-full" loading={isSubmitting}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
