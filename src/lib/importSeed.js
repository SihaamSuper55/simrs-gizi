import { createSeed } from '../data/seed.js';
import { supabase } from './supabaseClient.js';

const BATCH_SIZE = 100;

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

async function upsertRows(table, rows) {
  for (let index = 0; index < rows.length; index += BATCH_SIZE) {
    const batch = rows.slice(index, index + BATCH_SIZE);
    const { error } = await supabase.from(table).upsert(batch, { onConflict: 'id' });
    if (error) {
      throw new Error(`Seed import failed for ${table} at row ${index + 1}: ${error.message}`);
    }
  }
  return rows.length;
}

export async function importSeedToSupabase(seedDate) {
  if (!isValidDate(seedDate)) {
    throw new Error('Provide a valid seed date in YYYY-MM-DD format.');
  }

  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw new Error(`Could not check Supabase session: ${sessionError.message}`);
  if (!session) throw new Error('Sign in to Supabase before importing the seed.');

  const seed = createSeed(seedDate);
  const counts = {};

  counts.patients = await upsertRows(
    'patients',
    seed.patients.map((patient) => ({ id: patient.id, record: patient })),
  );
  counts.stock_items = await upsertRows(
    'stock_items',
    seed.stock.map((item) => {
      const { batches, ...record } = item;
      return { id: item.id, quantity: item.qty, record };
    }),
  );
  counts.stock_batches = await upsertRows(
    'stock_batches',
    seed.stock.flatMap((item) => item.batches.map((batch) => ({
      id: batch.id,
      item_id: batch.itemId,
      batch_number: batch.batch,
      expires_on: batch.exp,
      quantity: batch.qty,
      received_at: batch.receivedAt,
      record: batch,
    }))),
  );
  counts.orders = await upsertRows(
    'orders',
    seed.orders.map((order) => ({
      id: order.id,
      patient_id: order.patientId,
      service_date: order.date,
      meal: order.meal,
      status: order.status,
      record: order,
    })),
  );
  counts.stock_logs = await upsertRows(
    'stock_logs',
    seed.stockLog.map((entry) => ({
      id: entry.id,
      item_id: entry.itemId,
      occurred_at: entry.ts,
      movement_type: entry.type,
      quantity: entry.qty,
      record: entry,
    })),
  );
  counts.activity = await upsertRows(
    'activity',
    seed.activity.map((entry) => ({
      id: entry.id,
      patient_id: entry.patientId || null,
      occurred_at: entry.ts,
      kind: entry.kind || null,
      record: entry,
    })),
  );
  counts.app_state = await upsertRows('app_state', [{
    id: 1,
    state: {
      seedDate: seed.seedDate,
      cycleAnchor: seed.cycleAnchor,
      seq: seed.seq,
      idSeq: seed.idSeq,
    },
  }]);

  return counts;
}
