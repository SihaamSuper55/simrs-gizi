import assert from 'node:assert/strict';
import test from 'node:test';
import { latestPatientMealOrders } from './orderIndicators.js';

const order = (overrides = {}) => ({
  patientId: 'patient-1',
  date: '2026-12-18',
  meal: 'pagi',
  status: 'disetujui',
  version: 1,
  createdAt: '2026-12-17T10:00',
  ...overrides,
});

test('uses the latest replacement order status for each patient meal', () => {
  const latest = latestPatientMealOrders([
    order(),
    order({ id: 'replacement', version: 2, status: 'menunggu', replacesId: 'original' }),
  ], '2026-12-18');

  assert.equal(latest.get('patient-1:pagi').status, 'menunggu');
});

test('ignores canceled, superseded, and other-date orders', () => {
  const latest = latestPatientMealOrders([
    order({ status: 'dibatalkan' }),
    order({ status: 'diganti' }),
    order({ id: 'other-date', date: '2026-12-19', status: 'disetujui' }),
  ], '2026-12-18');

  assert.equal(latest.has('patient-1:pagi'), false);
});

test('falls back to the approved order when a replacement is canceled', () => {
  const latest = latestPatientMealOrders([
    order(),
    order({ id: 'replacement', version: 2, status: 'dibatalkan', replacesId: 'original' }),
  ], '2026-12-18');

  assert.equal(latest.get('patient-1:pagi').status, 'disetujui');
});
