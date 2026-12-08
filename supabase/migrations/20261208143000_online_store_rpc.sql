begin;

create or replace function public.apply_app_data_changes(
  p_patients jsonb,
  p_stock_items jsonb,
  p_orders jsonb,
  p_stock_logs jsonb,
  p_activity jsonb,
  p_app_state jsonb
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

  insert into public.stock_logs (id, item_id, occurred_at, movement_type, quantity, record)
  select r.id, r.item_id, r.occurred_at, r.movement_type, r.quantity, r.record
  from jsonb_to_recordset(coalesce(p_stock_logs, '[]'::jsonb)) as r(
    id text, item_id text, occurred_at timestamp without time zone,
    movement_type text, quantity numeric, record jsonb
  )
  on conflict (id) do update
    set item_id = excluded.item_id,
        occurred_at = excluded.occurred_at,
        movement_type = excluded.movement_type,
        quantity = excluded.quantity,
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

revoke all on function public.apply_app_data_changes(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.apply_app_data_changes(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) to authenticated;

commit;
