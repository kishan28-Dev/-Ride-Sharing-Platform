/**
 * Tests the refresh logic of the axios instance against a tiny fake backend:
 *   - many requests failing with 401 at the same time -> ONE refresh, all retried
 *   - refresh fails -> the "session expired" handler runs and the error is returned
 */
import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

const PORT = 5799;
let server;
let refreshCalls = 0;
let refreshShouldFail = false;
let validToken = 'token-2';

beforeAll(async () => {
  server = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/auth/refresh') {
      refreshCalls += 1;
      setTimeout(() => {
        if (refreshShouldFail) {
          res.statusCode = 401;
          res.end(JSON.stringify({ success: false, message: 'Session expired, please log in again' }));
        } else {
          res.end(JSON.stringify({ success: true, data: { accessToken: validToken, user: { id: 'u1', name: 'Asha' } } }));
        }
      }, 30);
      return;
    }
    if (req.headers.authorization !== `Bearer ${validToken}`) {
      res.statusCode = 401;
      res.end(JSON.stringify({ success: false, message: 'Access token expired' }));
      return;
    }
    res.end(JSON.stringify({ success: true, data: { path: req.url } }));
  });
  await new Promise((resolve) => server.listen(PORT, resolve));
});
afterAll(() => new Promise((resolve) => server.close(resolve)));
beforeEach(() => {
  refreshCalls = 0;
  refreshShouldFail = false;
  vi.resetModules();
  vi.stubEnv('VITE_API_URL', `http://localhost:${PORT}/api`);
});

async function freshClient() {
  return import('./client.js'); // new module = new in-memory token
}

describe('axios refresh interceptor', () => {
  test('3 requests with an expired token -> exactly ONE refresh, all succeed', async () => {
    const { default: api, setAccessToken, unwrap } = await freshClient();
    setAccessToken('token-1-expired');
    const results = await Promise.all([unwrap(api.get('/a')), unwrap(api.get('/b')), unwrap(api.get('/c'))]);
    expect(results.map((r) => r.path)).toEqual(['/api/a', '/api/b', '/api/c']);
    expect(refreshCalls).toBe(1);
  });

  test('refreshSession() called twice at once (React StrictMode) sends one request', async () => {
    const { refreshSession, getAccessToken } = await freshClient();
    const [a, b] = await Promise.all([refreshSession(), refreshSession()]);
    expect(a).toBe(b);
    expect(refreshCalls).toBe(1);
    expect(getAccessToken()).toBe('token-2');
  });

  test('refresh fails -> session expired handler runs once, request rejects', async () => {
    refreshShouldFail = true;
    const { default: api, setAccessToken, setSessionExpiredHandler, getErrorMessage, getAccessToken } = await freshClient();
    const expired = vi.fn();
    setSessionExpiredHandler(expired);
    setAccessToken('old');
    await expect(api.get('/x')).rejects.toSatisfy((err) => getErrorMessage(err) === 'Session expired, please log in again');
    expect(expired).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
  });

  test('a 401 from the login call itself is NOT retried with a refresh', async () => {
    const { default: api } = await freshClient();
    await expect(api.post('/auth/login', {})).rejects.toBeTruthy();
    expect(refreshCalls).toBe(0);
  });
});
