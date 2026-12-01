/**
 * Verification steps: email -> phone OTP -> ID upload -> admin approval.
 * The current step is highlighted and has its action button.
 * Used on the Verification page and by <VerifiedGuard>.
 */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Check, Mail, Smartphone, IdCard, ShieldCheck, Loader2, Ban } from 'lucide-react';
import { useVerification } from '../../hooks/useQueries';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../api/authApi';
import { Card, Button, Alert, SkeletonList, ErrorState } from '../ui';
import StatusBadge from './StatusBadge';
import { toastError } from '../../utils/forms';
import { humanize } from '../../utils/format';

const ICONS = { EMAIL: Mail, PHONE: Smartphone, ID_UPLOAD: IdCard, ADMIN_APPROVAL: ShieldCheck };

function StepAction({ step, data }) {
  const { user } = useAuth();
  const resend = useMutation({ mutationFn: authApi.resendVerificationEmail, onSuccess: () => toast.success('Verification email sent'), onError: toastError });

  if (step === 'EMAIL') {
    return (
      <div className="mt-3 space-y-3">
        <p className="text-sm text-slate-600">
          We sent a link to <b>{user.email}</b>. Open it to verify your email (valid for 24 hours).
        </p>
        <Button size="sm" variant="secondary" onClick={() => resend.mutate()} loading={resend.isPending}>
          Resend email
        </Button>
      </div>
    );
  }
  if (step === 'PHONE') {
    return (
      <div className="mt-3 space-y-3">
        <p className="text-sm text-slate-600">We will send a 6-digit code to {user.phone}.</p>
        <Button as={Link} to="/app/verify-phone" size="sm">
          Verify phone
        </Button>
      </div>
    );
  }
  if (step === 'ID_UPLOAD') {
    return (
      <div className="mt-3 space-y-3">
        {data.status === 'REJECTED' && (
          <Alert tone="error" title="Your ID was rejected">
            {data.idVerification?.rejectionReason || 'Please upload a clear photo of a valid ID.'}
          </Alert>
        )}
        <p className="text-sm text-slate-600">Upload a clear photo of your Aadhaar, driving licence or PAN. We keep only the last 4 digits of the number.</p>
        <Button as={Link} to="/app/verification/id" size="sm">
          {data.status === 'REJECTED' ? 'Upload again' : 'Upload ID'}
        </Button>
      </div>
    );
  }
  // ADMIN_APPROVAL
  const ai = data.idVerification?.aiStatus;
  return (
    <div className="mt-3 space-y-2 text-sm text-slate-600">
      {ai === 'PROCESSING' ? (
        <p className="flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-brand-700" aria-hidden="true" /> Our AI is checking your ID…
        </p>
      ) : (
        <p>Your {humanize(data.idVerification?.docType)} (ending {data.idVerification?.idLast4}) is waiting for an admin. This page updates by itself.</p>
      )}
      {ai && <StatusBadge status={ai} />}
    </div>
  );
}

export default function VerificationProgress() {
  const query = useVerification();
  const { isVerified, reloadSession } = useAuth();
  const data = query.data;

  // When the admin approves, get a fresh token so VERIFIED-only pages open
  useEffect(() => {
    if (data?.isVerified && !isVerified) reloadSession().catch(() => {});
  }, [data?.isVerified, isVerified, reloadSession]);

  if (query.isPending) return <SkeletonList rows={4} height="h-16" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;

  if (data.status === 'SUSPENDED') {
    return (
      <Alert tone="error" icon={Ban} title="Your account is suspended">
        {data.suspension?.reason || 'Contact support for help.'}
      </Alert>
    );
  }
  if (data.isVerified) {
    return (
      <Alert tone="success" icon={ShieldCheck} title="You are verified">
        You can book and offer rides.
      </Alert>
    );
  }

  return (
    <Card padding="p-0">
      <ol className="divide-y divide-slate-100">
        {data.steps.map((step, index) => {
          const current = step.key === data.currentStep;
          const Icon = step.done ? Check : ICONS[step.key];
          return (
            <li key={step.key} className={`flex gap-4 p-5 ${current ? 'bg-brand-50/60' : ''}`} aria-current={current ? 'step' : undefined}>
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                  step.done ? 'bg-emerald-500 text-white' : current ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-semibold ${current ? 'text-brand-800' : step.done ? 'text-slate-700' : 'text-slate-500'}`}>
                  Step {index + 1}: {step.label}
                  {step.done && <span className="ml-2 text-xs font-normal text-emerald-700">Done</span>}
                </p>
                {current && <StepAction step={step.key} data={data} />}
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
