import assert from 'node:assert/strict';
import test from 'node:test';
import { allergyDescription, needsReview, otherAllergenText } from './logic.js';

test('describes selected and free-text allergens together', () => {
  const allergy = { status: 'ada', items: ['telur'], other: 'Wijen, pewarna tartrazin ' };
  assert.equal(allergyDescription(allergy), 'Telur, Alergen lain: Wijen, pewarna tartrazin');
  assert.equal(otherAllergenText(allergy), 'Wijen, pewarna tartrazin');
});

test('does not describe allergy details when the patient has no known allergy', () => {
  const allergy = { status: 'tidak_ada', items: ['telur'], other: 'Wijen' };
  assert.equal(allergyDescription(allergy), '');
  assert.equal(otherAllergenText(allergy), '');
});

test('supports existing allergy records without a free-text value', () => {
  assert.equal(allergyDescription({ status: 'ada', items: ['unknown'] }), 'unknown');
});

test('requires attention for active orders with free-text allergens', () => {
  const patient = { allergy: { status: 'ada', items: [], other: 'Wijen' } };
  assert.equal(needsReview(null, { status: 'disetujui', dist: 'menunggu' }, patient), true);
  assert.equal(needsReview(null, { status: 'disetujui', dist: 'diterima' }, patient), false);
});
