/**
 * Playwright end-to-end tests (real Chromium against the real backend).
 *
 *   npm run test:e2e            (from the repo root or from frontend/, or `npx playwright test` in frontend/)
 *
 * global-setup.js seeds demo data into SEPARATE databases (rs_e2e_*), creates
 * the sample files, starts the backend + this app on separate ports (5100-5105,
 * 5273) and writes their output to e2e/.logs/stack.log - the tests read the
 * email link and the OTP from it. Your normal dev setup and data are not touched.
 * Needs: MongoDB running on localhost:27017.
 */
import { defineConfig, devices } from '@playwright/test';
import { APP_URL } from './e2e/paths.js';

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.js',
  globalTeardown: './e2e/global-teardown.js',
  fullyParallel: false,
  workers: 1, // one shared database: tests run one after another
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 20_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: APP_URL,
    ...devices['Desktop Chrome'],
    viewport: { width: 1366, height: 768 },
    timezoneId: 'Asia/Kolkata',
    locale: 'en-IN',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'demo-flow', testMatch: /demo-flow\.spec\.js/ },
    { name: 'pages', testMatch: /pages\.spec\.js/, dependencies: ['demo-flow'] },
  ],
});
