/**
 * Phone OTP: 6 boxes, 60-second resend timer and "tries left" - all values
 * come from the backend (GET /users/me/verification -> otp).
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Smartphone, ArrowLeft } from 'lucide-react';
import { useVerification } from '../../hooks/useQueries';
import { useCountdown } from '../../hooks/useUtils';
import { keys } from '../../hooks/queryKeys';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../api/authApi';
import { getErrorMessage } from '../../api/client';
import { Card, Button, Alert, SkeletonList, ErrorState } from '../../components/ui';
import OtpInput from '../../components/shared/OtpInput';
import { toastError } from '../../utils/forms';

export default function VerifyPhonePage() {
  const { user, applySession } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const verification = useVerification();
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const otpState = verification.data?.otp;
  const resendIn = useCountdown(otpState?.resendAfterSeconds);

  const send = useMutation({
    mutationFn: authApi.sendOtp,
    onSuccess: () => {
      toast.success(`Code sent to ${user.phone}`);
      setOtp('');
      setError('');
      queryClient.invalidateQueries({ queryKey: keys.verification });
    },
    onError: toastError,
  });

  const verify = useMutation({
    mutationFn: () => authApi.verifyOtp(otp),
    onSuccess: (session) => {
      applySession(session); // new token with status PHONE_VERIFIED
      queryClient.invalidateQueries({ queryKey: keys.verification });
      toast.success('Phone number verified');
      navigate('/app/verification');
    },
    onError: (err) => {
      setError(getErrorMessage(err)); // e.g. "Wrong OTP. 2 tries left"
      setOtp('');
      queryClient.invalidateQueries({ queryKey: keys.verification });
    },
  });

  const back = (
    <Link to="/app/verification" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Verification
    </Link>
  );

  if (verification.isPending) return <SkeletonList rows={2} />;
  if (verification.isError) return <ErrorState error={verification.error} onRetry={verification.refetch} />;

  const steps = verification.data.steps;
  const emailDone = steps.find((s) => s.key === 'EMAIL')?.done;
  const phoneDone = steps.find((s) => s.key === 'PHONE')?.done;
  const noTriesLeft = otpState?.active && otpState.attemptsLeft === 0;

  return (
    <div className="mx-auto max-w-md">
      {back}
      <Card className="text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
          <Smartphone className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-3 text-xl font-semibold text-slate-900">Verify your phone</h1>

        {phoneDone ? (
          <Alert tone="success" title="Your phone is already verified" />
        ) : !emailDone ? (
          <div className="mt-4">
            <Alert tone="warning" title="Verify your email first">
              Open the link we emailed to {user.email}, then come back here.
            </Alert>
          </div>
        ) : (
          <>
            <p className="mt-1 text-sm text-slate-500">
              {otpState?.active ? `Enter the 6-digit code sent to ${user.phone}. It is valid for 5 minutes.` : `We will send a 6-digit code to ${user.phone}.`}
            </p>

            {otpState?.active && (
              <form
                className="mt-6 space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (otp.length === 6) verify.mutate();
                }}
              >
                <OtpInput value={otp} onChange={(v) => { setOtp(v); setError(''); }} disabled={verify.isPending || noTriesLeft} invalid={Boolean(error)} />
                {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
                {!error && <p className="text-xs text-slate-500">{otpState.attemptsLeft} {otpState.attemptsLeft === 1 ? 'try' : 'tries'} left</p>}
                <Button type="submit" className="w-full" loading={verify.isPending} disabled={otp.length !== 6 || noTriesLeft}>
                  Verify
                </Button>
              </form>
            )}

            <div className="mt-4">
              {resendIn > 0 ? (
                <p className="text-sm text-slate-500">You can request a new code in {resendIn} s</p>
              ) : (
                <Button variant={otpState?.active ? 'link' : 'primary'} className={otpState?.active ? '' : 'w-full'} onClick={() => send.mutate()} loading={send.isPending}>
                  {otpState?.active ? 'Send a new code' : 'Send code'}
                </Button>
              )}
            </div>
            <p className="mt-4 text-xs text-slate-400">Development: the code is printed in the user-service terminal (mock SMS).</p>
          </>
        )}
      </Card>
    </div>
  );
}
