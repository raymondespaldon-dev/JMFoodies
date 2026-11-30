-- 25: booking status guard (OD-1A + OD-2B, ADR 0003).
--     Terminal states are locked; cancelled/rejected need a reason in
--     admin_notes; every refusal is SQLSTATE P0031 and writes no history row.
--
--     The runner applies no migrations, so this test installs 07 inline for the
--     transaction only; it is rolled back with the test data. Keep this copy in
--     sync with database/07_status_guard.sql.
create or replace function public.guard_booking_status_transition()
returns trigger language plpgsql as $$
begin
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

do $$
declare
  v_uid uuid := 'a0000000-0000-4000-8000-000000000025';
  v_admin uuid := 'a0000000-0000-4000-8000-000000000096';
  v_pkg uuid := 'b0000000-0000-4000-8000-000000000025';
  v_cat uuid := 'c0000000-0000-4000-8000-000000000025';
  v_food uuid := 'd0000000-0000-4000-8000-000000000025';
  v_term uuid;
  v_booking uuid;
  v_n integer;
  v_n2 integer;
  v_status public.booking_status;
  v_note text;
begin
  -- seed as postgres
  insert into auth.users (id, email) values (v_uid, 't25-cust@test') on conflict (id) do nothing;
  insert into public.profiles (id, full_name, role) values (v_uid, 'T25 Cust', 'customer') on conflict (id) do nothing;
  insert into auth.users (id, email) values (v_admin, 't25-admin@test') on conflict (id) do nothing;
  delete from public.profiles where id = v_admin;
  insert into public.profiles (id, full_name, role) values (v_admin, 'T25 Admin', 'admin');

  insert into public.food_categories (id, name) values (v_cat, 'T25 Cat') on conflict (id) do nothing;
  insert into public.food_items (id, category_id, name, extra_price, is_available)
    values (v_food, v_cat, 'T25 Dish', 0, true) on conflict (id) do nothing;
  insert into public.packages (id, name, price_per_person, minimum_guests, is_active)
    values (v_pkg, 'T25 Pkg', 100, 1, true) on conflict (id) do nothing;
  insert into public.package_categories (package_id, category_id, selection_limit, is_required)
    values (v_pkg, v_cat, 1, true) on conflict (package_id, category_id) do nothing;

  -- This test seeds many bookings on one date; raise the OD-5A cap inside the
  -- rolled-back transaction so capacity enforcement does not mask status rules.
  insert into public.business_settings (key, value)
  values ('app_settings', jsonb_build_object('max_bookings_per_day', 99))
  on conflict (key) do update set value = excluded.value;

  -- one booking per case; distinct times so the collision check stays quiet
  insert into public.bookings (
    customer_id, booking_reference, package_id, full_name, email, phone,
    event_name, event_type, event_date, event_time, venue, guest_count,
    base_price_per_person, extra_price_per_person, final_price_per_person,
    estimated_total, status
  ) values
    (v_uid, 'T25-TERM-REJECTED',  v_pkg, 'T25', 't25@test', '1', 'ev', 'Birthday', date '2099-05-01', '08:00', 'v', 5, 100, 0, 100, 500, 'rejected'),
    (v_uid, 'T25-TERM-CANCELLED', v_pkg, 'T25', 't25@test', '1', 'ev', 'Birthday', date '2099-05-01', '09:00', 'v', 5, 100, 0, 100, 500, 'cancelled'),
    (v_uid, 'T25-TERM-COMPLETED', v_pkg, 'T25', 't25@test', '1', 'ev', 'Birthday', date '2099-05-01', '10:00', 'v', 5, 100, 0, 100, 500, 'completed'),
    (v_uid, 'T25-PEND-NOREASON',  v_pkg, 'T25', 't25@test', '1', 'ev', 'Birthday', date '2099-05-01', '11:00', 'v', 5, 100, 0, 100, 500, 'pending'),
    (v_uid, 'T25-PEND-BLANK',     v_pkg, 'T25', 't25@test', '1', 'ev', 'Birthday', date '2099-05-01', '12:00', 'v', 5, 100, 0, 100, 500, 'pending'),
    (v_uid, 'T25-PEND-OK',        v_pkg, 'T25', 't25@test', '1', 'ev', 'Birthday', date '2099-05-01', '13:00', 'v', 5, 100, 0, 100, 500, 'pending'),
    (v_uid, 'T25-UNDER-REJ',      v_pkg, 'T25', 't25@test', '1', 'ev', 'Birthday', date '2099-05-01', '14:00', 'v', 5, 100, 0, 100, 500, 'under_review'),
    (v_uid, 'T25-UNDER-APPR',     v_pkg, 'T25', 't25@test', '1', 'ev', 'Birthday', date '2099-05-01', '15:00', 'v', 5, 100, 0, 100, 500, 'under_review'),
    (v_uid, 'T25-CONF-DONE',      v_pkg, 'T25', 't25@test', '1', 'ev', 'Birthday', date '2099-05-01', '16:00', 'v', 5, 100, 0, 100, 500, 'confirmed');

  -- act as an administrator, i.e. the real path a status edit takes
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);

  ---------------------------------------------------------------------------
  -- 1. Terminal states are locked and leave no history row behind.
  ---------------------------------------------------------------------------
  for v_term in
    select id from public.bookings
     where booking_reference in ('T25-TERM-REJECTED', 'T25-TERM-CANCELLED', 'T25-TERM-COMPLETED')
     order by booking_reference
  loop
    select count(*) into v_n from public.booking_status_history where booking_id = v_term;
    begin
      update public.bookings set status = 'confirmed' where id = v_term;
      raise exception 'ASSERTION_FAILED: a terminal status was overwritten';
    exception when others then
      if sqlerrm like 'ASSERTION_FAILED:%' then raise; end if;
      if sqlstate <> 'P0031' then
        raise exception 'ASSERTION_FAILED: expected P0031, got % (%)', sqlstate, sqlerrm;
      end if;
    end;
    select count(*) into v_n2 from public.booking_status_history where booking_id = v_term;
    if v_n2 <> v_n then
      raise exception 'ASSERTION_FAILED: refused terminal transition wrote history (% -> %)', v_n, v_n2;
    end if;
  end loop;

  ---------------------------------------------------------------------------
  -- 2. cancelled / rejected require a reason; a refusal writes no history row.
  ---------------------------------------------------------------------------
  select id into v_booking from public.bookings where booking_reference = 'T25-PEND-NOREASON';
  select count(*) into v_n from public.booking_status_history where booking_id = v_booking;
  begin
    update public.bookings set status = 'cancelled', admin_notes = null where id = v_booking;
    raise exception 'ASSERTION_FAILED: cancelled without a reason was allowed';
  exception when others then
    if sqlerrm like 'ASSERTION_FAILED:%' then raise; end if;
    if sqlstate <> 'P0031' then
      raise exception 'ASSERTION_FAILED: expected P0031, got % (%)', sqlstate, sqlerrm;
    end if;
  end;
  select count(*) into v_n2 from public.booking_status_history where booking_id = v_booking;
  if v_n2 <> v_n then
    raise exception 'ASSERTION_FAILED: refused cancellation wrote history';
  end if;
  select status into v_status from public.bookings where id = v_booking;
  if v_status <> 'pending' then
    raise exception 'ASSERTION_FAILED: refused cancellation changed status to %', v_status;
  end if;

  -- whitespace is not a reason
  select id into v_booking from public.bookings where booking_reference = 'T25-PEND-BLANK';
  begin
    update public.bookings set status = 'cancelled', admin_notes = '   ' where id = v_booking;
    raise exception 'ASSERTION_FAILED: blank reason was accepted as a reason';
  exception when others then
    if sqlerrm like 'ASSERTION_FAILED:%' then raise; end if;
    if sqlstate <> 'P0031' then
      raise exception 'ASSERTION_FAILED: expected P0031, got % (%)', sqlstate, sqlerrm;
    end if;
  end;

  -- a rejection without a reason is refused the same way
  select id into v_booking from public.bookings where booking_reference = 'T25-UNDER-REJ';
  begin
    update public.bookings set status = 'rejected' where id = v_booking;
    raise exception 'ASSERTION_FAILED: rejected without a reason was allowed';
  exception when others then
    if sqlerrm like 'ASSERTION_FAILED:%' then raise; end if;
    if sqlstate <> 'P0031' then
      raise exception 'ASSERTION_FAILED: expected P0031, got % (%)', sqlstate, sqlerrm;
    end if;
  end;

  ---------------------------------------------------------------------------
  -- 3. With a reason, cancelled and rejected go through and are logged.
  ---------------------------------------------------------------------------
  select id into v_booking from public.bookings where booking_reference = 'T25-PEND-OK';
  update public.bookings
     set status = 'cancelled', admin_notes = 'Customer moved venue'
   where id = v_booking;
  select status into v_status from public.bookings where id = v_booking;
  if v_status <> 'cancelled' then
    raise exception 'ASSERTION_FAILED: reasoned cancellation did not apply, got %', v_status;
  end if;
  select note into v_note
    from public.booking_status_history
   where booking_id = v_booking and new_status = 'cancelled'
   order by created_at desc limit 1;
  if v_note is distinct from 'Customer moved venue' then
    raise exception 'ASSERTION_FAILED: history note not recorded, got %', coalesce(v_note, '<null>');
  end if;

  select id into v_booking from public.bookings where booking_reference = 'T25-UNDER-REJ';
  update public.bookings
     set status = 'rejected', admin_notes = 'Date already fully booked'
   where id = v_booking;
  select status into v_status from public.bookings where id = v_booking;
  if v_status <> 'rejected' then
    raise exception 'ASSERTION_FAILED: reasoned rejection did not apply, got %', v_status;
  end if;

  ---------------------------------------------------------------------------
  -- 4. Ordinary transitions need no reason and still succeed.
  ---------------------------------------------------------------------------
  select id into v_booking from public.bookings where booking_reference = 'T25-UNDER-APPR';
  update public.bookings set status = 'approved' where id = v_booking;
  select status into v_status from public.bookings where id = v_booking;
  if v_status <> 'approved' then
    raise exception 'ASSERTION_FAILED: approval required a reason, status is %', v_status;
  end if;

  select id into v_booking from public.bookings where booking_reference = 'T25-CONF-DONE';
  select count(*) into v_n from public.booking_status_history where booking_id = v_booking;
  update public.bookings set status = 'completed' where id = v_booking;
  select status into v_status from public.bookings where id = v_booking;
  if v_status <> 'completed' then
    raise exception 'ASSERTION_FAILED: completion required a reason, status is %', v_status;
  end if;
  select count(*) into v_n2 from public.booking_status_history where booking_id = v_booking;
  if v_n2 <> v_n + 1 then
    raise exception 'ASSERTION_FAILED: completion not logged (% -> %)', v_n, v_n2;
  end if;

  execute 'reset role';
end $$;
