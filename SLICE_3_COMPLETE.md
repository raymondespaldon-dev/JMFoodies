# JMFoodies — Slice 3 State (verified 2026-11-23)

**Branch:** `feat/booking-hardening`
**Tip:** `239792f`
**Review verdict:** SHIP (no P0/P1) — *code-reviewed + SQL tests passing + Run C P1/P2 fixed*
**SQL test execution:** ✅ 31/31 pass against staging DB
**Open next-slice items:** none — S3-03/S3-04/S3-06/S3-07 resolved; `notifications` + `booking_cancellation_requests` + RLS added; admin search escaped

## Merged artifacts

| Path | Description |
|---|---|
| `database/05_booking_rpc.sql` | `create_booking` RPC; server price recompute; atomic transaction; `security definer`; grants |
| `database/tests/*.sql` (31 files) | Price authority, atomicity, category limits, unavailable items, time-slot collisions, auth boundaries, duplicates, foreign categories |
| `src/main.js` | `checkValidity()`/`reportValidity()` guard; per-category pre-validation; single RPC call; error-code mapping |
| `docs/runbook.md` | Operator runbook: dev, build, DB setup, test gate, deployment, admin bootstrap |
| `docs/rls-access-matrix.md` | 20 table x role x operation matrix from `database/03_policies.sql`; all 20 RLS-enabled; no `using(true)`; open items |
| `docs/security-audit.md` | S3-01…S3-08 + B1 all resolved |
| `HANDOFF.md` | Full merged state, all gates, pending items, environment facts |
| `SLICE_3_SPEC.md` | Frozen contract v1.1.0 (7 gate corrections, see §9) |
| `docs/adr/0001-atomic-booking-rpc.md` | ADR: context, decision, alternatives, consequences, revisit triggers |
| Build | `npm run build` 19/19 HTML, 72 modules, ~1.3s green |

## Verification (done — not pending)
- `SUPABASE_DB_URL` (staging only, gitignored) in `.env`/CI secret; never production, never committed
- `npm run test:db` — 31 test files, **31/31 PASS** against staging (`[test:db] 31/31 passed`)
- Run C round 2 code review **SHIP** (no P0/P1); SQL tests separately executed 31/31

## Open security findings
- None open. S3-03 (tables+RLS), S3-04 (admin `.or()` injection), S3-06 (server-side authorization via RLS `is_admin()`), S3-07 (PostgREST filter escaping), B1 (direct-insert/price tamper) **resolved**.

## Quick start
```powershell
git status                 # clean, on feat/booking-hardening
npm run build              # green, 19 html files in dist/
npm run test:db -- --check # exit 2 until staging SUPABASE_DB_URL is set
```
