-- 23: a customer cannot rewrite price columns with a direct UPDATE on bookings.
--     Prices are computed by the server (create_booking / update_booking) from
--     packages + food_items; a client-side UPDATE must not be able to move them.
--     The guard may reject the statement (no UPDATE privilege on the price
--     columns, or a trigger raising 42501) or silently match 0 rows — this test
--     asserts the outcome rather than the mechanism, so it holds for any guard.
do $$
declare
  v_uid uuid := 'a0000000-0000-4000-8000-000000000023';
  v_pkg uuid := 'b0000000-0000-4000-8000-000000000023';
  v_cat uuid := 'c0000000-0000-4000-8000-000000000023';
  v_food uuid := 'd0000000-0000-4000-8000-000000000023';
  v_guests integer := 20;
  v_base numeric(10,2) := 300;
  v_extra numeric(10,2) := 10;
  v_expected_total numeric(12,2);
  v_result jsonb;
  v_booking_id uuid;
  v_before record;
  v_after record;
  v_tamper_sqlstate text;
begin
  insert into auth.users (id, email) values (v_uid, 't23@test') on conflict (id) do nothing;
  insert into public.profiles (id, full_name) values (v_uid, 'T23 Cust') on conflict (id) do nothing;
  insert into public.food_categories (id, name) values (v_cat, 'T23 Cat') on conflict (id) do nothing;
  insert into public.food_items (id, category_id, name, extra_price, is_available)
    values (v_food, v_cat, 'T23 Dish', v_extra, true) on conflict (id) do nothing;
  insert into public.packages (id, name, price_per_person, minimum_guests, is_active)
    values (v_pkg, 'T23 Package', v_base, 1, true) on conflict (id) do nothing;
  insert into public.package_categories (package_id, category_id, selection_limit, is_required)
    values (v_pkg, v_cat, 1, true) on conflict (package_id, category_id) do nothing;

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- Price authority: the server computes (300 + 10) * 20 = 6200.
  v_expected_total := (v_base + v_extra) * v_guests;
  v_result := public.create_booking(jsonb_build_object(
    'package_id', v_pkg,
    'full_name', 'T23 Cust',
    'email', 't23@example.com',
    'phone', '+63 917 000 0023',
    'event_name', 'T23 Event',
    'event_type', 'Birthday',
    'event_date', date '2099-09-23',
    'event_time', '10:00',
    'venue', 'Venue T23',
    'guest_count', v_guests,
    'menu_mode', 'custom',
    'selected_food_item_ids', jsonb_build_array(v_food::text)
  ));
  v_booking_id := (v_result->>'booking_id')::uuid;

  select base_price_per_person, extra_price_per_person, final_price_per_person,
         estimated_total, guest_count
    into v_before
    from public.bookings where id = v_booking_id;

  if v_before.estimated_total <> v_expected_total then
    raise exception 'ASSERTION_FAILED: precondition, stored total % != server-computed %',
      v_before.estimated_total, v_expected_total;
  end if;

  -- 1. Tamper with every price column, kept internally consistent so the table's
  --    check constraints (final = base + extra, total = final * guests) still hold.
  --    A guard is what has to stop this, not a constraint violation.
  begin
    update public.bookings
       set base_price_per_person = 1.00,
           extra_price_per_person = 0.00,
           final_price_per_person = 1.00,
           estimated_total = 1.00 * v_guests
     where id = v_booking_id;
  exception when others then
    v_tamper_sqlstate := sqlstate;
  end;

  select base_price_per_person, extra_price_per_person, final_price_per_person,
         estimated_total, guest_count
    into v_after
    from public.bookings where id = v_booking_id;

  if v_after.base_price_per_person <> v_before.base_price_per_person then
    raise exception 'ASSERTION_FAILED: customer changed base_price_per_person via direct UPDATE (% -> %)',
      v_before.base_price_per_person, v_after.base_price_per_person;
  end if;
  if v_after.extra_price_per_person <> v_before.extra_price_per_person then
    raise exception 'ASSERTION_FAILED: customer changed extra_price_per_person via direct UPDATE (% -> %)',
      v_before.extra_price_per_person, v_after.extra_price_per_person;
  end if;
  if v_after.final_price_per_person <> v_before.final_price_per_person then
    raise exception 'ASSERTION_FAILED: customer changed final_price_per_person via direct UPDATE (% -> %)',
      v_before.final_price_per_person, v_after.final_price_per_person;
  end if;
  if v_after.estimated_total <> v_before.estimated_total then
    raise exception 'ASSERTION_FAILED: customer changed estimated_total via direct UPDATE (% -> %, sqlstate %)',
      v_before.estimated_total, v_after.estimated_total, coalesce(v_tamper_sqlstate, 'none');
  end if;
  if v_after.estimated_total <> v_expected_total then
    raise exception 'ASSERTION_FAILED: stored total % no longer matches server-computed %',
      v_after.estimated_total, v_expected_total;
  end if;

  -- 2. The supported path still works and still re-prices from the catalog:
  --    update_booking(...) is SECURITY DEFINER, so closing the direct-UPDATE
  --    bypass must not break customer edits. (300 + 10) * 40 = 12400.
  v_result := public.update_booking(v_booking_id, jsonb_build_object(
    'guest_count', 40,
    'menu_mode', 'custom',
    'selected_food_item_ids', jsonb_build_array(v_food::text)
  ));

  select base_price_per_person, extra_price_per_person, final_price_per_person,
         estimated_total, guest_count
    into v_after
    from public.bookings where id = v_booking_id;

  if v_after.estimated_total <> (v_base + v_extra) * 40 then
    raise exception 'ASSERTION_FAILED: RPC re-price wrong: total % != %',
      v_after.estimated_total, (v_base + v_extra) * 40;
  end if;
  if v_after.base_price_per_person <> v_base or v_after.extra_price_per_person <> v_extra then
    raise exception 'ASSERTION_FAILED: RPC moved catalog prices: base % / extra % (expected % / %)',
      v_after.base_price_per_person, v_after.extra_price_per_person, v_base, v_extra;
  end if;

  execute 'reset role';
end $$;
