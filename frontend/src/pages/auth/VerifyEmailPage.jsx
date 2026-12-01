/**
 * Opened from the email link: /verify-email?token=...
 * Calls the API once (the ref stops React's development double-run from
 * sending the one-time token twice).
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle } from 'lucide-react';
import { AuthCard } from '../../components/layout/PublicLayout';
import { Button, Spinner } from '../../components/ui';
import { authApi } from '../../api/authApi';
import { getErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const { isAuthenticated, reloadSession } = useAuth();
  const [state, setState] = useState(token ? { status: 'loading' } : { status: 'error', message: 'This link has no token. Open the link from your email again.' });
  const sent = useRef(false);

  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true;
    authApi
      .verifyEmail(token)
      .then(() => {
        setState({ status: 'done' });
        if (isAuthenticated) reloadSession().catch(() => {}); // update the status in the token
      })
      .catch((error) => setState({ status: 'error', message: getErrorMessage(error) }));
  }, [token, isAuthenticated, reloadSession]);

  return (
    <AuthCard title="Email verification">
      {state.status === 'loading' && (
        <p className="flex items-center gap-3 text-sm text-slate-600">
          <Spinner /> Verifying your email…
        </p>
      )}
      {state.status === 'done' && (
        <div className="text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" aria-hidden="true" />
          <p className="mt-3 font-medium text-slate-900">Your email is verified!</p>
          <p className="mt-1 text-sm text-slate-500">Next: verify your phone number.</p>
          <Button as={Link} to={isAuthenticated ? '/app/verification' : '/login'} className="mt-6 w-full">
            {isAuthenticated ? 'Continue' : 'Log in to continue'}
          </Button>
        </div>
      )}
      {state.status === 'error' && (
        <div className="text-center">
          <XCircle className="mx-auto h-12 w-12 text-red-500" aria-hidden="true" />
          <p className="mt-3 font-medium text-slate-900">We could not verify your email</p>
          <p className="mt-1 text-sm text-slate-500">{state.message}</p>
          <Button as={Link} to={isAuthenticated ? '/app/verification' : '/login'} variant="secondary" className="mt-6 w-full">
            {isAuthenticated ? 'Send a new link' : 'Log in to get a new link'}
          </Button>
        </div>
      )}
    </AuthCard>
  );
}
