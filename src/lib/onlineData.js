import { supabase } from './supabaseClient.js';

const PAGE_SIZE = 1000;

async function loadRecords(table) {
  const records = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table)
      .select('record')
      .order('id')
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`Could not load ${table}: ${error.message}`);
    records.push(...data.map((row) => row.record));
    if (data.length < PAGE_SIZE) return records;
  }
}

export async function loadOnlineData() {
  const { data: appState, error: stateError } = await supabase
    .from('app_state')
    .select('state')
    .eq('id', 1)
    .maybeSingle();
  if (stateError) throw new Error(`Could not load app state: ${stateError.message}`);
  if (!appState?.state?.seedDate) {
    throw new Error('Online seed metadata is missing. Run the seed importer again while signed in.');
  }

  const [patients, orders, stock, stockLog, activity] = await Promise.all([
    loadRecords('patients'),
    loadRecords('orders'),
    loadRecords('stock_items'),
    loadRecords('stock_logs'),
    loadRecords('activity'),
  ]);

  return {
    seedDate: appState.state.seedDate,
    cycleAnchor: appState.state.cycleAnchor,
    seq: appState.state.seq || 0,
    idSeq: appState.state.idSeq || 0,
    patients,
    orders,
    stock,
    stockLog,
    activity,
  };
}

function sameRecord(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function changedRecords(previous, next) {
  const previousById = new Map(previous.map((record) => [record.id, record]));
  const nextIds = new Set(next.map((record) => record.id));
  const removed = previous.filter((record) => !nextIds.has(record.id));
  if (removed.length) {
    throw new Error('Deleting records is not supported by this online prototype.');
  }
  return next.filter((record) => !previousById.has(record.id) || !sameRecord(previousById.get(record.id), record));
}

export async function persistOnlineDataChanges(previous, next) {
  const patients = changedRecords(previous.patients, next.patients).map((patient) => ({
    id: patient.id,
    record: patient,
  }));
  const stockItems = changedRecords(previous.stock, next.stock).map((item) => ({
    id: item.id,
    quantity: item.qty,
    record: item,
  }));
  const orders = changedRecords(previous.orders, next.orders).map((order) => ({
    id: order.id,
    patient_id: order.patientId,
    service_date: order.date,
    meal: order.meal,
    status: order.status,
    record: order,
  }));
  const stockLogs = changedRecords(previous.stockLog, next.stockLog).map((entry) => ({
    id: entry.id,
    item_id: entry.itemId,
    occurred_at: entry.ts,
    movement_type: entry.type,
    quantity: entry.qty,
    record: entry,
  }));
  const activity = changedRecords(previous.activity, next.activity).map((entry) => ({
    id: entry.id,
    patient_id: entry.patientId || null,
    occurred_at: entry.ts,
    kind: entry.kind || null,
    record: entry,
  }));

  const { error } = await supabase.rpc('apply_app_data_changes', {
    p_patients: patients,
    p_stock_items: stockItems,
    p_orders: orders,
    p_stock_logs: stockLogs,
    p_activity: activity,
    p_app_state: {
      seedDate: next.seedDate,
      cycleAnchor: next.cycleAnchor,
      seq: next.seq,
      idSeq: next.idSeq,
    },
  });
  if (error) throw new Error(`Could not save app state: ${error.message}`);
}
