# RideShare - AI-Powered Ride Sharing Platform (MERN microservices)

A carpooling platform for daily commuters (offices, colleges, cities). **Drivers** offer empty seats on their daily route, **riders** book seats with a monthly subscription (Basic / Standard / Premium), and **admins** verify users and vehicles and handle incidents.

**What makes it different - AI document verification:** when a driver uploads the RC, insurance and PUC, the system reads them with OCR (tesseract.js) + an LLM (Google Gemini), extracts the key fields, checks them against the rules, gives a confidence score and flags anything doubtful. The admin sees the file and the AI result side by side, corrects any field, and makes the final decision.

> **Status: complete.** React frontend + API gateway + 5 services · 225 backend tests + 17 frontend unit tests + 19 browser (E2E) tests · runs locally without Docker. Audit results: [BUGS_REPORT.md](BUGS_REPORT.md).
> Presenting? Follow **[DEMO_CHECKLIST.md](DEMO_CHECKLIST.md)** (driver registration → admin resolving an incident, ~15 min).

### Quick start

**Needs:** Node.js 22.15+ and MongoDB running on `localhost:27017`. No Docker needed.

```bash
npm run setup                               # installs root + backend + frontend packages
npm run env:init                            # creates backend/.env with random secrets + admin password
cp frontend/.env.example frontend/.env      # Windows (cmd): copy frontend\.env.example frontend\.env
npm run seed:demo                           # demo users, rides, plans, incidents
npm run dev:all                             # app: http://localhost:5173 · API: http://localhost:5000
```

Log in with the [demo accounts](#demo-logins-after-npm-run-seeddemo).

---

## Screenshots

> Add your screenshots to `docs/screenshots/` with these names (they then show up here).

| | |
|---|---|
| ![Landing page](docs/screenshots/01-landing.png) Landing page | ![Verification progress](docs/screenshots/02-verification.png) Verification progress |
| ![AI document result](docs/screenshots/03-driver-documents.png) Driver: AI document result | ![Offer a ride](docs/screenshots/04-offer-ride.png) Driver: offer a ride (map + fare) |
| ![Search rides](docs/screenshots/05-search.png) Rider: search (list + map) | ![Plans and payment](docs/screenshots/06-plans.png) Rider: plans + Razorpay |
| ![Admin dashboard](docs/screenshots/07-admin-dashboard.png) Admin dashboard | ![Document review split view](docs/screenshots/08-document-review.png) Admin: document review split view |
| ![Incident queue](docs/screenshots/09-incident-queue.png) Admin: incident queue with SLA timers | ![Incident ticket](docs/screenshots/10-incident-ticket.png) Incident ticket + timeline |

---

## Features

**Everyone**
- Register as rider and/or driver; switch between **Rider / Driver mode** in the top bar.
- 4-step verification with a live progress screen: email link → phone OTP (6 digits, 5 min, 3 tries) → government ID (AI name check, only the last 4 digits stored) → admin approval.
- Report an incident within **2 days** of a ride, with photos; follow the ticket's **timeline** and **SLA countdown**.

**Drivers**
- Add vehicles; upload RC / Insurance / PUC (image or PDF, drag & drop) → **AI result**: fields read, every rule pass/fail with the reason, confidence score.
- Vehicle becomes **ACTIVE** only when all 3 documents are approved and valid; expiry warnings and a daily expiry job.
- Offer rides on a map (OpenStreetMap + place search), road distance from OSRM, fare preview, **recurring weekdays**.
- Start each rider's trip with their **4-digit PIN**, end the ride (no-shows marked), rate riders, **earnings** chart.

**Riders**
- **Geo search**: pickup and drop both within 3 km of a ride; filters (time, price, vehicle type), sort, list + map view.
- Subscription plans with ride quota, distance limit and fare discount; **Razorpay** checkout (test mode / mock), upgrade with proration, downgrade at renewal, auto-renew, **PDF invoices**.
- Book seats (no double booking even under races), cancel with a free-cancel cutoff, rate drivers.

**Admins**
- **Dashboard**: stat cards + charts from all services in one call (still works if a service is down).
- **ID checks** and **vehicle document review** in a split view: protected file on the left, AI fields (editable) + rule results + confidence on the right.
- **Incident queue** ordered by priority → SLA breach → deadline, live SLA timers, **AI-suggested priority and summary**, status workflow, suspend the reported user.
- **Users** (search, suspend / unsuspend) and **Plans** management.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18 + Vite, React Router v6, Tailwind CSS v4, TanStack Query, React Hook Form + Zod, Axios (refresh interceptor), Leaflet + react-leaflet + OpenStreetMap / Nominatim, Recharts, react-hot-toast, lucide-react, dayjs, Razorpay Checkout |
| Backend | Node.js 22, Express 5, Mongoose 9 (MongoDB, one database per service), Zod, JWT (access + rotating refresh cookie), bcryptjs, Multer, node-cron, pdfkit, Nodemailer, http-proxy-middleware, Swagger (swagger-jsdoc + UI) |
| AI | tesseract.js (OCR), pdf-to-img (PDF → image), Google Gemini via `@google/genai` (one swappable file: `backend/shared/src/ai/aiClient.js`) |
| Maps / routing | OpenStreetMap tiles, Nominatim search, OSRM road routing (haversine × 1.3 fallback) |
| Payments | Razorpay (test mode), HMAC-SHA256 signature check; MOCK mode without keys |
| Testing | Jest + Supertest + mongodb-memory-server (backend), Vitest (frontend), Postman collection (132 requests) |

---

## Architecture

```mermaid
flowchart LR
    C["React app :5173<br/>(also Postman / Swagger)"] -->|"HTTPS + JWT"| G["API Gateway :5000<br/>JWT check, rate limit,<br/>proxy, admin dashboard"]

    G --> U["user-service :5001<br/>auth, OTP, ID check"]
    G --> V["vehicle-service :5002<br/>vehicles, AI documents"]
    G --> R["ride-service :5003<br/>rides, search, bookings"]
    G --> S["subscription-service :5004<br/>plans, Razorpay, quota,<br/>invoices, earnings"]
    G --> I["incident-service :5005<br/>tickets, SLA, AI triage"]

    U --- DU[("rs_users")]
    V --- DV[("rs_vehicles")]
    R --- DR[("rs_rides")]
    S --- DS[("rs_subscriptions")]
    I --- DI[("rs_incidents")]

    R -.->|"verified? vehicle active?"| U
    R -.-> V
    R -.->|"quota consume / refund,<br/>record earning"| S
    V -.->|"hide / show rides"| R
    V -.->|"driver name, email"| U
    I -.->|"booking + 2-day window"| R
    I -.->|"suspend user"| U
    S -.-> U

    V -.-> AI["Gemini API<br/>(via aiClient.js)"]
    U -.-> AI
    I -.-> AI
    R -.-> OSRM["OSRM routing<br/>(OpenStreetMap)"]
    S -.-> RZP["Razorpay<br/>(test mode)"]
```

- **Gateway** is the only entry point. It verifies the access token (except public routes), rate-limits, forwards `/api/...` to the right service **unchanged**, and builds the admin dashboard from every service's stats.
- **Each service** is its own Express app with its **own database**. Each one verifies the JWT again, so it is safe even when called directly on its port.
- **Dotted lines** = internal REST calls to `/internal/...` with the `x-service-token` header. The gateway never forwards `/internal`.

### AI document verification

```mermaid
flowchart LR
    UP["Driver uploads<br/>RC / Insurance / PUC"] --> SAVE["Save file (private)<br/>status PROCESSING (202)"]
    SAVE --> OCR["OCR - tesseract.js<br/>(PDF -> first page image)"]
    OCR --> LLM["Gemini: text -> JSON fields"]
    LLM --> ZOD{"Zod valid?"}
    ZOD -- "no (retry once)" --> LLM
    ZOD -- yes --> RULES["Our rules<br/>age, validity, period,<br/>number + name match"]
    RULES --> SCORE["Confidence = 50% rules<br/>+ 30% fields found + 20% OCR"]
    SCORE --> ST["AI_PASSED / AI_FLAGGED"]
    LLM -- "no API key / AI fails" --> MAN["NEEDS_MANUAL_REVIEW"]
    ST --> ADMIN["Admin split view:<br/>correct fields, approve / reject"]
    MAN --> ADMIN
    ADMIN --> ACT["All 3 approved + valid<br/>-> vehicle ACTIVE"]
```

The AI never approves anything on its own - it prepares the admin's decision.

### Booking a seat (the most important flow)

```mermaid
sequenceDiagram
    participant Rider
    participant GW as Gateway
    participant RS as ride-service
    participant US as user-service
    participant SS as subscription-service
    Rider->>GW: POST /api/bookings { rideId, seats } (JWT)
    GW->>RS: forward (JWT checked)
    RS->>US: GET /internal/users/:id
    US-->>RS: status VERIFIED?
    RS->>SS: POST /internal/quota/consume { riderId, bookingId, distanceKm }
    SS-->>RS: OK + discount % (or 403 NO_ACTIVE_PLAN / DISTANCE_OVER_LIMIT / NO_RIDES_LEFT)
    RS->>RS: findOneAndUpdate({ seatsAvailable >= seats }, { $inc: -seats })  (atomic)
    alt seat taken by someone else
        RS->>SS: POST /internal/quota/refund (compensating action)
        RS-->>Rider: 409 NO_SEATS
    else seat reserved
        RS->>RS: create Booking + 4-digit PIN (unique index: 1 per rider per ride)
        RS-->>Rider: 201 booking + PIN + fare after discount
    end
```

Our local MongoDB is a single server (no replica set), so multi-document transactions are not available. The booking flow therefore uses an **atomic seat update** plus **compensating actions** (give the seat back, refund the quota) if a later step fails. The test suite runs 5 riders racing for 1 seat: exactly 1 wins, and the quota is returned to the others.

### Frontend: login session

```mermaid
sequenceDiagram
    participant App as React app
    participant AX as axios (api/client.js)
    participant GW as Gateway
    App->>GW: POST /auth/login
    GW-->>App: accessToken (kept in memory) + refresh cookie (httpOnly)
    App->>AX: GET /rides/mine
    AX->>GW: Authorization: Bearer <access>
    GW-->>AX: 401 (access token expired after 15 min)
    AX->>GW: POST /auth/refresh (cookie) - ONE refresh shared by all waiting requests
    GW-->>AX: new accessToken + rotated cookie
    AX->>GW: retry GET /rides/mine
    GW-->>App: 200
```

The access token is never in localStorage (an XSS script cannot steal it later). Refresh tokens rotate on every use; re-using an old one logs the user out everywhere.

---

## Folder structure

```
Ride Sharing/
├── backend/          # API gateway + 5 microservices + shared code (npm workspaces) - see backend/README.md
│   ├── gateway/      # port 5000: JWT check, rate limit, proxy, admin dashboard
│   ├── services/     # user, vehicle, ride, subscription, incident (ports 5001-5005)
│   ├── shared/       # @rs/shared: auth, validation, AI client, OCR, storage, email, dates...
│   ├── scripts/      # env:init, seed:demo, demo:files
│   ├── postman/      # Postman collection (132 requests) + environment
│   ├── docker-compose.yml, Dockerfile
│   ├── package.json  # workspaces + backend scripts
│   └── .env.example
├── frontend/         # React 18 + Vite app - see frontend/README.md
│   ├── src/          # api, hooks, context, components, pages, utils, validation
│   ├── e2e/          # Playwright browser tests
│   ├── public/
│   ├── package.json
│   └── .env.example
├── docs/             # screenshots
├── BUGS_REPORT.md    # final audit
├── DEMO_CHECKLIST.md # presentation script
├── package.json      # convenience scripts only (npm run setup, dev:all, test, ...)
└── README.md
```

---

## Commands (run from the repo root)

| Command | What it does |
|---|---|
| `npm run setup` | install everything (root, `backend/`, `frontend/`) |
| `npm run env:init` | create `backend/.env` / add new keys from `backend/.env.example` (never overwrites) |
| `npm run seed:demo` | demo data in all 5 databases (DELETES existing data in `rs_*`) |
| `npm run dev:all` | backend (gateway + 5 services) + React app |
| `npm run dev` / `npm run dev:frontend` | only the backend / only the React app |
| `npm test` | backend tests (225) |
| `npm run test:client` | frontend unit tests (17) |
| `npm run test:e2e` | browser tests (19, Playwright) - the full demo + every page at desktop/mobile width |
| `npm run build` | production build of the React app (`frontend/dist`) |
| `npm run demo:files -- "Name" MH12XY4321` | sample RC / Insurance / PUC PDFs + ID image in `backend/demo-files/` |
| `npm run seed:admin` · `npm run razorpay:sign -- <order_id>` | re-create the admin · sign a test payment |

Each part also runs on its own: `cd backend && npm run dev` and `cd frontend && npm run dev` (details in their READMEs).
Settings: `backend/.env` (secrets, ports, API keys) and `frontend/.env` (`VITE_API_URL` = the gateway, default `http://localhost:5000/api`).

### Demo logins (after `npm run seed:demo`)

| Role | Email | Password | What is there |
|---|---|---|---|
| Admin | `admin@rideshare.local` | `ADMIN_PASSWORD` in `backend/.env` | dashboard, queues, everything |
| Driver (+ rider) | `rahul.driver@demo.rideshare.local` | `Demo@1234` | Swift MH12AB1234 ACTIVE, rides, earnings |
| Driver | `priya.driver@demo.rideshare.local` | `Demo@1234` | Honda City, PUC expiring + renewed PUC **AI_FLAGGED** in the review queue |
| Rider | `asha.rider@demo.rideshare.local` | `Demo@1234` | Standard plan, booking tomorrow 09:00 with a PIN |
| Rider | `vikram.rider@demo.rideshare.local` | `Demo@1234` | Premium plan, ratings, a breached SAFETY ticket |
| New user | `neha.new@demo.rideshare.local` | `Demo@1234` | ID waiting in the verification queue (**AI_FLAGGED**) |

In mock mode the **email verification link** and the **phone OTP** are printed in the user-service terminal.

---

## API keys (all optional)

The app runs without any key: AI checks go to manual review, payments use a clearly marked MOCK mode, emails and OTPs are printed in the terminal, routing falls back to an estimate. To use real Gemini, Razorpay (test mode) or SMTP keys, put them in `backend/.env` - which key, where to get it and how to check it: [backend README → Testing with real keys](backend/README.md#testing-with-real-keys).

---

## Testing

```bash
npm test              # backend: 225 tests (unit + API + security)
npm run test:client   # frontend unit tests: 17
npm run test:e2e      # browser tests (Playwright + Chromium): 19 - needs MongoDB running
npm run build         # production build
```

| Suite | Tests | What it covers |
|---|---|---|
| Backend (Jest + Supertest) | 225 | every business rule, the security cases (access control, tokens, NoSQL injection, uploads), IST dates - per-package table in [backend/README.md](backend/README.md#tests) |
| Frontend unit (Vitest) | 17 | **one shared token refresh for parallel 401s**, ₹ / IST date formats (also on a UTC computer), form schemas, SLA countdown |
| **E2E (Playwright)** | 19 | the whole [DEMO_CHECKLIST.md](DEMO_CHECKLIST.md) story in a real browser (register → OTP → ID → admin → vehicle + documents → offer → mock payment → book / cancel / book → PIN (wrong first) → end → earnings → ratings → incident → RESOLVED → dashboard), then every main page as each role at 1366 px and 375 px: no JS/console errors, no failed requests or 5xx, nothing blank, no sideways scroll, maps load |

**E2E tests** (`frontend/e2e/`): the run seeds its **own** databases (`rs_e2e_*`) and starts its own copy of the app on ports 5100-5105 / 5273, so your normal data and `npm run dev:all` are not touched. It reads the email link and the OTP from the log (`frontend/e2e/.logs/stack.log`), stubs the place search (Nominatim) and saves screenshots to `e2e-screenshots/` (desktop-1366, mobile-375, flow). First time only: `npx playwright install chromium` in `frontend/`. Report: `npx playwright show-report` in `frontend/`.

## Known limitations / next steps

- SMS OTP is mock-only (provider interface ready in `backend/services/user-service/src/services/sms/smsProvider.js`).
- No in-app notifications API (emails only).
- **Suspended users:** suspension revokes all sessions at once (refresh and login fail), and booking or offering rides is blocked immediately because ride-service checks the user live. Other pages work only until the current access token expires (at most 15 minutes), the usual trade-off of stateless JWTs. Future options: a shorter access token (`JWT_ACCESS_EXPIRES_IN`), or a live suspension check in the gateway.
- `npm audit` lists 5 moderate warnings (react-router 6, swagger-jsdoc's glob/minimatch). None is exploitable in how the app uses them; fixing them needs major upgrades, planned after the presentation. Details in [BUGS_REPORT.md](BUGS_REPORT.md).
- Auto-renew creates a renewal order and emails the rider; test mode cannot charge a card automatically.
- No Razorpay webhook (verification is done with the signature from Checkout).
- Files are stored on the local disk (`backend/uploads/`); `backend/shared/src/storage/storage.js` is the one place to switch to cloud storage.
