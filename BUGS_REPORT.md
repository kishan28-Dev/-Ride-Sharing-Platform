# Final audit - bug report

Full audit of the backend and frontend before submission, done on 26 Nov 2026. It covered:
- a real-browser click-through with Playwright
- security: access control, auth, input, uploads, logs, npm audit
- business rules and time zones
- stability and code quality
- a fresh-clone start-up

**Result: 16 issues found. 0 Critical, 1 High, 9 Medium, 6 Low. 14 fixed, 2 accepted as known limitations by the team (1 Medium, 1 Low; explained at the end).**

| Before the audit | After the audit |
|---|---|
| 179 backend tests, 16 frontend unit tests, no browser tests | **225** backend tests (+46), **17** frontend unit tests, **19** Playwright E2E tests |
| nobody had clicked through the app in a browser | the whole demo checklist runs in Chromium; 71 screenshots in `e2e-screenshots/` |

## How the audit was done

1. **Real browser (Playwright + Chromium)**
   - `frontend/e2e/demo-flow.spec.js` follows DEMO_CHECKLIST.md end to end: register, email link, OTP (wrong one first), ID upload, admin approves, vehicle and documents, admin review split view with field corrections, offer a ride, mock payment, search, book, cancel, book again, PIN (wrong one first), end ride, earnings, both rate, report an incident, admin RESOLVED, dashboard.
   - `frontend/e2e/pages.spec.js` opens every main and detail page as each role at 1366 px and 375 px.
   - It fails on JS errors, console errors, failed requests, 5xx answers, blank pages, sideways scrolling, and maps without tiles.
   - The run uses its own databases (`rs_e2e_*`) and ports (5100–5105, 5273).
2. **Security:** a new `tests/security.test.js` in every service (32 tests). Each one tries something a user must not be able to do.
3. **Business rules:** each rule was checked against the code. Missing tests were added: OSRM fallback, one active plan, IST day boundaries, last valid day of a document, resuming AI triage.
4. **Time zones:**
   - the whole backend suite was run a second time with `TZ=UTC` (as in Docker)
   - the frontend unit tests were run under `TZ=UTC`
5. **Fresh clone:**
   - copied only the git-tracked files to an empty folder
   - ran `npm install` → `npm run install:client` → `npm run env:init` (now: `npm run setup` → `npm run env:init`) → `npm run seed:demo` → `npm run dev:all`
   - result: all 5 services UP, login works, the app is served
6. **npm audit** for the root and the client.

## Issues

| # | Severity | Where | What was wrong | What changed | Status |
|---|---|---|---|---|---|
| 1 | **High** | `shared/src/utils/dates.js` → `parseDocumentDate()` | Every date read from a document (registration date, valid from/till), whether by the AI or typed by the admin, was saved **5½ hours early**. That is 18:30 IST on the previous day. Cause: `dayjs.tz(text, [list of formats], zone)` applies the time-zone offset twice. Documents therefore expired a day early and showed the wrong date. Impossible dates like 31/02/2026 were also accepted. | Each format is now tried on its own (strict), then parsed in IST. New tests in `shared/tests/dates.test.js`. | Fixed |
| 2 | Medium | `vehicle-service/src/services/documentRules.js` | `expiresAt` was the **start** of the "valid till" day. A policy valid till 15 Mar stopped counting at 00:00 on 15 Mar, and the admin could not approve a document whose last valid day is today (`DOCUMENT_EXPIRED`), even though the VALID_TODAY rule said it was valid. "Days left" also changed with the time of day. | `expiresAt` = 23:59:59 IST on the last valid day. Days left = whole Indian calendar days. Tests updated, plus a "last valid day is today / 5 min after midnight" test. | Fixed |
| 3 | Medium | vehicle-service: `documentRules.js`, `emailTemplates.js`, `vehicleStatusService.js`, `utils/responses.js` | Rule checks, email dates, the "expired on …" text and days left used the **server's** time zone. They were correct on your IST laptop but a day off on a UTC server (Docker). | Everything uses `dates.inIndia()`. The backend suite passes with `TZ=UTC`. | Fixed |
| 4 | Medium | `frontend/src/utils/format.js`, `pages/driver/OfferRidePage.jsx` | The UI showed dates and read the departure time in the **browser's** time zone. A viewer whose computer is not set to India saw wrong times and offered rides at the wrong time. | All formatting and date inputs are in Asia/Kolkata (`fromIstInput`). Unit tests pass under `TZ=UTC`. | Fixed |
| 5 | Medium | `frontend/src/components/layout/Guards.jsx` → `GuestOnly` | **Found by the E2E test.** After registering, a new driver landed on "My rides" instead of the Verification page. GuestOnly re-rendered first and redirected to the home page. | Unverified users are sent to `/app/verification` (after register and after login). | Fixed |
| 6 | Medium | `services/incident-service` → `aiTriage.js`, `server.js` | If the service restarted while the AI triaged a new ticket, the suggestion stayed `PENDING` for ever. The admin ticket page showed "AI is reading…" and kept polling every 5 s. | `resumePendingTriage()` runs at start-up, like the vehicle and ID checks already did. New test `tests/triage.test.js`. | Fixed |
| 7 | Medium | `frontend/src/components/layout/DashboardLayout.jsx` | **Found by the E2E page sweep.** At phone width (375 px), every page of a user with both roles was 5 px wider than the screen (the Rider/Driver switch), so the page scrolled sideways. | Smaller gaps and padding in the mobile top bar. | Fixed |
| 8 | Medium | `pages/incidents/ReportIncidentPage.jsx`, `IncidentDetailPage.jsx`, `pages/admin/DocumentReviewPage.jsx`, `IdReviewPage.jsx`, `pages/common/RideDetailsPage.jsx` | **Found by the E2E page sweep.** On phones the Report incident page was 35 px too wide: a long route name stretched the grid column because grid items do not shrink by default. | `min-w-0` on the two-column grids, so long text truncates. | Fixed |
| 9 | Medium | `shared/package.json`, `services/user-service/package.json` | `shared` uses **nodemailer**, but only user-service listed it. It only worked because npm hoisted the package, and it would break if shared were installed alone. | nodemailer moved to `shared`; the unused copy was removed from user-service. | Fixed |
| 10 | Medium | Access tokens (all services) | A **suspended user's current access token keeps working for up to 15 minutes**. Suspension does log them out everywhere (refresh fails, login is refused), and booking/offering rides is blocked at once because ride-service checks the user live. Other actions, such as viewing pages, commenting or cancelling, still work until the token expires. | Kept on purpose (team decision, option a). See "Known limitations". | **Accepted** |
| 11 | Low | `shared/src/server/cron.js` | A slow cron run (e.g. the 15-minute SLA job) could overlap with the next run. | Each job is skipped while its previous run is still going. | Fixed |
| 12 | Low | `shared/src/server/startService.js` | There was no process-wide safety net: a forgotten promise error would crash the whole service. Every request and background task already handles its own errors, so this is defence in depth. | `unhandledRejection` is logged instead of crashing. | Fixed |
| 13 | Low | `backend/.env.example` | `VEHICLE_DB_NAME`, `RIDE_DB_NAME`, `SUBSCRIPTION_DB_NAME` and `INCIDENT_DB_NAME` are read by the code but were not listed. | Added. `npm run env:init` adds them to an existing `.env`. | Fixed |
| 14 | Low | `services/user-service/package.json` | Unused `cookie-parser` dependency (shared provides it). | Removed. | Fixed |
| 15 | Low | `frontend/src/pages/common/RideDetailsPage.jsx` | The page had no `<h1>`, so screen-reader users could not jump to the page title. | "Ride details" heading added. | Fixed |
| 16 | Low | `npm audit` | 5 **moderate** findings, no high/critical:<br>• react-router 6: open redirect via a backslash in a link. We only navigate to paths the app sets itself, never to a URL from the address bar.<br>• swagger-jsdoc → glob/minimatch: build time only, reads our own route files.<br>Both fixes need major version upgrades. | Not changed (team decision). See "Known limitations". | **Accepted** |

## Checked and found OK (no change needed)

- **Access control:**
  - Nobody can see or change another person's booking, ride, vehicle, document, payment, order, invoice, incident or photo.
  - The admin can open every protected file; the owner can open their own (except the ID image, which only admins see).
  - Every admin route refuses riders and drivers, and every `/internal` route refuses calls without the service token (also through the gateway).
  - All tested in the new `security.test.js` files.
- **Auth:** expired, forged, wrong-secret and `alg: none` tokens are rejected. Refresh-token reuse logs out everywhere. Logout revokes the session. Suspension ends all sessions. Rate limits work (refresh exempt).
- **Input:** Zod on every route. `{"$gt": ""}` in login, ids or bodies gives 400. PATCH /me cannot change status or roles, and a user cannot give themselves ADMIN.
- **Uploads:** checked by file content (a renamed .exe is rejected) and by size.
- **Privacy:**
  - Only the last 4 digits of an ID are stored (tested: the full number appears nowhere in the stored user).
  - OTPs and email tokens are printed only in mock/console mode.
  - Passwords and OTPs are hashed.
- **Business rules:**
  - RC ≤ 15 years; insurance valid today + period ≥ 1 year + warning under 30 days; PUC.
  - ACTIVE only with all 3 approved; expiry job → INACTIVE + rides hidden.
  - VERIFIED-only booking, quota, no double booking, cancel cutoff + refund, NO_SHOW, PIN.
  - One active plan, upgrade price, downgrade at renewal, expiry, max distance, discount.
  - 2-day window, YYYY-XXXX restarting each (IST) year, SLA per type, breach marking, allowed status moves.
  - Fare + OSRM fallback.
  - All have tests.
- **Cron jobs** run in Asia/Kolkata. Background AI tasks never throw. The dashboard still works when a service is down.
- **MongoDB indexes** exist for every main query: 2dsphere for pickup/drop, status, userId/riderId/driverId, the admin queue orders, unique ticket/invoice/order ids.
- **Frontend:**
  - Logout clears the token, the user and the whole React Query cache.
  - Parallel 401s share one refresh.
  - Submit buttons are disabled while a request runs.
  - Object URLs and timers are cleaned up on unmount.
  - No `console.log`, TODO or dead code left.

## Known limitations (accepted by the team)

1. **Suspended user's access token (issue #10).** When an admin suspends a user, all their sessions are revoked at once. Refresh fails, login is refused, and booking or offering rides is blocked immediately because ride-service checks the user's status live. Other pages keep working only until the current access token expires, which takes at most 15 minutes. This is the usual trade-off of stateless JWTs: services trust the signed token without asking the database on every request.
   - **Future options:** a shorter access token (e.g. `JWT_ACCESS_EXPIRES_IN=5m`, no code change, slightly more refresh calls), or a live suspension check in the gateway (blocks within seconds, but adds an internal call per request).
2. **npm audit: 5 moderate warnings, no high or critical (issue #16).**
   - react-router 6: an open-redirect issue with a backslash in a link. The app only navigates to paths it sets itself, never to a URL taken from the address bar or the user.
   - swagger-jsdoc → glob/minimatch: used only to build the API docs from our own route files, never with user input.
   - Both fixes need major version upgrades (react-router 7, swagger-jsdoc), which could break working code. They are left for after the presentation, with a full re-test.

## Not code: check on your machine

The audit found **many old `node` processes from earlier sessions** still running in the background, some from the day before. They were holding ports 5000 and 5173, and the old gateway was hanging. That is why the E2E run uses its own ports. Before the presentation:
- restart the laptop (or end every `node.exe` in Task Manager)
- then start **once** with `npm run dev:all`
