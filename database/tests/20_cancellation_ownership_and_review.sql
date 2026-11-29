-- 20: cancellation request ownership and admin review.
do $$
declare
  v_a uuid := 'a0000000-0000-4000-8000-000000000020';
  v_b uuid := 'a0000000-0000-4000-8000-000000000021';
  v_admin uuid := 'a0000000-0000-4000-8000-000000000099';
  v_pkg uuid := 'b0000000-0000-4000-8000-000000000020';
  v_cat uuid := 'c0000000-0000-4000-8000-000000000020';
  v_food uuid := 'd0000000-0000-4000-8000-000000000020';
  v_booking uuid;
  v_req uuid;
begin
  -- seed as postgres
  insert into auth.users (id, email) values (v_a, 't20-a@test') on conflict (id) do nothing;
  insert into public.profiles (id, full_name, role) values (v_a, 'T20 A', 'customer') on conflict (id) do nothing;
  insert into auth.users (id, email) values (v_b, 't20-b@test') on conflict (id) do nothing;
  insert into public.profiles (id, full_name, role) values (v_b, 'T20 B', 'customer') on conflict (id) do nothing;
  insert into auth.users (id, email) values (v_admin, 't20-admin@test') on conflict (id) do nothing;
  delete from public.profiles where id = v_admin;
  insert into public.profiles (id, full_name, role) values (v_admin, 'T20 Admin', 'admin');

  insert into public.food_categories (id, name) values (v_cat, 'T20 Cat') on conflict (id) do nothing;
  insert into public.food_items (id, category_id, name, extra_price, is_available) values (v_food, v_cat, 'T20 Dish', 0, true) on conflict (id) do nothing;
  insert into public.packages (id, name, price_per_person, minimum_guests, is_active) values (v_pkg, 'T20 Pkg', 100, 1, true) on conflict (id) do nothing;
  insert into public.package_categories (package_id, category_id, selection_limit, is_required) values (v_pkg, v_cat, 1, true) on conflict (package_id, category_id) do nothing;

  -- as customer B: create booking
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_b, 'role', 'authenticated')::text, true);

  select (public.create_booking(jsonb_build_object(
    'package_id', v_pkg,
    'full_name', 'T20 B', 'email', 'b@b.com', 'phone', '1234567',
    'event_name', 'ev', 'event_type', 'Birthday', 'event_date', '2099-01-01',
    'event_time', '12:00', 'venue', 'v', 'guest_count', 5,
    'selected_food_item_ids', jsonb_build_array(v_food)
  ))->>'booking_id')::uuid into v_booking;

  -- as customer A: try to create cancellation request for B's booking -> 42501
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_a, 'role', 'authenticated')::text, true);

  begin
    insert into public.booking_cancellation_requests (booking_id, customer_id, reason) values (v_booking, v_a, 'r');
    raise exception 'ASSERTION_FAILED: customer A created cancellation for B booking';
  exception when others then
    if sqlerrm like 'ASSERTION_FAILED:%' then raise; end if;
    if sqlstate <> '42501' then
      raise exception 'ASSERTION_FAILED: expected 42501, got % (%)', sqlstate, sqlerrm;
    end if;
  end;

  -- as customer B: create cancellation request for own booking -> success
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_b, 'role', 'authenticated')::text, true);

  insert into public.booking_cancellation_requests (booking_id, customer_id, reason, status)
  values (v_booking, v_b, 'r', 'pending') returning id into v_req;

  -- as admin: review it
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_admin, 'role', 'authenticated')::text, true);

  perform public.review_booking_cancellation_request(v_req, 'approved', 'ok');

  if not exists (select 1 from public.booking_cancellation_requests where id = v_req and status = 'approved' and reviewed_at is not null) then
    raise exception 'ASSERTION_FAILED: review did not update request';
  end if;
  if not exists (select 1 from public.bookings where id = v_booking and status = 'cancelled') then
    raise exception 'ASSERTION_FAILED: booking not cancelled';
  end if;

  execute 'reset role';
end $$;
