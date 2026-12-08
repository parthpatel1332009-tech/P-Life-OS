# P Life OS

Personal life management — habits, tasks, calendar, workouts, diary, money, rules and profile.
Built with Next.js 16 (App Router), Tailwind CSS 4, Drizzle ORM and PostgreSQL.

**Modules:** Dashboard · Daily Habits (default page) · Work & Tasks (daily/weekly/monthly/yearly + Kanban) · Smart Calendar (week/month/year, drag & drop) · Workout & Yoga · Private Diary · Money Management (₹) · Personal Rules · About Me / Life Vision · Settings.

**Security:** server-side 4-digit PIN (scrypt-hashed), DB-backed sliding sessions, 5-attempt lockout, configurable auto-lock.

> 📄 **Complete rebuild specification:** see [`PROJECT_BRIEF.md`](PROJECT_BRIEF.md) — paste it into any AI to rebuild this exact app.

## Deploy to Vercel

1. **Push the project to GitHub** (the included `.gitignore` keeps `node_modules`, `.next` and `.env` out).
2. **Import it in Vercel** → *Add New… → Project* → select the repo. Framework preset: **Next.js** (defaults are fine).
3. **Add a PostgreSQL database** — any one of:
   - Vercel dashboard → *Storage* → **Neon** (Marketplace) → connect it to the project. This sets `DATABASE_URL` automatically.
   - **Supabase** → Project Settings → Database → *Connection string* → use the **Transaction pooler** URI (port `6543`).
   - Any other hosted Postgres (Railway, Render, Aiven…).
4. **Environment variable**: Project → *Settings → Environment Variables* → add `DATABASE_URL` with your connection string
   (skip if the Neon integration already added it). Apply to *Production*, *Preview* and *Development*.
5. **Deploy / Redeploy.** On the first visit the app creates all tables automatically and adds your editable sample habits & rules.

> **Privacy:** PIN lock is currently **off** on a fresh install, so anyone with your Vercel URL can open the app.
> Turn it on anytime in **Settings → PIN lock**.

Tip: choose the same region for your database and Vercel Functions (*Settings → Functions → Region*) for the fastest experience.

## Local development

```bash
npm install
npm run dev
```

No configuration needed locally: without `DATABASE_URL` the app uses a file-based
[PGlite](https://electric-sql.com) Postgres stored in `./.data` (created, migrated and
seeded with sample habits & rules on first visit). Set `DATABASE_URL` in `.env` to use a
real PostgreSQL server instead — same schema, auto-migrated on first request.

```bash
cp .env.example .env   # optional: set DATABASE_URL for a real Postgres server
```

## Troubleshooting

| Error | Fix |
| --- | --- |
| `DATABASE_URL is not set` | Add the `DATABASE_URL` environment variable in Vercel and **redeploy**. |
| `self-signed certificate in certificate chain` | Already handled (SSL without strict verification). Make sure you redeployed the latest code. |
| `ECONNREFUSED 127.0.0.1:5432` | Your `DATABASE_URL` points to localhost — use the hosted database URL instead. |
| `too many connections` (Supabase) | Use the **Transaction pooler** connection string (port `6543`). |
