-- 26: the four tightened SELECT policies actually narrow visibility, and the
--     SECURITY DEFINER booking RPC still works under them (OD-2B / P1-12).
--
--     The runner applies no migrations, so this test installs the tightened
--     policies inline for the transaction only; they roll back with the data.
--     Keep this copy in sync with database/03_policies.sql.
drop policy if exists "public read package categories" on public.package_categories;
create policy "public read package categories" on public.package_categories for select using(public.is_admin() or exists(select 1 from public.packages p join public.food_categories c on c.id=package_categories.category_id where p.id=package_categories.package_id and p.is_active and c.is_active));

drop policy if exists "public read package foods" on public.package_food_items;
create policy "public read package foods" on public.package_food_items for select using(public.is_admin() or exists(select 1 from public.packages p join public.food_items f on f.id=package_food_items.food_item_id where p.id=package_food_items.package_id and p.is_active and f.is_available));

drop policy if exists "public read alternatives" on public.food_alternatives;
create policy "public read alternatives" on public.food_alternatives for select using(public.is_admin() or exists(select 1 from public.food_items f join public.food_items a on a.id=food_alternatives.alternative_food_item_id where f.id=food_alternatives.food_item_id and f.is_available and a.is_available));

drop policy if exists "admin read availability" on public.availability;
create policy "admin read availability" on public.availability for select using(public.is_admin());

do $$
declare
  v_uid uuid := 'a0000000-0000-4000-8000-000000000026';
  v_admin uuid := 'a0000000-0000-4000-8000-000000000097';
  v_pkg_on uuid := 'b0000000-0000-4000-8000-000000000026';
  v_pkg_off uuid := 'b0000000-0000-4000-8000-000000000027';
  v_cat_on uuid := 'c0000000-0000-4000-8000-000000000026';
  v_cat_off uuid := 'c0000000-0000-4000-8000-000000000027';
  v_food_on uuid := 'd0000000-0000-4000-8000-000000000026';
  v_food_off uuid := 'd0000000-0000-4000-8000-000000000027';
  v_food_alt uuid := 'd0000000-0000-4000-8000-000000000028';
  v_n integer;
  v_result jsonb;
begin
  -- seed as postgres
  insert into auth.users (id, email) values (v_uid, 't26-cust@test') on conflict (id) do nothing;
  insert into public.profiles (id, full_name, role) values (v_uid, 'T26 Cust', 'customer') on conflict (id) do nothing;
  insert into auth.users (id, email) values (v_admin, 't26-admin@test') on conflict (id) do nothing;
  delete from public.profiles where id = v_admin;
  insert into public.profiles (id, full_name, role) values (v_admin, 'T26 Admin', 'admin');

  insert into public.packages (id, name, price_per_person, minimum_guests, is_active) values
    (v_pkg_on,  'T26 Pkg Active',   100, 1, true),
    (v_pkg_off, 'T26 Pkg Inactive', 100, 1, false)
    on conflict (id) do nothing;

  insert into public.food_categories (id, name, is_active) values
    (v_cat_on,  'T26 Cat Active',   true),
    (v_cat_off, 'T26 Cat Inactive', false)
    on conflict (id) do nothing;

  insert into public.food_items (id, category_id, name, extra_price, is_available) values
    (v_food_on,  v_cat_on, 'T26 Dish Available',   0, true),
    (v_food_off, v_cat_on, 'T26 Dish Unavailable', 0, false),
    (v_food_alt, v_cat_on, 'T26 Dish Alternative', 0, true)
    on conflict (id) do nothing;

  -- one visible row and three hidden rows per junction
  insert into public.package_categories (package_id, category_id, selection_limit, is_required) values
    (v_pkg_on,  v_cat_on,  1, true),
    (v_pkg_on,  v_cat_off, 1, false),
    (v_pkg_off, v_cat_on,  1, false),
    (v_pkg_off, v_cat_off, 1, false)
    on conflict (package_id, category_id) do nothing;

  insert into public.package_food_items (package_id, food_item_id, is_default) values
    (v_pkg_on,  v_food_on,  true),
    (v_pkg_on,  v_food_off, false),
    (v_pkg_off, v_food_on,  false)
    on conflict (package_id, food_item_id) do nothing;

  insert into public.food_alternatives (food_item_id, alternative_food_item_id) values
    (v_food_on,  v_food_alt),
    (v_food_on,  v_food_off),
    (v_food_off, v_food_on)
    on conflict (food_item_id, alternative_food_item_id) do nothing;

  insert into public.availability (event_date, is_blocked, note)
    values (date '2099-06-01', true, 'T26 blocked');

  ---------------------------------------------------------------------------
  -- customer: inactive / unavailable rows and the availability table disappear
  ---------------------------------------------------------------------------
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);

  select count(*) into v_n from public.package_categories
   where package_id in (v_pkg_on, v_pkg_off) and category_id in (v_cat_on, v_cat_off);
  if v_n <> 1 then
    raise exception 'ASSERTION_FAILED: package_categories visible to customer = %, expected 1', v_n;
  end if;

  select count(*) into v_n from public.package_food_items
   where package_id in (v_pkg_on, v_pkg_off) and food_item_id in (v_food_on, v_food_off);
  if v_n <> 1 then
    raise exception 'ASSERTION_FAILED: package_food_items visible to customer = %, expected 1', v_n;
  end if;

  select count(*) into v_n from public.food_alternatives
   where food_item_id in (v_food_on, v_food_off)
     and alternative_food_item_id in (v_food_on, v_food_off, v_food_alt);
  if v_n <> 1 then
    raise exception 'ASSERTION_FAILED: food_alternatives visible to customer = %, expected 1', v_n;
  end if;

  select count(*) into v_n from public.availability where event_date = date '2099-06-01';
  if v_n <> 0 then
    raise exception 'ASSERTION_FAILED: availability visible to customer = %, expected 0', v_n;
  end if;

  -- the tightened policies must not reach into the definer RPC: booking still works
  v_result := public.create_booking(jsonb_build_object(
    'package_id', v_pkg_on,
    'full_name', 'T26 Cust',
    'email', 't26@example.com',
    'phone', '+63 917 000 0026',
    'event_name', 'T26 Event',
    'event_type', 'Birthday',
    'event_date', date '2099-07-01',
    'event_time', '10:00',
    'venue', 'Venue T26',
    'guest_count', 5,
    'menu_mode', 'custom',
    'selected_food_item_ids', jsonb_build_array(v_food_on::text)
  ));
  if (v_result->>'booking_id') is null then
    raise exception 'ASSERTION_FAILED: create_booking broke under the tightened policies';
  end if;

  ---------------------------------------------------------------------------
  -- admin still sees everything (the policies add a bypass, not a wall)
  ---------------------------------------------------------------------------
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);

  select count(*) into v_n from public.package_categories
   where package_id in (v_pkg_on, v_pkg_off) and category_id in (v_cat_on, v_cat_off);
  if v_n <> 4 then
    raise exception 'ASSERTION_FAILED: package_categories visible to admin = %, expected 4', v_n;
  end if;

  select count(*) into v_n from public.package_food_items
   where package_id in (v_pkg_on, v_pkg_off) and food_item_id in (v_food_on, v_food_off);
  if v_n <> 3 then
    raise exception 'ASSERTION_FAILED: package_food_items visible to admin = %, expected 3', v_n;
  end if;

  select count(*) into v_n from public.food_alternatives
   where food_item_id in (v_food_on, v_food_off)
     and alternative_food_item_id in (v_food_on, v_food_off, v_food_alt);
  if v_n <> 3 then
    raise exception 'ASSERTION_FAILED: food_alternatives visible to admin = %, expected 3', v_n;
  end if;

  select count(*) into v_n from public.availability where event_date = date '2099-06-01';
  if v_n <> 1 then
    raise exception 'ASSERTION_FAILED: availability visible to admin = %, expected 1', v_n;
  end if;

  execute 'reset role';
end $$;
