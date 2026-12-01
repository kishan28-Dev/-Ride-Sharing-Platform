/**
 * Route guards.
 *   <RequireAuth>   logged in, else -> /login (and back here after login)
 *   <GuestOnly>     login/register pages: logged-in users go to their home page
 *   <RoleGuard>     needs one of the roles (RIDER / DRIVER / ADMIN)
 *   <VerifiedGuard> needs status VERIFIED, else shows the verification progress
 */
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ShieldAlert, Car } from 'lucide-react';
import { useAuth, homePath } from '../../context/AuthContext';
import { authApi } from '../../api/authApi';
import { PageSpinner, Card, Button } from '../ui';
import { toastError } from '../../utils/forms';
import VerificationProgress from '../shared/VerificationProgress';

export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <PageSpinner label="Restoring your session…" />;
  if (status === 'guest') return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

export function GuestOnly() {
  const { status, mode, isVerified } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <PageSpinner />;
  if (status === 'authenticated') {
    // Already logged in: the page they wanted before login, else (not verified yet)
    // the verification steps, else their home page. This guard re-renders as soon as
    // register/login sets the user, so it decides the landing page for both.
    const next = location.state?.from?.pathname || (!isVerified && mode !== 'ADMIN' ? '/app/verification' : homePath(mode));
    return <Navigate to={next} replace />;
  }
  return <Outlet />;
}

export function RoleGuard({ roles }) {
  const { user, applySession, setMode } = useAuth();
  const allowed = roles.some((r) => user.roles.includes(r));

  // A rider opening driver pages can add the DRIVER role right here
  const canBecome = !allowed && roles.find((r) => r === 'DRIVER' || r === 'RIDER');
  const addRole = useMutation({
    mutationFn: () => authApi.addRole(canBecome),
    onSuccess: (session) => {
      applySession(session);
      setMode(canBecome);
      toast.success(`You can now use RideShare as a ${canBecome.toLowerCase()}`);
    },
    onError: toastError,
  });

  if (allowed) return <Outlet />;
  return (
    <Card className="mx-auto mt-8 max-w-lg text-center">
      <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-amber-500" aria-hidden="true" />
      <h1 className="text-lg font-semibold text-slate-900">This page is for {roles.map((r) => r.toLowerCase()).join(' / ')}s</h1>
      {canBecome && !user.roles.includes('ADMIN') ? (
        <>
          <p className="mt-1 text-sm text-slate-500">Add the {canBecome.toLowerCase()} role to your account to continue.</p>
          <Button className="mt-5" icon={Car} loading={addRole.isPending} onClick={() => addRole.mutate()}>
            Become a {canBecome.toLowerCase()}
          </Button>
        </>
      ) : (
        <p className="mt-1 text-sm text-slate-500">Your account does not have access to this page.</p>
      )}
    </Card>
  );
}

/** Booking and offering rides need a VERIFIED account. */
export function VerifiedGuard({ action = 'use this feature' }) {
  const { isVerified } = useAuth();
  if (isVerified) return <Outlet />;
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold text-slate-900">Verify your account first</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">For everyone's safety, you need a verified account to {action}. Finish the steps below.</p>
      <VerificationProgress />
    </div>
  );
}
