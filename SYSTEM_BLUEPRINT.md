# UCIMS → JMFoodies System Blueprint

**Purpose:** a self-contained reference for continuing development on JMFoodies with the same structure, discipline, and patterns used in the UCIMS project. Read this at the start of a new session so you don't have to re-explain the playbook.

**Source project:** `C:\Users\Gina\ucims-laravel` (branch `Espaldon`)
**Target project:** `D:\JMFoodies` (branch `Espaldon`)
**Written:** 2026-11-28 · **Amended:** 2026-11-28 after reading `AGENTS.md` and `HANDOFF.md`

---

## 0. Authority order — read before anything else

1. **`SLICE_3_SPEC.md`** (frozen v1.1.0) — outranks every other document, including `AGENTS.md` and this blueprint.
2. **`AGENTS.md`** — non-negotiable project rules. **Do not change the stack** (no React/Next/TS/Tailwind rewrite); never let the browser decide price; booking + items in one atomic RPC; never weaken RLS; never touch secrets; never point tests at production; never invent business rules.
3. **`HANDOFF.md`** — current state. Read it before resuming; continue from its step, do not re-plan.
4. **`HANDOFF_UI_ORCHESTRATION.md`** — in-flight UI worker wave (four agents, uncommitted).
5. `VIBE_CODING_OS.md` §9 — settled decisions, not open for mid-slice debate.
6. This blueprint — a **mapping/reference only**. If it conflicts with the above, the above wins.

**Current state (from `HANDOFF.md`, 2026-11-24):** Slice 3 complete and merged; 31/31 SQL tests PASS against staging; build green (19/19 HTML, 72 modules — admin payments/expenses added in `c7b52a8`). Current branch `Espaldon` has 6 unpushed UI commits on top of that. `AGENTS.md`'s older "Slice 3 not started / no tests" note is superseded.

**Settled decisions (do not re-litigate):** PHP ₱, display Asia/Manila, store UTC; minimum notice 3 calendar days server-side (OD-3A dynamic `app_settings.minimum_notice_days` fallback 3); sign-in required to book; admin transitions **OD-1A + OD-2B (ADR 0003/0004, `database/07_status_guard.sql` `P0031`)** — seven statuses `pending,under_review,approved,confirmed,rejected,cancelled,completed`; `pending→under_review|approved|confirmed|rejected|cancelled`, `under_review→approved|confirmed|rejected|cancelled`, `approved→confirmed|rejected|cancelled`, `confirmed→completed|cancelled`; `cancelled`/`rejected` require reason + audit log; `rejected`/`cancelled`/`completed` terminal, no un-cancel (earlier `pending→confirmed→completed` shorthand superseded); first release staging/demo; payments out of scope (pay on arrival).

**Working rules:** one worker per file-set; commit every green step; paste command output before claiming success; if blocked twice on the same error, stop and escalate. Worker worktrees must use `--base-branch feat/booking-hardening`.

---

## 1. Big picture

### UCIMS (reference implementation)
A role-based clinic system with five workspaces: Patient, Nurse, Doctor, Admin, Public/TV. Clinical pipeline: queue → triage → endorsement → exam → lab/prescription/certificate → done → history. Separate flows for PPR, record-deletion requests, and 5-year account retention.

### JMFoodies (target)
A catering booking system: public package catalogue → authenticated customer booking → menu selection/estimate → booking tracking → admin bookings/packages/menu/reports/cancellation requests. Stack is **Vite + vanilla JavaScript + Supabase**, not Laravel/React. The goal is *uniformity of structure and habits*, not copying Laravel code.

---

## 2. Stack comparison

| Concern | UCIMS | JMFoodies (keep this) |
|---|---|---|
| Backend | Laravel 13 + PHP 8.3, Fortify, Eloquent, FormRequests, Policies | Supabase Postgres, RLS, SQL functions/RPC, `profiles.role` |
| Frontend | React 19 + Inertia 3 + TypeScript + Tailwind 4 + Vite Plus | Vanilla ES modules + Vite 7 + `src/main.js` shell |
| Data layer | axios REST `/api/...` | `@supabase/supabase-js` (`supabase.from(...)`) + RPC |
| Auth | Clinic ID + password, Fortify 2FA/passkeys | Supabase Auth email/password |
| Authorization | `role:` middleware + `User::canPerform()` + Policies | RLS on every table + `requireAdmin()` (frontend convenience only) |
| Validation | FormRequests + `app/Http/Requests/Concerns/InputRules.php` | `create_booking` RPC (authoritative) + client-side JS |
| Live updates | `setInterval` polling (5–60 s) | Supabase Realtime channel — **better, keep it** |
| Charts | Chart.js in `Admin/Analytics.jsx` | Currently table + CSV in `adminReports()` — add Chart.js |
| CSS | `app.css` imports 27 scoped design files | Single `src/styles.css` with tokens + 17 numbered sections |
| Tests | Pest feature tests + Node SSR/source-guard tests | `npm run test:db` exists and passes 31/31 on staging; add `node:test` for pure JS libs (none yet) |
| Build | `npm run build` → `public/build` (gitignored) | `npm run build` → `dist/`, must contain **19 HTML pages** |

---

## 3. Already aligned (do not rebuild these)

| UCIMS pattern | JMFoodies equivalent | File |
|---|---|---|
| Design tokens | `--gold #f5c518`, `--red #c0392b`, `--brown #5d4037`, `--cream #fffdf7` | `src/styles.css` §1 |
| Role workspace shell / sidebar | `renderFrame()` with customer/account/operations/catalog/insights/system sections | `src/main.js` |
| `UCIMSSelect`, `DatePicker` | `enhanceSelects()`, `src/datepicker.js` | `src/ui-select.js`, `src/datepicker.js` |
| Server-authoritative writes | `create_booking` RPC recomputes prices, validates rules, writes atomically | `database/02_functions.sql` |
| Roles + data security | `profiles.role='admin'` + RLS enabled on every app table | `database/03_policies.sql` |
| Realtime status | Supabase channel `customer-notifications-<id>` | `src/main.js:105` |
| Brand asset | `logoMark()` / `logoFull()` SVG, swappable for real artwork later | `src/brand.js` |
| Build gate | Count HTML files in `dist/` (expect 19) | `README.md` |
| Branch discipline | `Espaldon`, commit per feature, push only on request | git |

---

## 4. Gaps to fill (the UCIMS habits JMFoodies lacks)

### 4.1 Shared validation library — do this first
UCIMS has `resources/js/lib/*.mjs` with pure functions shared by every page. JMFoodies has validation inline in `main.js` (`form.reportValidity()` etc.).

Create `src/lib/validation.js`:

```js
export const isCalendarDate = (v) =>
  /^\d{4}-\d{2}-\d{2}$/.test(String(v)) && !Number.isNaN(Date.parse(v));

export function bookingError(form) {
  // Client checks are for UX only. Guest minimums, category limits, active
  // items and ALL pricing are decided by the create_booking RPC (source of truth).
  if (!isCalendarDate(form.event_date)) return 'Enter a valid event date.';
  return null;
}

// Supabase errors carry { message, details, hint, code }.
export function requestError(error, fallback = 'Something went wrong. Please try again.') {
  return error?.message || error?.hint || fallback;
}

export const money = (n) =>
  new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 2 }).format(Number(n || 0));
```

Then import it in `src/main.js` and delete duplicated local helpers (`money`, `esc`, `formatEventDate`, `formatEventTime` are candidates to move to `src/lib/format.js`).

### 4.2 Pagination
UCIMS wraps every table in `PaginatedItems` + `pagination.mjs`. JMFoodies renders all rows via `table(rows, cols)`.

Create `src/pagination.js`:

```js
export function paginate(items, page = 1, size = 20) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), pages);
  return { rows: items.slice((current - 1) * size, current * size), current, pages };
}
```

Use it in `adminReports()`, `admin bookings`, and `my-bookings`.

### 4.3 Split `main.js` into page modules
UCIMS has one file per page under `resources/js/pages/`. JMFoodies' `main.js` is a large router + every page function (e.g. `adminReports()` at line ~1953).

Create `src/pages/` and move functions there:

```
src/pages/index.js
src/pages/packages.js
src/pages/booking.js
src/pages/track-booking.js
src/pages/my-bookings.js
src/pages/account.js
src/pages/auth.js
src/pages/admin/dashboard.js
src/pages/admin/bookings.js
src/pages/admin/packages.js
src/pages/admin/food-management.js
src/pages/admin/reports.js
src/pages/admin/settings.js
src/pages/admin/cancellation-requests.js
```

Keep `main.js` as: shell/frame, nav, auth bootstrap, and a page map:
```js
const pages = { reports: adminReports, bookings: adminBookings, ... };
```
This is the single biggest uniformity win.

### 4.4 Charts in admin reports (proposal — confirm before adding a dependency)
Adding a chart library is **not** a stack migration, but `AGENTS.md` says do not change the stack and never invent rules. Treat this as an open proposal: confirm with the operator before installing `chart.js`. If approved, in `adminReports()`, keep the date filter and CSV export but add:
1. Full-width bookings-over-time line chart
2. Bookings-by-status doughnut (left)
3. Revenue-by-package bar (right)

Add to `src/styles.css`:
```css
.jm-chart-duo { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.15fr); gap:20px; }
@media (max-width:1000px){ .jm-chart-duo{ grid-template-columns:1fr; } }
```
Use JMFoodies tokens, not UCIMS maroon. This is the direct translation of `.analytics-chart-duo`.

### 4.5 Install a DESIGN.md
UCIMS installed `DESIGN.md` (Stripe) from `D:/awesome-design-md` using the `design-md` skill, borrowing only the type scale.

For JMFoodies' warm palette, pick **Starbucks** or **Stripe** from `D:/awesome-design-md/CATALOG.md`, copy its `DESIGN.md` to JMFoodies root, and record in `PROJECT_PLAYBOOK.md` that it governs typography/spacing only — the gold/red/brown palette stays.

### 4.6 Tests
Add `tests/` with `node:test`:
```
tests/booking-validation.test.mjs
tests/pagination.test.mjs
tests/format.test.mjs
```
No SSR needed (no React). Keep:
- `npm run test:db` — SQL tests against **staging** `SUPABASE_DB_URL` only
- build check: `(Get-ChildItem dist -Recurse -Filter *.html).Count` must be 19

---

## 5. Patterns to copy exactly (from UCIMS)

1. **One feature per commit.** Commit locally; push only when explicitly asked.
2. **Backend/source of truth first.** In UCIMS: migration → model → FormRequest → controller → routes → policies. In JMFoodies: SQL migration/RPC/policy in `database/` → client call in `src/pages/...` → UI.
3. **Modal vs destructive action separation** (UCIMS MedCert): Preview/Print are non-destructive and repeatable; Release/Cancel are explicit final steps. Apply to booking cancel/approve flows.
4. **Popup-gesture rule:** `window.open()` must happen inside the click handler, before any `await`; otherwise popup blockers kill it.
5. **Print CSS:** `@page { size:A4; margin:0 }`, fixed sheet, measure + scale to one page; screen-only fit for the print tab.
6. **Live data:** prefer Supabase Realtime over polling in JMFoodies. If polling is unavoidable, `setInterval` + cleanup on unmount.
7. **Accessibility:** reduced-motion should be respected for decorative animation, but UCIMS deliberately kept its login heartbeat animated for everyone — document the decision when you make one.
8. **Verification:** after each change run the relevant tests + `npm run build`. No "done" without evidence.

---

## 6. Gotchas / don'ts

- **No Laravel concepts exist here** — don't look for FormRequests, Eloquent, Gates, Inertia. Supabase RPC/RLS/`profiles.role` are the equivalents.
- **Frontend `requireAdmin()` is not security.** RLS is the real gate (README says this explicitly).
- **Never put `service_role` key in `.env`** — Vite env is public to the browser.
- **RLS/DB tests require a staging `SUPABASE_DB_URL`** (never production, never committed); don't claim green unless executed — currently `npm run test:db` → **31/31 PASS**.
- **Build output is `dist/`, 19 HTML pages** — verify after every build.
- **Local-only artifacts** in JMFoodies: `.orca/`, `.agents/`, design previews, docs. Don't commit blindly.
- Keep `Espaldon` branch discipline; teammates run `npm install` + `npm run build` after pulling.

---

## 7. Suggested next slice (when resuming)

**First:** read `HANDOFF.md` and `HANDOFF_UI_ORCHESTRATION.md`. If an in-flight UI worker owns `src/main.js` / `src/styles.css`, do not touch those files — wait or take a disjoint file-set. Continue from the handoff step; this list is a menu, not a new plan.

1. Create `src/lib/validation.js` + `src/lib/format.js` + `tests/` node tests (disjoint from UI workers).
2. Create `src/pagination.js` + test; wire into `adminReports()`.
3. Extract `adminReports()` into `src/pages/admin/reports.js` and add Chart.js charts.
4. Install a DESIGN.md and add `.jm-chart-duo` CSS.
5. Commit each step locally on `Espaldon`; report hashes; push only on request.

---

## 8. Quick commands

```powershell
# from D:\JMFoodies
npm install
npm run dev                 # Vite, usually http://localhost:5173
npm run build               # emits dist/
(Get-ChildItem dist -Recurse -Filter *.html).Count   # expect 19
npm run test:db             # needs SUPABASE_DB_URL (staging only)
git status -sb
git log --oneline -5
```

---

## 9. UCIMS checklist adapted to JMFoodies

```
[ ] Vite + vanilla ES modules shell (done)
[ ] Supabase Auth + profiles.role + RLS (done)
[ ] Authoritative booking RPC + server-side pricing (done)
[ ] Realtime notifications channel (done)
[ ] Design tokens + 17-section stylesheet (done)
[ ] Shared lib: validation.js, format.js, pagination.js
[ ] Page modules under src/pages/ instead of one giant main.js
[ ] Pagination on all admin/customer tables
[ ] Chart.js reports with line / doughnut / bar layout
[ ] DESIGN.md installed from D:/awesome-design-md
[ ] node:test suites for pure JS modules
[ ] SQL tests run on staging (not just written)
[ ] Commit-per-feature, push only on request
```
