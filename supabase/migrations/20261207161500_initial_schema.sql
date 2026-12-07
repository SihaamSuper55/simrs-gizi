-- Prototype only: policies below give every authenticated user full access.
-- Do not put real patient data in this schema without replacing the policies.
begin;

create table if not exists public.app_state (
  id smallint primary key default 1 check (id = 1),
  state jsonb not null default '{}'::jsonb check (jsonb_typeof(state) = 'object'),
  updated_at timestamp without time zone not null default now()
);

create table if not exists public.patients (
  id text primary key,
  record jsonb not null check (jsonb_typeof(record) = 'object'),
  updated_at timestamp without time zone not null default now()
);

create table if not exists public.orders (
  id text primary key,
  patient_id text not null references public.patients(id),
  service_date date not null,
  meal text not null check (meal in ('pagi', 'siang', 'malam')),
  status text not null,
  record jsonb not null check (jsonb_typeof(record) = 'object'),
  updated_at timestamp without time zone not null default now()
);

create table if not exists public.stock_items (
  id text primary key,
  quantity numeric not null default 0 check (quantity >= 0),
  record jsonb not null check (jsonb_typeof(record) = 'object'),
  updated_at timestamp without time zone not null default now()
);

create table if not exists public.stock_logs (
  id text primary key,
  item_id text not null references public.stock_items(id),
  occurred_at timestamp without time zone not null,
  movement_type text not null check (movement_type in ('masuk', 'keluar')),
  quantity numeric not null check (quantity > 0),
  record jsonb not null check (jsonb_typeof(record) = 'object')
);

create table if not exists public.activity (
  id text primary key,
  patient_id text references public.patients(id) on delete set null,
  occurred_at timestamp without time zone not null,
  kind text,
  record jsonb not null check (jsonb_typeof(record) = 'object')
);

create index if not exists orders_patient_date_idx
  on public.orders (patient_id, service_date);
create index if not exists orders_date_meal_idx
  on public.orders (service_date, meal);
create index if not exists stock_logs_item_time_idx
  on public.stock_logs (item_id, occurred_at);
create index if not exists activity_patient_time_idx
  on public.activity (patient_id, occurred_at);

grant usage on schema public to authenticated;
grant select, insert, update, delete
  on public.app_state, public.patients, public.orders, public.stock_items, public.stock_logs, public.activity
  to authenticated;

alter table public.app_state enable row level security;
alter table public.patients enable row level security;
alter table public.orders enable row level security;
alter table public.stock_items enable row level security;
alter table public.stock_logs enable row level security;
alter table public.activity enable row level security;

drop policy if exists "authenticated users can manage app state" on public.app_state;
create policy "authenticated users can manage app state"
  on public.app_state for all to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

drop policy if exists "authenticated users can manage patients" on public.patients;
create policy "authenticated users can manage patients"
  on public.patients for all to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

drop policy if exists "authenticated users can manage orders" on public.orders;
create policy "authenticated users can manage orders"
  on public.orders for all to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

drop policy if exists "authenticated users can manage stock items" on public.stock_items;
create policy "authenticated users can manage stock items"
  on public.stock_items for all to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

drop policy if exists "authenticated users can manage stock logs" on public.stock_logs;
create policy "authenticated users can manage stock logs"
  on public.stock_logs for all to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

drop policy if exists "authenticated users can manage activity" on public.activity;
create policy "authenticated users can manage activity"
  on public.activity for all to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

insert into public.app_state (id, state)
values (1, '{}'::jsonb)
on conflict (id) do nothing;

commit;
