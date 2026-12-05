# JMFoodies — Operator Runbook (REFRESHED — Slice 3 merged)

**Branch:** docs reconciliation against `SLICE_3_SPEC.md` + code (Slice 3 branch baseline was `feat/booking-hardening`; this repo's working branch is `work`)
**Status:** Merged and review **SHIP** (no P0/P1). SQL tests executed against staging DB — **31/31 PASS** (`npm run test:db`); E2E booking path **23 passed**; build green.

## 1. Prerequisites
- Node.js 20+, npm
- `npm install`
- `.env` with only: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- **Staging `SUPABASE_DB_URL`** (added to `.env`) for SQL test execution — never production, gitignored

## 2. Local development
```powershell
# dev server — avoid port 5173 conflict with other Vite projects
npm run dev -- --port 5174 --strictPort
```
Open http://localhost:5174/ (or http://127.0.0.1:5174/)

If 5173 is occupied (your Laravel project), use `--port 5174`. The `--strictPort` flag errors immediately rather than falling back.

## 3. Production build
```powershell
npm run build
```
Verified: `vite 7.3.8`, **72 modules**, **19/19 HTML pages** in `dist/`, exit 0.

## 4. Database setup (fresh project)
In Supabase SQL Editor, run **in this order**:
1. `database/01_schema.sql`
2. `database/02_functions.sql`
3. `database/03_policies.sql`
4. `database/04_seed.sql`
5. `database/05_booking_rpc.sql` — **new in v1**; implements `public.create_booking(payload jsonb)` per the frozen spec
6. `database/06_price_guard.sql` - revoke client UPDATE on price columns; apply or the price bypass returns
7. Re-run `database/02_functions.sql` in full - `review_booking_cancellation_request` now supplies a reason when cancelling, which the status guard requires
8. `database/07_status_guard.sql` - BEFORE UPDATE OF status guard; apply AFTER step 7
9. `database/08_financial_management.sql` - `payments` + `expenses` tables + admin-only RLS + payment guard trigger
10. `database/09_add_package.sql` - `add_package` SECURITY INVOKER RPC (atomic package + categories)

## 5. Running SQL tests
```powershell
npm run test:db
```
- Requires a **staging** `SUPABASE_DB_URL` in `.env` (direct PG connection, port 5432)
- The runner wraps each file in a transaction it rolls back
- **No `SUPABASE_DB_URL`**: `npm run test:db -- --check` exits 2 and reports "SUPABASE_DB_URL is not set"
- Tests verify: price authority, atomicity, category limits, unavailable items, time-slot collisions, and all spec error codes

## 6. Admin bootstrap (first admin)
1. Register a normal account at `/register.html`
2. Confirm the email
3. In Supabase SQL Editor, run:
   ```sql
   update public.profiles p
   set role = 'admin'
   from auth.users u
   where p.id = u.id and u.email = 'admin@example.com';
   ```
   Only a trusted project owner should execute this.

## 7. Deployment
Deploy the `dist/` folder to a static host (Netlify, Vercel, Cloudflare Pages).
- Set the same two Vite env vars in the host's build settings
- Add the deployed domain to Supabase Auth redirect URLs
- Staging `SUPABASE_DB_URL` must **not** be committed or deployed

## 8. Admin page checklist
All 10 admin pages must be present and functional:
- `/admin/dashboard.html`
- `/admin/bookings.html`
- `/admin/packages.html`
- `/admin/food-management.html`
- `/admin/reports.html`
- `/admin/settings.html`
- `/admin/cancellation-requests.html`
- `/admin/availability.html`
- `/admin/payments.html`
- `/admin/expenses.html`

## 9. Applying schema changes to an existing database (migration)
The SQL files are written for a **fresh** project. To apply them to a database that already has data, do **not** re-run `01_schema.sql` (it uses `create table` without `if not exists`).

Safe order for an existing database:
1. Back up first: Supabase dashboard → Database → Backups → "Create backup", or `pg_dump` via the staging connection string.
2. Run only the **new** statements:
   - New columns: `alter table public.notifications add column if not exists booking_id uuid;` (same for `cancellation_request_id`, `booking_cancellation_requests.reviewed_at`).
   - New policy: `create policy "customer update own pending booking" on public.bookings for update using (...) with check (...);` (skip if it already exists).
   - New function: re-run `database/05_booking_rpc.sql` in full — it uses `create or replace function`, so it is idempotent and safe to re-run.
3. Re-run `npm run test:db` against staging and confirm `31/31 passed`.
4. Only then point the app at the updated database.

## 9b. Rollback
- Functions: `create or replace function` can be reverted by re-running the previous version of `05_booking_rpc.sql` from git (`git show <commit>:database/05_booking_rpc.sql`).
- Columns: `alter table ... drop column ...` only if no data depends on them; prefer leaving nullable columns in place.
- Policies: `drop policy "name" on public.table;` then re-create the previous version.
- There is no automated migration runner in v1; every change is applied by hand against staging first, then production.

## 10. What is NOT in scope for v1
- Online payments, webhooks, background jobs
- Complex scheduling, capacity-aware venue scheduling
- Full SEO / SSR (the app is client-side rendered)

## Honest implementation note
This is a functional foundation, not a fully production-certified catering platform. The `create_booking` RPC now recomputes all prices server-side and writes atomically, and the SQL tests have since been executed against staging — **31/31 PASS** (`npm run test:db`). The security findings in `docs/security-audit.md` are resolved (S3-06 server-side authorization, S3-07 admin search hardening). Before taking live bookings, point the app at the staging database and re-run the suite after any schema or RPC change.

## Verify your setup
```powershell
git status                 # clean working tree
npm run build              # green, 19 html files in dist/
npm run test:db -- --check # exit 2 until staging SUPABASE_DB_URL is set
```