/**
 * The ONE axios instance used by every API file.
 *
 * - Access token: kept in memory only (this module + AuthContext), never in
 *   localStorage, so JavaScript injected by an attacker cannot steal it later.
 * - Refresh token: an httpOnly cookie set by the backend; the browser sends it
 *   automatically because of `withCredentials: true`.
 *
 * On a 401 the interceptor refreshes ONCE and retries. While a refresh is
 * running, every other failed request waits for the same refresh (they all
 * share one promise). This matters: the backend rotates refresh tokens, and
 * re-using an old one logs the user out everywhere (theft detection).
 */
import axios from 'axios';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({ baseURL: API_URL, withCredentials: true, timeout: 30000 });

// ---------- token kept in memory ----------
let accessToken = null;
let onSessionExpired = () => {};

export function setAccessToken(token) {
  accessToken = token;
}
export function getAccessToken() {
  return accessToken;
}
/** AuthContext registers what to do when the session cannot be refreshed. */
export function setSessionExpiredHandler(handler) {
  onSessionExpired = handler;
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

// ---------- refresh (only one at a time) ----------
let refreshPromise = null;

/** POST /auth/refresh. Concurrent callers get the SAME promise. Resolves { user, accessToken }. */
export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${API_URL}/auth/refresh`, null, { withCredentials: true, timeout: 15000 })
      .then((res) => {
        setAccessToken(res.data.data.accessToken);
        return res.data.data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

// These must never trigger a refresh (they ARE the auth calls)
const NO_REFRESH = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const isAuthCall = NO_REFRESH.some((path) => original?.url?.includes(path));

    if (status === 401 && original && !original._retried && !isAuthCall) {
      original._retried = true; // retry each request at most once
      try {
        const session = await refreshSession();
        original.headers.Authorization = `Bearer ${session.accessToken}`;
        return api(original);
      } catch (refreshError) {
        setAccessToken(null);
        onSessionExpired();
        return Promise.reject(refreshError);
      }
    }
    return Promise.reject(error);
  }
);

// ---------- helpers ----------

/** Our backend always answers { success, data }; return just `data`. */
export const unwrap = (promise) => promise.then((res) => res.data.data);

/** Human message for any error (backend `message`, network error, ...). */
export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (error?.response?.data?.message) return error.response.data.message;
  if (error?.code === 'ECONNABORTED') return 'The server took too long to answer. Please try again.';
  if (error?.message === 'Network Error') return 'Cannot reach the server. Is the backend running?';
  return fallback;
}

/** Machine-readable reason from the backend, e.g. 'NO_RIDES_LEFT'. */
export const getErrorCode = (error) => error?.response?.data?.code || null;

/** [{ field, message }] from a backend validation error. */
export const getFieldErrors = (error) => error?.response?.data?.errors || [];

export default api;
