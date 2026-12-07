# P LIFE OS — Complete Rebuild Specification

> 📄 Paste this file into any AI coding agent to rebuild this exact application.
> **P Life OS** is a private, single-user personal life management website: a premium SaaS-style "personal operating system" covering habits, tasks, calendar, fitness, diary, money, discipline rules and personal profile.

---

## 1. Product overview

**Name:** P Life OS
**Type:** Private, single-user personal life management web app (PIN-protected).
**Default page after login:** Daily Habits (`/habits`).
**Root route:** `/` → redirects to `/habits`.

### Modules (sidebar order)

1. **Dashboard** — `/dashboard` — daily overview, stats, charts, quote, upcoming deadlines, notifications.
2. **Daily Habits** — `/habits` — the core module: habit CRUD, daily checkboxes, statistics, history, reports.
3. **Work & Tasks** — `/tasks` — daily / weekly / monthly / yearly views, filters, Kanban board.
4. **Calendar** — `/calendar` — weekly / monthly / yearly modes, event CRUD, tasks shown per day, drag-and-drop rescheduling.
5. **Workout & Yoga** — `/workout` — exercise CRUD by body-part category, yoga/meditation log, fitness statistics.
6. **My Diary** — `/diary` — private journal: entries with title, mood, tags, optional photo, search, 4 entry types.
7. **Money Management** — `/money` — INR (₹) finance: income, expenses, budgets, savings goals, reports & charts.
8. **My Rules** — `/rules` — personal discipline rules with serial numbers, daily checkmarks, consistency stats.
9. **My Introduction** — `/about` — editable profile + “MY LIFE VISION” section.
10. **Settings** — `/settings` — PIN lock, auto-lock, theme, notifications, data export/import.

### Brand identity

- **Logo:** circular, pure-white background, capital **“P”** in a clean modern font, subtle border + soft shadow, legible at 16 px. Rendered as an inline SVG component (`Logo`) used in the sidebar, lock screen and profile; browser favicon is `src/app/icon.svg` (same design).
- **Theme tokens** (CSS custom properties in `globals.css`, mapped through Tailwind v4 `@theme inline`):
  - Primary background: warm off-white `#f7f6f2` (dark mode `#131316`)
  - Cards: white `#fff` (dark `#1c1c21`), 1rem radius, soft shadow, 1px warm border
  - Text: dark charcoal `#26262b` (dark `#ececf0`)
  - Accents (pastel): lavender `#e9e4f8`, pink `#f9e4ed`, sage `#e0ebe0`, blue `#dfeafa`, beige `#f2ebdd` (+ “deep” variants for text/icons)
  - Buttons: minimal — primary is charcoal (light) / lavender (dark), soft & ghost variants
- Typography: **Inter Variable** (`@fontsource-variable/inter`), tight tracking, restrained animations (only fade-up, shake on wrong PIN).

---

## 2. Technology stack

| Layer | Choice |
| --- | --- |
| Framework | **Next.js 16** (App Router, Turbopack), React 19, TypeScript strict |
| Styling | **Tailwind CSS 4** (CSS-first config: `@import "tailwindcss"`, `@theme inline`, `@custom-variant dark`) |
| ORM | **Drizzle ORM** (`drizzle-orm/pg-core`) |
| Database | **PostgreSQL** — two drivers chosen at runtime by `src/lib/db/index.ts`: <br>• `DATABASE_URL` set → `drizzle-orm/node-postgres` (pg Pool, SSL `rejectUnauthorized:false` for hosted DBs)<br>• unset → **PGlite** (file-backed WASM Postgres in `./.data/pglite`) for zero-config local dev |
| Charts | **Recharts** (Bar, Line, Pie, Legend, Tooltip) + custom SVG progress rings/bars |
| Auth | Custom **4-digit PIN** system — server-side **scrypt** hashing, DB-backed sessions, httpOnly cookie |
| Fonts | `@fontsource-variable/inter` (no network font fetches) |

Key conventions:

- All data access is **server-side only**. Never trust the client; every API route calls `requireUser()`.
- The DB singleton is cached on **`globalThis`** (`__plosDb`) so pages, server components and route handlers share one connection (critical for PGlite).
- Schema auto-migrates on first request: `src/lib/db/ddl.ts` exports `DDL` (all `CREATE TABLE IF NOT EXISTS` + indexes) executed once per process by `ensureSchema()`, which also seeds the single user, **13 sample habits** and **8 sample rules**.

---

## 3. Database schema (Drizzle `src/lib/db/schema.ts` ↔ DDL `src/lib/db/ddl.ts`)

All tables have `id uuid PK default gen_random_uuid()` (except where noted) and `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`. Dates are `date` stored as `YYYY-MM-DD` strings; timestamps are `timestamp` (JS `Date` mode); money is `numeric(14,2)` (JS number mode).

| Table | Columns (snake_case) |
| --- | --- |
| **users** | id, display_name, pin_hash (scrypt string), pin_enabled bool, auto_lock_minutes int (default 15), failed_attempts int, locked_until timestamp, theme text (`light\|dark\|system`), notifications bool, reminders bool, created_at |
| **sessions** | id, token_hash (sha256 of cookie token, unique), user_id, expires_at, last_seen_at, created_at |
| **habits** | id, user_id, name, category, target, reminder_time (HH:MM), start_date, frequency (`daily\|custom`), days jsonb int[] (0=Sun), color, sort_order, active bool, created_at. Index (user_id) |
| **habit_logs** | id, user_id, habit_id FK→habits cascade, date, completed_at. **UNIQUE(habit_id, date)**; index (user_id, date) |
| **tasks** | id, user_id, title, description, category, priority (`high\|medium\|low`), status (`not_started\|in_progress\|completed`), start_date, due_date, start_time, end_time, notes, sort_order, completed_at, created_at |
| **events** | id, user_id, title, date, start_time, end_time, type (`event\|workout\|reminder\|task`), color, reminder (`none\|10m\|30m\|1h\|1d`), notes, created_at. Index (user_id, date) |
| **workouts** | id, user_id, date, name, category (Chest/Back/Shoulders/Arms/Legs/Abs/Full Body/Cardio), sets int, reps int, weight numeric(8,2), duration int (min), done bool, notes, created_at |
| **yoga_logs** | id, user_id, date, type (Morning Yoga/Evening Yoga/Meditation/Breathing/Stretching/Flexibility), duration int, done bool, notes, created_at |
| **diary_entries** | id, user_id, date, type (`daily\|weekly\|monthly\|yearly`), title, content, mood (happy/excited/motivated/normal/sad/stressed/tired), tags jsonb string[], image text (data-URL ≤ ~1.5 MB), created_at, updated_at |
| **incomes** | id, user_id, source, amount, date, description, created_at |
| **expenses** | id, user_id, name, amount, category (Food/Transport/Education/Shopping/Entertainment/Health/Bills/Personal/Other), date, payment_method (Cash/UPI/Card/Bank Transfer/Wallet/Other), description, created_at |
| **budgets** | id, user_id, month `YYYY-MM`, category text `''` = overall, amount, updated_at. **UNIQUE(user_id, month, category)** — upsert semantics |
| **savings_goals** | id, user_id, name, target_amount, saved_amount, deadline, color, created_at |
| **rules** | id, user_id, text, sort_order, active bool, created_at |
| **rule_logs** | id, user_id, rule_id FK→rules cascade, date, followed_at. **UNIQUE(rule_id, date)** |
| **profiles** | user_id PK → users, full_name, photo (data-URL), introduction, dob, education, college, branch, current_goals, skills, interests, strengths, ambitions, achievements, my_vision, vision jsonb `{whoIam, become, achieve, longTerm, plans}`, updated_at |

**Productivity definition** (dashboard): for a period, `(completed tasks due in period + completed habit check-ins) / (tasks due + scheduled habit slots)`; habit slot = active habit whose `start_date ≤ day` and (frequency daily, or weekday ∈ days). **Streaks** count consecutive days (walking back from today, allowing today to be incomplete) where ≥ 50 % of scheduled habits were completed, stopping at the earliest `start_date`.

---

## 4. Authentication & security (server-side, never client-only)

### PIN

- 4 digits, verified **only on the server**. Stored as `scrypt$N$r$p$salt$hash` (N=16384, r=8, p=1, 64-byte key, 16-byte salt, timing-safe compare). Never logged, never returned to the client.
- `POST /api/auth/setup {pin}` — first-time setup allowed while lock is off; afterwards requires session + `currentPin`. Rejects weak PINs (`0000`, `1234`).
- `POST /api/auth/unlock {pin}` — verifies, resets/records failures, creates session.
- `POST /api/auth/change-pin {currentPin, newPin}` / `DELETE` (disable) — session required.
- `POST /api/auth/lock` — destroys session (Lock button in topbar).
- `GET /api/auth/status` — `{pinEnabled, pinSet, authenticated, lockedFor, autoLockMinutes, theme, …}` (drives the lock screen).

### Lockout

- `users.failed_attempts` increments per wrong PIN; at **≥ 5** → `locked_until = now + min(30s · 2^(n−5), 15min)`; unlock returns **423** with `lockedFor` countdown while locked.

### Sessions

- 32-byte random token; only its **sha256** is stored. Cookie `plos_session`: httpOnly, sameSite=lax, secure in production, path `/`.
- **Sliding expiry** = `auto_lock_minutes` (default 15, configurable 1–240 in Settings); refreshed at most once per minute on authenticated requests; expired rows are deleted on sight.
- Client-side idle timer in `AppShell` (mousemove/keydown/scroll/click/touch) also locks after the same interval and calls `/api/auth/lock`.
- When `pin_enabled = false` (default on a fresh install, per README) the app is open; Settings offers “Set up PIN”.

### Route protection

- All pages live under `src/app/(app)/layout.tsx` (server component): if `pinEnabled && !resolveAuth().ok` it renders `<LockScreen/>` instead of the shell — no page content is ever sent to an unauthenticated client.
- Every API route calls `requireUser()` → **401** on failure; the client `api()` helper reloads on 401 so the lock screen appears immediately.

---

## 5. API surface

| Route | Methods | Notes |
| --- | --- | --- |
| `/api/auth/{status,setup,unlock,lock,change-pin}` | GET/POST/DELETE | see §4 |
| `/api/r/[resource]` | GET (list), POST (create) | generic CRUD registry `src/lib/resources.ts` |
| `/api/r/[resource]/[id]` | PATCH, DELETE | ownership enforced (`WHERE id AND user_id`) |
| `/api/toggle` | POST `{kind: habit\|rule\|workout\|yoga, id, date, done}` | upsert/delete check-ins (idempotent, unique-index protected) |
| `/api/dashboard` | GET `?today=YYYY-MM-DD` | aggregated stats: habits, tasks, productivity, workout, money, rules, 30-day consistency, events, notifications |
| `/api/search` | GET `?q=` | tasks, habits, diary, rules, events, workouts (ilike, top 15) |
| `/api/profile` | GET, PATCH | single-row profile upsert |
| `/api/settings` | GET, PATCH | theme, autoLockMinutes, displayName, notifications, reminders |
| `/api/export` | GET `?format=json\|csv&entity=` | full backup JSON or per-table CSV download |
| `/api/import` | POST `{data}` | **transactional restore**: deletes user rows (children first) then re-inserts parents-first preserving ids, revives ISO timestamps; rolls back on any error |

**Resources:** `habits, habit-logs, rule-logs, tasks, events, workouts, yoga, diary, incomes, expenses, budgets, savings, rules`.
Validation DSL in `resources.ts` (field types: string/text/int/number/date/time/enum/bool/json with required/nullable/default/min/max); `beforeCreate`/`beforeUpdate` hooks set `completedAt` on task completion, `updatedAt` on diary edits, auto `sortOrder` for new rules; budgets upsert on `(month, category)`. Query params: `from`, `to`, `month`, `limit`, plus per-resource filters (`status`, `priority`, `category`, `habitId`, `ruleId`, `done`, `mood`, `type`…).

---

## 6. Page specifications

### Dashboard (`/dashboard`)
Greeting + daily quote (stable per date, `src/lib/quotes.ts`); stat cards (habit ring, tasks, workout progress, spend vs budget); weekly & monthly productivity bars; personal-rules progress; 30-day consistency bar chart; upcoming deadlines list; spending pie; next-30-day events; savings-goal ring.

### Daily Habits (`/habits`) — most important page
- Date navigator (prev/date-input/next/Today) — any past day can be viewed & corrected.
- Per-habit rows: custom checkbox (optimistic toggle → `/api/toggle`), name, category chip, target, reminder, per-habit streak 🔥, inline edit/delete (confirm dialog).
- Habit form: name*, category (Study/Health/Fitness/Personal Development/Discipline/Productivity/Lifestyle), target, reminder time, start date, frequency daily/custom (weekday picker), color (5 pastels).
- Stats cards: daily %, weekly %, monthly %, current streak, longest streak, total completed.
- Consistency chart: last 30 days (green = 100 %, lavender ≥ 50 %, grey below).
- Habit reports: day / week / month / year toggle bar chart + mini stats.
- Seeded sample habits (editable): Wake up early, Make my bed, Drink enough water, Exercise, Practice yoga, Read books, Study for college, Practice C programming, Complete assignments, Avoid unnecessary phone usage, Eat healthy food, Meditate, Sleep on time.

### Work & Tasks (`/tasks`)
Tabs **Daily · Weekly · Monthly · Yearly · Kanban**; range navigator; filters (priority, category, status, completed/pending); overdue banner; task form (name*, description, category, priority, status, start/due date, start/end time, notes) with edit/delete; checkbox completes tasks; weekly 7-column board with per-day add; monthly calendar grid + monthly goals %; yearly 12-month cards + annual productivity chart; Kanban with HTML5 drag-&-drop between To Do / In Progress / Completed.

### Calendar (`/calendar`)
Modes **Week · Month · Year**; month grid shows event chips (colored, draggable → PATCH date) + task checkboxes, today highlight, per-day “+”, day-detail modal; week columns list events (time-sorted) + tasks; year = 12 mini-months with event/task dots; event form: title*, date, start/end time, type, color, reminder, notes; delete with confirm; events coexist with tasks read from `/api/r/tasks`.

### Workout & Yoga (`/workout`)
Tabs **Workout · Yoga & meditation · Stats**; date navigator; exercise form (name*, date, category, sets, reps, weight kg, duration, notes) + completion checkbox; yoga session form (type, date, duration, notes) + one-tap “Quick start” 15-min logging for all 6 types; stats: this week/month counts, total days, 🔥 streak, total minutes, 8-week volume bar chart, exercise history.

### My Diary (`/diary`)
Two-pane: searchable/filterable entry list (type, mood filters) + editor; editor: title, date, type (Daily/Weekly/Monthly/Yearly), 7 mood chips with emoji, body textarea, comma tags, optional photo (FileReader → data-URL ≤ 1 MB), save/update/delete; empty state offers “Write today's entry” / “Weekly reflection”.

### Money Management (`/money`) — all amounts ₹ (en-IN Intl format)
Tabs **Overview · Transactions · Budgets · Goals · Reports** with month navigator.
- Overview: total balance, monthly income/expenses, total savings, remaining budget cards; 6-month income-vs-expense grouped bars; category pie; budget-health bars with 80 % amber / 100 % red warnings.
- Transactions: merged income+expense list (add/edit/delete, kind toggle in form).
- Budgets: overall + category budgets per month, upsert by (month, category), progress vs actual.
- Goals: savings goal cards (target, saved, %, deadline) with CRUD.
- Reports: daily expense bars, 6-month cash-flow line, yearly summary, savings ring, top categories.

### My Rules (`/rules`)
Commitment banner: **“MY RULES. MY DISCIPLINE. MY FUTURE.”**; daily/weekly/monthly consistency %; date navigator; numbered rules with checkbox (toggle → `/api/toggle kind:rule`), inline edit/delete, add-rule input; stat cards (daily/weekly/monthly) + last-7-days grid. Seeded: Wake up early. / Never skip studying. / Exercise every day. / Avoid wasting time. / Control unnecessary phone usage. / Complete important work on time. / Maintain discipline. / Sleep on time.

### My Introduction (`/about`)
Gradient hero + photo upload (data-URL, remove option); **ABOUT ME** heading; fields: full name, DOB, education, college, branch, introduction, skills, interests, strengths, ambitions, achievements, current goals, my vision; **MY LIFE VISION** card with 5 sub-fields: Who I am · Who I want to become · What I want to achieve · My long-term goals · My future plans; Save/Reset buttons.

### Settings (`/settings`)
Sections: Profile (display name) · Appearance (light/dark/system, instant apply + persisted) · PIN lock (setup/change/disable modals, auto-lock 1/5/15/30/60 min, “Lock website now”) · Notifications & reminders toggles · Data (full JSON backup download, CSV per-entity export, JSON restore via file upload) · About.

### Shell (`AppShell`)
- Collapsible sidebar (248 ↔ 74 px, persisted; mobile drawer) with grouped nav + logo + Settings.
- Topbar: full date, global search (debounced `/api/search` dropdown), notifications bell (lazy dashboard fetch), **Quick Add** menu (habit/task/event/workout/diary/expense/income → page with `?new=1` which auto-opens the form), profile avatar → `/about`, **Lock** button (locks if PIN on, otherwise routes to Settings), idle auto-lock timer.
- `ToastHost` event-driven toasts; `Modal` (ESC/overlay close); consistent `.card/.btn/.input/.chip` component classes.

---

## 7. Design system details

- `globals.css`: `:root` / `.dark` token blocks, `@theme inline` maps to `--color-app/card/ink/muted/line/lavender/…`, component classes (`card`, `btn-primary/soft/ghost/danger`, `input`, `label`, `chip`), thin scrollbars, `fadeUp`/`shake` keyframes only.
- Dark mode: inline pre-paint script in root layout reads `localStorage.plos-theme` (system-aware), Settings re-applies + persists.
- Responsive: mobile-first grids (2→6 cols), drawer sidebar, topbar collapses to icons, all pages usable at 360 px.
- Empty states, `PageLoader` spinners, optimistic checkbox updates with rollback + toast on failure, confirm dialogs for all deletes.

---

## 8. Local development & deployment

```bash
cp .env.example .env   # optional DATABASE_URL; omit for PGlite local DB
npm install
npm run dev            # http://localhost:3000
npm run build && npm start   # production
```

- **Vercel deploy:** push → import repo (Next.js preset) → attach Postgres (Neon marketplace or Supabase **transaction pooler, port 6543**) → set `DATABASE_URL` (Production/Preview/Development) → deploy. First visit auto-creates tables + sample data. PIN lock is **off** on a fresh deploy until enabled in Settings.
- Troubleshooting: missing `DATABASE_URL` → add env + redeploy; self-signed cert → already handled (`rejectUnauthorized:false`); localhost URL → use hosted DB; Supabase “too many connections” → use port 6543 pooler.

## 9. Testing checklist (all verified)

- [x] Every page renders behind auth; lock screen appears when unauthenticated/expired.
- [x] PIN setup / unlock / wrong-PIN errors + 5-attempt lockout with countdown / change / disable.
- [x] Auto-lock sliding session expiry (server) + idle timer (client).
- [x] CRUD + validation + ownership checks for all 13 resources; toggles idempotent (no duplicate logs).
- [x] Budgets upsert (single row per month+category); task status → `completedAt` set/cleared.
- [x] Dashboard aggregates (habits, productivity, streaks, money, rules).
- [x] Search across six entity types; JSON/CSV export; atomic import/restore round-trip (FK-safe, timestamp revival).
- [x] `npm run build` passes (strict TypeScript).
