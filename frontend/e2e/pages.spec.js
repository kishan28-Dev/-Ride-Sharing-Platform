/**
 * Opens every main page as each role at desktop (1366 px) and mobile (375 px)
 * width, saves a full-page screenshot in e2e-screenshots/<width>/ and checks:
 *   - no JS errors, console errors, failed requests or 5xx answers
 *   - the page is not blank (main has real content, no endless skeleton)
 *   - nothing sticks out sideways (no horizontal scroll)
 *   - maps load at least one tile (pages with a map)
 * Runs after demo-flow (it needs the data that test created).
 */
import { test, expect } from '@playwright/test';
import { ADMIN, DEMO_PASSWORD, login, watchPage, screenshot, istDate } from './helpers.js';

const VIEWPORTS = [
  { name: 'desktop-1366', width: 1366, height: 768 },
  { name: 'mobile-375', width: 375, height: 812 },
];

const ROLES = [
  {
    role: 'public',
    pages: [
      ['landing', '/'],
      ['login', '/login'],
      ['register', '/register'],
      ['forgot-password', '/forgot-password'],
      ['not-found', '/no-such-page'],
    ],
  },
  {
    role: 'rider',
    email: 'vikram.rider@demo.rideshare.local',
    pages: [
      // the seeded ride Hinjewadi -> Shivajinagar tomorrow 09:00 (results + map)
      ['search', `/app/rider/search?pickupLat=18.5913&pickupLng=73.7389&dropLat=18.5308&dropLng=73.8475&pickup=Hinjewadi&drop=Shivajinagar&seats=1&date=${istDate({ days: 1 })}`, { map: true }],
      ['bookings', '/app/rider/bookings'],
      ['ride-details', '/app/rider/bookings', { open: 'main a[href^="/app/rides/"]', prepare: (page) => page.getByRole('tab', { name: 'Completed' }).click() }],
      ['incident-detail', '/app/incidents', { open: 'main a[href^="/app/incidents/"]:not([href$="/new"])' }],
      ['plans', '/app/rider/plans'],
      ['billing', '/app/rider/billing'],
      ['incidents', '/app/incidents'],
      ['report-incident', '/app/incidents/new'],
      ['verification', '/app/verification'],
      ['profile', '/app/profile'],
    ],
  },
  {
    role: 'driver',
    email: 'rahul.driver@demo.rideshare.local',
    mode: 'DRIVER',
    pages: [
      ['rides', '/app/driver/rides'],
      ['offer', '/app/driver/offer', { map: true }],
      ['vehicles', '/app/driver/vehicles'],
      ['vehicle-documents', '/app/driver/vehicles', { open: 'main a[href^="/app/driver/vehicles/"]:not([href$="/new"])' }],
      ['add-vehicle', '/app/driver/vehicles/new'],
      ['earnings', '/app/driver/earnings'],
    ],
  },
  {
    role: 'admin',
    email: ADMIN.email,
    password: ADMIN.password,
    pages: [
      ['dashboard', '/app/admin'],
      ['id-checks', '/app/admin/verifications'],
      ['id-review', '/app/admin/verifications', { open: 'main tbody tr' }],
      ['documents', '/app/admin/documents'],
      // after the demo flow nothing is pending any more: open an approved one
      ['document-review', '/app/admin/documents', { open: 'main tbody tr', prepare: (page) => page.getByLabel('Review', { exact: true }).selectOption('APPROVED') }],
      ['incidents', '/app/admin/incidents'],
      ['incident-ticket', '/app/admin/incidents', { open: 'main tbody tr' }],
      ['users', '/app/admin/users'],
      ['plans', '/app/admin/plans'],
    ],
  },
];

for (const vp of VIEWPORTS) {
  for (const { role, email, password, mode, pages } of ROLES) {
    test(`${role} pages at ${vp.width}px`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, timezoneId: 'Asia/Kolkata', locale: 'en-IN' });
      if (mode) await context.addInitScript((m) => window.localStorage.setItem('rideshare.mode', m), mode);
      const page = await context.newPage();
      const watcher = watchPage(page, `${role}@${vp.width}`);
      if (email) await login(page, email, password || DEMO_PASSWORD);

      const layoutProblems = [];
      for (const [name, url, opts = {}] of pages) {
        await page.goto(url);
        await page.waitForLoadState('networkidle');
        let listText = null; // text of the list page we open a detail page from
        if (opts.open) {
          // detail pages: open the first item of the list
          if (opts.prepare) {
            await opts.prepare(page);
            await page.waitForLoadState('networkidle');
          }
          const link = page.locator(opts.open).first();
          const found = await link.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true).catch(() => false);
          if (!found) {
            layoutProblems.push(`${name}: nothing to open on ${url}`);
            continue;
          }
          listText = await page.evaluate(() => (document.querySelector('main') || document.body).innerText.trim());
          await link.click();
          await page.waitForURL((u) => u.pathname !== new URL(url, 'http://x').pathname);
          await page.waitForLoadState('networkidle');
        }
        // Wait until THIS page has real content and no loading skeleton. (With React
        // Router's startTransition the previous page stays visible while a lazy page
        // loads, so we also wait for the text to differ from the list we came from.)
        await expect
          .poll(
            () =>
              page.evaluate((before) => {
                const main = document.querySelector('main') || document.body;
                const text = main.innerText.trim();
                return text.length > 40 && text !== before && !main.querySelector('.animate-pulse');
              }, listText),
            { timeout: 20_000 }
          )
          .toBe(true)
          .catch(() => {});
        // Wait until loading skeletons are gone (an endless skeleton = a broken page)
        await expect(page.locator('[aria-label="Loading"], .animate-pulse').first()).toBeHidden({ timeout: 20_000 }).catch(() => layoutProblems.push(`${name}: still loading after 20 s`));
        if (opts.map) {
          // On phones the search results show as a list first; the "Map" button switches
          const mapToggle = page.getByRole('button', { name: 'Map', exact: true });
          if (await mapToggle.isVisible()) await mapToggle.click();
          await expect(page.locator('.leaflet-container').first()).toBeVisible();
          await expect(page.locator('.leaflet-tile-loaded').first()).toBeVisible({ timeout: 20_000 }).catch(() => layoutProblems.push(`${name}: map tiles did not load`));
        }
        const check = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          text: (document.querySelector('main') || document.body).innerText.trim(),
          url: location.pathname,
        }));
        if (check.overflow > 1) layoutProblems.push(`${name}: page is ${check.overflow}px wider than the screen`);
        if (check.text.length < 40) layoutProblems.push(`${name}: page looks blank (${check.url}: "${check.text.slice(0, 80)}")`);
        await screenshot(page, vp.name, `${role}-${name}`);
      }
      await context.close();
      const all = [...watcher.problems, ...layoutProblems];
      expect(all, all.join('\n')).toEqual([]);
    });
  }
}
