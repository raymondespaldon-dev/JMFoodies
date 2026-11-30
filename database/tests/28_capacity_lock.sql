-- 28: OD-5A — advisory xact lock serializes capacity checks; settings-driven cap enforced.
do $$
declare
  v_uid uuid := 'a0000000-0000-4000-8000-000000000028';
  v_pkg uuid := 'b0000000-0000-4000-8000-000000000028';
  v_cat uuid := 'c0000000-0000-4000-8000-000000000028';
  v_food uuid := 'd0000000-0000-4000-8000-000000000028';
  v_result jsonb;
begin
  insert into auth.users (id, email) values (v_uid, 'slice3-test-28@example.com') on conflict (id) do nothing;
  insert into public.profiles (id, full_name) values (v_uid, 'Slice 3 Test Customer') on conflict (id) do nothing;
  insert into public.food_categories (id, name) values (v_cat, 'Slice3 Test Category 28') on conflict (id) do nothing;
  insert into public.food_items (id, category_id, name, extra_price, is_available)
    values (v_food, v_cat, 'Slice3 Test Dish 28', 0, true) on conflict (id) do nothing;
  insert into public.packages (id, name, price_per_person, minimum_guests, is_active)
    values (v_pkg, 'Slice3 Test Package 28', 350, 40, true) on conflict (id) do nothing;
  insert into public.package_categories (package_id, category_id, selection_limit, is_required)
    values (v_pkg, v_cat, 1, true) on conflict (package_id, category_id) do nothing;

  insert into public.business_settings (key, value)
    values ('app_settings', '{"max_bookings_per_day":1}'::jsonb)
    on conflict (key) do update set value = excluded.value;

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);

  -- first booking fills the day
  v_result := public.create_booking(jsonb_build_object(
    'package_id', v_pkg,
    'full_name', 'T28 First',
    'email', 't28a@example.com',
    'phone', '+63 917 000 0003',
    'event_name', 'T28 First Event',
    'event_type', 'Birthday',
    'event_date', date '2099-07-15',
    'event_time', '10:00',
    'venue', 'Venue A',
    'guest_count', 40,
    'menu_mode', 'custom',
    'selected_food_item_ids', jsonb_build_array(v_food::text)
  ));
  if (v_result->>'status') <> 'pending' then
    raise exception 'ASSERTION_FAILED: first booking should succeed';
  end if;

  -- second booking on the same date must be rejected for capacity
  begin
    perform public.create_booking(jsonb_build_object(
      'package_id', v_pkg,
      'full_name', 'T28 Second',
      'email', 't28b@example.com',
      'phone', '+63 917 000 0004',
      'event_name', 'T28 Second Event',
      'event_type', 'Birthday',
      'event_date', date '2099-07-15',
      'event_time', '11:00',
      'venue', 'Venue B',
      'guest_count', 40,
      'menu_mode', 'custom',
      'selected_food_item_ids', jsonb_build_array(v_food::text)
    ));
    raise exception 'ASSERTION_FAILED: second booking should have been rejected by capacity';
  exception when others then
    if sqlerrm like 'ASSERTION_FAILED:%' then raise; end if;
    if sqlstate <> 'P0006' then
      raise exception 'ASSERTION_FAILED: expected P0006, got % (%)', sqlstate, sqlerrm;
    end if;
    if sqlerrm not like 'CAPACITY_REACHED:%' then
      raise exception 'ASSERTION_FAILED: expected CAPACITY_REACHED, got %', sqlerrm;
    end if;
  end;

  -- the constraint trigger also refuses a direct insert past the enforced cap
  begin
    insert into public.bookings (
      customer_id, booking_reference, package_id, full_name, email, phone,
      event_name, event_type, event_date, event_time, venue, guest_count,
      base_price_per_person, extra_price_per_person, final_price_per_person,
      estimated_total, status
    ) values (
      v_uid, 'T28-DIRECT', v_pkg, 'T28', 't28@example.com', '+63 917 000 0005',
      'T28 Direct', 'Birthday', date '2099-07-15', '12:00', 'Venue C',
      40, 350, 0, 350, 14000, 'pending'
    );
    raise exception 'ASSERTION_FAILED: constraint trigger allowed a booking past capacity';
  exception when others then
    if sqlerrm like 'ASSERTION_FAILED:%' then raise; end if;
    if sqlstate <> 'P0006' then
      raise exception 'ASSERTION_FAILED: expected P0006 from constraint trigger, got % (%)', sqlstate, sqlerrm;
    end if;
    if sqlerrm not like 'CAPACITY_REACHED:%' then
      raise exception 'ASSERTION_FAILED: expected CAPACITY_REACHED from trigger, got %', sqlerrm;
    end if;
  end;
end $$;
