# Presentation demo checklist

The demo follows one story: **a new driver joins → the admin verifies them with AI help → a rider books and rides → the rider reports an incident → the admin resolves it.**
It takes about 15 minutes. Tick each box as you go. The 💬 lines are things to say to the examiners while you click.

---

## 0. Before the presentation (10 minutes, do it before you are called)

- [ ] MongoDB service is running (Windows: *Services → MongoDB → Running*).
- [ ] In the project folder:
  ```bash
  npm run seed:demo                                   # fresh demo data (deletes old rs_* data)
  npm run demo:files -- "Arjun Mehta" MH12XY4321      # sample RC / Insurance / PUC / ID in backend/demo-files
  npm run dev:all                                     # API :5000 + app :5173
  ```
- [ ] Wait until the terminal shows all 6 backend apps listening, then open http://localhost:5000/health/services. All services should be `UP`.
- [ ] Open **two browser windows**:
  - **Window A (normal):** http://localhost:5173. This is for the driver, Arjun, and later for Rahul.
  - **Window B (incognito / private):** http://localhost:5173. This is for the admin and the rider.

  Each window keeps its own login cookie, so you can be logged in as two people at once. If you need a third person, log out in one window first.
- [ ] Keep the terminal visible. The **email link** and the **OTP** are printed there (mock mode, no real SMS or email needed).
- [ ] Note your admin password: the `ADMIN_PASSWORD` line in `backend/.env`.
- [ ] Zoom the browser to 110–125% so the examiners can read it.

> 💬 "Everything runs locally: a React frontend, an API gateway and 5 microservices, each with its own MongoDB database. No Docker needed."

---

## 1. A new driver registers (Window A, about 3 minutes)

- [ ] **Register**: name `Arjun Mehta` (exactly like the sample files), a new email, a 10-digit phone number, password `Demo@1234`, role **Driver**.
- [ ] You land on the **Verification** screen with 4 steps.
  > 💬 "A user cannot book or offer rides until all 4 steps are done: email, phone, government ID, admin approval."
- [ ] **Email**: in the terminal, find the line *Verify your email address* (from user-service). Copy the `http://localhost:5173/verify-email?token=...` link and open it in Window A. You should see "Email verified".
- [ ] **Phone**: click *Verify phone* → *Send OTP*. Copy the 6-digit OTP from the terminal.
  - Optional: type a wrong OTP first. It shows "2 tries left".
  - Then type the right one.
  > 💬 "OTPs are hashed in the database, expire in 5 minutes and allow 3 tries. The check is atomic, so parallel guesses can't beat the limit."
- [ ] **ID**: *Upload ID*. Choose Aadhaar, type a 12-digit number that does not start with 0 or 1 (e.g. `2345 6789 0123`), and pick `backend/demo-files/ID.png`. You see "AI is checking…".
  > 💬 "We never store the full Aadhaar number, only the last 4 digits. The number is masked before the AI sees it, and the photo is deleted after the admin decides."
- [ ] The status becomes **AI flagged** or **Manual review**. That's expected: the sample image is not a real card, and without a Gemini key everything goes to manual review.

## 2. The admin approves the ID (Window B, about 1 minute)

- [ ] Log in as `admin@rideshare.local` with your `ADMIN_PASSWORD`. The **Dashboard** opens.
  > 💬 "The dashboard is one API call. The gateway asks all 5 services for their numbers in parallel; if one service is down, the rest still shows."
- [ ] Open **ID checks**. Arjun is listed (flagged items are at the top). Click him to open the **split view**: the ID image is on the left; on the right are the AI checks and the confidence score.
- [ ] Click **Approve**.
- [ ] Window A: within 30 seconds (or after a refresh), Arjun's verification shows **Verified**.

## 3. Driver adds a vehicle and uploads documents (Window A, about 2 minutes)

- [ ] **Vehicles → Add vehicle**:
  - number `MH12XY4321`
  - make Maruti, model Swift
  - type Hatchback, 5 seats, Petrol
  - year 3 years ago
- [ ] On the vehicle page, upload the documents by drag-and-drop:
  - `backend/demo-files/RC.pdf` to RC
  - `backend/demo-files/INSURANCE.pdf` to Insurance
  - `backend/demo-files/PUC.pdf` to PUC
- [ ] Each card shows "Checking your document…" and then the AI result: the fields it read, every rule as pass/fail with its reason, and the confidence bar.
  > 💬 "Pipeline: OCR with tesseract.js, then the LLM returns the fields as JSON. We validate that with Zod and retry once. Then our own rules run: RC at most 15 years old, insurance valid today with a policy of at least 1 year, PUC valid for 6 months, owner name matches the driver. The AI never approves anything — a human makes the final decision."

## 4. Admin reviews the documents — the split view (Window B, about 3 minutes)

- [ ] Open **Documents**. Arjun's 3 documents are waiting, plus Priya's PUC, which the AI flagged.
- [ ] **Priya's PUC (MH14CD5678)**:
  - The AI misread the number as `MH14CD5578`. The *Vehicle number matches* rule shows a red ✗.
  - On the left, zoom into the PDF: it clearly says `MH14CD5678`.
  - Correct the field. A pencil icon and "AI read: …" appear.
  - Click **Approve with changes**.
  > 💬 "The admin can correct what the AI read. The backend re-runs the rules with the corrected values and records which fields were edited."
- [ ] **Arjun's RC, Insurance and PUC**: check the fields against the file on the left (fill in any the AI could not read), then **Approve** each one.
- [ ] Window A: the vehicle turns **Active**.
  > 💬 "A vehicle is active only while all three documents are approved and not expired. A daily job at 06:00 emails drivers 7 days before expiry, and on the day a document expires it deactivates the vehicle and hides its future rides."

## 5. Driver offers a ride (Window A, about 1 minute)

- [ ] **Offer a ride**:
  - Pickup: search *Wakad, Pune*.
  - Drop: *FC Road, Pune*. You can also click on the map.
  - The fare preview appears with the road route drawn.
  - Departure: **today, about 20 minutes from now**, so the ride can be started during the demo. Seats: 3.
- [ ] **Publish**. It now appears in **My rides → Upcoming**.
  > 💬 "The fare is ₹20 plus a per-km rate by vehicle type. The distance comes from OSRM road routing on OpenStreetMap, with a straight-line estimate if OSRM is down."

## 6. A rider books a seat (Window B, about 2 minutes)

- [ ] Log out the admin, then log in as `vikram.rider@demo.rideshare.local` / `Demo@1234` (Premium plan).
- [ ] **Find a ride**: Wakad → FC Road, today. Arjun's ride shows in the list and on the map, and clicking the card highlights its route.
  > 💬 "Search uses MongoDB 2dsphere geo queries: both the pickup and the drop must be within 3 km of the route's points."
- [ ] **View & book**. The price includes the 10% Premium discount. Book 1 seat and note the **4-digit PIN**.
  > 💬 "Seats are reserved with one atomic database update, so two riders can never get the last seat; our test races 5 riders for 1 seat. If a later step fails, a compensating action returns the seat and the ride quota."

## 7. The ride (Window A, about 1 minute)

- [ ] Arjun: **My rides → Start ride**. Enter Vikram's PIN.
  - Optional: try a wrong PIN first. It shows tries left.
- [ ] **End ride**, then open **Earnings**: the ride appears.
- [ ] **My rides → Completed**: click **Rate** on Vikram and give 5 stars. The button turns into **Rated**.

## 8. The rider reports an incident (Window B, about 1 minute)

- [ ] Vikram: open **My bookings → Completed**. Click **Rate driver**, then **Report a problem**.
- [ ] The ride is pre-selected, with the note "Report before <date>" (the 2-day window).
  - Type: **Safety concern**. The form says "We aim to resolve this within 24 hours."
  - Description: e.g. *"Driver was speeding and using the phone on the highway."*
  - Optionally attach `backend/demo-files/ID.png` as a photo.
- [ ] Click **Submit**. Ticket `#2026-000X` opens with a live **SLA timer** and the **timeline**.
  > 💬 "Ticket numbers are year plus a counter that restarts every year, made atomic with a counter document. Incidents can only be reported within 2 days of the ride ending."

## 9. Admin resolves the incident (Window B, about 2 minutes)

- [ ] Log out, then log in as the admin. On the **Dashboard**, open incidents went up and the charts include today's ride.
- [ ] Open **Incidents**. The new ticket is near the top, sorted by priority, then SLA breach, then the nearest deadline. The SLA timer is counting down.
  - The seeded ticket that is already **overdue** shows in red.
- [ ] Open the new ticket:
  - **Triage** shows the AI suggestion (priority plus a one-line summary). Without a Gemini key it says the default for the type was used.
  - Change the priority or summary if you want, and click **Save triage**.
  - Click **Start working on it**, and add an optional note.
  - Click **Mark resolved**. A comment is required, e.g. *"Spoke to the driver; warning issued."*
  - Optional: **Suspend user** shows how the admin blocks a driver. This logs them out everywhere and sends an email.
- [ ] Window A (or log in as Vikram again): the ticket now shows **Resolved**, with the admin's comment in the timeline.
  > 💬 "Every status change, comment, priority change and suspension goes into the timeline. A job every 15 minutes marks tickets that pass their SLA."

---

## Optional extras (if there is time)

- **Payment**: log in as `asha.rider@demo.rideshare.local` and go to **Plans → Upgrade to Premium**.
  - Without Razorpay keys, a clearly marked *test payment* dialog appears. With test keys, the real Razorpay Checkout opens.
  - Then go to **Billing → download the invoice PDF**.
- **Plans management**: as admin, go to **Plans**, edit a price or toggle "On sale".
  > 💬 "Running subscriptions keep the price they were bought at."
- **Swagger**: open http://localhost:5000/api-docs. Every service is listed in the dropdown.
- **Tests**: run `npm test`: 225 backend tests across 7 packages. Run `npm run test:client` for 17 frontend unit tests. Run `npm run test:e2e` to watch this whole checklist run in a real browser (19 tests, about 5 minutes; it uses its own databases and ports).
- **Mobile**: narrow the browser (or open dev tools in phone mode). The menu becomes a drawer plus a bottom bar.

## If something goes wrong

| Problem | Fix |
|---|---|
| A page says a service is unavailable | Check http://localhost:5000/health/services, then restart `npm run dev:all` |
| "Too many attempts" | The login/OTP limit is 20 per 15 minutes. Wait, or raise `AUTH_RATE_LIMIT_MAX` in `backend/.env` and restart |
| Can't find the email link or OTP | Search the terminal for `verify-email?token=` / `OTP` (user-service lines) |
| Ride won't start ("too early") | Rides can start from 30 minutes before departure. Offer the next ride closer to now |
| Ride not found in search | Same date, and pickup/drop within 3 km. Increase the radius filter to 5 km |
| Demo data messed up | Stop the app, run `npm run seed:demo`, start again |
| "Port 5000 / 5173 already in use", random 503s | An old copy is still running in the background. Close all terminals (or Task Manager → end every `node.exe`, or restart the laptop), then start once with `npm run dev:all` |
