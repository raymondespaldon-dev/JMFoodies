-- 24: a direct PostgREST-style price UPDATE is blocked; the authoritative RPC still re-prices.
-- @role authenticated
-- @sub a0000000-0000-4000-8000-000000000023
do $$
declare
  v_uid uuid := 'a0000000-0000-4000-8000-000000000023';
  v_pkg uuid := 'b0000000-0000-4000-8000-000000000023';
  v_cat uuid := 'c0000000-0000-4000-8000-000000000023';
  v_food uuid := 'd0000000-0000-4000-8000-000000000023';
  v_result jsonb;
  v_booking_id uuid;
  v_base numeric(10,2);
  v_extra numeric(10,2);
  v_final numeric(10,2);
  v_total numeric(12,2);
  v_admin uuid := 'e0000000-0000-4000-8000-000000000023';
  v_status text;
begin
  -- seed as the privileged connection role, then return to the customer identity
  execute 'reset role';
  -- self-contained: the runner applies no migrations, so install the 06 guard
  -- for this transaction only; the runner rolls it back with the test data.
  execute 'revoke update on public.bookings from anon, authenticated';
  execute 'grant update (id, customer_id, booking_reference, package_id, full_name, email, phone, event_name, event_type, event_date, event_time, venue, guest_count, special_requests, special_food_request, menu_mode, status, admin_notes, created_at, updated_at) on public.bookings to authenticated';
  insert into auth.users (id, email) values (v_uid, 't23@test') on conflict (id) do nothing;
  insert into public.profiles (id, full_name, role) values (v_uid, 'T23 Cust', 'customer')
    on conflict (id) do nothing;
  insert into public.food_categories (id, name) values (v_cat, 'T23 Cat') on conflict (id) do nothing;
  insert into public.food_items (id, category_id, name, extra_price, is_available)
    values (v_food, v_cat, 'T23 Dish', 10, true) on conflict (id) do nothing;
  insert into public.packages (id, name, price_per_person, minimum_guests, is_active)
    values (v_pkg, 'T23 Package', 300, 1, true) on conflict (id) do nothing;
  insert into public.package_categories (package_id, category_id, selection_limit, is_required)
    values (v_pkg, v_cat, 1, true) on conflict (package_id, category_id) do nothing;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);

  v_result := public.create_booking(jsonb_build_object(
    'package_id', v_pkg,
    'full_name', 'T23 Cust',
    'email', 't23@example.com',
    'phone', '+63 917 000 0023',
    'event_name', 'T23 Event',
    'event_type', 'Birthday',
    'event_date', date '2099-09-15',
    'event_time', '11:00',
    'venue', 'Venue T23',
    'guest_count', 10,
    'menu_mode', 'custom',
    'selected_food_item_ids', jsonb_build_array(v_food::text)
  ));
  v_booking_id := (v_result->>'booking_id')::uuid;

  -- the bypass attempt: prices satisfy the arithmetic CHECKs but must still be rejected
  begin
    update public.bookings
       set base_price_per_person = 1,
           extra_price_per_person = 0,
           final_price_per_person = 1,
           estimated_total = 10
     where id = v_booking_id;
    raise exception 'ASSERTION_FAILED: direct price UPDATE was allowed';
  exception when others then
    if sqlerrm like 'ASSERTION_FAILED:%' then raise; end if;
  end;

  -- the rejected write left the catalog-derived prices intact: (300 + 10) * 10 = 3100
  select base_price_per_person, extra_price_per_person, final_price_per_person, estimated_total
    into v_base, v_extra, v_final, v_total
    from public.bookings where id = v_booking_id;
  if v_base <> 300 or v_extra <> 10 or v_final <> 310 or v_total <> 3100 then
    raise exception 'ASSERTION_FAILED: prices changed: % % % %', v_base, v_extra, v_final, v_total;
  end if;

  -- the legitimate SECURITY DEFINER path still re-prices: (300 + 10) * 20 = 6200
  v_result := public.update_booking(v_booking_id, jsonb_build_object(
    'guest_count', 20,
    'menu_mode', 'custom',
    'selected_food_item_ids', jsonb_build_array(v_food::text)
  ));
  select base_price_per_person, extra_price_per_person, final_price_per_person, estimated_total
    into v_base, v_extra, v_final, v_total
    from public.bookings where id = v_booking_id;
  if v_base <> 300 or v_extra <> 10 or v_final <> 310 or v_total <> 6200 then
    raise exception 'ASSERTION_FAILED: RPC re-pricing wrong: % % % %', v_base, v_extra, v_final, v_total;
  end if;

  -- the admin's status-only direct UPDATE still succeeds under the column grant
  execute 'reset role';
  insert into auth.users (id, email) values (v_admin, 't23-admin@test') on conflict (id) do nothing;
  delete from public.profiles where id = v_admin;
  insert into public.profiles (id, full_name, role) values (v_admin, 'T23 Admin', 'admin');
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  update public.bookings set status = 'under_review' where id = v_booking_id;
  select status into v_status from public.bookings where id = v_booking_id;
  if v_status <> 'under_review' then
    raise exception 'ASSERTION_FAILED: admin status update failed, got %', v_status;
  end if;
end $$;
