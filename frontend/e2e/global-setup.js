/**
 * Before the E2E run: seed demo data into the E2E databases, create sample
 * files, start the whole stack on the E2E ports and wait until every service is UP.
 * Everything the stack prints goes to e2e/.logs/stack.log (the tests read the
 * email link and the OTP from it).
 */
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { BACKEND, FRONTEND, LOG_FILE, PID_FILE, E2E_ENV, E2E, APP_URL, API_URL } from './paths.js';

async function isUp(url) {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

async function waitFor(check, what, timeoutMs = 120_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`E2E setup: timed out waiting for ${what}. See ${LOG_FILE}`);
}

async function allServicesUp() {
  try {
    const res = await fetch(`${API_URL}/health/services`);
    return res.ok && !(await res.text()).includes('"DOWN"');
  } catch {
    return false;
  }
}

export default async function globalSetup() {
  if ((await isUp(`${API_URL}/health`)) || (await isUp(APP_URL))) {
    throw new Error(`The E2E ports (${API_URL}, ${APP_URL}) are already in use - is another E2E run still going?`);
  }
  const env = { ...process.env, ...E2E_ENV };

  console.log('[e2e] seeding demo data into the rs_e2e_* databases...');
  execSync('npm run seed:demo', { cwd: BACKEND, stdio: 'inherit', env });
  execSync('npm run demo:files -- "Arjun Mehta" MH12XY4321', { cwd: BACKEND, stdio: 'inherit', env });

  fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
  const log = fs.openSync(LOG_FILE, 'w');
  console.log(`[e2e] starting backend + app, output in ${LOG_FILE}`);
  const options = { shell: true, stdio: ['ignore', log, log], env };
  const backend = spawn('npm start', { ...options, cwd: BACKEND });
  const frontend = spawn(`npm run dev -- --port ${E2E.client} --strictPort`, { ...options, cwd: FRONTEND });
  fs.writeFileSync(PID_FILE, [backend.pid, frontend.pid].join(','));

  await waitFor(allServicesUp, 'all backend services to be UP');
  await waitFor(() => isUp(APP_URL), `the React app on ${APP_URL}`);
  console.log('[e2e] stack is up');
}
