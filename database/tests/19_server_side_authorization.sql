-- 19: server-side authorization: customer cannot write packages; admin can.
do $$
declare
  v_cust uuid := 'a0000000-0000-4000-8000-000000000019';
  v_admin uuid := 'a0000000-0000-4000-8000-000000000099';
  v_rows int;
begin
  -- seed as postgres (default role)
  insert into auth.users (id, email) values (v_cust, 't19-cust@test') on conflict (id) do nothing;
  insert into public.profiles (id, full_name, role) values (v_cust, 'T19 Cust', 'customer') on conflict (id) do nothing;
  insert into auth.users (id, email) values (v_admin, 't19-admin@test') on conflict (id) do nothing;
  delete from public.profiles where id = v_admin;
  insert into public.profiles (id, full_name, role) values (v_admin, 'T19 Admin', 'admin');

  -- switch to customer
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_cust, 'role', 'authenticated')::text, true);

  if public.is_admin() then
    raise exception 'ASSERTION_FAILED: customer is_admin() is true';
  end if;

  update public.packages set name = name where true;
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then
    raise exception 'ASSERTION_FAILED: customer updated % package rows', v_rows;
  end if;

  begin
    insert into public.packages (name, price_per_person, minimum_guests) values ('t19-pkg', 10, 1);
    raise exception 'ASSERTION_FAILED: customer inserted a package';
  exception when others then
    if sqlerrm like 'ASSERTION_FAILED:%' then raise; end if;
    if sqlstate <> '42501' then
      raise exception 'ASSERTION_FAILED: expected 42501 on customer insert, got % (%)', sqlstate, sqlerrm;
    end if;
  end;

  -- switch to admin
  execute 'reset role';
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_admin, 'role', 'authenticated')::text, true);

  if not public.is_admin() then
    raise exception 'ASSERTION_FAILED: admin is_admin() is false';
  end if;

  insert into public.packages (name, price_per_person, minimum_guests) values ('t19-admin-pkg', 10, 1);
  execute 'reset role';
end $$;
