# eNavbat backend

[![CI](https://github.com/b-sanjar/eNavbat-Backend/actions/workflows/ci.yml/badge.svg)](https://github.com/b-sanjar/eNavbat-Backend/actions/workflows/ci.yml)

REST API for **eNavbat**, an online appointment and queue system for clinics. Patients book
visits with a doctor, doctors and receptionists manage the day's queue, and admins manage
departments, doctors and clinic settings.

The web client lives in [eNavbat-Frontend](https://github.com/b-sanjar/eNavbat-Frontend).

## Tech stack

- Node.js 20+, TypeScript, Express 5
- MongoDB with Mongoose
- Zod for request validation, JWT for authentication
- Vitest and Supertest for tests

## Getting started

```bash
yarn install
cp .env.example .env   # then fill in the values
yarn dev               # http://localhost:5000/api/health
```

| Variable | Purpose |
| --- | --- |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | Secrets for access and refresh tokens (required in production) |
| `TOKEN_EXPIRES_IN`, `REFRESH_TOKEN_EXPIRES_IN` | Token lifetimes, e.g. `1d`, `7d` |
| `CORS_ORIGIN` | Comma-separated list of allowed frontend origins |
| `FRONTEND_URL` | Web app address used in email links (defaults to the first `CORS_ORIGIN`) |
| `SMTP_HOST`, `SMTP_PORT` | Mail server for password reset emails, e.g. `smtp.gmail.com` and `587`. Without it, emails are printed to the console in development, and password reset is turned off in production |
| `SMTP_USER`, `SMTP_PASS` | Mail server login (for Gmail, an app password) |
| `MAIL_FROM` | Sender shown in emails, e.g. `eNavbat <no-reply@your-domain>` |
| `PASSWORD_RESET_TTL_MINUTES` | How long a reset link works (default `30`) |
| `PORT` | Port to listen on (default `5000`) |

## Scripts

| Command | What it does |
| --- | --- |
| `yarn dev` | Run the API with reload on change |
| `yarn build` / `yarn start` | Compile to `dist/` and run the compiled build |
| `yarn test` | Run the test suite once |
| `yarn test:watch` | Re-run tests on change |
| `yarn typecheck` | Type-check the source and the tests |
| `yarn lint` | Run ESLint |

## API overview

All routes are under `/api` and answer with the same shape:

```json
{ "success": true, "data": {}, "message": "optional" }
```

Errors use `success: false`, `data: null` and a readable `message`, with a matching status:
400 for invalid input, 401/403 for auth, 404 for missing routes or records, 409 for duplicates.

| Area | Routes |
| --- | --- |
| Auth | `POST /auth/login`, `/auth/register`, `/auth/refresh`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password` |
| Appointments | list, today, by patient, by doctor, create, update, change status, cancel, rate, delete |
| Doctors | list, profile, schedule, working hours |
| Departments | CRUD |
| Users, notifications, settings, stats | role-based dashboards and admin tools |
| Health | `GET /health` |

## Project structure

```
src/
  config/       environment and database connection
  controllers/  request handlers
  middleware/   auth, validation, async and error handling
  models/       Mongoose schemas
  routes/       Express routers
  validators/   Zod schemas
  utils/        shared helpers
tests/          Vitest + Supertest tests
```

## Roadmap

Planned work is tracked in [ROADMAP.md](ROADMAP.md).
