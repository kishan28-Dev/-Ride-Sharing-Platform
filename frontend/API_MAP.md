# Frontend → API map

Built from the real backend code (routes, validators, response mappers). **Every call goes through the gateway**: `VITE_API_URL=http://localhost:5000/api`.
Responses are `{ success: true, data }`; errors `{ success: false, message, errors?: [{ field, message }], code? }`.

Legend: 🌐 public · 🔑 logged in · 🧍 RIDER · 🚗 DRIVER · 🛡️ ADMIN. Client functions live in `src/api/*.js`.

## Public & auth pages (`authApi`)

| Page | Method + URL | Body | Response `data` | Who |
|---|---|---|---|---|
| Register | `POST /auth/register` | `{ name, email, phone, password, roles: ['RIDER'\|'DRIVER'] }` | `{ user, accessToken }` + refresh cookie | 🌐 |
| Login | `POST /auth/login` | `{ email, password }` | `{ user, accessToken }` + cookie | 🌐 |
| App start / 401 retry | `POST /auth/refresh` | cookie | `{ user, accessToken }` (rotates cookie) | 🌐 |
| Logout | `POST /auth/logout` | cookie | `{ message }` | 🌐 |
| Verify email | `POST /auth/verify-email` | `{ token }` (from `?token=`) | `{ message, user }` | 🌐 |
| Forgot password | `POST /auth/forgot-password` | `{ email }` | `{ message }` (same for unknown emails) | 🌐 |
| Reset password | `POST /auth/reset-password` | `{ token, password }` | `{ message }` | 🌐 |
| Landing (plans) | `GET /plans` | - | `{ plans: [{ id, code, name, price, ridesPerMonth, maxDistancePerRideKm, discountPercent, periodDays }] }` | 🌐 |

## Common pages

| Page | Method + URL | Body | Response `data` | Who |
|---|---|---|---|---|
| Profile | `GET /users/me` · `PATCH /users/me` | `{ name?, phone? }` | `{ user }` | 🔑 |
| Profile | `POST /users/me/change-password` | `{ currentPassword, newPassword }` | `{ user, accessToken }` | 🔑 |
| Profile / RoleGuard | `POST /users/me/roles` | `{ role }` | `{ user, accessToken }` | 🔑 |
| Verification progress | `GET /users/me/verification` | - | `{ status, isVerified, currentStep, steps[], otp: { active, attemptsLeft, resendAfterSeconds, expiresAt }, idVerification: { docType, idLast4, aiStatus, rejectionReason } }` | 🔑 |
| Verification | `POST /users/me/email/resend` | - | `{ message }` | 🔑 |
| Verify OTP | `POST /users/me/phone/send-otp` · `POST /users/me/phone/verify-otp` | `{ otp }` | `{ otp }` · `{ user, accessToken }` | 🔑 |
| ID upload | `POST /users/me/id-document` (multipart) | `docType, idNumber, file` | `{ user, accessToken }` (202) | 🔑 |

## Driver pages (`vehicleApi`, `rideApi`, `earningsApi`)

| Page | Method + URL | Body / params | Response `data` | Who |
|---|---|---|---|---|
| My vehicles | `GET /vehicles/mine` | - | `{ vehicles: [{ ..., status, statusReason, maxOfferSeats, documents: { RC: { latest, approved, daysLeft, expiryWarning }, INSURANCE, PUC } }] }` | 🚗 |
| Add vehicle | `POST /vehicles` | `{ vehicleNumber, make, model, color?, type, seats, fuelType, registrationYear }` | `{ vehicle }` | 🚗 |
| Vehicle documents | `GET /vehicles/:id` (polled while AI runs) | - | `{ vehicle, documents: [{ id, docType, version, fileUrl, ai: { status, extracted, ruleResults, confidenceScore, note }, reviewStatus, review, finalFields, expiresAt }] }` | owner |
| Vehicle documents | `POST /vehicles/:id/documents/:docType` (multipart `file`) | RC \| INSURANCE \| PUC | `{ document }` (202, ai.status PROCESSING) | 🚗 |
| Vehicle documents | `GET /vehicles/documents/:id/file` (blob) · `DELETE /vehicles/:id` | - | file · `{ message }` | owner |
| Offer ride | `POST /rides/fare-preview` | `{ pickup, drop, vehicleId }` (place = `{ address, lat, lng }`) | `{ route: { distanceKm, durationMin, source, geometry }, fare: { baseFare, perKmRate, perSeat } }` | 🔑 |
| Offer ride | `POST /rides` | `{ vehicleId, pickup, drop, departureAt, seats, recurringDays[], notes? }` | `{ count, rides }` | 🚗 |
| My rides | `GET /rides/mine?tab=upcoming\|ongoing\|completed\|cancelled&page` | - | `{ items: [ride + bookings[] (rider name, seats, boarded) + seatsBooked], total, totalPages }` | 🚗 |
| My rides / details | `POST /rides/:id/start` · `/end` · `/cancel` | `{ bookingId, pin }` · - · `{ reason }` | `{ ride, booking }` · `{ ride, summary }` · `{ ride, cancelledBookings }` | 🚗 |
| Rate rider | `POST /ratings` | `{ bookingId, stars, comment? }` | `{ rating }` | 🔑 |
| Earnings | `GET /earnings/me` · `GET /earnings/me/rides?page` | - | `{ totalEarnings, totalRides, thisMonth, monthly[12] }` · paged items | 🚗 |

## Rider pages (`rideApi`, `bookingApi`, `subscriptionApi`, `billingApi`)

| Page | Method + URL | Body / params | Response `data` | Who |
|---|---|---|---|---|
| Search | `GET /rides/search` | `pickupLat, pickupLng, dropLat, dropLng, date, seats, radiusKm?, timeFrom?, timeTo?, maxPrice?, vehicleType?, sort, page` | `{ items: [ride + driver {name, rating} + match {pickupDistanceKm, dropDistanceKm} + yourPrice], plan, total, totalPages }` | 🔑 |
| Ride details | `GET /rides/:id?seats=n` | - | rider: `{ ride, yourPrice, plan, bookingCheck { canBook, code, message }, myBooking }` · driver: `{ ride, bookings }` | 🔑 |
| Book | `POST /bookings` | `{ rideId, seats }` | `{ booking (with pin), ridesLeft }` | 🧍 |
| My bookings | `GET /bookings/me?tab=upcoming\|completed\|cancelled&page` | - | items with `pin`, `cancellation { canCancel, freeCancelUntil, quotaWillBeRefunded }`, `canRate`, `driver` | 🧍 |
| My bookings | `POST /bookings/:id/cancel` | `{ reason? }` | `{ booking, quotaRefunded, message }` | 🧍 |
| Plans | `GET /subscriptions/me` | - | `{ subscription: { plan, ridesUsed, ridesLeft, ridesPerMonth, endAt, daysLeft, autoRenew, scheduledDowngrade }, pendingRenewal }` | 🧍 |
| Plans (Razorpay) | `POST /subscriptions/orders` → Checkout → `POST /subscriptions/verify` | `{ planId }` → `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }` | `{ payment, checkout: { key, orderId, amount, currency, mode } }` → `{ payment, subscription }` | 🧍 |
| Plans | `POST /subscriptions/orders/:orderId/fail` · `PATCH /subscriptions/me/auto-renew` · `POST/DELETE /subscriptions/me/downgrade` | `{ reason }` · `{ autoRenew }` · `{ planId }` | updated objects | 🧍 |
| Billing | `GET /billing/payments?page` · `GET /billing/payments/:id/invoice` (blob PDF) | - | paged payments with `invoiceUrl` | 🔑 |

## Incident pages (`incidentApi`) - rider and driver

| Page | Method + URL | Body / params | Response `data` | Who |
|---|---|---|---|---|
| Report incident | `GET /incidents/eligible-bookings` | - | `{ bookings: [{ id, role, status, ride { pickup, drop, departureAt, vehicleNumber }, canReport, windowEndsAt, reason }] }` | 🔑 |
| Report incident | `POST /incidents` (multipart) | `bookingId, type, description, photos[] (max 3)` | `{ incident }` (201; AI triage runs in the background) | 🔑 |
| Help & safety | `GET /incidents/me?page` | - | paged tickets with `sla { slaHours, etaAt, remainingMinutes, breached }` | 🔑 |
| Ticket | `GET /incidents/:id` · `GET /incidents/:id/photos/:i` (blob) · `POST /incidents/:id/comments` | `{ comment }` | `{ incident }` with `timeline[]` (admins also get `reporter`, `reportedUser`, `aiSuggestion`) | reporter / 🛡️ |

## Admin pages (`adminApi`)

| Page | Method + URL | Body / params | Response `data` |
|---|---|---|---|
| Dashboard | `GET /admin/dashboard` (gateway) | - | `{ cards, charts { ridesPerDay[14], planSplit, incidentsByType, usersByStatus, bookingsByStatus }, unavailable[], generatedAt }` |
| ID checks | `GET /users?status=ID_SUBMITTED&page` | - | paged users (flagged first) with `idVerification { aiStatus, ai { confidenceScore, checks, extracted } }` |
| ID review | `GET /users/:id` · `GET /users/:id/id-document/file` (blob) · `PATCH /users/:id/id-verification` | `{ decision: APPROVE\|REJECT, reason? }` | `{ user }` |
| Documents | `GET /vehicles/admin/documents?reviewStatus&aiStatus&docType&page` | - | paged documents + `vehicle` |
| Document review | `GET /vehicles/admin/documents/:id` · `PATCH /vehicles/admin/documents/:id/review` | `{ decision, reason?, fields?: { only the changed fields } }` | `{ document, vehicle, driver, previousVersions }` · `{ document, vehicle }` |
| Incidents | `GET /incidents/admin/queue?status&type&priority&breached&page` | - | paged tickets (priority → breach → deadline) |
| Ticket (admin) | `PATCH /incidents/:id/triage` · `PATCH /incidents/:id/status` · `POST /incidents/:id/suspend-user` | `{ priority?, summary? }` · `{ status, comment? }` · `{ reason }` | `{ incident }` |
| Users | `GET /users?search&status&role&page` · `PATCH /users/:id/suspend` · `PATCH /users/:id/unsuspend` | `{ reason }` | paged users · `{ user }` |
| Plans | `GET /plans?includeInactive=true` · `PATCH /plans/:id` | `{ name, description, price, ridesPerMonth, maxDistancePerRideKm, discountPercent }` or `{ isActive }` | `{ plan, note }` |

## Gaps found and how they were handled

| # | Gap | Status |
|---|---|---|
| 1 | No notifications API (only emails) | Not built (no notifications page, as the prompt said) |
| 2 | The strict auth rate limit counted `/auth/refresh` (runs on every page load) | **Fixed (approved):** `/auth/refresh` is exempt; login, register, password and OTP routes keep the 20 / 15 min limit (`gateway/src/middlewares/authRateLimit.js`, tested) |
| 3 | `/rides/mine` had no "already rated" flag for the driver | **Fixed (approved):** each booking has `riderRated`; the driver sees "Rated" instead of the Rate button (tested) |
| 4 | Payments in MOCK mode (no Razorpay keys) have no real checkout | A clearly marked test-payment dialog signs the order with the known mock secret (`VITE_MOCK_RAZORPAY_SECRET`); add Razorpay test keys for the real checkout |
| 5 | Protected files need the `Authorization` header | Loaded with axios as Blob (`src/api/fileApi.js`, `useBlobUrl`, `SecureFile`) |
