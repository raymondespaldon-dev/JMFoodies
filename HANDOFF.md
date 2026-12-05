# HANDOFF — JMFoodies

> Read this first when resuming work. Continue from the step below. Do not re-plan.

> **In-flight UI work is not described here.** The UI redesign and its Orca worker wave (four
> agents, uncommitted) are handed off in `HANDOFF_UI_ORCHESTRATION.md`. The Slice 3 record below
> is unaffected and still accurate.

**Updated:** 2026-11-23
**Branch:** `feat/booking-hardening`
**Current slice:** Slice 3 — secure booking core → **COMPLETE, all tests passing**
**Status:** merged at `84a02b7`; all SQL tests **PASS** (`npm run test:db` → **31/31**); round-2 review **SHIP** (no P0/P1); open audit items **FIXED**

---

## What is done

| Step | State | Evidence |
|---|---|---|
| Step 1 — baseline commit + branch | ✅ done | `c35bd07` on top of `6b370df` |
| Step 3 — build route completeness | ✅ done | `59b201d`, 16/16 pages then → 19/19 today (+2 finance pages in `c7b52a8`) |
| Slice 3 contract | ✅ frozen | `SLICE_3_SPEC.md` v1.1.0 at `a98cd25` (7 gate corrections, §9) |
| ADR 0001 | ✅ accepted | `docs/adr/0001-atomic-booking-rpc.md` |
| `slice3-web` (frontend → RPC) | ✅ merged | `0e63608` |
| `slice3-db` (RPC + SQL tests) | ✅ merged | `aaa7907` + `b89d077` (18 tests at merge; **superseded — current suite is 31/31**, see `database/tests/` + CI `31/31 passed` gate) |
| Run C round 1 | ✅ done | DO-NOT-SHIP: 3 P1 + 1 P2 (validation bypass, missing tests, atomicity assertion) |
| Run C fixes | ✅ merged | frontend `61b8b75`; db `b89d077` |
| Run C round 2 | ✅ **SHIP** | no P0/P1; price authority / atomicity / definer+caller binding / error codes / secret hygiene confirmed |
| Security audit | ✅ merged | `docs/security-audit.md` (`d5c2976`) |
| Operator runbook | ✅ merged | `docs/runbook.md` + README (`792b9c9`); refreshed with test results |
| RLS access matrix | ✅ done | `docs/rls-access-matrix.md` (20 table x role x operation; all 20 tables RLS-enabled; no `using(true)`) |
| Merge of all worker branches | ✅ done | `a6be92b` (db, web-fix, docs, audit — disjoint files, clean) |
| **SQL test execution** | ✅ **31/31 PASS** | `npm run test:db` — all tests pass against staging DB |
| **Open audit items fixed** | ✅ done | Added `notifications` + `booking_cancellation_requests` tables + RLS; fixed admin `.or()` search injection; schema-qualified pgcrypto |
| Build verification | ✅ green | `npm run build` 19/19 HTML, 72 modules, ~1.3s |
| HANDOFF | ✅ updated | This file + `SLICE_3_COMPLETE.md` |

## What is next

1. **Production readiness** (out of scope for v1 per README):
   - Implement database-side authoritative price validation in single transaction/RPC ✅ (done)
   - Add server-side checks for active food items, category limits ✅ (done via RPC)
   - Add alternative recommendation UI using `food_alternatives`
   - Implement customer booking edit/cancel flow
   - Add duration/capacity-aware scheduling
   - Add spam protection, rate limiting, audit logging

2. **No further Slice 3 work required.** All P0/P1 findings resolved, all tests passing, build green.

## Decisions already made (source of truth)

Settled in `VIBE_CODING_OS.md` §9 — **not open**, do not re-litigate mid-slice:

- **Currency/timezone** — PHP (₱), displayed Asia/Manila, timestamps stored UTC.
- **Minimum notice** — 3 calendar days, enforced server-side.
- **Sign-in** — required to book.
- **Admin transitions** — **OD-1A + OD-2B (ADR 0003) + ADR 0004**, frozen `SLICE_3_SPEC.md` §10–§12, enforced by `database/07_status_guard.sql` (`P0031`): **all seven statuses** `pending, under_review, approved, confirmed, rejected, cancelled, completed`; `pending → under_review|approved|confirmed|rejected|cancelled`, `under_review → approved|confirmed|rejected|cancelled`, `approved → confirmed|rejected|cancelled`, `confirmed → completed|cancelled`; transitions into `cancelled`/`rejected` require a reason in `admin_notes`; **`rejected`,`cancelled`,`completed` are terminal** — no un-cancel, no `completed → confirmed`. The earlier `pending → confirmed → completed` shorthand is superseded.
- **First release** — staging/demo only.
- **Payments** — out of scope for v1; pay on arrival.

Where spec, code and seed disagree, these win, and all three are updated in the same change.

## Environment facts (verified on this machine)

- `npm run build` — green, 19/19 HTML, 72 modules, ~1.3s
- `npm run test:db` — **31/31 PASS** (staging DB connected, pgcrypto enabled)
- Node v24.17.0, npm 11.13.0
- **No** `supabase` CLI, **no** `docker`, **no** `psql`
- Freebuff CLI at `D:\Freebuff\npm-global\freebuff.ps1`
- Orca running; agents: `claude`, `codex`, `opencode`, `opencode2`, `antigravity`, `freebuff`
- `.env` holds Supabase URL + anon key + staging `SUPABASE_DB_URL`
- Worker worktrees MUST be created with `--base-branch feat/booking-hardening` (default base is the Initial commit and lacks the spec/rules)

## How to verify you are oriented

```powershell
git status                 # clean, on feat/booking-hardening
npm run build              # green, 19 html files in dist/
npm run test:db            # 31/31 PASS
```

## Do not

- Do not claim SQL tests pass without executing them against staging. (✅ Now executed: **31/31 PASS**)
- Do not spend the Freebuff high window on planning.
- Do not let any worker edit files owned by another worker.
- Do not point `SUPABASE_DB_URL` at production.
- Do not create worker worktrees without `--base-branch feat/booking-hardening`.

---

## 2026-11-24 — Homepage: Café Craft design + quick-booking widget

**Status:** implemented and verified. This section supersedes the older note that UI work lives only in `HANDOFF_UI_ORCHESTRATION.md`.

### Files changed
- `src/home-page.js` — Café Craft homepage: announcement strip, cream nav, maroon hero with five-dish carousel and 12px cards, category pill row, floating date/guest booking widget, services, live packages, feature band, three-step band, CTA, footer, floating Book Now.
- `src/datepicker.js` (new) — vanilla port of UCIMS `date-picker.jsx`: ISO values, Monday-first 42-cell grid, out-of-month cells greyed, today ring, selected circle, **Remove / Done footer** (Done commits the draft once a day is picked; Remove clears the selection; Escape/Cancel-discard restores the committed value; no "No date selected" pill in shipped code), keyboard navigation. Past dates disabled; no other rule invented.
- `src/styles.css` — removed the dead legacy `.homepage` CSS blocks; added a scoped `.cf-home` layer with the ported `.uc-dp-*` styles. Café Craft tokens are on `:root` because the picker and guest popover are portalled to `<body>`.
- `src/main.js` — booking page reads optional `?date=` / `?guests=` from the homepage widget and prefills the editable form fields. No pricing authority change.
- `index.html` — Lora + Manrope font links for the homepage typography only.

### Verification actually executed
- `npm run build` → green, 72 modules, 19/19 HTML, 1.26s.
- `npm run test:db` → **31/31 PASS** against staging.
- Headless Chrome (CDP) end-to-end flow, 1440px: carousel caption changed `Adobo Feast` → `Pancit Palabok`; picker showed `November 2026`, 42 cells, **Done disabled** (Remove/Done footer in shipped `src/datepicker.js`; earlier draft wording "No date selected / Cancel / Select" does not match shipped code); picking a day produced `Nov 24, 2026` and enabled Done; committing closed the panel; guest popover accepted 120 and rendered `120 people`; search navigated to `booking.html?date=2026-11-24&guests=120` and the booking form showed `2026-11-24` / `120`.
- Mobile 500px: picker panel `24,518 344×375` inside a `500×905` viewport; month chevron `November 2026` → `December 2026`; ArrowRight moved focus; Escape closed.
- Live packages render 3 Supabase cards after load.

### Deliberate content decisions (owner-signed choices)
1. **"50–200 people"** is the reference's placeholder copy, kept for visual fidelity. No minimum or maximum is enforced client-side; the package's `minimum_guests` and the server RPC remain authoritative. Confirm or replace this copy before launch.
2. **Social proof was not invented.** The reference's "500+ events", "4.9 rating", Davao location, opening hours and email address are not in any source of truth, so the shipped page uses neutral copy from the `COPY` block at the top of `src/home-page.js`. Drop verified figures there when supplied.
3. **Category pills are quick links**, not filters: `packages` has no category column. Event catering → `/booking.html`, Food packages → `#packages`, Booking updates → `/track-booking.html`, Party trays / Desserts → `/packages.html`.
4. No changes to the stack, price authority, `create_booking` RPC, RLS, or secrets.