# RideShare - Backend

API gateway + 5 microservices (Node.js 22, Express 5, MongoDB), as **npm workspaces**: `gateway`, `services/*`, `shared` (`@rs/shared`).
For the overview, architecture diagrams and the frontend see the [main README](../README.md).

## Run the backend on its own

**Needs:** Node.js 22.15+ and MongoDB on `localhost:27017` (the local Windows service "MongoDB" is fine). No Docker needed.

```bash
cd backend
npm install            # all workspaces (gateway, services, shared)
npm run env:init       # creates backend/.env (or adds new keys) with random secrets + admin password
npm run seed:demo      # demo data in all 5 databases (DELETES existing data in rs_*)
npm run dev            # gateway :5000 + 5 services :5001-5005 (auto-restart on file change)
```

Swagger for all services: http://localhost:5000/api-docs · health: http://localhost:5000/health/services

| Script (inside `backend/`) | What it does |
|---|---|
| `npm run dev` / `npm start` | the 6 backend apps with `concurrently` (dev restarts on changes in `src/`, `app.js`, `server.js`, `shared/src`) |
| `npm test` | all Jest tests (in-memory MongoDB; never touches your data) |
| `npm run seed:demo` | demo users, vehicles, rides, bookings, plans, invoices, incidents |
| `npm run demo:files -- "Name" MH12XY4321` | sample RC / Insurance / PUC PDFs + an ID image in `backend/demo-files/` for a live demo |
| `npm run seed:admin` | only (re)create the admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` |
| `npm run env:init` | create `.env` / add new keys from `.env.example` (never overwrites) |
| `npm run razorpay:sign -- <order_id> [payment_id]` | print a valid payment signature for testing `/verify` |

The same commands also work from the repo root (`npm run seed:demo`, `npm test`, ...), which forwards them here.

**Docker (optional)**, inside `backend/`: `docker compose up --build` (MongoDB + gateway + 5 services; secrets from `backend/.env`).

## Folder structure

```
backend/
├── gateway/                      # API gateway (port 5000) + admin dashboard aggregator
├── services/
│   ├── user-service/             # 5001  auth, profile, email/OTP, government ID + AI name check
│   ├── vehicle-service/          # 5002  vehicles, RC/Insurance/PUC, AI verification, expiry job
│   ├── ride-service/             # 5003  offer, OSRM fare, geo search, booking, PIN, ratings
│   ├── subscription-service/     # 5004  plans, Razorpay, quota, invoices (PDF), earnings ledger
│   └── incident-service/         # 5005  tickets YYYY-XXXX, 2-day window, SLA, AI triage
│       └── (each service)
│           ├── src/{config, models, routes, controllers, services, validators, jobs, utils, clients}
│           ├── scripts/seedDemo.js   # demo data for THIS service's database
│           ├── tests/                # Jest + Supertest (in-memory MongoDB)
│           ├── app.js                # Express app (used by tests)
│           └── server.js             # start: port + MongoDB + cron jobs
├── shared/                       # @rs/shared - code every service uses
│   └── src/
│       ├── ai/aiClient.js        # the ONLY file that talks to the LLM (swap provider here)
│       ├── ai/ocr.js             # tesseract.js OCR, PDFs -> first page image
│       ├── storage/storage.js    # the ONLY file that knows where files live (default backend/uploads/)
│       ├── email/emailService.js # Nodemailer (console / ethereal / smtp)
│       ├── middlewares/          # auth (JWT), validate (Zod), upload (Multer + magic bytes), errors, common
│       ├── http/serviceClient.js # axios for internal calls (adds x-service-token)
│       ├── server/               # startService, cron wrapper, health route
│       └── utils/                # ApiError, responses, logger, dates (IST), nameMatch, mask
├── scripts/                      # init-env, seed-demo (+ demoAssets), demo-files
├── postman/                      # collection (132 requests) + environment
├── docker-compose.yml, Dockerfile, .dockerignore   # optional Docker setup
├── package.json                  # npm workspaces + backend scripts
├── .env.example                  # every setting, documented (copy: npm run env:init)
└── .env                          # your secrets (never committed)
```

---

## Testing with real keys

Every key is **optional**: without it the app still starts, prints a clear warning, and uses a safe fallback. Put keys in `backend/.env` and restart `npm run dev:all`. Never commit `.env`.

| Feature | `.env` variable(s) | Where to get it | Without it |
|---|---|---|---|
| AI checks (documents, ID, incident triage) | `GEMINI_API_KEY` (+ optional `GEMINI_MODEL`, default `gemini-2.5-flash`) | https://aistudio.google.com/apikey (free tier) | every AI check → `NEEDS_MANUAL_REVIEW`; incident priority = default for its type |
| Payments | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay Dashboard → switch to **Test Mode** → Account & Settings → API Keys → Generate test key | **MOCK mode**: a clearly marked test-payment dialog; signatures use `mock_razorpay_secret` |
| Real email | `EMAIL_MODE=smtp` + `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Gmail: turn on 2-step verification, then create an App Password at https://myaccount.google.com/apppasswords (`SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`) | emails printed in the terminal (`EMAIL_MODE=console`); or `EMAIL_MODE=ethereal` for a fake inbox with preview links |
| Road routing | `OSRM_URL` | public demo server is the default, no key | straight-line distance × 1.3 (`route.source = ESTIMATE`) |
| SMS OTP | `OTP_MODE` | not implemented (mock only) | OTP printed in the user-service terminal |

**How to check each one:**

1. **Gemini** - set `GEMINI_API_KEY`, restart, then `npm run demo:files -- "<driver's exact name>" <vehicle number>` and upload the 3 PDFs as that driver. The documents should come back **AI passed** with the fields filled in (instead of *Manual review*). Upload a PDF with a different name/number to see **AI flagged**. Report an incident: the admin ticket shows *AI suggests …*.
2. **Razorpay** - set both keys, restart, buy or upgrade a plan as a rider. The real Razorpay Checkout opens; pay with one of the test methods from Razorpay's *Test card / UPI details* documentation page (e.g. UPI ID `success@razorpay`). The payment shows as PAID in **Billing** with an invoice; no real money moves in Test Mode.
3. **SMTP** - set the `SMTP_*` values, `EMAIL_MODE=smtp`, register with your own email address: the verification email arrives in your inbox.

---

## Conventions

- Success `{ "success": true, "data": ... }` · Error `{ "success": false, "message": "...", "errors"?: [{ field, message }], "code"?: "NO_RIDES_LEFT" }`
- `code` is a machine-readable reason the frontend switches on (e.g. `NOT_VERIFIED`, `NO_ACTIVE_PLAN`, `DISTANCE_OVER_LIMIT`, `NO_RIDES_LEFT`, `NO_SEATS`, `WRONG_PIN`, `REPORTING_WINDOW_CLOSED`, `DOCUMENT_EXPIRED`, `INVALID_SIGNATURE`).
- Every request body / query is validated with **Zod** (the frontend forms use the same rules). Controllers just `throw ApiError...`; Express 5 sends async errors to the shared error handler.
- **All thresholds live in one config file per service** (`src/config/index.js`): document rules, fares, SLA hours, OTP limits, cancel cutoff...
- Dates: stored in UTC, all calendar logic (today, this month, search date, ticket year) in **Asia/Kolkata**. Shown as "24 Nov 2026, 9:30 AM"; money as ₹ with Indian grouping.
- Files (IDs, documents, incident photos) are **never public**: they are streamed only to the owner or an admin (the frontend loads them with the token as a Blob).
- Rate limits at the gateway: 300 requests / 15 min per IP overall; **20 / 15 min for login, register, password and OTP routes** (`/auth/refresh` is exempt, it runs on every page load).

---


## Business rules (where to find them)

| Rule | Value | File |
|---|---|---|
| Email link valid | 24 h, one use | `user-service/src/config` |
| OTP | 6 digits, 5 min, 3 tries (atomic), resend after 60 s | `user-service/src/services/otpService.js` |
| Government ID | only last 4 stored; numbers masked before AI; image deleted after admin decision | `user-service/src/services/idVerificationService.js` |
| ID name match | similarity ≥ 0.8 (Dice coefficient, own implementation) | `shared/src/utils/nameMatch.js` |
| RC | vehicle age ≤ 15 years | `vehicle-service/src/services/documentRules.js` |
| Insurance | valid today + policy period ≥ 1 year; **warning** (not rejection) if < 30 days left | same |
| PUC | valid today, period 6 months | same |
| Owner name on RC/Insurance | similarity ≥ 0.8 with the driver's name | same |
| Vehicle ACTIVE | only when RC + Insurance + PUC are all approved and not expired | `vehicleStatusService.js` |
| Document versions | a new upload replaces older unreviewed versions; the approved one stays in use until the new one is approved | `documentService.js` |
| Expiry job | daily 06:00: email 7 days before; expired → vehicle INACTIVE + its future rides hidden | `vehicle-service/src/jobs/expiryJob.js` |
| Fare per seat | 20 + km × rate (HATCHBACK 6, SEDAN 8, SUV 10, BIKE 4), minus plan discount | `ride-service/src/services/fareService.js` |
| Offer | VERIFIED driver, ACTIVE vehicle, seats ≤ vehicle seats − 1, ≥ 15 min ahead, ≤ 30 days, rides 60 min apart; recurring days → 2 weeks of rides | `rideService.js` |
| Search | pickup AND drop within 3 km (max 10), 2dsphere + `$geoNear` | `searchService.js` |
| Cancel | quota refunded if ≥ 2 h before departure; driver cancel always refunds | `bookingService.js` |
| Ride PIN | 4 digits per booking, 5 wrong tries, start from 30 min before departure; not boarded at end → `NO_SHOW` | `rideService.js` |
| Plans | Basic ₹499/10 rides/15 km/0% · Standard ₹999/25/30 km/5% · Premium ₹1799/50/60 km/10% (editable by admin) | `subscription-service/src/config` |
| Upgrade | immediate, pay (new − old) × remaining days / 30 · downgrade at next renewal | `subscriptionService.js` |
| Subscription job | hourly: remind 3 days before, expire, auto-renew → pending renewal order + email | `subscriptionJob.js` |
| Incident window | within 2 days of the ride's end (or during the ride) | `incident-service/src/services/incidentService.js` |
| Ticket id | `YYYY-XXXX`, atomic counter per year (Indian year) | `ticketId.js` |
| SLA | SAFETY / HARASSMENT / ACCIDENT 24 h · PAYMENT / VEHICLE_ISSUE 72 h · LOST_ITEM / OTHER 120 h; job every 15 min marks breaches | `incident-service/src/config` |
| Ticket status | OPEN → IN_PROGRESS → RESOLVED / REJECTED (comment required) → CLOSED | same |

---


## API list (all through the gateway, `http://localhost:5000`)

🌐 public · 🔑 logged in · 🚗 DRIVER · 🧍 RIDER · 🛡️ ADMIN · 🔒 internal (service token, direct port only). Full request/response details: Swagger, and [frontend/API_MAP.md](../frontend/API_MAP.md) for which page calls what.

### Gateway
| Method | Path | Who |
|---|---|---|
| GET | `/health`, `/health/services` | 🌐 |
| GET | `/api/admin/dashboard` - cards + charts from all services | 🛡️ |

### user-service
| Method | Path | Who |
|---|---|---|
| POST | `/api/auth/register` · `/login` · `/refresh` · `/logout` | 🌐 |
| POST | `/api/auth/verify-email` · `/forgot-password` · `/reset-password` | 🌐 |
| GET / PATCH | `/api/users/me` | 🔑 |
| POST | `/api/users/me/change-password` · `/me/roles` | 🔑 |
| GET | `/api/users/me/verification` (progress screen, OTP timer, AI status) | 🔑 |
| POST | `/api/users/me/email/resend` · `/me/phone/send-otp` · `/me/phone/verify-otp` | 🔑 |
| POST | `/api/users/me/id-document` (multipart: docType, idNumber, file) | 🔑 |
| GET | `/api/users?status=&role=&aiStatus=&search=` · `/api/users/stats` · `/api/users/:id` · `/api/users/:id/id-document/file` | 🛡️ |
| PATCH | `/api/users/:id/id-verification` · `/:id/suspend` · `/:id/unsuspend` | 🛡️ |
| GET / POST | `/internal/users/:id` · `/internal/users/lookup` · `/internal/users/:id/suspend` · `/internal/stats` | 🔒 |

### vehicle-service
| Method | Path | Who |
|---|---|---|
| POST | `/api/vehicles` | 🚗 |
| GET | `/api/vehicles/mine` (status + document summary + expiry warnings) | 🚗 |
| GET / PATCH / DELETE | `/api/vehicles/:id` | owner / 🛡️ |
| GET | `/api/vehicles/:id/documents?history=true` | owner / 🛡️ |
| POST | `/api/vehicles/:id/documents/:docType` (RC / INSURANCE / PUC; JPG, PNG, WEBP, PDF; 202 + AI in background) | 🚗 |
| GET | `/api/vehicles/documents/:id` (poll AI result) · `/api/vehicles/documents/:id/file` | owner / 🛡️ |
| GET | `/api/vehicles/admin/documents` (queue, flagged first) · `/admin/documents/:id` (review screen data) | 🛡️ |
| PATCH | `/api/vehicles/admin/documents/:id/review` (approve / reject, optional field corrections) | 🛡️ |
| GET / POST | `/api/vehicles/admin/list` · `/admin/stats` · `/admin/expiry-check/run` | 🛡️ |
| GET | `/internal/vehicles/:id` · `/internal/stats` | 🔒 |

### ride-service
| Method | Path | Who |
|---|---|---|
| POST | `/api/rides/fare-preview` | 🔑 |
| POST | `/api/rides` (offer, optional recurringDays) | 🚗 |
| GET | `/api/rides/search?pickupLat&pickupLng&dropLat&dropLng&date&seats&radiusKm&timeFrom&timeTo&maxPrice&vehicleType&sort` | 🔑 |
| GET | `/api/rides/mine?tab=upcoming\|ongoing\|completed\|cancelled` (bookings include `riderRated`) | 🚗 |
| GET | `/api/rides/:id` (driver: bookings · rider: yourPrice, bookingCheck, myBooking + PIN) | 🔑 |
| POST | `/api/rides/:id/start` { bookingId, pin } · `/:id/end` · `/:id/cancel` | 🚗 |
| POST | `/api/bookings` | 🧍 |
| GET | `/api/bookings/me?tab=upcoming\|completed\|cancelled` | 🧍 |
| GET / POST | `/api/bookings/:id` · `/api/bookings/:id/cancel` | rider / driver of it |
| POST / GET | `/api/ratings` · `/api/ratings/users/:userId` | 🔑 |
| POST / GET | `/internal/vehicles/:vehicleId/status` · `/internal/bookings/:id` · `/internal/users/:userId/bookings` · `/internal/stats` | 🔒 |

### subscription-service
| Method | Path | Who |
|---|---|---|
| GET | `/api/plans` (`?includeInactive=true` for admins) · `/api/plans/:id` | 🌐 |
| PATCH | `/api/plans/:id` | 🛡️ |
| GET | `/api/subscriptions/me` (+ pending renewal order) | 🧍 |
| POST | `/api/subscriptions/orders` (new / upgrade) · `/api/subscriptions/verify` · `/orders/:orderId/fail` | 🧍 |
| PATCH / POST / DELETE | `/api/subscriptions/me/auto-renew` · `/me/downgrade` | 🧍 |
| GET | `/api/billing/payments` · `/api/billing/payments/:id/invoice` (PDF) | 🔑 |
| GET | `/api/earnings/me` (total, this month, 12 months) · `/api/earnings/me/rides` | 🚗 |
| GET / POST | `/api/subscriptions/admin/active` · `/admin/payments` · `/admin/stats` · `/admin/jobs/run` | 🛡️ |
| POST / GET | `/internal/quota/consume` · `/internal/quota/refund` · `/internal/subscriptions/active/:riderId` · `/internal/earnings` · `/internal/stats` | 🔒 |

### incident-service
| Method | Path | Who |
|---|---|---|
| GET | `/api/incidents/eligible-bookings` (each with canReport + reason) | 🔑 |
| POST | `/api/incidents` (multipart: bookingId, type, description, up to 3 photos) | 🔑 |
| GET | `/api/incidents/me` · `/api/incidents/:id` (timeline) · `/:id/photos/:index` | reporter / 🛡️ |
| POST | `/api/incidents/:id/comments` | reporter / 🛡️ |
| GET | `/api/incidents/admin/queue?status&type&priority&breached` · `/admin/stats` | 🛡️ |
| PATCH / POST | `/api/incidents/:id/status` · `/:id/triage` · `/:id/suspend-user` · `/admin/sla-check/run` | 🛡️ |
| GET | `/internal/stats` | 🔒 |

---


## Tests

```bash
npm test               # 225 tests (unit + API + security), inside backend/ or from the repo root
TZ=UTC npm test        # also passes with the server time zone set to UTC, like in Docker
```

| Package | Tests | Main rules covered |
|---|---|---|
| shared | 26 | response/error format, Zod validation, JWT + roles, service token, name matching, masking, file type detection, **IST dates (midnight, month/year edges, document date formats)** |
| gateway | 17 | JWT gate, public routes, proxying, service down → 503, internal routes blocked, dashboard, **auth rate limit (refresh exempt, login/OTP limited)** |
| user-service | 46 | register/login, refresh rotation + reuse detection, email link expiry, OTP (expiry, 3 tries, parallel guesses, resend), ID last-4 + masking, AI pass/flag/manual, admin approve/reject/suspend, **security** (NoSQL injection, mass assignment, self-promotion to ADMIN, other users' ID images, suspension ends sessions) |
| vehicle-service | 41 | **document rules** (RC age, insurance validity + 1-year period + 30-day warning, PUC 6 months, owner name, last valid day = today), AI pipeline + retry, review → ACTIVE, field corrections, versions, **expiry job**, **security** (other drivers' vehicles/files, admin routes, fake/oversized uploads) |
| subscription-service | 28 | Razorpay signature, double verify, upgrade proration, downgrade at renewal, **one active plan (API + DB index)**, **quota** (limits, 10 parallel bookings, idempotent, refund), expiry job, invoice PDF, earnings, **security** (other riders' orders/invoices, forged signature, admin routes, internal token) |
| ride-service | 40 | **fare + OSRM fallback**, recurring rides, geo search + filters + sort, **no double booking (5 riders, 1 seat)**, double click, cancel cutoff, PIN start, end → earnings / NO_SHOW, ratings + `riderRated`, hiding rides, **security** (tokens incl. expired/forged/alg none, other riders' bookings, other drivers' rides, internal routes, NoSQL injection) |
| incident-service | 27 | **ticket id** (format, yearly reset in IST, 50 parallel), **2-day window**, SLA per type + breach job, transitions, AI triage + fallback + resume after restart, suspend, **security** (other users' tickets/photos, admin actions) |

The tests use `mongodb-memory-server` (a throw-away MongoDB) and mock the other services, OCR, Gemini and Razorpay, so they run offline. Browser (E2E) tests are in `frontend/e2e/` - see the [frontend README](../frontend/README.md).

## Postman

1. Import `postman/RideSharing.postman_collection.json` + `postman/RideSharing.postman_environment.json`, select **Ride Sharing - Local**.
2. `npm run seed:demo`, `npm run dev`, set `adminPassword` in the environment.
3. Run **★ Full demo flow** top to bottom (or with the Collection Runner). Folders 0-6 contain every endpoint per service.

From the command line (optional): `npx newman run postman/RideSharing.postman_collection.json -e postman/RideSharing.postman_environment.json --folder "★ Full demo flow (run after npm run seed:demo, in order)" --env-var adminPassword=<ADMIN_PASSWORD>`

**Payment without the frontend:** "Create order" saves `orderId`; "Verify payment" computes `HMAC_SHA256(order_id|payment_id, razorpayKeySecret)` in its pre-request script (`mock_razorpay_secret` in mock mode, or your test key secret). Or run `npm run razorpay:sign -- <order_id>`.

