-- JMFoodies financial management tables
-- Run once in Supabase SQL Editor AFTER the existing schema and policies.

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  payment_date date not null default current_date,
  payment_method text not null check (payment_method in ('Cash','GCash','Maya','Bank transfer','Other')),
  reference_number text,
  notes text,
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists payments_booking_idx on public.payments(booking_id);
create index if not exists payments_date_idx on public.payments(payment_date);
alter table public.payments enable row level security;
drop policy if exists "admin manage payments" on public.payments;
create policy "admin manage payments" on public.payments
  for all using (public.is_admin()) with check (public.is_admin());

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null default current_date,
  category text not null check (category in ('Food and ingredients','Labor and staffing','Transportation and delivery','Equipment','Utilities','Other operations')),
  description text not null,
  amount numeric(12,2) not null check (amount > 0),
  vendor text,
  payment_method text check (payment_method is null or payment_method in ('Cash','GCash','Maya','Bank transfer','Other')),
  notes text,
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists expenses_date_idx on public.expenses(expense_date);
create index if not exists expenses_category_idx on public.expenses(category);
alter table public.expenses enable row level security;
drop policy if exists "admin manage expenses" on public.expenses;
create policy "admin manage expenses" on public.expenses
  for all using (public.is_admin()) with check (public.is_admin());

-- No customer-facing policy is created: financial records are admin-only.

-- Guard against recording payments above the booking's estimated amount.
-- Locking the booking row serializes simultaneous payment inserts for one booking.
create or replace function public.guard_booking_payment_amount()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  booking_total numeric(12,2);
  already_paid numeric(12,2);
  booking_state public.booking_status;
begin
  select estimated_total, status into booking_total, booking_state
  from public.bookings where id = new.booking_id for update;
  if not found then
    raise exception 'Booking not found.';
  end if;
  if booking_state in ('cancelled','rejected') then
    raise exception 'Payments cannot be recorded for cancelled or rejected bookings.';
  end if;
  select coalesce(sum(amount),0) into already_paid
  from public.payments where booking_id = new.booking_id;
  if already_paid + new.amount > booking_total then
    raise exception 'Payment exceeds the remaining booking balance.';
  end if;
  return new;
end;
$$;
drop trigger if exists payments_amount_guard on public.payments;
create trigger payments_amount_guard before insert on public.payments
for each row execute function public.guard_booking_payment_amount();
