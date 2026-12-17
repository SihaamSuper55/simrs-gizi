begin;

create table if not exists public.stock_batches (
  id text primary key,
  stock_item_id text not null references public.stock_items(id),
  batch_number text not null,
  expires_on date,
  quantity numeric not null default 0 check (quantity >= 0),
  received_at timestamp without time zone,
  record jsonb not null check (jsonb_typeof(record) = 'object'),
  updated_at timestamp with time zone not null default now()
);

create index if not exists stock_batches_item_expiry_idx
  on public.stock_batches (stock_item_id, expires_on);

alter table public.stock_batches enable row level security;
grant select, insert, update, delete on public.stock_batches to authenticated;

drop policy if exists "authenticated users can manage stock batches" on public.stock_batches;
create policy "authenticated users can manage stock batches"
  on public.stock_batches for all to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

with opening_batches as (
  select
    'LOT-OPEN-' || item.id as id,
    item.id as item_id,
    coalesce(nullif(item.record ->> 'batch', ''), 'OPEN-' || item.id) as batch_number,
    case
      when (item.record ->> 'exp') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then (item.record ->> 'exp')::date
      else null
    end as expires_on,
    item.quantity,
    jsonb_build_object(
      'id', 'LOT-OPEN-' || item.id,
      'itemId', item.id,
      'batch', coalesce(nullif(item.record ->> 'batch', ''), 'OPEN-' || item.id),
      'exp', case
        when (item.record ->> 'exp') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then (item.record ->> 'exp')::date
        else null
      end,
      'qty', item.quantity,
      'receivedAt', null
    ) as record
  from public.stock_items as item
)
insert into public.stock_batches (id, stock_item_id, batch_number, expires_on, quantity, record)
select id, item_id, batch_number, expires_on, quantity, record
from opening_batches
on conflict (id) do nothing;

update public.stock_items
set record = record - 'batch' - 'exp'
where record ? 'batch' or record ? 'exp';

alter table public.stock_logs
  add column if not exists batch_id text references public.stock_batches(id) on delete set null;

create index if not exists stock_logs_batch_time_idx
  on public.stock_logs (batch_id, occurred_at);

drop function if exists public.apply_app_data_changes(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb);
drop function if exists public.apply_app_data_changes(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb);

create function public.apply_app_data_changes(
  p_patients jsonb,
  p_stock_items jsonb,
  p_orders jsonb,
  p_stock_logs jsonb,
  p_activity jsonb,
  p_app_state jsonb,
  p_stock_batches jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  insert into public.patients (id, record)
  select r.id, r.record
  from jsonb_to_recordset(coalesce(p_patients, '[]'::jsonb)) as r(id text, record jsonb)
  on conflict (id) do update
    set record = excluded.record, updated_at = now();

  insert into public.stock_items (id, quantity, record)
  select r.id, r.quantity, r.record
  from jsonb_to_recordset(coalesce(p_stock_items, '[]'::jsonb)) as r(id text, quantity numeric, record jsonb)
  on conflict (id) do update
    set quantity = excluded.quantity, record = excluded.record, updated_at = now();

  insert into public.stock_batches (id, stock_item_id, batch_number, expires_on, quantity, received_at, record)
  select r.id, r.item_id, r.batch_number, r.expires_on, r.quantity, r.received_at, r.record
  from jsonb_to_recordset(coalesce(p_stock_batches, '[]'::jsonb)) as r(
    id text, item_id text, batch_number text, expires_on date,
    quantity numeric, received_at timestamp without time zone, record jsonb
  )
  on conflict (id) do update
    set stock_item_id = excluded.stock_item_id,
        batch_number = excluded.batch_number,
        expires_on = excluded.expires_on,
        quantity = excluded.quantity,
        received_at = excluded.received_at,
        record = excluded.record,
        updated_at = now();

  insert into public.orders (id, patient_id, service_date, meal, status, record)
  select r.id, r.patient_id, r.service_date, r.meal, r.status, r.record
  from jsonb_to_recordset(coalesce(p_orders, '[]'::jsonb)) as r(
    id text, patient_id text, service_date date, meal text, status text, record jsonb
  )
  on conflict (id) do update
    set patient_id = excluded.patient_id,
        service_date = excluded.service_date,
        meal = excluded.meal,
        status = excluded.status,
        record = excluded.record,
        updated_at = now();

  insert into public.stock_logs (id, item_id, occurred_at, movement_type, quantity, batch_id, record)
  select r.id, r.item_id, r.occurred_at, r.movement_type, r.quantity, r.batch_id, r.record
  from jsonb_to_recordset(coalesce(p_stock_logs, '[]'::jsonb)) as r(
    id text, item_id text, occurred_at timestamp without time zone,
    movement_type text, quantity numeric, batch_id text, record jsonb
  )
  on conflict (id) do update
    set item_id = excluded.item_id,
        occurred_at = excluded.occurred_at,
        movement_type = excluded.movement_type,
        quantity = excluded.quantity,
        batch_id = excluded.batch_id,
        record = excluded.record;

  insert into public.activity (id, patient_id, occurred_at, kind, record)
  select r.id, r.patient_id, r.occurred_at, r.kind, r.record
  from jsonb_to_recordset(coalesce(p_activity, '[]'::jsonb)) as r(
    id text, patient_id text, occurred_at timestamp without time zone, kind text, record jsonb
  )
  on conflict (id) do update
    set patient_id = excluded.patient_id,
        occurred_at = excluded.occurred_at,
        kind = excluded.kind,
        record = excluded.record;

  insert into public.app_state (id, state)
  values (
    1,
    jsonb_build_object(
      'seedDate', p_app_state -> 'seedDate',
      'cycleAnchor', p_app_state -> 'cycleAnchor',
      'seq', p_app_state -> 'seq',
      'idSeq', p_app_state -> 'idSeq'
    )
  )
  on conflict (id) do update
    set state = excluded.state, updated_at = now();
end;
$$;

revoke all on function public.apply_app_data_changes(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.apply_app_data_changes(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) to authenticated;

commit;
