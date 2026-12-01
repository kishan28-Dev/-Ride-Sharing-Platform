# RideShare - React frontend

React 18 + Vite · React Router v6 · Tailwind CSS v4 · TanStack Query · React Hook Form + Zod · Leaflet + OpenStreetMap (Nominatim search) · Recharts · react-hot-toast · lucide-react · dayjs · Razorpay Checkout.

## Run the frontend on its own

The app needs the backend running (gateway on http://localhost:5000) - start it with `cd backend && npm run dev`, or start both from the repo root with `npm run dev:all` (see the [main README](../README.md)).

```bash
cd frontend
npm install
cp .env.example .env     # Windows (cmd): copy .env.example .env
npm run dev              # http://localhost:5173
```

| Script (inside `frontend/`) | What it does |
|---|---|
| `npm run dev` | Vite dev server on http://localhost:5173 |
| `npm test` | unit tests (Vitest, 17) |
| `npm run test:e2e` | browser tests (Playwright, 19): the whole demo + every page at 1366/375 px. Starts its own backend copy on ports 5100-5105 + this app on 5273 with separate `rs_e2e_*` databases; needs MongoDB running. First time: `npx playwright install chromium` |
| `npm run build` / `npm run preview` | production build in `dist/` / serve the build |

From the repo root the same: `npm run dev:frontend`, `npm run test:client`, `npm run test:e2e`, `npm run build`.

All dates are shown and entered in Indian time (Asia/Kolkata) whatever the viewer's computer is set to (`utils/format.js`).

| Variable | Default | Meaning |
|---|---|---|
| `VITE_API_URL` | `http://localhost:5000/api` | the gateway (never a service port) |
| `VITE_MOCK_RAZORPAY_SECRET` | `mock_razorpay_secret` | only for MOCK payments (backend without Razorpay keys) |
| `VITE_NOMINATIM_URL` | `https://nominatim.openstreetmap.org` | place search |

## Structure

```
src/
├── api/          client.js (axios + refresh) · authApi · vehicleApi · rideApi · subscriptionApi · incidentApi · adminApi · fileApi · geoApi
├── hooks/        React Query hooks (useQueries.js), queryKeys, useCheckout (Razorpay), useDebounce / useCountdown / useBlobUrl
├── context/      AuthContext - the only global state (user, mode, login/logout)
├── components/
│   ├── ui/       Button, Input/Select/Textarea/Checkbox/Toggle, Card, Badge, Modal, ConfirmDialog, Tabs, Table, States (Skeleton/Empty/Error/QueryState), FileUpload, Pagination, PageHeader/Alert
│   ├── layout/   PublicLayout, DashboardLayout (sidebar / drawer / bottom bar), Guards (RequireAuth, GuestOnly, RoleGuard, VerifiedGuard)
│   ├── map/      LocationPicker, PlaceSearchInput, RouteMap, RideMarkers
│   ├── shared/   StatusBadge, SecureFile (protected file viewer + image), ConfidenceMeter, RuleResults, ExtractedFields, SlaTimer, Timeline, RatingStars, OtpInput, VerificationProgress, DriverRideActions, ...
│   └── admin/    DashboardCharts, IncidentAdminPanel
├── pages/        public · auth · common · rider · driver · incidents · admin
├── validation/   Zod schemas (same rules as the backend)
├── utils/        format (₹, dates), statusColors, constants, forms, loadScript
├── routes.jsx    every page + its guards (pages are lazy-loaded)
└── main.jsx      providers
```

## How auth works (viva notes)

1. **Access token in memory only** (`api/client.js`), never in localStorage → an XSS script cannot read it later. The **refresh token** is an httpOnly cookie the backend sets (`withCredentials: true`).
2. **On app start** `AuthContext` calls `POST /auth/refresh` once to restore the session.
3. **On a 401** the axios interceptor refreshes **once** and retries. Concurrent 401s share the same refresh promise. This is required because the backend rotates refresh tokens and treats re-use as theft (logs out everywhere); it also makes React 18 StrictMode's double effects safe. Tested in `src/api/client.test.js`.
4. If the refresh fails → toast + redirect to `/login`.
5. Requests that change status/roles (OTP, ID upload, add role) return a new access token, which `applySession` stores, so guards update immediately.

**Guards:** `RoleGuard` (RIDER / DRIVER / ADMIN; a rider can add the driver role right there), `VerifiedGuard` (search/book and offer need `VERIFIED`, otherwise the verification progress screen is shown). Users with both roles switch **Rider / Driver mode** in the top bar.

## Design rules

- One primary colour (`brand-*` = teal, defined in `src/index.css`), slate greys, white rounded cards, soft shadows.
- Every data page uses `<QueryState>`: loading skeleton → error with *Try again* → empty state with an action.
- Every status uses `<StatusBadge>` with fixed colours (`utils/statusColors.js`).
- Money always via `formatCurrency` (₹, Indian grouping); dates via `formatDateTime` ("24 Nov 2026, 9:30 AM").
- Submit buttons get `loading` (disabled while the request runs) - nothing is submitted twice.
- Accessibility: labels linked to inputs, errors announced (`aria-describedby`), focus-trapped modals with Esc, keyboard tabs/combobox/OTP boxes, skip-to-content link.
- Mobile: sidebar becomes a drawer + a bottom bar; maps and lists stack.

See [API_MAP.md](API_MAP.md) for every endpoint used by each page and the list of backend gaps.
