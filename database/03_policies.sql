-- Enable RLS on all application tables.
alter table public.profiles enable row level security;
alter table public.packages enable row level security;
alter table public.food_categories enable row level security;
alter table public.food_items enable row level security;
alter table public.package_categories enable row level security;
alter table public.package_food_items enable row level security;
alter table public.food_alternatives enable row level security;
alter table public.additional_services enable row level security;
alter table public.package_images enable row level security;
alter table public.food_item_images enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_food_items enable row level security;
alter table public.booking_services enable row level security;
alter table public.booking_status_history enable row level security;
alter table public.availability enable row level security;
alter table public.business_settings enable row level security;

-- P1-12 policy scope: package_categories, package_food_items, food_alternatives
-- and availability used to be readable with `using(true)`, exposing inactive
-- packages, inactive categories, unavailable dishes and the venue's blocked
-- dates to every client. Each of those four policies now narrows to active /
-- available rows and keeps an is_admin() bypass, so every change tightens and
-- no `using(true)` remains. public.create_booking and public.update_booking are
-- SECURITY DEFINER (table owner), so they bypass RLS and are unaffected.
create policy "profiles read self or admin" on public.profiles for select using(id=auth.uid() or public.is_admin());
create policy "profiles update self or admin" on public.profiles for update using(id=auth.uid() or public.is_admin()) with check(id=auth.uid() or public.is_admin());
create policy "public read active packages" on public.packages for select using(is_active or public.is_admin());
create policy "admin manage packages" on public.packages for all using(public.is_admin()) with check(public.is_admin());
create policy "public read active categories" on public.food_categories for select using(is_active or public.is_admin());
create policy "admin manage categories" on public.food_categories for all using(public.is_admin()) with check(public.is_admin());
create policy "public read available food" on public.food_items for select using(is_available or public.is_admin());
create policy "admin manage food" on public.food_items for all using(public.is_admin()) with check(public.is_admin());
create policy "public read package categories" on public.package_categories for select using(public.is_admin() or exists(select 1 from public.packages p join public.food_categories c on c.id=package_categories.category_id where p.id=package_categories.package_id and p.is_active and c.is_active));
create policy "admin manage package categories" on public.package_categories for all using(public.is_admin()) with check(public.is_admin());
create policy "public read package foods" on public.package_food_items for select using(public.is_admin() or exists(select 1 from public.packages p join public.food_items f on f.id=package_food_items.food_item_id where p.id=package_food_items.package_id and p.is_active and f.is_available));
create policy "admin manage package foods" on public.package_food_items for all using(public.is_admin()) with check(public.is_admin());
create policy "public read alternatives" on public.food_alternatives for select using(public.is_admin() or exists(select 1 from public.food_items f join public.food_items a on a.id=food_alternatives.alternative_food_item_id where f.id=food_alternatives.food_item_id and f.is_available and a.is_available));
create policy "admin manage alternatives" on public.food_alternatives for all using(public.is_admin()) with check(public.is_admin());
create policy "public read active services" on public.additional_services for select using(is_active or public.is_admin());
create policy "admin manage services" on public.additional_services for all using(public.is_admin()) with check(public.is_admin());
create policy "customer read own bookings" on public.bookings for select using(customer_id=auth.uid() or public.is_admin());
-- B1: no customer direct insert. Booking creation happens only inside the
-- SECURITY DEFINER create_booking RPC (server-side price recompute + atomic
-- booking + booking_food_items in one transaction). The former
-- "customer create own booking" insert policy is removed; see revoke below.
create policy "admin update bookings" on public.bookings for update using(public.is_admin()) with check(public.is_admin());
create policy "customer update own pending booking" on public.bookings for update using(customer_id=auth.uid() and status in ('pending','under_review')) with check(customer_id=auth.uid() and status in ('pending','under_review'));
create policy "customer read own booking food" on public.booking_food_items for select using(exists(select 1 from public.bookings b where b.id=booking_id and (b.customer_id=auth.uid() or public.is_admin())));
-- B1: no direct insert of booking menu snapshots; only the SECURITY DEFINER
-- create_booking/update_booking RPCs write booking_food_items atomically.
-- The former "customer add own booking food" insert policy is removed; the
-- "admin manage booking food" UPDATE/DELETE rights are unaffected, but INSERT
-- is revoked from authenticated (see revoke below) so admins cannot bypass
-- server-side price snapshots either.
create policy "admin manage booking food" on public.booking_food_items for all using(public.is_admin()) with check(public.is_admin());
create policy "customer read own booking services" on public.booking_services for select using(exists(select 1 from public.bookings b where b.id=booking_id and (b.customer_id=auth.uid() or public.is_admin())));
-- B1: no direct insert of booking services; former "customer add own booking
-- services" insert policy removed; INSERT revoked from authenticated below.
create policy "admin manage booking services" on public.booking_services for all using(public.is_admin()) with check(public.is_admin());
create policy "customer read own status history" on public.booking_status_history for select using(exists(select 1 from public.bookings b where b.id=booking_id and (b.customer_id=auth.uid() or public.is_admin())));
create policy "admin read availability" on public.availability for select using(public.is_admin());
create policy "admin manage availability" on public.availability for all using(public.is_admin()) with check(public.is_admin());
create policy "public read public settings" on public.business_settings for select using(key in ('business_profile','public_contact','booking_rules'));
create policy "public read package images" on public.package_images for select using(public.is_admin() or exists(select 1 from public.packages p where p.id=package_images.package_id and p.is_active));
create policy "admin manage package images" on public.package_images for all using(public.is_admin()) with check(public.is_admin());

create policy "public read food item images" on public.food_item_images for select using(public.is_admin() or exists(select 1 from public.food_items f where f.id=food_item_images.food_item_id and f.is_available));
create policy "admin manage food item images" on public.food_item_images for all using(public.is_admin()) with check(public.is_admin());

alter table public.notifications enable row level security;
alter table public.booking_cancellation_requests enable row level security;

create policy "customer read own notifications" on public.notifications for select using(user_id = auth.uid() or public.is_admin());
create policy "customer update own notifications" on public.notifications for update using(user_id = auth.uid() or public.is_admin()) with check(user_id = auth.uid() or public.is_admin());
create policy "admin manage notifications" on public.notifications for all using(public.is_admin()) with check(public.is_admin());

create policy "customer read own cancellation requests" on public.booking_cancellation_requests for select using(customer_id = auth.uid() or public.is_admin());
create policy "Customers request cancellation" on public.booking_cancellation_requests for insert with check(customer_id = auth.uid() and status = 'pending' and admin_note is null and reviewed_at is null and exists (select 1 from public.bookings b where b.id = booking_cancellation_requests.booking_id and b.customer_id = auth.uid() and b.status in ('pending','under_review','approved','confirmed')));
create policy "admin manage cancellation requests" on public.booking_cancellation_requests for all using(public.is_admin()) with check(public.is_admin());

-- B1 (security blocker, Slice 3 hardening): no customer direct insert.
-- Booking + menu snapshots are written ONLY inside the SECURITY DEFINER
-- public.create_booking / public.update_booking RPCs (fixed search_path,
-- caller-bound customer_id, server-recomputed price from the catalog
-- (packages.price_per_person + sum(food_items.extra_price); package_categories
-- gates selection; package_food_items carries curated defaults, not price
-- authority per SLICE_3_SPEC §2.3/§4a), one atomic transaction).
-- RLS stays enabled on every table and no `using(true)` is added.
-- 1) drop the customer insert policies (kept idempotent for re-runs / upgrades).
drop policy if exists "customer create own booking" on public.bookings;
drop policy if exists "customer add own booking food" on public.booking_food_items;
drop policy if exists "customer add own booking services" on public.booking_services;
-- 2) revoke table-level INSERT from anon + authenticated. The table owner keeps
--    INSERT (and the SECURITY DEFINER RPCs run as owner), so create_booking /
--    update_booking remain the only writers. Select/update rights are untouched.
revoke insert on public.bookings from anon, authenticated;
revoke insert on public.booking_food_items from anon, authenticated;
revoke insert on public.booking_services from anon, authenticated;
