# 0004 — Terminal booking states stay closed

Status: accepted
Date: 2026-12-03
Context: `cancelled`, `rejected` and `completed` are terminal (OD-1A, ADR 0003). The admin bookings table showed `Final — locked` in the Update-status cell for those rows. Two problems: the header promised an action the cell said was impossible, and the cell repeated the status instead of the reason and date the admin needs. The question raised was whether to allow reopening a closed booking.

Decision:
- **Keep terminal states terminal.** No transition out of `cancelled`, `rejected` or `completed`. The `NEXT` map (`src/main.js`) and `guard_booking_status_transition()` (`database/07_status_guard.sql`, `P0031`) are unchanged.
- **Show why and when instead of "locked".** Terminal rows render `admin_notes` (the reason required to cancel/reject) and the `updated_at` date, from the booking row itself. The status word is not repeated; the pill already shows it.
- **Do not build a reopen action now.** No evidence of need, and it carries four unsettled rules (below). Revisit only with a recorded case.

Alternatives:
- Open the terminal states in the `NEXT` map only: rejected because the database guard would still raise `P0031`, so the UI would offer an action that always fails.
- Relax `07_status_guard.sql` for admins: rejected because a reopen can put a booking back on a date that was cancelled, resold, or already passed.
- Keep `Final — locked`: rejected as an unexplained label that duplicates the Status column.

Consequences:
- A mis-click on Cancelled is recoverable only by a deliberate database edit, not from the UI.
- The bookings table explains closed rows without a second query (`booking_status_history` is not read).
- `updated_at` is the last change to the row, not strictly the cancellation timestamp. Any later edit to `admin_notes` moves the displayed date.

Revisit if: admins report mistaken cancellations, or refund/credit rules need a booking to return to an active state. A reopen feature must then settle:
1. Which states reopen (`cancelled`/`rejected` yes; `completed` never — it is an accounting fact).
2. Availability re-checked at reopen time, so a freed slot is not double-booked.
3. `event_date` still in the future.
4. Admin-only, reason required, written to `booking_status_history`, exposed as an explicit confirmed action — never a dropdown option beside Completed.
