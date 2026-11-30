-- 22: customer edits own pending booking; confirmed bookings are not editable.
do $$
declare
  v_uid uuid := 'a0000000-0000-4000-8000-000000000022';
  v_pkg uuid := 'b0000000-0000-4000-8000-000000000022';
  v_cat uuid := 'c0000000-0000-4000-8000-000000000022';
  v_food uuid := 'd0000000-0000-4000-8000-000000000022';
  v_result jsonb;
  v_booking_id uuid;
  v_stored_total numeric(12,2);
  v_guests integer;
begin
  insert into auth.users (id, email) values (v_uid, 't22@test') on conflict (id) do nothing;
  insert into public.profiles (id, full_name) values (v_uid, 'T22 Cust') on conflict (id) do nothing;
  insert into public.food_categories (id, name) values (v_cat, 'T22 Cat') on conflict (id) do nothing;
  insert into public.food_items (id, category_id, name, extra_price, is_available)
    values (v_food, v_cat, 'T22 Dish', 10, true) on conflict (id) do nothing;
  insert into public.packages (id, name, price_per_person, minimum_guests, is_active)
    values (v_pkg, 'T22 Package', 300, 1, true) on conflict (id) do nothing;
  insert into public.package_categories (package_id, category_id, selection_limit, is_required)
    values (v_pkg, v_cat, 1, true) on conflict (package_id, category_id) do nothing;

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);

  v_result := public.create_booking(jsonb_build_object(
    'package_id', v_pkg,
    'full_name', 'T22 Cust',
    'email', 't22@example.com',
    'phone', '+63 917 000 0022',
    'event_name', 'T22 Event',
    'event_type', 'Birthday',
    'event_date', date '2099-08-15',
    'event_time', '10:00',
    'venue', 'Venue T22',
    'guest_count', 10,
    'menu_mode', 'custom',
    'selected_food_item_ids', jsonb_build_array(v_food::text)
  ));
  v_booking_id := (v_result->>'booking_id')::uuid;

  -- edit: change guest count to 20 (menu unchanged)
  v_result := public.update_booking(v_booking_id, jsonb_build_object(
    'guest_count', 20,
    'menu_mode', 'custom',
    'selected_food_item_ids', jsonb_build_array(v_food::text),
    'special_requests', 'Updated request'
  ));
  if v_result->>'status' <> 'pending' then
    raise exception 'ASSERTION_FAILED: edited booking status must be pending, got %', v_result->>'status';
  end if;
  if (v_result->>'guest_count')::int <> 20 then
    raise exception 'ASSERTION_FAILED: guest_count must be 20, got %', v_result->>'guest_count';
  end if;
  if (v_result->>'previous_status') <> 'pending' then
    raise exception 'ASSERTION_FAILED: previous_status must be pending, got %', v_result->>'previous_status';
  end if;
  -- price recomputed: (300 + 10) * 20 = 6200
  select estimated_total, guest_count into v_stored_total, v_guests
    from public.bookings where id = v_booking_id;
  if v_stored_total <> 6200 then
    raise exception 'ASSERTION_FAILED: stored total % != 6200', v_stored_total;
  end if;
  if v_guests <> 20 then
    raise exception 'ASSERTION_FAILED: stored guest_count % != 20', v_guests;
  end if;

  -- a confirmed booking cannot be edited
  -- switch to postgres to flip status, then back to customer
  perform set_config('request.jwt.claims', '', true);
  execute 'reset role';
  update public.bookings set status = 'confirmed' where id = v_booking_id;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);

  begin
    perform public.update_booking(v_booking_id, jsonb_build_object(
      'guest_count', 5,
      'menu_mode', 'custom',
      'selected_food_item_ids', jsonb_build_array(v_food::text)
    ));
    raise exception 'ASSERTION_FAILED: editing a confirmed booking should fail';
  exception when others then
    if sqlerrm not like 'BOOKING_NOT_EDITABLE:%' then
      raise exception 'ASSERTION_FAILED: expected BOOKING_NOT_EDITABLE, got %', sqlerrm;
    end if;
  end;
end $$;
