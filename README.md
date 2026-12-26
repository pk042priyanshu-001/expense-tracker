# Expensely: Expense Tracker

A full-stack expense tracker with user accounts.

- **Frontend:** React 19 + Vite + React Router (`frontend/`)
- **Backend:** Node.js + Express 5 + PostgreSQL (`backend/`)
- **Hosting:** API on Render, database on Neon

## Features

- Sign up, sign in, sign out, with sessions in a secure httpOnly cookie
- Forgot password: a reset link is emailed via Resend, works once and expires in 30 minutes
- Every user sees only their own data
- Expenses **and income** (salary, freelance, gifts...): add, edit, delete, search
- Dashboard: this month's income, spending and what's left over
- Transactions page with All / Expenses / Income tabs
- Calendar: month view with each day's spending (shaded) and income (green)
- Analytics: income vs spending for the last 6 months, savings rate, categories
- **Insights and money tips**: the Dashboard spots patterns in your own history
  (spending pace, categories that jumped, weekend habits, monthly regulars coming
  due, savings rate) and suggests general budgeting tips. Numbers are calculated by
  the app; Gemini only rewrites the wording so it stays fresh.
- **Fill in with AI**: photograph a bill (or payslip), or just say it
  ("450 on dinner yesterday", English, Hindi or Hinglish), and the add form fills
  itself in, using Google's Gemini API. You always review before saving; photos and
  recordings aren't stored.
- **Themes**: Light, Dark or Auto (follows the phone or computer), five accent
  colours, saved to your account so they follow you to other devices
- **Festive touches**: a greeting and small animated decoration on the Dashboard
  for Diwali, Holi, Independence Day, Christmas and New Year, switched on by date
  (can be turned off in Settings)
- **Quick add (⌘K / Ctrl+K)**: type or say one sentence with several entries ("dinner with
  Rahul 450 kal, auto 80, got 2k from mom") or drop in a bill photo, check the drafts,
  save them all at once.
- **Ask AI**: ask about your money in plain words (English, Hindi or Hinglish), e.g.
  "Where did my money go this month?", and get a short answer with a chart and the
  lookups it used. The numbers always come from your own records.
- Settings: name, currency, appearance (saved to your account), change password, delete account
- **Share with friends**: one tap opens WhatsApp with a ready-made message and a link to the app (Settings, the sidebar and the landing page)
- Works on phones (bottom navigation)

## Security

| Protection | How |
| --- | --- |
| Passwords | Hashed with bcrypt (cost 12), never stored or returned |
| Sessions | Signed JWT in an `httpOnly` cookie; changing or resetting the password signs out all other devices |
| Data isolation | Every expense and income query is scoped to `user_id` of the signed-in user |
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

### 1. Database migration (after every update that adds one)

From `backend/`, with `.env` pointing at Neon:

```bash
npm run migrate
```

It applies only the files in `backend/migrations/` that haven't run yet, so it's always safe to run again. Nothing is ever deleted.

- `001_users_and_auth.sql`: accounts, password reset, `user_id` on expenses
- `002_incomes.sql`: the `incomes` table

### 2. Backend on Render: environment variables

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `JWT_SECRET` | output of `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `APP_URL` | your Netlify URL, e.g. `https://your-site.netlify.app` (no trailing slash) |
| `CORS_ORIGINS` | same as `APP_URL` |
| `RESEND_API_KEY` | from resend.com |
| `EMAIL_FROM` | `Expensely <onboarding@resend.dev>` (until you verify a domain in Resend) |
| `TRUST_PROXY` | `2` (visitor → Netlify → Render) |
| `GEMINI_API_KEY` | optional: from aistudio.google.com ("Get API key"); turns on AI entry (photo and voice) |
| `SCANS_PER_DAY` | optional: AI entries (photos + voice notes together) allowed per user per day (default 30) |
| `AI_REQUESTS_PER_DAY` | optional: Quick add notes + Ask AI questions allowed per user per day (default 40) |
| `DEEPGRAM_API_KEY` | optional: from console.deepgram.com, role **Member or higher**; shows live captions while you speak and turns on voice in Ask AI |
| `VOICE_SESSIONS_PER_DAY` | optional: live caption sessions allowed per user per day (default 40) |
| `GEMINI_ASK_MODELS` | optional: models for Ask AI only (defaults to `GEMINI_MODELS`) |
| `DB_*` or `DATABASE_URL` | your Neon details (already set) |

Start command: `npm start`. Health check path: `/api/health`.

### 3. Frontend on Netlify

The frontend calls `/api` on its own Netlify domain, and Netlify forwards those calls to Render using the rule in `frontend/public/_redirects`. Because the browser sees a single site, the login cookie works in every browser, including Safari.

Netlify build settings (Site configuration → Build & deploy):

| Setting | Value |
| --- | --- |
| Base directory | `frontend` |
| Build command | `npm run build` |
| Publish directory | `frontend/dist` |

Do **not** set `VITE_API_URL` on Netlify. If one is left over from before, delete it. If the API's Render URL ever changes, update it in `frontend/public/_redirects`.

The free Render plan sleeps after about 15 minutes without traffic, and Netlify's proxy may give up before Render wakes. The app retries for about 2 minutes, with a "Waking up the server" message, before it shows an error.

### 4. Claim your old expenses (once)

Expenses created before accounts existed have no owner and are hidden. Sign up in the deployed app, then from `backend/` run:

```bash
npm run claim-expenses -- you@example.com
```

This gives every ownerless expense to that account and then makes `user_id` required.

## AI entry: bill photos and voice notes (Gemini)

**Photos**

1. The browser shrinks the photo to about 1600px (usually under 500 KB) and sends it to `POST /api/scan`.
2. The backend asks Gemini for `amount`, `date`, `description` and `category` in a fixed JSON shape, limited to the app's own categories.
3. The answer is checked again: impossible amounts or dates are dropped and unknown categories are left blank.
4. The form is filled in and **the user checks it and presses Save**. Nothing is saved automatically.

**Voice notes**

1. The browser records up to 30 seconds from the microphone and converts it to 16 kHz mono WAV (about 32 KB per second). Silence and accidental taps are caught in the browser without using the AI.
2. It's sent to `POST /api/scan/voice`. Gemini returns a word-for-word `transcript` plus the same fields as for photos, working out words like "yesterday", "kal" or "last Friday" from the user's local date.
3. The form is filled in, with "Heard: ..." shown so the user can spot a mishearing. If no amount was said, the error repeats what was heard.

Photos and voice notes share the same daily limit (`SCANS_PER_DAY`).

The free tier is sometimes briefly overloaded. The backend tries each model in `GEMINI_MODELS` in turn (default `gemini-3.5-flash-lite,gemini-3.1-flash-lite`: Google's low-cost Flash-Lite models, which read bills and voice notes accurately in testing at roughly a tenth of the cost of `gemini-4-hydrogen`), then the first one again, all within 22 seconds so it finishes before Netlify's proxy gives up. If they're all busy, the user is told to try again in a minute.

Without `GEMINI_API_KEY`, the Photo and Speak buttons are simply hidden (Speak is also hidden in browsers that can't record). On Gemini's free tier, Google may use what you send to improve its products; see Google's Gemini API terms.

## Insights

`GET /api/insights?today=YYYY-MM-DD` (the browser's own date):

1. `src/insights/facts.js` works out every insight with plain arithmetic from the last 13 months: spending pace against the same point in previous months, the category that changed most, weekends against weekdays, regular monthly payments (and one that's due soon), last month's savings rate, frequent places and small spends. Each comes with built-in wording.
2. `src/insights/writer.js` asks Gemini to reword the cards and tips in a different "voice" each day. Any rewording that mentions a number the app didn't give it is thrown away, so figures are never made up. Tips are limited to general budgeting guidance (no specific investments).
3. Nobody waits for the AI: the cards go out at once with their built-in wording and `aiPending: true`, Gemini rewords them in the background, and the Dashboard asks again a few times until the new words are ready. They're kept in memory per user until the numbers change, with at most one AI round every 10 minutes. New users with too little data see a "warming up" card and no AI call is made.

Insights work without `GEMINI_API_KEY` too, using the built-in wording.

## Themes and festivals

- All colours are CSS variables in `frontend/src/theme.css`. `<html data-theme="light|dark" data-accent="...">` picks the palette; lighter shades are mixed from the accent with `color-mix`, so a new accent needs only three colours.
- The choice is saved on the user (`theme`, `accent`, `festive`, migration `003_appearance.sql`) and copied to `localStorage`; a tiny script in `index.html` applies it before the page draws, so there's no white flash in dark mode.
- Festival dates live in `frontend/src/lib/festivals.js`. Christmas, New Year and Independence Day are fixed; **Diwali and Holi move every year, so add the next years' dates there** (currently up to Diwali 2028 and Holi 2027).
- Preview any festival with `?festival=diwali` (or `holi`, `independence`, `christmas`, `newyear`) on the Dashboard URL.

## First load

Render's free plan sleeps when idle and takes up to a minute to wake, so pages don't wait for it unless they must. A small `localStorage` note (`src/lib/session.js`) says whether someone signed in on this browser. Without it, the landing and sign-in pages show straight away while the "who is signed in?" check wakes the server in the background; signing in waits for that check. Returning users see a splash screen until the server answers. `index.html` carries the same splash, so the page is never blank while the JavaScript loads.

## Quick add and Ask AI

**Quick add** (`POST /api/ai/parse`): the typed note goes to Gemini with today's date and weekday, and comes back as up to 10 draft entries in a fixed JSON shape. Each draft is checked again on the server (impossible amounts blanked, unknown categories become "Other", bad or future dates become today), and nothing is saved until the user confirms. A photo dropped into Quick add uses the bill scan above.

**Ask AI** (`POST /api/ai/ask`): Gemini never sees the database. It gets two read-only lookups, `summarize_transactions` (totals, optionally by category, month, week or day) and `list_transactions` (newest or largest entries), which run fixed, parameterised SQL limited to the signed-in user. Gemini decides which lookups to call, then finishes with `show_answer` (one to three sentences and an optional donut, bar or line chart). Lookup arguments are validated again on the server, a question takes at most 5 Gemini calls within 22 seconds, and the lookups used are shown under the answer. The last few questions and answers are sent along so follow-ups like "and last month?" work.

**By voice**: the browser records 16 kHz audio (`public/voice-worklet.js`) and streams it straight to Deepgram's Nova-3 for live English/Hindi captions. `POST /api/ai/captions` gives it a token that expires in 30 seconds, so the API key stays on the server, and `mip_opt_out` asks Deepgram not to keep the audio or train on it. In Quick add the captions are only a preview: the recording itself goes to Gemini (`POST /api/ai/parse-voice`), because live captions sometimes miss the first or last word. So if Deepgram is down or not set up, speaking still works, just without live words. In Ask AI the words go into the box to check before sending.

Both share one daily allowance per user (`AI_REQUESTS_PER_DAY`); requests that fail (bad input, AI busy) aren't counted. Like the scan limit, it's kept in memory, so it resets if the server restarts. Without `GEMINI_API_KEY`, the Quick add button and the Ask AI page are hidden.

## Project structure

```
backend/
  server.js                 entry point (graceful shutdown)
  src/app.js                middleware + routes
  src/config.js             all environment settings
  src/routes/               auth, users, entries, scan, insights, ai
  src/gemini.js             Gemini calls with model fallback
  src/deepgram.js           short-lived tokens for live captions
  src/ai/                   Quick add (drafts.js) and Ask AI (ask.js)
  src/insights/             insight facts + AI wording
  src/validation.js         request schemas
  migrations/               SQL migrations (npm run migrate)
  scripts/                  migrate, claim-expenses
  test/                     API tests
frontend/src/
  App.jsx                   routes + route guards
  api.js                    fetch wrapper (cookies, errors)
  context/                  auth, expenses, toast state
  components/               layout, lists, forms, widgets
  pages/                    landing, dashboard, transactions, calendar, analytics, ask, settings, auth pages
  marketing.css             landing page + sign in / sign up layout
```
