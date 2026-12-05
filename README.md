# Ledger — Expense Tracker

A mobile-first expense tracker for keeping **shared books** of money in and out — with friends, family or a team — that keeps working **offline** and installs on your phone like an app.

Built with Next.js, Supabase (login + Postgres), Prisma and an offline-first local database.

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Setup](#setup)
- [Deploy to Vercel](#deploy-to-vercel)
- [Environment variables](#environment-variables)
- [Scripts](#scripts)
- [How it works](#how-it-works)
- [Project structure](#project-structure)
- [Updating an existing install](#updating-an-existing-install)
- [Troubleshooting](#troubleshooting)
- [Good to know](#good-to-know)

---

## Features

**Books and sharing**
- Create any number of books (e.g. "Home", "Goa trip", "Shop").
- Share a book with an **invite link** (valid for 7 days) as either an **Editor** or a **Viewer**.
- Three roles: **Owner** (one per book — manages members and roles, renames or deletes the book, or hands it over), **Editor** (adds and edits entries) and **Viewer** (read-only).
- Every entry shows who **added** it and who last **edited** it, by username. Emails are never shown to other people.

**Entries**
- Each entry has an amount, a **Debit** (money out) or **Credit** (money in), a note, a category, a **date** and an optional **time** (leave the time blank to use the current time).
- Entries are grouped **day by day** — collapsible, with each day's net total.
- Inside a day, entries are sorted **by time**. Switch to **My order** to drag entries into any order you like using the handle on each entry.
- Categories are kept per book.

**Lend & Borrow**
- Track money you lent or borrowed, with partial repayments and due dates. Loans are private to your account and are not shared with book members.

**Export**
- Download a book as a **PDF** or **Excel** file for a chosen period (all time, this month, last month, last 30 days, this year or a custom range), with a running balance. It follows the same ordering you see on screen and is generated on your device, so it works offline too.

**Works offline, installs like an app**
- Everything you do is saved on your device first and synced when you're back online (see [How it works](#how-it-works)).
- Installable as a PWA — use "Add to Home Screen" in your phone's browser.
- **Light and dark themes** — follows your phone or computer by default; tap the sun / moon / screen icon next to "Log out" on the My Books page to switch between System, Light and Dark.

**Accounts**
- Email + password sign-up with email confirmation, and a **Forgot password** flow.

---

## Tech stack

| Area | Tools |
| --- | --- |
| App | [Next.js 15](https://nextjs.org/) (App Router), React 18, TypeScript |
| Styling | Tailwind CSS |
| Login | [Supabase Auth](https://supabase.com/auth) via `@supabase/ssr` |
| Database | PostgreSQL (hosted by Supabase) with [Prisma](https://www.prisma.io/) |
| Offline storage | [Dexie](https://dexie.org/) (IndexedDB) + a sync queue |
| Drag and drop | dnd-kit |
| Export | jsPDF + jspdf-autotable (PDF), ExcelJS (Excel) |
| Hosting | [Vercel](https://vercel.com/) |

---

## Setup

You will need:

- **Node.js 18.18 or newer** (20 LTS recommended) and npm
- **Git**
- A free **[Supabase](https://supabase.com/)** account — it provides both the login system and the database
- *(Optional, for putting it online)* a free [Vercel](https://vercel.com/) account

### 1. Get the code

```bash
git clone https://github.com/pranze-r/expense-tracker.git
cd expense-tracker
npm install
```

`npm install` also runs `prisma generate`, which downloads Prisma's engine — so it needs an internet connection.

### 2. Create a Supabase project

1. In Supabase, click **New project**. Pick a name, set a **database password** (save it — you'll need it below) and choose the region closest to you.
2. Wait for it to finish setting up (a minute or two).

### 3. Create your `.env` file

In the project's root folder, create a file named `.env` with these four values:

```env
# Supabase → Project Settings → API
NEXT_PUBLIC_SUPABASE_URL="https://YOUR-PROJECT-REF.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="your-anon-public-key"

# Supabase → Connect → ORMs → Prisma
DATABASE_URL="postgresql://postgres.YOUR-PROJECT-REF:YOUR-PASSWORD@aws-0-REGION.pooler.supabase.com:6543/postgres?pgbouncer=true"
DIRECT_URL="postgresql://postgres.YOUR-PROJECT-REF:YOUR-PASSWORD@aws-0-REGION.pooler.supabase.com:5432/postgres"
```

Where to find them:

- **`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`** — *Project Settings → API*. Use the **anon / public** key. **Never** put the `service_role` key here.
- **`DATABASE_URL` and `DIRECT_URL`** — click **Connect** at the top of your project and open the **ORMs → Prisma** tab. Supabase shows both strings there (the exact labels may change over time). Replace `[YOUR-PASSWORD]` with your database password.
  - `DATABASE_URL` is the pooled connection the running app uses (it ends with `?pgbouncer=true`).
  - `DIRECT_URL` is used only by Prisma to run migrations.

> If your password contains special characters such as `@`, `#`, `/` or `%`, they must be **URL-encoded** in the connection strings (`@` becomes `%40`, and so on). The easiest fix is to set a simpler password in Supabase.

`.env` holds secrets and is already excluded from git — never commit it.

### 4. Create the database tables

```bash
npx prisma migrate deploy
```

This applies every migration in `prisma/migrations/` and creates all the tables.

### 5. Connect Supabase sign-ups to the app's user table

Open Supabase → **SQL Editor → New query**, paste the full contents of [`supabase/setup.sql`](supabase/setup.sql) and click **Run**.

This adds a small trigger so that every time someone signs up, a matching row is created in the app's own `User` table. It has to be run **after step 4** (the table must already exist) and **before anyone signs up**. It is safe to run more than once.

### 6. Configure sign-in links

In Supabase → **Authentication → URL Configuration**:

- **Site URL**: `http://localhost:3000` while developing (change it to your live address once deployed).
- **Redirect URLs**: add `http://localhost:3000/auth/callback` (and your live address's `/auth/callback` later). The password-reset email needs this.

Email confirmation is expected to be on (it is by default, under **Authentication → Providers → Email**): after signing up, people get a link to confirm their email, and then they log in.

### 7. Run it

```bash
npm run dev
```

Open <http://localhost:3000>, then:

1. **Sign up** with an email and password, and click the confirmation link in the email.
2. **Log in**, and choose a **username** when asked (it is shown next to the entries you add).
3. Create your first book and add an entry.

---

## Deploy to Vercel

1. Push your copy of the project to GitHub.
2. In Vercel: **Add New → Project**, import the repository (it is detected as a Next.js app automatically).
3. Under **Environment Variables**, add all four variables from [step 3](#3-create-your-env-file). Using the same Supabase project as local development is fine.
4. Click **Deploy**.
5. In Supabase → **Authentication → URL Configuration**, set the **Site URL** to your live address (for example `https://your-app.vercel.app`) and add `https://your-app.vercel.app/auth/callback` to **Redirect URLs**.
6. Open the live address on your phone and use your browser's **Add to Home Screen** to install it.

Run `npx prisma migrate deploy` (with your `.env` pointing at the live database) **before** deploying any update that adds a new migration — otherwise the new code will expect tables or columns that don't exist yet.

---

## Environment variables

| Variable | What it is | Used by |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase project URL | Browser and server (login) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon / public key | Browser and server (login) |
| `DATABASE_URL` | Pooled Postgres connection string (`…:6543/postgres?pgbouncer=true`) | The running app (Prisma) |
| `DIRECT_URL` | Direct or session-pooler connection string (`…:5432/postgres`) | Prisma migrations |

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server on port 3000 |
| `npm run build` | Create a production build |
| `npm run start` | Run the production build |
| `npm run lint` | Run the linter |
| `npx prisma migrate deploy` | Apply database migrations (use this to set up or update a database) |
| `npx prisma studio` | Browse the database in your browser |

If you change `prisma/schema.prisma` while developing, create a new migration with `npx prisma migrate dev --name describe_the_change` and commit the generated folder.

---

## How it works

### Offline-first sync

Each device keeps its own copy of your data in the browser's IndexedDB. When you add, edit, delete or reorder something:

1. It is saved on the device **immediately**, so the app feels instant and works with no connection.
2. The change is added to an **outbox** queue.
3. A sync engine sends the queue to the API when you're online — straight away, when the connection comes back, and every 15 seconds. A small status dot beside an entry shows that it hasn't synced yet.

Changes made by other people are fetched when the app starts or when you open a book, so reload the page or reopen the book to see them. If two people change the same thing, the **last change wins**.

### Roles

| | Viewer | Editor | Owner |
| --- | :---: | :---: | :---: |
| See entries | ✅ | ✅ | ✅ |
| Add / edit / delete entries and categories | | ✅ | ✅ |
| Create invite links | | ✅ | ✅ |
| Leave the book | ✅ | ✅ | |
| Change roles, remove members, hand over the book | | | ✅ |
| Rename or delete the book | | | ✅ |

### Data model

```
User ──< BookMember >── Book ──< Transaction >── Category
                         │
                         └──< BookInvite

User ──< Loan ──< LoanPayment        (private to the user)
```

Each entry also stores a `position`, which is where it sits within its day in "My order" mode.

### Authentication

Supabase Auth handles sign-up, login and password reset. A Next.js middleware (`src/middleware.ts`) keeps the session fresh and sends logged-out visitors from `/books` and `/loans` to the login page. The database trigger from [step 5](#5-connect-supabase-sign-ups-to-the-apps-user-table) mirrors every Supabase user into the app's own `User` table using the same id.

---

## Project structure

```
prisma/
  schema.prisma            Database models
  migrations/              SQL migrations (apply with `prisma migrate deploy`)
public/
  manifest.json            PWA manifest
  sw.js                    Service worker (caches the app shell for offline use)
  icons/                   App icons
supabase/
  setup.sql                One-time trigger: Supabase sign-ups -> app User table
src/
  middleware.ts            Session refresh + login protection
  app/
    page.tsx               Landing page
    login/ signup/         Authentication pages
    forgot-password/       Request a password-reset email
    reset-password/        Choose a new password
    auth/callback/         Exchanges the emailed link for a login session
    books/                 Book list and each book's entries (books/[bookId])
    loans/                 Lend & Borrow
    invite/[token]/        Accept an invite link
    api/                   Server routes: books, entries, categories, members,
                           invites, loans, profile, sign-out
  components/              Dialogs (members, categories, export, username …),
                           the sync provider and the draggable entry row
  lib/
    db.ts                  Local (IndexedDB) database definition
    sync.ts                Outbox + sync engine, all local create/edit/delete
    entryOrder.ts          Ordering of entries within a day
    entryTime.ts           Time-of-day helpers
    exportBook.ts          Builds the PDF / Excel reports
    loanUtils.ts           Loan maths and formatting
    profile.ts             Current user / username
    prisma.ts              Prisma client
    supabase/              Supabase browser and server clients
```

---

## Updating an existing install

```bash
git pull
npm install
npx prisma migrate deploy
```

Then restart `npm run dev`, or redeploy on Vercel.

---

## Troubleshooting

**`npx prisma migrate deploy` can't connect to the database (e.g. error `P1001`)**
- Check `DIRECT_URL` and the password (see the URL-encoding note in step 3).
- Supabase's *direct* connection host may only work over IPv6. If your network doesn't support it, use the **Session pooler** string (port `5432` on the `pooler.supabase.com` host) for `DIRECT_URL`.
- Free Supabase projects can be **paused** after a period of inactivity. Open the dashboard and restore the project.

**Errors mentioning "prepared statement" when the app runs**
`DATABASE_URL` must end with `?pgbouncer=true` when it uses the pooled connection (port `6543`).

**Sign-up works but the app then errors, or books can't be created**
The app's `User` row is missing — `supabase/setup.sql` wasn't run before that account signed up. Run `setup.sql` now, then repair the existing accounts by running this in the Supabase SQL Editor:

```sql
insert into public."User" (id, email, "createdAt", "updatedAt")
select id, email, now(), now() from auth.users
on conflict (id) do nothing;
```

**Confirmation or reset links open `localhost:3000` instead of your site**
The Supabase **Site URL** is still the default. Set it to your live address ([step 6](#6-configure-sign-in-links)).

**"Link is invalid or has expired" after clicking the password-reset email**
- The link can be used only once and expires after a while — request a new one.
- Open it in the **same browser on the same device** you requested it from.
- Make sure `https://your-site/auth/callback` is in Supabase's **Redirect URLs**.

**Confirmation emails don't arrive, or sign-ups get rate-limited**
Supabase's built-in email service is meant for testing and allows very few emails per hour. For real use, set up your own SMTP provider under **Authentication → SMTP Settings**.

**After deploying, the app still shows the old version**
The service worker serves a saved copy first and updates it in the background. Reload once or twice (or close and reopen the installed app).

**`npm install` fails while running `prisma generate`**
Prisma downloads an engine binary during install, so you need internet access that isn't blocked by a firewall or proxy.

---

## Good to know

- **Currency** is shown as ₹ with Indian digit grouping (1,23,456.50). It's fixed in the code (search for `₹` and `en-IN`) — change it there if you need another currency.
- **Times and time zones**: entries store a full timestamp and are grouped into days using the viewing device's own time zone. Entries added before times existed were saved at 12:00 noon, so no time is shown for those until you edit them and give them one.
- **View preferences** such as the theme (System / Light / Dark) and "By time" vs "My order" are saved on the device only, not shared with the book.
- **Theme colors** live in one place: the `--c-…` variables at the top of `src/app/globals.css`. Change a value there to restyle the light or dark theme everywhere.
- **Offline**: adding and editing entries, categories, books and loans works with no connection. Signing up, logging in, password resets and accepting invites need one.
