-- CLICK-PATH-006: adminPackages add-package must be one atomic write.
-- PostgREST has no nested inserts (PGRST204), so collapse the two writes
-- (packages + package_categories) into one transaction. SECURITY INVOKER keeps
-- the existing admin-only RLS policies in force; no booking/price/RLS change.
create or replace function public.add_package(
  p_name text,
  p_price_per_person numeric,
  p_minimum_guests integer,
  p_description text default null,
  p_image_url text default null,
  p_is_active boolean default false,
  p_categories jsonb default '[]'::jsonb
) returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  insert into public.packages (name, price_per_person, minimum_guests, description, image_url, is_active)
  values (p_name, p_price_per_person, p_minimum_guests, p_description, nullif(p_image_url, ''), p_is_active)
  returning id into v_id;

  insert into public.package_categories (package_id, category_id, selection_limit, is_required)
  select v_id,
         (e->>'category_id')::uuid,
         (e->>'selection_limit')::integer,
         coalesce((e->>'is_required')::boolean, true)
  from jsonb_array_elements(coalesce(p_categories, '[]'::jsonb)) as e;

  return v_id;
end;
$$;

revoke all on function public.add_package(text, numeric, integer, text, text, boolean, jsonb) from public, anon;
grant execute on function public.add_package(text, numeric, integer, text, text, boolean, jsonb) to authenticated;
