/**
 * The full demo story from DEMO_CHECKLIST.md, in a real browser:
 *   new driver registers -> email + OTP + ID -> admin approves -> vehicle + documents
 *   -> admin reviews (split view) -> driver offers a ride -> rider upgrades the plan
 *   (mock payment), searches, books, cancels, books again -> driver starts with the PIN
 *   (wrong PIN first) and ends -> earnings -> both rate -> rider reports an incident
 *   -> admin resolves it -> dashboard.
 *
 * Three people, three browser contexts (each has its own login cookie):
 *   driver = Arjun (registered in this test), admin, rider = Asha (seeded, Standard plan).
 */
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { DEMO_FILES } from './paths.js';
import { ADMIN, login, choosePlace, typeCode, watchPage, screenshot, stubPlaceSearch, emailVerificationToken, mockOtp, logSize, istDate, istInMinutes } from './helpers.js';

test.describe.configure({ mode: 'serial' });

const DRIVER = {
  name: 'Arjun Mehta',
  email: `arjun.${Date.now()}@e2e.rideshare.local`,
  phone: `9${String(Date.now()).slice(-9)}`,
  password: 'Demo@1234',
  vehicle: 'MH12XY4321',
};
const RIDER = { name: 'Asha', email: 'asha.rider@demo.rideshare.local' };
const file = (name) => path.join(DEMO_FILES, name);
const SHOTS = 'flow';

// Same values the sample PDFs contain (scripts/demo-files.js)
const FIELDS = {
  RC: { 'Vehicle number': DRIVER.vehicle, 'Owner / insured name': DRIVER.name, 'Registration date': istDate({ years: -3 }) },
  INSURANCE: {
    'Vehicle number': DRIVER.vehicle,
    'Owner / insured name': DRIVER.name,
    'Policy / certificate no.': 'DEMO-POL-4321',
    'Valid from': istDate({ months: -2 }),
    'Valid till': istDate({ months: 10, days: -1 }),
  },
  PUC: { 'Vehicle number': DRIVER.vehicle, 'Policy / certificate no.': 'DEMO-PUC-4321', 'Valid from': istDate({ months: -1 }), 'Valid till': istDate({ months: 5, days: -1 }) },
};

let driver; // pages
let admin;
let rider;
const watchers = [];
let pin;
let ticketId;

test.beforeAll(async ({ browser }) => {
  const open = async (name) => {
    const context = await browser.newContext();
    await stubPlaceSearch(context);
    const page = await context.newPage();
    watchers.push(watchPage(page, name));
    return page;
  };
  driver = await open('driver');
  admin = await open('admin');
  rider = await open('rider');
});

test.afterAll(async () => {
  for (const p of [driver, admin, rider]) await p?.context().close();
});

test('1. driver registers, verifies email and phone (wrong OTP first), uploads ID', async () => {
  const page = driver;
  await page.goto('/register');
  await page.locator('[name=name]').fill(DRIVER.name);
  await page.locator('[name=email]').fill(DRIVER.email);
  await page.locator('[name=phone]').fill(DRIVER.phone);
  await page.locator('[name=password]').fill(DRIVER.password);
  await page.locator('[name=confirmPassword]').fill(DRIVER.password);
  await page.getByRole('checkbox', { name: /Offer rides/ }).check();
  await page.getByRole('checkbox', { name: /Find rides/ }).uncheck();
  const before = logSize();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/app\/verification$/);
  await screenshot(page, SHOTS, '01-verification-new-user');

  // Email link from the backend log
  const token = await emailVerificationToken(DRIVER.email, before);
  await page.goto(`/verify-email?token=${token}`);
  await expect(page.getByText('Your email is verified!')).toBeVisible();

  // Phone OTP: a wrong code first, then the right one
  await page.goto('/app/verify-phone');
  const beforeOtp = logSize();
  await page.getByRole('button', { name: 'Send code' }).click();
  const otp = await mockOtp(DRIVER.phone, beforeOtp);
  await typeCode(page, 'Verification code', otp === '111111' ? '222222' : '111111');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /tries? left/ })).toBeVisible();
  await typeCode(page, 'Verification code', otp);
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page).toHaveURL(/\/app\/verification$/);

  // Government ID
  await page.goto('/app/verification/id');
  await page.locator('[name=idNumber]').fill('2345 6789 0123');
  await page.locator('input[type=file]').setInputFiles(file('ID.png'));
  await page.getByRole('button', { name: 'Upload ID' }).click();
  await expect(page).toHaveURL(/\/app\/verification$/);
});

test('2. admin approves the ID in the split view', async () => {
  const page = admin;
  await login(page, ADMIN.email, ADMIN.password);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await page.goto('/app/admin/verifications');
  await page.getByRole('row').filter({ hasText: DRIVER.email }).click();
  const approve = page.getByRole('button', { name: 'Approve' });
  await expect(approve).toBeEnabled({ timeout: 120_000 }); // disabled while the AI is still reading
  await expect(page.locator('img[alt^="Aadhaar"]')).toBeVisible();
  await screenshot(page, SHOTS, '02-admin-id-review');
  await approve.click();
  await expect(page).toHaveURL(/\/app\/admin\/verifications$/);

  // The driver now shows as verified (after a reload the new token has status VERIFIED)
  await driver.reload();
  await expect(driver.getByText('Verified').first()).toBeVisible();
});

test('3. driver adds a vehicle and uploads RC, insurance and PUC', async () => {
  const page = driver;
  await page.goto('/app/driver/vehicles/new');
  await page.locator('[name=vehicleNumber]').fill('MH 12 XY 4321');
  await page.locator('[name=make]').fill('Maruti');
  await page.locator('[name=model]').fill('Swift');
  await page.locator('[name=type]').selectOption('HATCHBACK');
  await page.locator('[name=seats]').selectOption('5');
  await page.locator('[name=fuelType]').selectOption('PETROL');
  await page.locator('[name=registrationYear]').fill(istDate({ years: -3 }).slice(0, 4));
  await page.getByRole('button', { name: 'Add vehicle' }).click();
  await expect(page).toHaveURL(/\/app\/driver\/vehicles\/[a-f0-9]{24}$/);

  for (const [label, short, fileName] of [
    ['Registration Certificate (RC)', 'RC', 'RC.pdf'],
    ['Insurance', 'Insurance', 'INSURANCE.pdf'],
    ['Pollution Under Control (PUC)', 'PUC', 'PUC.pdf'],
  ]) {
    const card = page.locator('div.rounded-2xl').filter({ has: page.getByRole('heading', { name: label, exact: true }) });
    await card.locator('input[type=file]').setInputFiles(file(fileName));
    await card.getByRole('button', { name: `Upload ${short}` }).click();
    await expect(card.getByText('AI result:')).toBeVisible({ timeout: 120_000 }); // AI finished
  }
  await screenshot(page, SHOTS, '03-driver-documents');
});

test('4. admin reviews the documents (corrects fields) and the vehicle becomes ACTIVE', async () => {
  const page = admin;

  async function review(rowFilter, fields, shotName) {
    await page.goto('/app/admin/documents');
    let row = page.getByRole('row');
    for (const text of rowFilter) row = row.filter({ hasText: text });
    await row.first().click();
    await expect(page.getByRole('heading', { name: 'Fields' })).toBeVisible({ timeout: 120_000 });
    for (const [label, value] of Object.entries(fields)) await page.getByLabel(label).fill(value);
    if (shotName) await screenshot(page, SHOTS, shotName);
    await page.getByRole('button', { name: /^Approve/ }).click();
    await expect(page).toHaveURL(/\/app\/admin\/documents$/);
  }

  // Priya's renewed PUC: the AI misread the number
  await review(['MH14CD5678', 'PUC'], { 'Vehicle number': 'MH14CD5678' }, '04-admin-document-review');
  await review([DRIVER.vehicle, 'RC v1'], FIELDS.RC);
  await review([DRIVER.vehicle, 'INSURANCE v1'], FIELDS.INSURANCE);
  await review([DRIVER.vehicle, 'PUC v1'], FIELDS.PUC);

  await driver.reload();
  await expect(driver.getByText('This vehicle is active')).toBeVisible();
});

test('5. driver offers a ride for 20 minutes from now (map + fare preview)', async () => {
  const page = driver;
  const departure = istInMinutes(20);
  await page.goto('/app/driver/offer');
  await choosePlace(page, 'Pickup', 'Wakad');
  await choosePlace(page, 'Drop', 'FC Road');
  await page.getByLabel('Date').fill(departure.date);
  await page.getByLabel('Time').fill(departure.time);
  await page.getByLabel('Seats to offer').selectOption('3');
  await expect(page.getByText('Fare / seat')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.leaflet-container')).toBeVisible();
  await screenshot(page, SHOTS, '05-offer-ride');
  await page.getByRole('button', { name: 'Offer ride' }).click();
  await expect(page).toHaveURL(/\/app\/driver\/rides$/);
  await expect(page.getByText('Wakad').first()).toBeVisible();
});

test('6. rider upgrades the plan with the mock payment', async () => {
  const page = rider;
  await login(page, RIDER.email);
  await page.goto('/app/rider/plans');
  await page.getByRole('button', { name: /Upgrade now/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Test payment' });
  await expect(dialog).toBeVisible();
  await screenshot(page, SHOTS, '06-mock-payment');
  await dialog.getByRole('button', { name: /^Pay ₹/ }).click();
  await expect(page.getByRole('dialog', { name: 'Payment successful' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Premium plan')).toBeVisible();
});

test('7. rider searches, books, cancels and books again', async () => {
  const page = rider;
  await page.goto('/app/rider/search');
  await choosePlace(page, 'From', 'Wakad');
  await choosePlace(page, 'To', 'FC Road');
  await page.getByLabel('Date').fill(istInMinutes(20).date);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const card = page.locator('div.rounded-2xl').filter({ hasText: DRIVER.name }).filter({ has: page.getByRole('link', { name: 'View & book' }) });
  await expect(card).toBeVisible();
  await screenshot(page, SHOTS, '07-search-results');
  const searchUrl = page.url();

  async function book() {
    await card.getByRole('link', { name: 'View & book' }).click();
    await page.getByRole('button', { name: /^Book 1 seat/ }).click();
    const modal = page.getByRole('dialog', { name: 'Booking confirmed!' });
    await expect(modal).toBeVisible();
    const pinText = await modal.getByLabel(/^PIN /).textContent();
    await modal.getByRole('button', { name: 'Go to my bookings' }).click();
    await expect(page).toHaveURL(/\/app\/rider\/bookings$/);
    return pinText.trim();
  }

  await book();
  // Cancel it (departure in 20 min = past the free-cancel cutoff, so the ride is not given back)
  const booking = page.locator('div.rounded-2xl').filter({ hasText: DRIVER.vehicle });
  await booking.getByRole('button', { name: 'Cancel booking' }).click();
  const confirm = page.getByRole('dialog', { name: 'Cancel this booking?' });
  await confirm.getByRole('button', { name: 'Cancel booking' }).click();
  await expect(confirm).toBeHidden();

  await page.goto(searchUrl);
  await expect(card).toBeVisible();
  pin = await book();
  expect(pin).toMatch(/^\d{4}$/);
});

test('8. driver starts the ride with the PIN (wrong PIN first), ends it, sees earnings and rates the rider', async () => {
  const page = driver;
  await page.goto('/app/driver/rides');
  await page.getByRole('button', { name: 'Start ride' }).first().click();
  const modal = page.getByRole('dialog', { name: 'Start ride' });
  await typeCode(page, 'Ride PIN', pin === '0000' ? '1111' : '0000');
  await modal.getByRole('button', { name: 'Confirm PIN' }).click();
  await expect(modal.getByRole('alert')).toContainText('tries left');
  await typeCode(page, 'Ride PIN', pin);
  await modal.getByRole('button', { name: 'Confirm PIN' }).click();
  await expect(modal).toBeHidden();

  await page.getByRole('tab', { name: 'Ongoing' }).click();
  await page.getByRole('button', { name: 'End ride' }).click();
  await page.getByRole('dialog', { name: 'End this ride?' }).getByRole('button', { name: 'End ride' }).click();
  await expect(page.getByText(/Ride completed/)).toBeVisible();

  await page.goto('/app/driver/earnings');
  await expect(page.getByText('Paid rides').locator('..')).toContainText('1');
  await screenshot(page, SHOTS, '08-earnings');

  await page.goto('/app/driver/rides');
  await page.getByRole('tab', { name: 'Completed' }).click();
  await page.getByRole('button', { name: 'Rate', exact: true }).click();
  const rate = page.getByRole('dialog');
  await rate.getByRole('radio', { name: '5 stars' }).click();
  await rate.getByRole('button', { name: 'Submit rating' }).click();
  await expect(page.getByText('Rated', { exact: true })).toBeVisible();
});

test('9. rider rates the driver and reports an incident', async () => {
  const page = rider;
  await page.goto('/app/rider/bookings');
  await page.getByRole('tab', { name: 'Completed' }).click();
  const booking = page.locator('div.rounded-2xl').filter({ hasText: DRIVER.vehicle }).first();
  await booking.getByRole('button', { name: 'Rate driver' }).click();
  await page.getByRole('dialog').getByRole('radio', { name: '4 stars' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit rating' }).click();
  await expect(booking.getByRole('button', { name: 'Rate driver' })).toBeHidden();

  await booking.getByRole('link', { name: 'Report a problem' }).click();
  await expect(page).toHaveURL(/\/app\/incidents\/new\?bookingId=/);
  await expect(page.getByRole('radio', { checked: true })).toBeVisible(); // ride pre-selected
  await page.locator('[name=type]').selectOption('SAFETY');
  await expect(page.getByText('within 24 hours')).toBeVisible();
  await page.locator('textarea[name=description]').fill('Driver was speeding and using the phone on the highway.');
  await page.locator('input[type=file]').setInputFiles(file('ID.png'));
  await page.getByRole('button', { name: 'Submit report' }).click();
  await expect(page).toHaveURL(/\/app\/incidents\/[a-f0-9]{24}$/);
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toContainText(/#\d{4}-\d{4}/); // wait until the ticket has loaded
  ticketId = (await heading.textContent()).match(/#(\d{4}-\d{4})/)[1];
  expect(ticketId.slice(0, 4)).toBe(istDate().slice(0, 4)); // YYYY-XXXX with the current (IST) year
  await expect(page.getByText(/left$/).first()).toBeVisible(); // live SLA timer
  await screenshot(page, SHOTS, '09-incident-ticket');
});

test('10. admin moves the ticket to RESOLVED; rider sees it; dashboard works', async () => {
  const page = admin;
  await page.goto('/app/admin/incidents');
  await page.getByRole('row').filter({ hasText: ticketId }).click();
  await screenshot(page, SHOTS, '10-admin-incident');

  await page.getByRole('button', { name: 'Start working on it' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start working on it' }).click();
  await expect(page.getByRole('button', { name: 'Mark resolved' })).toBeVisible();

  await page.getByRole('button', { name: 'Mark resolved' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Mark resolved' }).click();
  await expect(dialog.getByText('Please give a reason')).toBeVisible(); // comment is required
  await dialog.getByLabel('Comment').fill('Spoke to the driver; warning issued.');
  await dialog.getByRole('button', { name: 'Mark resolved' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Spoke to the driver; warning issued.')).toBeVisible();

  await rider.reload();
  await expect(rider.getByText('Spoke to the driver; warning issued.')).toBeVisible();
  await expect(rider.getByText('Resolved').first()).toBeVisible();

  await page.goto('/app/admin');
  await expect(page.getByRole('heading', { name: 'Rides per day' })).toBeVisible();
  await expect(page.locator('.recharts-surface').first()).toBeVisible(); // a chart really rendered
  await expect(page.getByText('Some numbers are missing')).toBeHidden();
  await screenshot(page, SHOTS, '11-admin-dashboard');
});

test('no page errors, console errors, failed requests or 5xx during the flow', async () => {
  const problems = watchers.flatMap((w) => w.problems);
  expect(problems, problems.join('\n')).toEqual([]);
});
