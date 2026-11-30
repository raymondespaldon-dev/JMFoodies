# 0003 — Owner decisions on ambiguous booking rules

Status: accepted
Date: 2026-11-29
Context: `SLICE_3_SPEC.md` §12 recorded five rules that the checked-in sources do not settle. AGENTS.md forbids inventing business rules, so implementation was blocked until the owner chose. The owner signed off on 2026-11-29 with `1A 2B 3A 4A 5A`.
Decision:
- **OD-1 (A):** Retain all seven statuses (`pending`, `under_review`, `approved`, `confirmed`, `rejected`, `cancelled`, `completed`) and document the allowed transitions. No data migration or status-value collapse.
- **OD-2 (B):** Enforce admin cancellation/cancellation-with-reason rules with a `BEFORE UPDATE OF status` trigger on `bookings`. Require `admin_notes` only for transitions into `cancelled` or `rejected`; ordinary approvals need no reason. One error code (`P0031`). No history row on a rejected transition. Use the existing `status` UPDATE grant from `06_price_guard.sql`; do not change that grant.
- **OD-3 (A):** `create_booking` and `update_booking` read `app_settings.minimum_notice_days` dynamically, falling back to `3` when missing/invalid, and evaluate `today` as `(now() at time zone 'Asia/Manila')::date`.
- **OD-4 (A):** `cancellation_window_hours` flags late requests for admin discretion. It does not block customer submission and is not measured from `bookings.created_at`.
- **OD-5 (A):** `create_booking` takes `pg_advisory_xact_lock(hashtext('booking_date:' || v_event_date::text))` before the capacity/collision check, and `check_booking_constraints()` also enforces `max_bookings_per_day` as defense in depth against direct inserts.
Alternatives:
- OD-2 (A) dedicated admin RPC: rejected because it protects only calls through that RPC; direct UPDATE paths would still bypass the rule (the same class of hole as the price bypass).
- OD-1 (B) collapse statuses: rejected as destructive (data migration + UI rewrite) for no functional gain.
- OD-3 (B) hardcoded notice + UTC: rejected because it leaves the admin setting inert and mismatches the business timezone.
- OD-4 (B/C) hard block or created_at measurement: rejected as destructive or unrelated to the event date.
- OD-5 (B/C) lock only or no lock: rejected because direct inserts would bypass capacity and concurrent requests can race the cap.
Consequences:
- P1-8 (inline edit form) and P1-12 (status guard + policy tightening) are unblocked.
- Any status change that must carry a reason now does so at the database layer, independent of UI or RPC.
- Notice period becomes configurable; the admin settings screen becomes truthful.
Revisit if: the owner changes a business rule or a client deployment requires a different timezone.
