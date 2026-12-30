# eNavbat roadmap

**Goal:** a production-quality clinic appointment system. Patients book visits online,
doctors and receptionists run the day's queue, admins manage the clinic. Every endpoint is
secure by default, every screen handles loading, empty and error states, and both apps are
tested, documented and checked by CI.

The plan covers both repositories:

- **[API]** this repository, `eNavbat-Backend` (Express 5, TypeScript, MongoDB)
- **[Web]** [`eNavbat-Frontend`](https://github.com/b-sanjar/eNavbat-Frontend) (React 19, MUI, Vite)

## How the work is picked

Each run takes the first item under **Next**, ships it to `main` with its tests and moves it
to **Done** in the same change. Items under **On hold** are skipped until the owner gives the
go-ahead. Before an API change alters a response, the matching Web requests are checked so the
live app keeps working; when both sides must change, the API stays backward compatible first.

## Done

1. **[API] Test setup and consistent errors.** Vitest + Supertest; one error handler answers
   unknown routes with 404, malformed ids and invalid documents with 400, duplicates with 409
   and broken JSON with 400 instead of a generic 500. README with setup steps.
2. **[API] CI.** GitHub Actions runs lint, typecheck (source and tests), tests and build on
   Node 20 and 22 for every push to `main` and every pull request. ESLint with
   typescript-eslint.
3. **[API] Protect appointment reads.** Every appointment read needs a token. Patients only see
   their own appointments, doctors only those booked with them, and the daily queue is for
   reception and admins.
4. **[API] Close two privilege escalations.** Password reset tokens no longer work as access
   tokens, and only admins can change a user's role.
5. **[API] Ownership on appointment changes.** Cancelling, rating, changing the status of and
   deleting an appointment share one access check: patients only act on their own
   appointments, doctors only on those booked with them. Only completed visits can be rated.
6. **[API+Web] Password reset by the admin.** Self-service reset is removed: returning the
   token let anyone reset any account, and email delivery is not wanted. An admin sets a new
   password for a user from the admin panel (`PUT /users/:id/password`, admin only).
7. **[API] Appointment status rules.** Only real transitions are allowed (pending → confirmed
   → completed; pending or confirmed → cancelled or no_show), on every endpoint that changes a
   status, and anything else answers 409. Patients always book for themselves and start as
   pending; staff may book a visit as pending or confirmed.
8. **[Web] Visit status actions.** Doctors, reception and admins confirm, finish, mark a
   no-show or cancel a visit from its dialog, following the API's status rules. Patients cancel
   upcoming visits instead of deleting them, so they stay in their history.
9. **[API] Doctor profile ownership.** A doctor saves their own specialization, experience,
   education, photo and working hours, but not another doctor's, and price, rating and
   department stay with admins. Name, email and phone stay the same on the doctor's login
   account and profile, so a new email no longer cuts a doctor off from their profile.
10. **[API] Strict input validation.** Dates must be real `YYYY-MM-DD` days, times `HH:mm`,
    patient and doctor ids valid ids, and working hours must make sense (start before end,
    break inside the day, each weekday once). The appointment list checks its filters and caps
    `pageSize` at 100. Validation now works for query strings on Express 5, and every error
    names the field, e.g. `time: must be a time in HH:mm format`.
11. **[API] No double booking.** Creating or moving an appointment answers 409 when it
    overlaps an active (pending or confirmed) visit of the same doctor or the same patient,
    using each visit's duration. Indexes on doctor, patient, date and status keep the check
    fast. A doctor's free slots now ignore cancelled and finished visits and block every slot a
    longer visit covers.
12. **[Web] Project baseline.** `package-lock.json` is synced so `npm ci` works, a README
    covers setup, environment, scripts, roles and deployment, and GitHub Actions runs lint,
    typecheck and build on Node 20 and 22.
13. **[Web] Clear messages for API answers.** Every API error is shown as short Uzbek text:
    booking clashes, status changes, duplicate emails, wrong login and each field of a
    validation error, with status-based messages for offline, timeout, 401, 403, 404 and 5xx.
14. **[API] Real free slots.** `GET /doctors/:id/schedule` builds the day from the doctor's
    own working hours and break (or the clinic week, Monday to Saturday 09:00–18:00 with a
    13:00 break, when none are set), gives no slots on a day off, and closes slots that have
    already started in the clinic's time zone (`CLINIC_TIME_ZONE`, default Asia/Tashkent).
    The answer also says whether it is a working day and which hours apply. Still open:
    refusing a booking made outside those hours or in the past.
15. **[API] Integration tests with a real database.** `yarn test:integration` runs sign-up,
    sign-in, booking, conflicts, cancellation, status changes, rating and moving a visit
    against an in-memory MongoDB replica set, and CI runs it on every push. Booking now takes
    a per-doctor-day and per-patient-day lock inside a transaction, so two bookings sent at
    the same moment cannot both take a slot (falls back to the plain check on a server without
    transactions). The tests found and fixed bookings failing for doctors without a department.
16. **[API] Missed visits closed by a scheduled job.** Read requests no longer change data. A
    job runs at start-up and every ten minutes: an hour after a visit's end, a confirmed visit
    becomes `no_show` and an unconfirmed one is cancelled, using the clinic's calendar and
    clock. "Today" and "this month" in the queue and statistics follow the clinic's time zone
    instead of UTC.
17. **[API+Web] Auth hardening.** Each refresh token works once: refreshing returns a new one
    and retires the old, and reusing a retired token after 30 seconds signs out every device
    of that sign-in. Logout revokes the refresh token, access tokens last 15 minutes by
    default, and login (per account and per address), sign-up and refresh are rate limited
    with 429 and `Retry-After`. The web app keeps the new refresh token and shares one refresh
    between requests that fail together. Rate limits are kept in memory, so several API
    instances would need a shared store.
18. **[Web] Sign-up and login forms with react-hook-form and zod.** Shared rules that mirror
    the API, Uzbek messages under each field, and a disabled button while sending.
19. **[Web] Tests.** Vitest and React Testing Library cover the login and sign-up forms,
    the role guard, the form rules and the Uzbek API messages, and CI runs them. The booking
    form still has no test; it comes with its move to react-hook-form.
20. **[Web] Appointment lists on TanStack Query.** The patient, doctor, reception and admin
    lists load through shared query hooks with a spinner, an error with retry and an empty
    message, instead of showing an empty list when the server fails. Changes update the list
    at once and refresh the other lists; today's queue reloads every minute.

## On hold (waiting for the owner's go-ahead)

These change how people sign in on the live deployment.

- **[API+Web] Sign-up only creates patients.** Doctors are created by an admin, not by
  self-registration.
- **[API] Staff accounts out of the code.** The admin and reception logins written in
  `authController.ts` move to a seed script driven by environment variables.

## Next

Everything known to be broken or unsafe is fixed; the rest adds what is missing.

### Add what is missing

21. **[Web] Remaining pages on TanStack Query.** Dashboards, doctors, departments, patients
    and statistics still fetch in `useEffect`; move them to the shared query hooks and
    `QueryState`.
22. **[Web] Booking and profile forms with react-hook-form and zod.** Use the shared rules in
    `src/validation/forms.ts` for the booking and profile forms too, with a test for booking.

### New sections

23. **[API+Web] Live queue.** Socket.IO events for new bookings and status changes, so the
    reception display, doctor list and patient dashboard update without reloading.
24. **[Web] Public landing page.** Departments, doctors with ratings and free times, and a
    "Book a visit" path; today `/` redirects straight to login.
25. **[API+Web] Visit record.** On completing a visit the doctor records diagnosis,
    prescription and notes; the patient sees their visit history with these details.
26. **[API+Web] Admin reports.** Appointments, no-shows and revenue per doctor and department
    for a date range, with CSV export.
27. **[API+Web] Reminders.** Telegram or SMS reminder the day before a visit (needs a bot
    token or SMS provider from the owner).
28. **[Web] Languages.** Uzbek, Russian and English interface.

### Modernize

29. **[API] Dependency upgrade.** Express 5 types, zod 4 (same as Web), bcryptjs 3, latest
    Mongoose 8, `tsx` instead of `ts-node-dev`.
30. **[API] API documentation.** OpenAPI spec served with Swagger UI at `/api/docs`.
31. **[API] Operations.** Structured logs with request ids, graceful shutdown, Dockerfile and
    docker-compose (API + MongoDB).
32. **[Web] Faster first load.** Lazy-load each role's pages; the main bundle is over 500 kB
    today.
