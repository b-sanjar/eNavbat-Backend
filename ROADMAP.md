# eNavbat backend roadmap

**Goal:** turn eNavbat into a production-quality clinic appointment API: patients book visits,
doctors and receptionists manage the day's queue, admins see the whole clinic. Every endpoint
should be secure by default, covered by tests and documented.

Each item below is sized for about one day of work and lands on `main` with its tests.

## Done

1. **Test setup and consistent errors.** Vitest + Supertest; one error handler that answers
   unknown routes with 404, malformed ids and invalid documents with 400, duplicates with 409
   and broken JSON with 400 instead of a generic 500. README with setup steps.
2. **CI.** GitHub Actions runs lint, typecheck (source and tests), tests and build on Node 20
   and 22 for every push to `main` and every pull request. ESLint with typescript-eslint;
   `any` is reported as a warning to tighten step by step.
5. **Protect read endpoints.** Every appointment read needs a token. Patients only see their
   own appointments (also when listing with filters), doctors only those booked with them, and
   the daily queue is for reception and admins. User and stats reads were already guarded.

## Next

Items 3 and 4 change how people sign in on the live deployment, so they wait for the
owner's go-ahead; until then the next item after them is picked.

3. **Close privilege escalation on sign-up.** `POST /auth/register` must only create patients;
   doctors, receptionists and admins are created by an admin.
4. **Move the built-in staff accounts out of the code.** Seed the first admin from environment
   variables instead of credentials written in `authController.ts`.
6. **Stricter input validation.** `YYYY-MM-DD` dates, `HH:mm` times, ObjectId format for ids,
   bounded pagination (`pageSize` ≤ 100); make the `validate` middleware work for query strings
   on Express 5.
7. **No double booking.** Reject a booking that overlaps another active appointment of the same
   doctor (409), with a database index on doctor, date and time.
8. **Appointment status rules.** Allowed transitions only (pending → confirmed → completed,
   pending/confirmed → cancelled or no_show); only the patient who booked can cancel or rate.
9. **Integration tests with a real database.** Run the auth and appointment flows against an
   in-memory MongoDB.
10. **Free slots endpoint.** `GET /doctors/:id/slots?date=` built from working hours and
    existing bookings, so the frontend can only offer free times.
11. **Overdue appointments as a job.** Move automatic cancellation out of read requests into a
    scheduled job, using the clinic's time zone (Asia/Tashkent).
12. **Auth hardening.** Refresh token rotation and logout that revokes it, rate limiting on
    login and password reset.
13. **API documentation.** OpenAPI spec served with Swagger UI at `/api/docs`.
14. **Operations.** Structured logs with request ids, graceful shutdown, Dockerfile and
    docker-compose (API + MongoDB).
15. **Real-time updates.** Socket.IO events for new bookings and status changes (the frontend
    already ships `socket.io-client`).
