const PRECISION = 1000;
const EPSILON = 1 / PRECISION;

const roundQty = (qty) => Math.round((qty + Number.EPSILON) * PRECISION) / PRECISION;

export function sortStockBatches(batches = []) {
  return [...batches].sort((a, b) =>
    (a.exp || '9999-12-31').localeCompare(b.exp || '9999-12-31') ||
    (a.receivedAt || '').localeCompare(b.receivedAt || '') ||
    a.id.localeCompare(b.id),
  );
}

export function sumStockBatches(batches = []) {
  return roundQty(batches.reduce((total, batch) => total + Number(batch.qty || 0), 0));
}

export function usableStockQty(batches = [], onDate) {
  return sumStockBatches(
    batches.filter((batch) => Number(batch.qty) > 0 && (!batch.exp || batch.exp >= onDate)),
  );
}

export function expiredStockBatches(stock = [], onDate) {
  return stock.flatMap((item) =>
    (Array.isArray(item.batches) ? item.batches : [])
      .filter((batch) => Number(batch.qty) > 0 && batch.exp && batch.exp < onDate)
      .map((batch) => ({
        ...batch,
        itemId: item.id,
        itemName: item.name,
        unit: item.unit,
      })),
  );
}

export function planBatchConsumption(batches, quantity, onDate) {
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new RangeError('Stock consumption quantity must be a non-negative number.');
  }

  let remaining = roundQty(quantity);
  const allocations = [];
  for (const batch of sortStockBatches(batches)) {
    if (remaining <= EPSILON) break;
    if (Number(batch.qty) <= 0 || (batch.exp && batch.exp < onDate)) continue;

    const qty = roundQty(Math.min(Number(batch.qty), remaining));
    if (qty <= 0) continue;
    allocations.push({ batchId: batch.id, batch: batch.batch, qty });
    remaining = roundQty(remaining - qty);
  }

  return { allocations, shortage: remaining <= EPSILON ? 0 : remaining };
}
