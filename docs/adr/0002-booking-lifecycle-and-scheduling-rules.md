# 0002 — Booking Lifecycle State Machine & Server-Authoritative Scheduling Rules

Status: accepted
Date: 2026-11-29
(Proposed 2026-11-29; **accepted** — all five open decisions resolved as `1A 2B 3A 4A 5A` by [ADR 0003](0003-owner-decisions-on-booking-rules.md); state-machine trigger implemented in `database/07_status_guard.sql` + [ADR 0004](0004-terminal-booking-states.md); reconciled against frozen `SLICE_3_SPEC.md` §10–§12 + code.)

## Context: what forced a choice

`database/01_schema.sql:4` defines a 7-value `booking_status` enum (`pending`, `under_review`, `approved`, `confirmed`, `rejected`, `cancelled`, `completed`), and `VIBE_CODING_OS.md:525` mandates an explicit state machine (`pending → confirmed → completed`, `pending/confirmed → cancelled` with a reason, no un-cancel, no `completed → confirmed`). However:
1. Originally `database/02_functions.sql` had **no** state-transition guard on `public.bookings`, allowing `adminBookings` to move any booking between any two enum values (including un-cancelling or reverting `completed`). *(Resolved: `database/07_status_guard.sql` adds a `BEFORE UPDATE OF status` trigger, `P0031`, terminal-state lock + reason requirement; ADR 0003/0004.)*
2. Scheduling and policy rules are split inconsistently across layers: `create_booking` (`05_booking_rpc.sql:294,313-336`) enforces `max_bookings_per_day` and hardcoded `3 days` notice without concurrency locking; `check_booking_constraints()` (`02_functions.sql:42-59`) checks blocked slots and exact-time collisions but not daily capacity or notice; and `cancellation_window_hours` (`src/main.js:2046`) is stored in `business_settings` (`app_settings`) with no server enforcement.

Because JMFoodies uses Vite + vanilla JS + Supabase with no custom application server, all lifecycle and scheduling invariants must live authoritatively in PostgreSQL.

## Decision: what we chose

1. **Database-Enforced Booking State Machine (`database/02_functions.sql`):**
   - Enforce legal `bookings.status` transitions in Postgres (via `database/07_status_guard.sql` `BEFORE UPDATE OF status` trigger; OD-1A 7-status + OD-2B `P0031` reason; terminal `rejected`,`cancelled`,`completed`; frozen §10) so terminal states cannot transition out, and customer writes remain RPC-only (`create_booking`, `update_booking`, `review_booking_cancellation_request`).
   - Keep `booking_status_log` (`02_functions.sql:29-40,67`) as the single automatic audit writer to `booking_status_history`.
2. **Server-Authoritative Scheduling & Policy Enforcement (`database/05_booking_rpc.sql`, `database/02_functions.sql`):**
   - Capacity (`max_bookings_per_day`, blocked `availability`, exact `(event_date, event_time)` collision, `pg_advisory_xact_lock` OD-5A), minimum notice (`app_settings.minimum_notice_days` fallback 3, Asia/Manila OD-3A), and cancellation-window flag-only (`cancellation_window_hours` OD-4A) are enforced server-side in Postgres RPCs (with specific `P00xx` error codes for UI mapping) and backed by table triggers as defense-in-depth.
3. **Strict Non-Invention of Ambiguous Rules (`SLICE_3_SPEC.md` §12):**
   - Five source ambiguities (`OD-1` through `OD-5`: intermediate statuses `under_review`/`approved`/`rejected`, admin cancel reason mechanism, dynamic `minimum_notice_days` + `Asia/Manila` date, `cancellation_window_hours` semantics, and per-date advisory locking) are recorded as **open decisions** rather than silently implemented.

## Alternatives: what we rejected and why

- **UI-Only State Machine & Policy Checks (`src/main.js`):** Rejected because browser code uses the public anon key against PostgREST; any authenticated user or buggy admin client could bypass UI dropdown filtering.
- **Silently Choosing Defaults for Ambiguous Rules:** Rejected per `AGENTS.md` Rule 6 ("Never invent business rules... write it as an open decision in `SLICE_3_SPEC.md`").

## Consequences: what this makes easy, what it makes hard

- **Makes easy:** Prevents invalid status regressions (un-cancel, un-complete), centralizes scheduling authority in Postgres, and gives implementers an unambiguous contract once `OD-1`–`OD-5` are signed off.
- **Makes hard:** Admin status updates in `src/main.js:1520` will require a reason prompt (if `OD-2` selects an admin transition RPC / mandatory note) and `cancellation_window_hours` cannot be implemented until `OD-4` is decided.

## Revisit if: the signal that would reopen this

- All five open decisions (`SLICE_3_SPEC.md` §12 `OD-1`–`OD-5`) are resolved by the project owner (at which point this ADR moves from `proposed` to `accepted` and SQL implementation proceeds).
- Event duration / multi-slot capacity scheduling is introduced in a later slice.
