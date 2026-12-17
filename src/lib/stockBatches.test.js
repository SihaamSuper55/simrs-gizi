import assert from 'node:assert/strict';
import test from 'node:test';
import { expiredStockBatches, planBatchConsumption, sortStockBatches, sumStockBatches, usableStockQty } from './stockBatches.js';
import { stockFlags } from './logic.js';

const batches = [
  { id: 'later', batch: 'B-2', exp: '2027-01-20', qty: 6 },
  { id: 'expired', batch: 'B-0', exp: '2026-12-01', qty: 4 },
  { id: 'earlier', batch: 'B-1', exp: '2026-12-20', qty: 3 },
];

test('orders lots by expiry with unknown expiry last', () => {
  assert.deepEqual(sortStockBatches([...batches, { id: 'unknown', batch: 'B-3', qty: 1 }]).map((b) => b.id), [
    'expired', 'earlier', 'later', 'unknown',
  ]);
});

test('consumes earliest-expiring usable lots first and skips expired stock', () => {
  const plan = planBatchConsumption(batches, 5, '2026-12-17');
  assert.deepEqual(plan, {
    allocations: [
      { batchId: 'earlier', batch: 'B-1', qty: 3 },
      { batchId: 'later', batch: 'B-2', qty: 2 },
    ],
    shortage: 0,
  });
});

test('reports shortage without inventing allocations', () => {
  assert.deepEqual(planBatchConsumption(batches, 20, '2026-12-17').shortage, 11);
});

test('summarizes physical and date-usable quantities separately', () => {
  assert.equal(sumStockBatches(batches), 13);
  assert.equal(usableStockQty(batches, '2026-12-17'), 9);
});

test('selects only positive-quantity batches expired before the given date', () => {
  const expired = expiredStockBatches([
    {
      id: 'item-1',
      name: 'Ayam',
      unit: 'kg',
      batches: [
        { id: 'old', batch: 'A-1', exp: '2026-12-16', qty: 2 },
        { id: 'today', batch: 'A-2', exp: '2026-12-17', qty: 3 },
        { id: 'empty', batch: 'A-3', exp: '2026-12-01', qty: 0 },
        { id: 'unknown', batch: 'A-4', qty: 4 },
      ],
    },
  ], '2026-12-17');

  assert.deepEqual(expired.map(({ id, itemId, itemName, unit, qty }) => ({ id, itemId, itemName, unit, qty })), [
    { id: 'old', itemId: 'item-1', itemName: 'Ayam', unit: 'kg', qty: 2 },
  ]);
});

test('reports expired and soon-expiring lots independently', () => {
  const status = stockFlags({
    qty: 9,
    min: 10,
    batches: [
      { id: 'expired', exp: '2026-12-01', qty: 4 },
      { id: 'soon', exp: '2026-12-18', qty: 2 },
      { id: 'safe', exp: '2027-01-20', qty: 3 },
    ],
  }, '2026-12-17');

  assert.equal(status.expiredCount, 1);
  assert.equal(status.soonCount, 1);
  assert.equal(status.expiredDays, -16);
  assert.equal(status.soonDays, 1);
  assert.ok(status.has('kedaluwarsa'));
  assert.ok(status.has('segera'));
  assert.ok(status.has('menipis'));
});
