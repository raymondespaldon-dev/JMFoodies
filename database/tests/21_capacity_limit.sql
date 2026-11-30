-- 21: capacity enforcement: a second booking on a full day is rejected.
do $$
declare
  v_uid uuid := 'a0000000-0000-4000-8000-000000000021';
  v_pkg uuid := 'b0000000-0000-4000-8000-000000000021';
  v_cat uuid := 'c0000000-0000-4000-8000-000000000021';
  v_food uuid := 'd0000000-0000-4000-8000-000000000021';
  v_result jsonb;
begin
  insert into auth.users (id, email) values (v_uid, 't21@test') on conflict (id) do nothing;
  insert into public.profiles (id, full_name) values (v_uid, 'T21 Cust') on conflict (id) do nothing;
  insert into public.food_categories (id, name) values (v_cat, 'T21 Cat') on conflict (id) do nothing;
  insert into public.food_items (id, category_id, name, extra_price, is_available)
    values (v_food, v_cat, 'T21 Dish', 0, true) on conflict (id) do nothing;
  insert into public.packages (id, name, price_per_person, minimum_guests, is_active)
    values (v_pkg, 'T21 Package', 350, 1, true) on conflict (id) do nothing;
  insert into public.package_categories (package_id, category_id, selection_limit, is_required)
    values (v_pkg, v_cat, 1, true) on conflict (package_id, category_id) do nothing;

  -- cap the day at one booking
  insert into public.business_settings (key, value)
    values ('app_settings', '{"max_bookings_per_day":1}'::jsonb)
    on conflict (key) do update set value = excluded.value;

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);

  -- first booking fills the day
  v_result := public.create_booking(jsonb_build_object(
    'package_id', v_pkg,
    'full_name', 'T21 First',
    'email', 't21a@example.com',
    'phone', '+63 917 000 0001',
    'event_name', 'T21 First Event',
    'event_type', 'Birthday',
    'event_date', date '2099-07-15',
    'event_time', '10:00',
    'venue', 'Venue A',
    'guest_count', 10,
    'menu_mode', 'custom',
    'selected_food_item_ids', jsonb_build_array(v_food::text)
  ));
  if v_result->>'status' <> 'pending' then
    raise exception 'ASSERTION_FAILED: first booking should succeed';
  end if;

  -- second booking on the same date must be rejected for capacity
  begin
    perform public.create_booking(jsonb_build_object(
      'package_id', v_pkg,
      'full_name', 'T21 Second',
      'email', 't21b@example.com',
      'phone', '+63 917 000 0002',
      'event_name', 'T21 Second Event',
      'event_type', 'Birthday',
      'event_date', date '2099-07-15',
      'event_time', '11:00',
      'venue', 'Venue B',
      'guest_count', 10,
      'menu_mode', 'custom',
      'selected_food_item_ids', jsonb_build_array(v_food::text)
    ));
    raise exception 'ASSERTION_FAILED: second booking should have been rejected';
  exception when others then
    if sqlerrm not like 'CAPACITY_REACHED:%' then
      raise exception 'ASSERTION_FAILED: expected CAPACITY_REACHED, got %', sqlerrm;
    end if;
  end;
end $$;
