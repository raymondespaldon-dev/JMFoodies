create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin'); $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
 insert into public.profiles(id,full_name) values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''));
 return new;
end; $$;


-- Prevent users from promoting themselves by editing their own profile row.
create or replace function public.protect_profile_role()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
 if new.role is distinct from old.role and not public.is_admin() then
   raise exception 'Only an administrator can change account roles';
 end if;
 return new;
end; $$;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at=now(); return new; end; $$;

create or replace function public.log_booking_status()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
 if tg_op='INSERT' then
  insert into public.booking_status_history(booking_id,new_status,changed_by) values(new.id,new.status,auth.uid());
 elsif new.status is distinct from old.status then
  insert into public.booking_status_history(booking_id,old_status,new_status,changed_by,note)
  values(new.id,old.status,new.status,auth.uid(),new.admin_notes);
 end if;
 return new;
end; $$;

create or replace function public.check_booking_constraints()
returns trigger language plpgsql security definer set search_path=public
as $$
declare min_guests integer; blocked boolean; v_max_per_day integer; v_count integer;
begin
 select minimum_guests into min_guests from public.packages where id=new.package_id and is_active=true;
 if min_guests is null then raise exception 'Selected package is unavailable'; end if;
 if new.guest_count<min_guests then raise exception 'Package requires at least % guests',min_guests; end if;
 select exists(select 1 from public.availability a where a.event_date=new.event_date and a.is_blocked=true
   and (a.start_time is null or (new.event_time>=a.start_time and (a.end_time is null or new.event_time<a.end_time))))
 into blocked;
 if blocked then raise exception 'The selected event time is unavailable'; end if;
 if exists(select 1 from public.bookings b where b.event_date=new.event_date and b.event_time=new.event_time
   and b.status in ('approved','confirmed') and b.id is distinct from new.id) then
   raise exception 'This event time already has an approved reservation';
 end if;

 -- OD-5A: enforce the settings-driven daily capacity in the constraint trigger too.
 select coalesce((bs.value->>'max_bookings_per_day')::integer, 2)
   into v_max_per_day
   from (select 1) x
   left join public.business_settings bs on bs.key = 'app_settings';
 if v_max_per_day is null then v_max_per_day := 2; end if;
 select count(*) into v_count
   from public.bookings b
   where b.event_date = new.event_date
     and b.status not in ('cancelled', 'rejected')
     and b.id is distinct from new.id;
 if v_count >= v_max_per_day then
   raise exception using errcode = 'P0006',
     message = 'CAPACITY_REACHED: No more bookings can be accepted on this date.';
 end if;
 return new;
end; $$;

create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
create trigger profiles_role_guard before update on public.profiles for each row execute function public.protect_profile_role();
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger packages_updated before update on public.packages for each row execute function public.set_updated_at();
create trigger food_items_updated before update on public.food_items for each row execute function public.set_updated_at();
create trigger bookings_updated before update on public.bookings for each row execute function public.set_updated_at();
create trigger booking_status_log after insert or update of status on public.bookings for each row execute function public.log_booking_status();
create trigger booking_constraints before insert or update on public.bookings for each row execute function public.check_booking_constraints();


-- Cancellation review RPC (synced from staging).
CREATE OR REPLACE FUNCTION public.review_booking_cancellation_request(p_request_id uuid, p_decision text, p_admin_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_request public.booking_cancellation_requests%ROWTYPE;
  v_booking_status text;
  v_booking_reference text;
BEGIN
  -- Verify administrator access
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;

  -- Validate decision
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid cancellation decision';
  END IF;

  -- Lock cancellation request
  SELECT *
  INTO v_request
  FROM public.booking_cancellation_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cancellation request not found';
  END IF;

  IF v_request.status <> 'pending' THEN
    RAISE EXCEPTION 'This request has already been reviewed';
  END IF;

  -- Lock original booking
  SELECT status, booking_reference
  INTO v_booking_status, v_booking_reference
  FROM public.bookings
  WHERE id = v_request.booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Original booking not found';
  END IF;

  IF v_booking_status NOT IN (
    'pending',
    'under_review',
    'approved',
    'confirmed'
  ) THEN
    RAISE EXCEPTION 'This booking is no longer eligible for cancellation';
  END IF;

  -- Cancel booking if approved
  IF p_decision = 'approved' THEN
    UPDATE public.bookings
    SET status = 'cancelled',
        admin_notes = coalesce(nullif(btrim(p_admin_note), ''),
                               'Cancellation approved: ' || v_request.reason)
    WHERE id = v_request.booking_id;
  END IF;

  -- Update cancellation request
  UPDATE public.booking_cancellation_requests
  SET
    status = p_decision,
    admin_note = NULLIF(BTRIM(p_admin_note), ''),
    reviewed_at = now()
  WHERE id = p_request_id;

  -- Create customer notification
  INSERT INTO public.notifications (
    user_id,
    booking_id,
    cancellation_request_id,
    title,
    message,
    type
  )
  VALUES (
    v_request.customer_id,
    v_request.booking_id,
    v_request.id,

    CASE
      WHEN p_decision = 'approved'
        THEN 'Cancellation request approved'
      ELSE 'Cancellation request rejected'
    END,

    CASE
      WHEN p_decision = 'approved'
        THEN 'Your cancellation request for booking '
             || v_booking_reference
             || ' has been approved. Your booking is now cancelled.'
      ELSE
        'Your cancellation request for booking '
        || v_booking_reference
        || ' has been rejected.'
    END,

    CASE
      WHEN p_decision = 'approved'
        THEN 'cancellation_approved'
      ELSE 'cancellation_rejected'
    END
  );

END;
$function$;

revoke all on function public.review_booking_cancellation_request(uuid, text, text) from public, anon;
grant execute on function public.review_booking_cancellation_request(uuid, text, text) to authenticated;
