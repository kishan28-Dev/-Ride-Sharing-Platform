/**
 * Who is logged in. This is the ONLY global state in the app (no Redux);
 * all server data lives in React Query.
 *
 *  status: 'loading' (restoring the session on start) | 'authenticated' | 'guest'
 *  user:   the profile from the backend ({ id, name, roles, status, ... })
 *  mode:   'RIDER' | 'DRIVER' | 'ADMIN' - which menu is shown. A user with both
 *          rider and driver roles can switch in the top bar.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { refreshSession, setAccessToken, setSessionExpiredHandler } from '../api/client';
import { authApi } from '../api/authApi';
import { ROLES } from '../utils/constants';

const AuthContext = createContext(null);
const MODE_KEY = 'rideshare.mode'; // only a UI preference, never a token

function readSavedMode() {
  try {
    return localStorage.getItem(MODE_KEY);
  } catch {
    return null;
  }
}

/** Which menu to show for this user. */
export function resolveMode(user, preferred) {
  if (!user) return null;
  if (user.roles.includes(ROLES.ADMIN)) return ROLES.ADMIN;
  if (preferred && user.roles.includes(preferred)) return preferred;
  return user.roles.includes(ROLES.RIDER) ? ROLES.RIDER : ROLES.DRIVER;
}

/** Landing page after login for each mode. */
export function homePath(mode) {
  if (mode === ROLES.ADMIN) return '/app/admin';
  if (mode === ROLES.DRIVER) return '/app/driver/rides';
  return '/app/rider/search';
}

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState({ status: 'loading', user: null });
  const [preferredMode, setPreferredMode] = useState(readSavedMode);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  /** Save what login / register / refresh returned: { user, accessToken } */
  const applySession = useCallback((session) => {
    if (session.accessToken) setAccessToken(session.accessToken);
    setAuth({ status: 'authenticated', user: session.user });
  }, []);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setAuth({ status: 'guest', user: null });
    queryClient.clear(); // never show the previous user's data
  }, [queryClient]);

  // On app start: try to restore the session ONCE with the refresh cookie.
  // (In development React runs effects twice; refreshSession() shares one request.)
  useEffect(() => {
    let cancelled = false;
    refreshSession()
      .then((session) => !cancelled && applySession(session))
      .catch(() => !cancelled && setAuth({ status: 'guest', user: null }));
    return () => {
      cancelled = true;
    };
  }, [applySession]);

  // When a refresh fails in the middle of using the app -> back to login
  useEffect(() => {
    setSessionExpiredHandler(() => {
      clearSession();
      toast.error('Your session has expired. Please log in again.', { id: 'session-expired' });
      navigate('/login', { replace: true });
    });
  }, [clearSession, navigate]);

  const login = useCallback(async (credentials) => {
    const session = await authApi.login(credentials);
    applySession(session);
    return session.user;
  }, [applySession]);

  const register = useCallback(async (body) => {
    const session = await authApi.register(body);
    applySession(session);
    return session.user;
  }, [applySession]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      clearSession();
      navigate('/login', { replace: true });
    }
  }, [clearSession, navigate]);

  /** Get a fresh token + profile (after a verification step or role change). */
  const reloadSession = useCallback(async () => {
    const session = await refreshSession();
    applySession(session);
    return session.user;
  }, [applySession]);

  /** Update the profile shown in the UI (e.g. after editing the name). */
  const updateUser = useCallback((user) => setAuth((prev) => ({ ...prev, user })), []);

  const setMode = useCallback((mode) => {
    setPreferredMode(mode);
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      /* storage blocked - the choice just won't be remembered */
    }
  }, []);

  const value = useMemo(() => {
    const mode = resolveMode(auth.user, preferredMode);
    return {
      ...auth,
      isAuthenticated: auth.status === 'authenticated',
      isVerified: auth.user?.status === 'VERIFIED',
      hasRole: (role) => Boolean(auth.user?.roles.includes(role)),
      mode,
      setMode,
      login,
      register,
      logout,
      applySession,
      reloadSession,
      updateUser,
    };
  }, [auth, preferredMode, setMode, login, register, logout, applySession, reloadSession, updateUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
