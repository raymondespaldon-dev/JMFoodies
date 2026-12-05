# JMFoodies Catering Booking System

A Vite + vanilla JavaScript + Supabase starter implementation for the JMFoodies catering workflow. It includes a public package catalogue, authenticated customer booking flow, menu selection and per-person estimate, booking tracking by reference, and protected admin pages for bookings, packages, menu items and reports.

For step-by-step operator instructions (setup, dev server, SQL tests, build verification, deployment and admin bootstrap), see [docs/runbook.md](docs/runbook.md).

> **Honest implementation note:** this is a functional foundation, not a fully production-certified catering platform. The `create_booking` RPC now recomputes all prices server-side and writes atomically, and the SQL tests have been executed against staging — **31/31 PASS** (`npm run test:db`). The security findings in `docs/security-audit.md` are resolved. Before taking live bookings, point the app at the staging database and re-run the suite after any schema or RPC change.

## Requirements
- Node.js 20+ and npm
- Visual Studio Code
- A Supabase project

## Run locally
1. Extract the ZIP and open `catering-booking-system` in VS Code.
2. In the terminal run `npm install`.
3. Copy `.env.example` to `.env`.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` using your Supabase project's Project URL and publishable/anon key.
5. In Supabase SQL Editor run scripts in this order:
   - `database/01_schema.sql`
   - `database/02_functions.sql`
   - `database/03_policies.sql`
   - `database/04_seed.sql`
   - `database/05_booking_rpc.sql`
   - `database/06_price_guard.sql`
   - `database/07_status_guard.sql`
   - `database/08_financial_management.sql`
   - `database/09_add_package.sql`
6. In the terminal run `npm run dev` and open the local URL shown by Vite (normally http://localhost:5173). If another Vite project already uses port 5173, pin a different one with `npm run dev -- --port 5174 --strictPort` and add that origin (e.g. `http://localhost:5174/**`) to the Supabase Auth redirect URLs.

## Supabase Auth
1. In Authentication → Providers, enable Email.
2. For local testing, configure the Site URL and redirect URLs to include `http://localhost:5173/**`.
3. Customers register at `/register.html`. If email confirmation is enabled, confirm the email before signing in.
4. To create the first administrator, register a normal account, confirm it, then run this SQL in the Supabase SQL Editor, replacing the email:
   ```sql
   update public.profiles p
   set role = 'admin'
   from auth.users u
   where p.id = u.id and u.email = 'admin@example.com';
   ```
   Only a trusted project owner should execute this. Do not expose service-role credentials. There is intentionally no public admin registration.

## Database setup notes
- The SQL scripts create profiles, packages, categories, food items, package/category rules, default menu links, alternatives, bookings, booking item snapshots, status history, availability and settings.
- RLS is enabled on every app table.
- Menu changes do not change the item-name and price snapshots already stored in booking details.
- Add package/category rules in Supabase after seeding. A package is not selectable in the booking flow until its categories and selection limits have been configured.
- `package_food_items` associates included/default dishes with packages (`is_default`; curated defaults only — not a price source, not a selection allowlist; price is `packages.price_per_person` + `sum(food_items.extra_price)`). `package_categories.selection_limit` defines each category's picks (max; exactly `selection_limit` when `is_required`), and only `package_categories` gates selection.
- The current customer UI supports package selection, category-based menu selection, a special request field and price estimate. Alternatives are represented in the database but the visual alternative-comparison UI is not yet wired.
- Availability blocks are checked by a trigger, and approved/confirmed bookings at the same date/time are checked. This is a basic exact-time conflict check, not a full duration/venue capacity scheduler.
- Customers must sign in before submitting. Booking tracking by reference currently returns limited event/estimate details; RLS still restricts the underlying booking query to the authenticated customer or admin.

## Storage
This implementation accepts image URLs, so Supabase Storage is optional. If you want uploads, create a public bucket named `menu-images`, set allowed MIME types to image/jpeg, image/png and image/webp, and implement upload policies before adding upload controls. Do not allow arbitrary executable file types.

## Environment variables
`.env` is read by Vite. Only the Supabase project URL and publishable/anon key belong in frontend environment variables. Never put the `service_role` key in `.env` for this browser app or commit `.env` to source control.

## Admin pages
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

Admin access is checked against `profiles.role='admin'` and reinforced by RLS. Do not rely on the frontend check alone.

## Build
```bash
npm run build
npm run preview
```

The build must emit all 19 HTML pages into `dist/` (9 public pages plus the 10 admin pages listed above). Verify after building, e.g. in PowerShell: `(Get-ChildItem dist -Recurse -Filter *.html).Count` should print `19`.

Deploy the generated `dist/` folder to a static host such as Netlify, Vercel or Cloudflare Pages. Set the same two Vite environment variables in the host's build settings. Add the deployed domain to Supabase Auth redirect URLs.

## Database tests
```bash
npm run test:db              # run SQL tests in database/tests/ against staging
npm run test:db -- --check   # connectivity check only
```
Requires `SUPABASE_DB_URL` in `.env` pointing at a **staging** database — never production, never committed. Each test file runs in a transaction that is rolled back. Tests that are written but not executed are unverified, not green. See [docs/runbook.md](docs/runbook.md) for details and current status.

## Before production
- ✅ Database-side authoritative price and package/menu rule validation in a single transaction/RPC (`create_booking`). Client-submitted prices are ignored.
- ✅ Server-side checks that selected food items are active, belong to an allowed category, satisfy required category counts and do not exceed limits (enforced in `create_booking`).
- Add alternative recommendation UI using `food_alternatives` and package inclusion data.
- Implement full create/edit/deactivate workflows for packages, menu items, categories, alternatives, services and settings; current admin UI covers basic create/list for packages and food, plus booking status updates.
- Implement customer booking edit/cancel flow and full status history display.
- Add date/time duration and capacity-aware scheduling, cancellation policy enforcement, spam protection, rate limiting and audit logging.
- Review every RLS policy with test customer and admin accounts. In particular, consider using a secure RPC for booking submission and tracking.
- Add automated tests (unit, integration and end-to-end), accessibility checks, backup strategy and monitoring.
