# Expensely: Expense Tracker

A full-stack expense tracker with user accounts.

- **Frontend:** React 19 + Vite + React Router (`frontend/`)
- **Backend:** Node.js + Express 5 + PostgreSQL (`backend/`)
- **Hosting:** API on Render, database on Neon

## Features

- Sign up, sign in, sign out, with sessions in a secure httpOnly cookie
- Forgot password: a reset link is emailed via Resend, works once and expires in 30 minutes
- Every user sees only their own expenses
- Add, edit, delete and search expenses; dashboard, analytics, 7-day chart
- Settings: name, currency (saved to your account), change password, delete account
- Works on phones (bottom navigation)

## Security

| Protection | How |
| --- | --- |
| Passwords | Hashed with bcrypt (cost 12), never stored or returned |
| Sessions | Signed JWT in an `httpOnly` cookie; changing or resetting the password signs out all other devices |
| Data isolation | Every expense query is scoped to `user_id` of the signed-in user |
| CSRF | Data-changing requests must carry an `X-Requested-With` header, plus a CORS allowlist |
| Brute force | Rate limits on login, signup and password reset |
| Input | Every request body is validated with Zod |
| Headers | `helmet` security headers |
| Database | Parameterised SQL only; TLS with certificate verification |

## Run locally

You need Node.js 20+.

```bash
# 1. Backend
cd backend
cp .env.example .env        # then fill in your database values
npm install
npm run migrate             # creates/updates tables
npm run dev                 # http://localhost:5000

# 2. Frontend (in a second terminal)
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

In development, Vite forwards `/api/*` to the backend. Without `RESEND_API_KEY`, password reset links are printed in the backend terminal instead of emailed.

### Tests

```bash
cd backend
npm test
```

The tests use a temporary in-memory Postgres (PGlite), so they never touch your real database.

## Deploying

### 1. Database migration (once)

From `backend/`, with `.env` pointing at Neon:

```bash
npm run migrate
```

This adds the `users` and `password_reset_tokens` tables and a `user_id` column to `expenses`. Nothing is deleted.

### 2. Backend on Render: environment variables

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `JWT_SECRET` | output of `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `APP_URL` | your frontend URL, e.g. `https://expensely.vercel.app` |
| `CORS_ORIGINS` | same as `APP_URL` |
| `RESEND_API_KEY` | from resend.com |
| `EMAIL_FROM` | `Expensely <onboarding@resend.dev>` (until you verify a domain in Resend) |
| `TRUST_PROXY` | `2` if the frontend proxies `/api` (Vercel or Netlify), otherwise `1` |
| `DB_*` or `DATABASE_URL` | your Neon details (already set) |

Start command: `npm start`. Health check path: `/api/health`.

### 3. Frontend

The frontend calls `/api` on its own domain, and the host forwards those calls to Render. Because the browser then sees a single site, the login cookie works in every browser, including Safari.

- **Vercel:** `frontend/vercel.json` already contains the rewrite rule.
- **Netlify:** `frontend/public/_redirects` already contains the rewrite rule.

If the API's Render URL changes, update it in both files.

### 4. Claim your old expenses (once)

Expenses created before accounts existed have no owner and are hidden. Sign up in the deployed app, then from `backend/` run:

```bash
npm run claim-expenses -- you@example.com
```

This gives every ownerless expense to that account and then makes `user_id` required.

## Project structure

```
backend/
  server.js                 entry point (graceful shutdown)
  src/app.js                middleware + routes
  src/config.js             all environment settings
  src/routes/               auth, users, expenses
  src/validation.js         request schemas
  migrations/               SQL migrations (npm run migrate)
  scripts/                  migrate, claim-expenses
  test/                     API tests
frontend/src/
  App.jsx                   routes + route guards
  api.js                    fetch wrapper (cookies, errors)
  context/                  auth, expenses, toast state
  components/               layout, lists, forms, widgets
  pages/                    dashboard, expenses, analytics, settings, auth pages
```
