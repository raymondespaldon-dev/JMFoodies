-- Remove bookings created by the Playwright E2E run (e2e/booking.spec.js).
-- Run in the Supabase SQL Editor of the APP project (the one VITE_SUPABASE_URL
-- points at) -- not the staging test database. Child rows (food items, status
-- history, cancellation requests) are removed by ON DELETE CASCADE.
--
-- Preview first:
select id, booking_reference, event_name, event_date, status, created_at
from public.bookings
where event_name = 'E2E Test Event'
order by created_at desc;

-- Then delete (uncomment):
-- delete from public.bookings where event_name = 'E2E Test Event';
