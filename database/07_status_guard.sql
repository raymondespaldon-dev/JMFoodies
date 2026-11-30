-- 07 — Server-side booking status guard (OD-1A + OD-2B, ADR 0003).
--
-- Enforced at the table, independent of UI and RPC, so a direct PostgREST
-- UPDATE cannot skip the rules the way the price bypass could:
--
--   * A booking in a terminal state (rejected, cancelled, completed) can never
--     move to another status: no un-cancel, no completed -> confirmed.
--   * A transition into cancelled or rejected must carry a reason in
--     bookings.admin_notes. Every other transition needs none, so ordinary
--     approvals keep working without a note.
--   * Every refusal raises SQLSTATE P0031 and writes nothing. This is a BEFORE
--     trigger, so the AFTER trigger that appends booking_status_history never
--     sees the refused row: a rejected transition leaves no history entry.
--
-- Documented transition matrix (OD-1A; this trigger locks terminal states and
-- requires reasons — it does not police the rest of the graph):
--   pending      -> under_review | approved | confirmed | rejected | cancelled
--   under_review -> approved | confirmed | rejected | cancelled
--   approved     -> confirmed | rejected | cancelled
--   confirmed    -> completed | cancelled
--   rejected | cancelled | completed -> terminal
--
-- The status/admin_notes UPDATE grant is defined in 06_price_guard.sql and is
-- deliberately not touched here.

create or replace function public.guard_booking_status_transition()
returns trigger language plpgsql as $$
begin
  -- A status-unchanged UPDATE is not a transition; let other columns through.
  if new.status is not distinct from old.status then
    return new;
  end if;

  if old.status in ('rejected', 'cancelled', 'completed') then
    raise exception 'Booking is in terminal status "%"; no further status change is allowed', old.status
      using errcode = 'P0031';
  end if;

  if new.status in ('cancelled', 'rejected')
     and coalesce(btrim(new.admin_notes), '') = '' then
    raise exception 'A reason is required to move a booking to "%"', new.status
      using errcode = 'P0031';
  end if;

  return new;
end; $$;

drop trigger if exists booking_status_guard on public.bookings;

create trigger booking_status_guard
  before update of status on public.bookings
  for each row execute function public.guard_booking_status_transition();
