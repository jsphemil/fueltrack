# FuelTrack — Project Status & Handoff

_Last updated: 10 Nov 2026 (owner back from real use; working through feedback). Read this first in any new session._

**Owner's notes:** Obsidian, Reflections vault, `Notes/FuelTrack/` (`FuelTrack.md` hub and
`Usage Observations — FuelTrack.md`, the tracker of observations and requests). Read the tracker
before starting work; move handled items to its Done section after shipping.

## What the app is

FuelTrack v2 is a fuel tracker for bikes and scooters **without a fuel gauge**. It estimates how far
the rider can go before reserve from three signals: going on reserve (one-tap "On reserve"), fills,
and odometer readings. Stack: Next.js 16 (App Router) · React 19 · Tailwind 4 · Supabase Auth ·
Postgres via Prisma 7 (`@prisma/adapter-pg`) · Recharts · Jest. Installable PWA.

## Where things stand

**v2 is live** at https://fueltrack-five.vercel.app (go-live 7 Oct 2026) and has grown into a
vehicle manager since. **Nothing is in progress.** After real use the owner asked for web
improvements one at a time; the remaining list is `ROADMAP.md` → Planned (gauge confidence tip,
default fill entry, JSON export/import, units and currency, Web Push reminders). A native Android
app was considered and dropped (crowded market, name clashes).

- **Code:** everything is merged into `master` (last PR #76). `master` is what Vercel deploys, and
  every merge deploys to production. Work goes: feature branch → PR → Vercel preview passes → merge.
- **Database (Supabase):** all migrations through `20261110090000_admin_error_log` are applied.
  Tables: `User`, `Vehicle`, `Event`, `Document`, `ServiceItem`, `ServiceRecord`,
  `ServiceRecordItem`, `Issue`, `Expense`, `ErrorLog`, all with RLS enabled (the app reaches them only through
  Prisma). The v1 data was wiped at go-live as agreed.
- **Deploy (Vercel):** production runs v2. The env vars `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `DATABASE_URL` (transaction pooler, rotated password) are set.
- **Supabase Auth:** Site URL and redirect URLs point to the Vercel production URL (plus
  `http://localhost:3000`).
- **Phone:** installed as a PWA from the production URL.
- **Checks:** lint, typecheck, 85 unit tests and the production build pass. The 4 DB integration
  tests (`tests/api.test.ts`) are skipped unless a test database is configured, so API routes added
  since go-live (documents, service, issues, expenses, preferences) have unit coverage of their
  validation and logic but no integration test. Worth adding if the API starts to change a lot.
- **Local setup (owner's Windows laptop, VS Code, PowerShell):** `.env` holds all four variables;
  `.env.local` holds only the two `NEXT_PUBLIC_…` keys.
- **Design mockups:** Figma file "FuelTrack v2 — Mockups" and a Claude design canvas (reference only).

## Built since go-live (all live)

- **Reminders** (shown when the app opens, never while it is closed): low fuel, document expiry,
  service items, mileage drop. A notification fires once per tank / stage / service / cycle.
- **Vehicle manager:** documents, service log, issues and repairs, expenses with a cost of
  ownership on Stats, edit for service visits and expenses.
- **Usability:** in-app guide, customisation (Home tiles, document reminder timing) saved to the
  account with Reset to defaults, auto-update of the installed app after a deploy, Find nearest
  petrol pump button while on reserve.
- **Navigation (phones):** top bar with a menu button on every screen, the screen title and a vehicle
  switcher; slide-out menu with every screen grouped Fuel / Vehicle / App, theme and sign out; bottom
  tabs Home, History, Stats, Vehicles. Screens slide in; short haptics on key buttons. Desktop has a
  sidebar: On reserve and Add fuel on top, the menu (the only part that scrolls), account and Sign out
  at the bottom. All in `components/AppShell.tsx`.
- **Layout rules (desktop):** every screen with the menu uses the same `Page` width; `reading` is for
  text pages, `narrow` only for the focused flows (fill, reserve, onboarding). Edit/Delete is always
  `RowActions`, lists of costs and visits use `ListRow`, estimated readings carry "≈".
- **Expenses** lists fills, service visits and other expenses together (`lib/costs.ts`); only the
  `Expense` rows are edited there. Its total must equal cost of ownership on Stats (`tests/costs.test.ts`).
- **Account:** Forgot password on sign-in sends a Supabase reset email; `/reset-password` sets the
  new password. Needs `https://fueltrack-five.vercel.app/**` in Supabase Redirect URLs (set).
  **Delete account** (Settings, `DELETE /api/account`) removes the `User` row (data cascades) and the
  `auth.users` row in one transaction; Delete all data keeps the sign-in.
- **About and Privacy:** public `/about` and `/privacy` (effective 10 Nov 2026, contact
  meliordevelopments@gmail.com, constant `CONTACT_EMAIL` in `lib/labels.ts`). Update the policy and its
  date whenever what is stored, or who sees it, changes.
- **Admin:** `/admin` (menu item only for admins) and `GET /api/admin/overview`, gated by
  `withAdmin` in `lib/admin.ts` (404 unless `User.isAdmin`). Shows usage, users as counts only, health
  (build, DB size, errors) and fuel totals. `isAdmin` is set by hand in SQL: jsphemil@gmail.com is the
  admin (meliordevelopments@gmail.com is a normal test account). "Delete all data" removes the User
  row, so the flag must be set again after it. Unexpected API errors go to `ErrorLog` (first line and
  code only, emails masked, pruned after 30 days) via `withUser` in `lib/server.ts`.
- **Theme:** minimal neutral greys with one ocean-blue accent. The owner rejected an all-blue
  navy theme ("looks like an alien") and a black-and-orange dark mode: keep it calm, and keep orange
  for reserve and warnings only. Colours are tokens in `app/globals.css`.

## Direction (keep in mind for every change)

- **No Android app.** Dropped on 10 Nov 2026 (crowded market, name clashes); the installed PWA is the
  phone app. Business rules still stay in pure functions (`lib/engine.ts`, `lib/validation.ts`) and
  all data goes through the JSON API with a bearer token.
- **AI must be free.** Prefer on-device models (Transformers.js / Hugging Face) over paid APIs.

## What to work on next

- `ROADMAP.md` → Planned. On 10 Nov 2026 the owner judged the remaining items low value and
  paused: the app is doing fine as it is. Only pick one up if the owner asks.
- Reminders run only when the app opens (no server push). True background push would need
  Web Push (VAPID keys, a subscription table) plus a scheduled job.
- Not built: documents in the CSV export, editing issues, preferences saved on a phone before they
  moved to the account were not carried over.
- `npm audit` reports dependency warnings; review them carefully. Never run `npm audit fix --force`,
  which can upgrade Next.js and break the app.
- Any database change needs a new Prisma migration, applied with `npx prisma migrate deploy`
  (uses `DIRECT_URL`).

## Map of the code

| Area | Files |
|---|---|
| Calculation engine (cycles, gauge, stats, low-fuel check) | `lib/engine.ts` + `tests/engine.test.ts` |
| Document reminders | `app/documents`, `app/api/documents/**`, `Document` table, `daysUntil`/`documentStage` in `lib/engine.ts` |
| Expenses / cost of ownership | `app/expenses`, `app/api/expenses/**`, `app/api/vehicles/[id]/expenses`, `Expense` table, `ownershipCost` in `lib/engine.ts`, card on `app/stats` |
| Guide and preferences | `app/guide/page.tsx`, `lib/preferences.ts` (pure defaults/merge), stored in `User.preferences` and served by `/api/me` (PATCH `{preferences}`; `null` resets), card with Reset in `app/settings` |
| Mileage drop alert | `mileageDrop` in `lib/engine.ts` (via `summarizeVehicle`), notice on `app/page.tsx`, notification in `lib/fuel-context.tsx` |
| Service log | `app/service`, `app/api/service-items/**`, `app/api/service-records/**`, `app/api/vehicles/[id]/service-*`, `ServiceItem`/`ServiceRecord`/`ServiceRecordItem`/`Issue` tables, `app/api/issues/**`, `app/api/vehicles/[id]/issues`, `serviceStatus` in `lib/engine.ts` |
| Notifications | `notifyReminders` in `lib/fuel-context.tsx` (low fuel, mileage, service, documents), low-fuel card in `app/settings`, `User.lowFuelKm`, `notificationclick` in `public/sw.js` |
| Input validation (shared by UI and API) | `lib/validation.ts` + `tests/validation.test.ts` |
| Units (paise, ml, tenths of km) | `lib/units.ts` |
| Server helpers (auth wrapper, summaries) | `lib/server.ts`, `lib/auth.ts`, `lib/prisma.ts` |
| API routes | `app/api/me`, `app/api/vehicles/**`, `app/api/events/**`, `app/api/documents/**`, `app/api/service-items/**`, `app/api/service-records/**`, `app/api/issues/**`, `app/api/expenses/**`, `app/api/export`, `app/api/version` |
| Client data + offline outbox | `lib/fuel-context.tsx`, `lib/outbox.ts`, `lib/api.ts`, `lib/hooks.ts` |
| Pages | `app/page.tsx` (Home), `app/quick/reserve`, `app/fill`, `app/history`, `app/stats`, `app/vehicles`, `app/service`, `app/documents`, `app/expenses`, `app/guide`, `app/settings`, `app/onboarding`, `app/login`, `app/reset-password` |
| Shell, UI, motion | `components/AppShell.tsx`, `components/ui.tsx`, `components/Gauge.tsx`, `lib/motion.ts`, `app/globals.css` |
| PWA | `app/manifest.ts`, `app/icon.tsx`, `app/apple-icon.tsx`, `public/sw.js`, `components/ServiceWorker.tsx` |
| Database | `prisma/schema.prisma`, `prisma/migrations/*`, `prisma.config.ts` |

## Gotchas learned the hard way

- **Two database URLs.** `DATABASE_URL` is the Supabase transaction pooler (port 6543,
  `?pgbouncer=true`) and is used by the app. `DIRECT_URL` is the session pooler (port 5432) and is
  used only by Prisma migrations. Migrations hang or time out through port 6543.
- **Keep database URLs in `.env` only.** Next.js reads `.env.local` before `.env`, so a stale URL in
  `.env.local` breaks the app while Prisma commands still work ("Failed to fetch vehicles").
- **Migration lock timeout (P1002, advisory lock):** an earlier stuck migrate still holds the lock.
  In the Supabase SQL Editor run
  `select pg_terminate_backend(pid) from pg_locks where locktype='advisory' and objid=72707369;`
  then retry. If that doesn't clear it, restart the project (Settings → General).
- **Prisma client must be regenerated after schema changes.** `npm run dev` does this; if you see
  unknown-field errors, run `npx prisma generate` and delete `.next`.
- **`next-env.d.ts` is generated** by Next.js on every `npm run dev`/`npm run build` and is not
  committed. If git ever blocks a branch switch on it: `git restore next-env.d.ts`.
- **Installed app updates:** `components/ServiceWorker.tsx` compares `NEXT_PUBLIC_BUILD_ID` (commit SHA baked in
  at build) with `/api/version` on open/foreground and reloads once if they differ (never on `/fill`
  or `/quick/reserve`). Locally both are "dev", so it never fires.
- **Deprecated columns:** `Vehicle.serviceIntervalKm` and `lastServiceOdometer` were copied into
  `ServiceItem` ("Engine oil") and are no longer read or written. Drop them in a later migration.
- **Figma** is on a Starter plan: one mode per variable collection.
- **Merging from Claude Code:** `gh pr merge` was sometimes refused in auto mode ("merge without
  review"). In manual mode it works; otherwise hand the PR link to the owner.
- **The Codex GitHub bot** used to comment on PRs; the owner removed it. No `.github` folder, CODEOWNERS
  or branch protection exists.
- **Windows tooling:** git prints "LF will be replaced by CRLF" warnings (harmless). In the Bash
  tool, long inline `python - <<EOF` scripts can fail to parse: write the script to a file and run it.
  Python needs `PYTHONUTF8=1` to write files containing `→`, `₹` or `·`.
- **Migrations:** generate the SQL with `npx prisma migrate diff --from-config-datasource
  --to-schema prisma/schema.prisma --script`, add `ENABLE ROW LEVEL SECURITY` for new tables, apply
  with `npx prisma migrate deploy` before merging code that uses the change, then re-run the diff
  and expect "empty migration".

## How to work on it

- Follow `AGENTS.md`: pick tasks from `ROADMAP.md` → Planned. Commit and push after each logical
  step; run `npm run lint`, `npm run typecheck`, `npm test` before pushing.
- Start each piece of work on a fresh branch from `master` (`feature/...`), open a PR, wait for the
  Vercel preview, merge, then check `https://fueltrack-five.vercel.app/api/version` returns the
  merge commit.
- The owner wants Claude to handle git, PRs, migrations and deployment, so they can focus on what
  to improve. Ask before anything destructive.
