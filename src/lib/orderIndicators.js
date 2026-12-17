const ACTIVE_ORDER_STATUSES = new Set(['draf', 'menunggu', 'revisi', 'disetujui']);

export function latestPatientMealOrders(orders, date) {
  const latest = new Map();
  orders.forEach((order) => {
    if (order.date !== date || !ACTIVE_ORDER_STATUSES.has(order.status)) return;
    const key = `${order.patientId}:${order.meal}`;
    const current = latest.get(key);
    const version = Number(order.version) || 1;
    const currentVersion = Number(current?.version) || 1;
    if (
      !current ||
      version > currentVersion ||
      (version === currentVersion && order.createdAt > current.createdAt)
    ) {
      latest.set(key, order);
    }
  });
  return latest;
}
