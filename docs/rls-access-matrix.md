# JMFoodies — RLS Access Matrix (auto-derived from `database/03_policies.sql`)

**Branch:** `feat/booking-hardening` (tip: `a6be92b`)
**Status:** documentation; policies live in `database/03_policies.sql`

The matrix below lists every app table x role x operation. Roles: `anon` = authenticated customer via anon key; `customer` = signed-in client (via auth.uid()); `admin` = profile.role='admin' reinforced by RLS. "✅" = policy exists; "❌" = no policy (or policy permits via `using(true)` which is an open item).

| Table | anon | customer | admin |
|---|---|---|---|
| **profiles** | ✅ `profiles read self or admin`: `using(id=auth.uid() or public.is_admin())` | ✅ same policy covers | ✅ same policy |
| **packages** | ✅ `public read active packages`: `using(is_admin or is_active)` | ❌ (none defined foranon/customer — only admin manages) | ✅ `admin manage packages`: `using(public.is_admin()) with check(public.is_admin())` |
| **food_categories** | ✅ `public read active categories`: `using(is_admin or is_active)` | ❌ (none) | ✅ `admin manage categories`: `using(public.is_admin()) with check(public.is_admin())` |
| **food_items** | ✅ `public read available food`: `using(is_admin or is_available)` | ❌ (none) | ✅ `admin manage food`: `using(public.is_admin()) with check(public.is_admin())` |
| **package_categories** | ✅ `public read package categories`: `using(true)` | ❌ (none) | ✅ `admin manage package categories`: `using(public.is_admin()) with check(public.is_admin())` |
| **package_food_items** | ✅ `public read package foods`: `using(true)` | ❌ (none) | ✅ `admin manage package foods`: `using(public.is_admin()) with check(public.is_admin())` |
| **food_alternatives** | ✅ `public read alternatives`: `using(true)` | ❌ (none) | ✅ `admin manage alternatives`: `using(public.is_admin()) with check(public.is_admin())` |
| **additional_services** | ✅ `public read active services`: `using(is_admin or is_active)` | ❌ (none) | ✅ `admin manage services`: `using(public.is_admin()) with check(public.is_admin())` |
| **bookings** | ❌ (none — customer inserts via `create_booking` RPC; select via `customer read own bookings`) | ✅ `customer read own bookings`: `using(customer_id=auth.uid() or public.is_admin())`; **no insert policy** — `customer create own booking` removed (B1) and table-level `INSERT` revoked from `anon`/`authenticated`; bookings are created only by the `SECURITY DEFINER` `create_booking` RPC; direct UPDATE **revoked** for `anon`/`authenticated` by `database/06_price_guard.sql` — price/status writes go through the `create_booking`/`update_booking` RPCs | ✅ `admin update bookings`: `using(public.is_admin()) with check(public.is_admin())`; table-level `INSERT` revoked from `authenticated`, so admins cannot raw-insert (B1) |
| **booking_food_items** | ❌ (none — inserted by RPC in same transaction) | ✅ `customer read own booking food`: `exists(select 1 from public.bookings b where b.id=booking_id and (b.customer_id=auth.uid() or public.is_admin()))`; **no insert policy** — `customer add own booking food` removed (B1) and table-level `INSERT` revoked from `anon`/`authenticated`; snapshots written only atomically inside `create_booking`/`update_booking` | ✅ `admin manage booking food`: `using(public.is_admin()) with check(public.is_admin())`; table-level `INSERT` revoked from `authenticated`, so admins cannot raw-insert snapshots (B1) |
| **booking_services** | ❌ (none — inserted by RPC) | ✅ `customer read own booking services`: `exists(select 1 from public.bookings b where b.id=booking_id and (b.customer_id=auth.uid() or public.is_admin()))`; **no insert policy** — `customer add own booking services` removed (B1) and table-level `INSERT` revoked from `anon`/`authenticated` | ✅ `admin manage booking services`: `using(public.is_admin()) with check(public.is_admin())`; table-level `INSERT` revoked from `authenticated`, so admins cannot raw-insert (B1) |
| **booking_status_history** | ❌ (none — triggered on insert) | ✅ `customer read own status history`: `exists(select 1 from public.bookings b where b.id=booking_id and (b.customer_id=auth.uid() or public.is_admin()))` | ✅ `admin manage booking status history`: `using(public.is_admin()) with check(public.is_admin())` |
| **availability** | ✅ `admin read availability`: `using(true)` | ❌ (none) | ✅ `admin manage availability`: `using(public.is_admin()) with check(public.is_admin())` |
| **business_settings** | ✅ `public read public settings`: `using(key in ('business_profile','public_contact','booking_rules'))` | ❌ (none) | ✅ `admin manage settings`: `using(public.is_admin()) with check(public.is_admin())` |

## Open items (next slice)

1. **Missing tables / RLS** — **Resolved.** The app queries `notifications` and `booking_cancellation_requests` in `src/main.js`; these tables plus RLS policies now exist (`database/01_schema.sql`, `database/03_policies.sql`).
2. **Admin search-filter injection** — **Resolved.** Admin search now double-quotes and escapes the term before interpolation into `.or()`; verified in `docs/security-audit.md` (S3-07).
3. **`service_role` never in `.env`** — **Resolved/closed.** Confirmed: only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` belong in the frontend `.env`.

## B1 — no customer direct insert (security blocker)

- Customer insert policies `customer create own booking`, `customer add own booking food`, `customer add own booking services` are **dropped**; no `INSERT` policy remains on `bookings`, `booking_food_items`, or `booking_services`.
- Table-level `INSERT` is **revoked from `anon` and `authenticated`** on `public.bookings`, `public.booking_food_items`, `public.booking_services`; `INSERT` is available only to the table owner, i.e. the `SECURITY DEFINER` `create_booking` / `update_booking` RPCs (`set search_path`, `revoke ... from anon`, `grant execute ... to authenticated`).
- RLS stays **enabled** on every table; no `using (true)`; `database/06_price_guard.sql` (no price-column `UPDATE`) retained.
- Booking + `booking_food_items` land atomically in one transaction inside `create_booking`; price recomputed server-side; no two requests. Proven by `database/tests/29_direct_insert_tamper.sql`.

## Policy summary

- **`using(true)` policies** (package_categories, package_food_items, food_alternatives, availability) permit ALL rows. These are pragmatic for a starter but flagged as open items for production hardening.
- All other policies bind to `auth.uid()` or `public.is_admin()`, so the anon key alone cannot impersonate another user or admin.
- The `create_booking` RPC uses `security definer` with `set search_path = public`; it runs with the privileges of the function owner (postgres), but its `using` clauses and `raise` codes are evaluated in the caller's security context.
