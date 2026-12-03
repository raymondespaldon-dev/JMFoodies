-- 29 (B1, security blocker): no customer direct insert. Booking creation is
-- reachable only through the SECURITY DEFINER public.create_booking RPC;
-- booking + booking_food_items land atomically server-side with
-- server-recomputed pricing. A raw INSERT by `authenticated` or `anon` —
-- including one with internally-consistent tampered prices — is rejected
-- (SQLSTATE 42501) and persists nothing.
-- No @role directive: seed as the privileged owner, then drop to
-- authenticated / anon; everything rolls back with the transaction.
do $$
declare
  v_uid uuid := 'a0000000-0000-4000-8000-000000000029';
  v_pkg uuid := 'b0000000-0000-4000-8000-000000000029';
  v_cat uuid := 'c0000000-0000-4000-8000-000000000029';
  v_food uuid := 'd0000000-0000-4000-8000-000000000029';
  v_booking_id uuid;
  v_result jsonb;
  v_base numeric(10,2) := 300;
  v_extra numeric(10,2) := 10;
  v_guests integer := 5;
  v_total numeric(12,2);
  v_stored_total numeric(12,2);
  v_state text;
  v_n integer;
begin
  -- seed as privileged owner
  insert into auth.users (id, email) values (v_uid, 't29@test') on conflict (id) do nothing;
  insert into public.profiles (id, full_name, role) values (v_uid, 'T29 Cust', 'customer') on conflict (id) do nothing;
  insert into public.food_categories (id, name) values (v_cat, 'T29 Cat') on conflict (id) do nothing;
  insert into public.food_items (id, category_id, name, extra_price, is_available)
    values (v_food, v_cat, 'T29 Dish', v_extra, true) on conflict (id) do nothing;
  insert into public.packages (id, name, price_per_person, minimum_guests, is_active)
    values (v_pkg, 'T29 Package', v_base, 1, true) on conflict (id) do nothing;
  insert into public.package_categories (package_id, category_id, selection_limit, is_required)
    values (v_pkg, v_cat, 1, true) on conflict (package_id, category_id) do nothing;
  -- headroom so table-constraint triggers can't mask the 42501 we're proving
  insert into public.business_settings (key, value)
  values ('app_settings', jsonb_build_object('max_bookings_per_day', 99))
  on conflict (key) do update set value = jsonb_set(public.business_settings.value, '{max_bookings_per_day}', '99');

  ---------------------------------------------------------------------------
  -- policy + privilege end state
  ---------------------------------------------------------------------------
  if exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and policyname in ('customer create own booking','customer add own booking food','customer add own booking services')
  ) then
    raise exception 'ASSERTION_FAILED: a customer direct-insert policy still exists';
  end if;
  if exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename in ('bookings','booking_food_items','booking_services')
      and cmd = 'INSERT'
  ) then
    raise exception 'ASSERTION_FAILED: an INSERT policy still exists on a booking table';
  end if;
  if exists (
    select 1 from pg_tables
    where schemaname = 'public'
      and tablename in ('bookings','booking_food_items','booking_services')
      and not rowsecurity
  ) then
    raise exception 'ASSERTION_FAILED: RLS disabled on a booking table';
  end if;
  if has_table_privilege('authenticated', 'public.bookings', 'INSERT')
     or has_table_privilege('authenticated', 'public.booking_food_items', 'INSERT')
     or has_table_privilege('authenticated', 'public.booking_services', 'INSERT') then
    raise exception 'ASSERTION_FAILED: authenticated retains table-level INSERT on a booking table';
  end if;
  if has_table_privilege('anon', 'public.bookings', 'INSERT')
     or has_table_privilege('anon', 'public.booking_food_items', 'INSERT')
     or has_table_privilege('anon', 'public.booking_services', 'INSERT') then
    raise exception 'ASSERTION_FAILED: anon retains table-level INSERT on a booking table';
  end if;

  ---------------------------------------------------------------------------
  -- authenticated customer
  ---------------------------------------------------------------------------
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);

  -- the supported path still works and re-prices from the catalog.
  v_total := (v_base + v_extra) * v_guests;  -- (300 + 10) * 5 = 1550
  v_result := public.create_booking(jsonb_build_object(
    'package_id', v_pkg,
    'full_name', 'T29 Cust',
    'email', 't29@example.com',
    'phone', '+63 917 000 0029',
    'event_name', 'T29 Event',
    'event_type', 'Birthday',
    'event_date', date '2099-01-29',
    'event_time', '10:00',
    'venue', 'Venue T29',
    'guest_count', v_guests,
    'menu_mode', 'custom',
    'selected_food_item_ids', jsonb_build_array(v_food::text)
  ));
  v_booking_id := (v_result->>'booking_id')::uuid;
  if v_booking_id is null then
    raise exception 'ASSERTION_FAILED: precondition, create_booking did not return a booking';
  end if;
  select estimated_total into v_stored_total from public.bookings where id = v_booking_id;
  if v_stored_total <> v_total then
    raise exception 'ASSERTION_FAILED: precondition, stored total % != server-computed %', v_stored_total, v_total;
  end if;

  -- 1. raw INSERT into public.bookings with tampered, self-consistent cheap
  --    prices + own customer_id + status 'pending' → 42501, nothing persisted.
  v_state := null;
  begin
    insert into public.bookings (
      customer_id, booking_reference, package_id, full_name, email, phone,
      event_name, event_type, event_date, event_time, venue, guest_count,
      base_price_per_person, extra_price_per_person, final_price_per_person,
      estimated_total, menu_mode, status
    ) values (
      v_uid, 'T29-TAMPER-BOOKING', v_pkg, 'T29', 't29@test', '+63 917 000 0029',
      'Tamper Event', 'Birthday', date '2099-03-01', '12:00', 'Venue T29', v_guests,
      0.01, 0, 0.01, 0.01 * v_guests, 'custom', 'pending'
    );
  exception when others then v_state := sqlstate; end;
  if v_state <> '42501' then
    raise exception 'ASSERTION_FAILED: customer direct INSERT into bookings expected 42501, got % (%)',
      coalesce(v_state, 'success'), coalesce(v_state, '');
  end if;

  -- 2. raw INSERT into public.booking_food_items (tampered snapshot) → 42501.
  v_state := null;
  begin
    insert into public.booking_food_items (
      booking_id, food_item_id, item_name_snapshot, category_name_snapshot, extra_price_snapshot
    ) values (v_booking_id, v_food, 'T29 Dish', 'T29 Cat', 0);
  exception when others then v_state := sqlstate; end;
  if v_state <> '42501' then
    raise exception 'ASSERTION_FAILED: customer direct INSERT into booking_food_items expected 42501, got %',
      coalesce(v_state, 'success');
  end if;

  -- 3. raw INSERT into public.booking_services → 42501.
  v_state := null;
  begin
    insert into public.booking_services (booking_id, service_name_snapshot, price_snapshot, quantity)
    values (v_booking_id, 'Free upgrade', 0, 1);
  exception when others then v_state := sqlstate; end;
  if v_state <> '42501' then
    raise exception 'ASSERTION_FAILED: customer direct INSERT into booking_services expected 42501, got %',
      coalesce(v_state, 'success');
  end if;

  ---------------------------------------------------------------------------
  -- anonymous
  ---------------------------------------------------------------------------
  execute 'reset role';
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '', true);

  v_state := null;
  begin
    insert into public.bookings (
      customer_id, booking_reference, package_id, full_name, email, phone,
      event_name, event_type, event_date, event_time, venue, guest_count,
      base_price_per_person, extra_price_per_person, final_price_per_person,
      estimated_total, menu_mode, status
    ) values (
      v_uid, 'T29-ANON-BOOKING', v_pkg, 'T29', 't29@test', '+63 917 000 0029',
      'Anon Event', 'Birthday', date '2099-03-02', '12:00', 'Venue T29', v_guests,
      0.01, 0, 0.01, 0.01 * v_guests, 'custom', 'pending'
    );
  exception when others then v_state := sqlstate; end;
  if v_state <> '42501' then
    raise exception 'ASSERTION_FAILED: anon direct INSERT into bookings expected 42501, got %',
      coalesce(v_state, 'success');
  end if;

  v_state := null;
  begin
    insert into public.booking_food_items (
      booking_id, food_item_id, item_name_snapshot, category_name_snapshot, extra_price_snapshot
    ) values (v_booking_id, v_food, 'T29 Dish', 'T29 Cat', 0);
  exception when others then v_state := sqlstate; end;
  if v_state <> '42501' then
    raise exception 'ASSERTION_FAILED: anon direct INSERT into booking_food_items expected 42501, got %',
      coalesce(v_state, 'success');
  end if;

  v_state := null;
  begin
    insert into public.booking_services (booking_id, service_name_snapshot, price_snapshot, quantity)
    values (v_booking_id, 'Free upgrade', 0, 1);
  exception when others then v_state := sqlstate; end;
  if v_state <> '42501' then
    raise exception 'ASSERTION_FAILED: anon direct INSERT into booking_services expected 42501, got %',
      coalesce(v_state, 'success');
  end if;

  ---------------------------------------------------------------------------
  -- nothing from the tamper attempts persisted
  ---------------------------------------------------------------------------
  execute 'reset role';

  select count(*) into v_n from public.bookings where customer_id = v_uid;
  if v_n <> 1 then
    raise exception 'ASSERTION_FAILED: % bookings for customer, expected only the 1 RPC-created one', v_n;
  end if;
  select count(*) into v_n from public.bookings where booking_reference in ('T29-TAMPER-BOOKING','T29-ANON-BOOKING');
  if v_n <> 0 then
    raise exception 'ASSERTION_FAILED: a tampered direct-insert booking persisted';
  end if;
  select count(*) into v_n from public.booking_food_items where booking_id = v_booking_id;
  if v_n <> 1 then
    raise exception 'ASSERTION_FAILED: booking_food_items count % for booking, expected 1 (RPC snapshot only)', v_n;
  end if;
  select count(*) into v_n from public.booking_services where booking_id = v_booking_id;
  if v_n <> 0 then
    raise exception 'ASSERTION_FAILED: a direct-insert booking_service persisted';
  end if;

  -- the RPC-created row still carries server-computed pricing.
  select estimated_total into v_stored_total from public.bookings where id = v_booking_id;
  if v_stored_total <> v_total then
    raise exception 'ASSERTION_FAILED: stored total % changed; expected server-computed %', v_stored_total, v_total;
  end if;
end $$;
