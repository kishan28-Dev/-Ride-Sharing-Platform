/** After the E2E run: stop the stack that global-setup started (the whole process tree). */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { PID_FILE } from './paths.js';

export default async function globalTeardown() {
  if (!fs.existsSync(PID_FILE)) return;
  const pids = fs.readFileSync(PID_FILE, 'utf8').trim().split(','); // backend, frontend
  for (const pid of pids) {
    try {
      if (process.platform === 'win32') execSync(`taskkill /pid ${pid} /T /F`, { stdio: 'ignore' });
      else process.kill(-Number(pid), 'SIGTERM');
    } catch {
      // already stopped
    }
  }
  fs.rmSync(PID_FILE, { force: true });
}
