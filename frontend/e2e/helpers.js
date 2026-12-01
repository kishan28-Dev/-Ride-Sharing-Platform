/**
 * Shared helpers for the E2E tests.
 */
import fs from 'node:fs';
import path from 'node:path';
import { expect } from '@playwright/test';
import { BACKEND, LOG_FILE, SCREENSHOTS } from './paths.js';

// ---------- credentials ----------
function readEnv() {
  const text = fs.readFileSync(path.join(BACKEND, '.env'), 'utf8'); // admin password
  return Object.fromEntries(
    text
      .split(/\r?\n/)
      .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
      .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
  );
}
const env = readEnv();
export const ADMIN = { email: env.ADMIN_EMAIL || 'admin@rideshare.local', password: env.ADMIN_PASSWORD };
export const DEMO_PASSWORD = 'Demo@1234';

// ---------- backend log (email link + OTP are printed there in mock mode) ----------
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Wait until `regex` matches something in the stack log; returns the match. */
export async function waitForLog(regex, { timeout = 30_000, after = 0 } = {}) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const text = fs.readFileSync(LOG_FILE, 'utf8').slice(after);
    const matches = [...text.matchAll(new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`))];
    if (matches.length) return matches[matches.length - 1]; // the newest one
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Not found in the backend log within ${timeout} ms: ${regex}`);
}
export const logSize = () => fs.statSync(LOG_FILE).size;

export async function emailVerificationToken(email, after) {
  const m = await waitForLog(new RegExp(`To: ${escape(email)}[\\s\\S]*?verify-email\\?token=([A-Za-z0-9_-]+)`), { after });
  return m[1];
}
export async function mockOtp(phone, after) {
  const m = await waitForLog(new RegExp(`\\[MOCK SMS\\] to \\S*${phone.slice(-4)}: Your RideShare OTP is (\\d{6})`), { after });
  return m[1];
}

// ---------- browser helpers ----------
/** Nominatim (place search) is an outside service: answer it with fixed places so the test is stable. */
const PLACES = {
  wakad: { place_id: 9001, display_name: 'Wakad, Pimpri-Chinchwad, Pune, Maharashtra, India', lat: '18.5987', lon: '73.7688' },
  'fc road': { place_id: 9002, display_name: 'FC Road, Shivajinagar, Pune, Maharashtra, India', lat: '18.5236', lon: '73.8414' },
};
export async function stubPlaceSearch(context) {
  await context.route(/nominatim\.openstreetmap\.org\/search/, (route) => {
    const q = new URL(route.request().url()).searchParams.get('q').toLowerCase();
    const hit = Object.entries(PLACES).find(([key]) => q.includes(key));
    route.fulfill({ json: hit ? [hit[1]] : [] });
  });
  await context.route(/nominatim\.openstreetmap\.org\/reverse/, (route) => route.fulfill({ json: { display_name: 'Pune, Maharashtra, India' } }));
}

export async function login(page, email, password = DEMO_PASSWORD) {
  await page.goto('/login');
  await page.locator('[name=email]').fill(email);
  await page.locator('[name=password]').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/app\//);
}

/** Pick a place in a PlaceSearchInput (combobox) by its label. */
export async function choosePlace(page, label, text) {
  const box = page.getByRole('combobox', { name: label });
  await box.fill(text);
  // the suggestion list (not the <option>s of the page's <select> boxes)
  await page.getByRole('listbox').getByRole('option').first().click();
  await expect(page.getByRole('listbox')).toBeHidden();
}

/** Type digits into an OtpInput group (OTP or ride PIN). */
export async function typeCode(page, groupName, code) {
  const group = page.getByRole('group', { name: groupName });
  await group.locator('input').first().click();
  await page.keyboard.type(code);
}

/**
 * Records problems on a page: JS errors, console errors, failed requests and 5xx.
 * 4xx answers are expected in some steps (wrong PIN, wrong OTP), so they are not problems.
 * Map tiles are an outside service: their failures are listed separately.
 */
export function watchPage(page, name) {
  const problems = [];
  const tileFailures = [];
  page.on('pageerror', (err) => problems.push(`[${name}] page error: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (/Failed to load resource: the server responded with a status of 4\d\d/.test(text)) return; // expected 4xx
    problems.push(`[${name}] console error: ${text}`);
  });
  page.on('requestfailed', (req) => {
    const url = req.url();
    if (/tile\.openstreetmap\.org/.test(url)) tileFailures.push(url);
    else if (!/hot-update|\.map$/.test(url) && req.failure()?.errorText !== 'net::ERR_ABORTED') problems.push(`[${name}] request failed: ${req.method()} ${url} (${req.failure()?.errorText})`);
  });
  page.on('response', (res) => {
    if (res.status() >= 500) problems.push(`[${name}] HTTP ${res.status()}: ${res.request().method()} ${res.url()}`);
  });
  return { problems, tileFailures };
}

export async function screenshot(page, folder, name) {
  const dir = path.join(SCREENSHOTS, folder);
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, `${name}.png`), fullPage: true });
}

/** Today / dates relative to today as "YYYY-MM-DD" in IST (the browser runs in Asia/Kolkata). */
export function istDate(offset = {}) {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const d = new Date(now.getFullYear() + (offset.years || 0), now.getMonth() + (offset.months || 0), now.getDate() + (offset.days || 0));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** IST date + "HH:mm" for N minutes from now */
export function istInMinutes(minutes) {
  const t = new Date(new Date(Date.now() + minutes * 60_000).toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  return {
    date: `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`,
    time: `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`,
  };
}
