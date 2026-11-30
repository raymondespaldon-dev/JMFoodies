-- Closing the direct-UPDATE price bypass on public.bookings.
-- Clients keep their existing UPDATE rights on every other column (admin status
-- edits still work); only the SECURITY DEFINER booking RPCs, which run as the
-- table owner, can write the four price columns.
revoke update on public.bookings from anon, authenticated;

grant update (
  id, customer_id, booking_reference, package_id,
  full_name, email, phone, event_name, event_type, event_date, event_time, venue,
  guest_count, special_requests, special_food_request, menu_mode, status,
  admin_notes, created_at, updated_at
) on public.bookings to authenticated;
