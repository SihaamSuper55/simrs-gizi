// Aturan operasional turunan. Semua angka di aplikasi berasal dari fungsi-fungsi ini.
import { DISHES, MENU_CYCLE, POKOK_BY_FORM, MEALS, WARDS, DIETS, FORMS, ALLERGENS, STOCK_ITEMS } from '../data/master.js';
import { dayDiff, ts, parseTs } from './date.js';
import { usableStockQty } from './stockBatches.js';

export const mealById = Object.fromEntries(MEALS.map((m) => [m.id, m]));
export const wardById = Object.fromEntries(WARDS.map((w) => [w.id, w]));
export const dietById = Object.fromEntries(DIETS.map((d) => [d.id, d]));
export const formById = Object.fromEntries(FORMS.map((f) => [f.id, f]));
export const allergenById = Object.fromEntries(ALLERGENS.map((a) => [a.id, a]));
export const stockMetaById = Object.fromEntries(STOCK_ITEMS.map((s) => [s.id, s]));

export function otherAllergenText(allergy) {
  return allergy?.status === 'ada' ? String(allergy.other || '').trim() : '';
}

export function allergyDescription(allergy) {
  if (allergy?.status !== 'ada') return '';
  const selected = (Array.isArray(allergy.items) ? allergy.items : []).map((id) => allergenById[id]?.name || id);
  const other = otherAllergenText(allergy);
  if (other) selected.push(`Alergen lain: ${other}`);
  return selected.join(', ');
}

export function cycleIndex(data, date) {
  const { date: anchorDate, day } = data.cycleAnchor;
  const diff = dayDiff(anchorDate, date);
  return (((day + diff) % 7) + 7) % 7;
}

/** Komponen menu standar untuk tanggal & waktu makan. */
export function menuFor(data, date, meal) {
  const [lauk, tambahan, sayur, buah] = MENU_CYCLE[cycleIndex(data, date)][meal];
  return { lauk, tambahan, sayur, buah };
}

export const TRAY_SLOTS = [
  { key: 'pokok', label: 'Makanan pokok' },
  { key: 'lauk', label: 'Lauk' },
  { key: 'sayur', label: 'Sayur' },
  { key: 'buah', label: 'Buah' },
  { key: 'tambahan', label: 'Tambahan' },
];

/** Komponen yang benar-benar disajikan untuk satu pesanan (bentuk makanan + penggantian). */
export function componentsForOrder(data, order) {
  const m = menuFor(data, order.date, order.meal);
  const base =
    order.formId === 'cair'
      ? { pokok: 'formula', lauk: null, sayur: null, buah: null, tambahan: null }
      : { pokok: POKOK_BY_FORM[order.formId] || 'nasi', lauk: m.lauk, sayur: m.sayur, buah: m.buah, tambahan: m.tambahan };
  const sub = order.substitution?.slots;
  if (sub) {
    for (const [slot, dish] of Object.entries(sub)) base[slot] = dish === 'none' ? null : dish;
  }
  return base;
}

/** Hidangan alternatif untuk satu slot yang bebas dari alergen pasien. */
export function alternativesFor(slot, allergens) {
  const cat = slot === 'pokok' ? 'pokok' : slot;
  return Object.entries(DISHES)
    .filter(([, d]) => d.cat === cat && !d.allergens.some((a) => allergens.includes(a)))
    .map(([id, d]) => ({ id, name: d.name }));
}

/** Slot menu yang mengandung alergen pasien. */
export function conflictSlots(data, order, patient) {
  if (!patient || patient.allergy.status !== 'ada') return [];
  const comps = componentsForOrder(data, order);
  return Object.entries(comps)
    .filter(([, d]) => d && DISHES[d].allergens.some((a) => patient.allergy.items.includes(a)))
    .map(([slot, d]) => ({ slot, dish: d, allergens: DISHES[d].allergens.filter((a) => patient.allergy.items.includes(a)) }));
}

export function allergensOf(components) {
  const set = new Set();
  Object.values(components).forEach((d) => d && DISHES[d].allergens.forEach((a) => set.add(a)));
  return set;
}

/** Alergen pasien yang terdapat pada menu pesanan dan belum diselesaikan. */
export function allergyConflicts(data, order, patient) {
  if (!patient || patient.allergy.status !== 'ada') return [];
  const menuAll = allergensOf(componentsForOrder(data, order));
  return patient.allergy.items.filter((a) => menuAll.has(a));
}

export function mealTs(date, meal) {
  return ts(date, mealById[meal].batas);
}

export function isPuasaFor(patient, date, meal) {
  const p = patient?.puasa;
  if (!p) return false;
  const t = parseTs(mealTs(date, meal));
  return t >= parseTs(p.mulai) && t <= parseTs(p.selesai);
}

export function isPuasaNow(patient, now) {
  const p = patient?.puasa;
  if (!p) return false;
  const t = parseTs(now);
  return t >= parseTs(p.mulai) && t <= parseTs(p.selesai);
}

/** Porsi aktif: pesanan disetujui, tidak tergantikan, dan tidak ditahan karena puasa. */
export function isActivePortion(order, patient) {
  return order.status === 'disetujui' && !isPuasaFor(patient, order.date, order.meal);
}

/** Alasan penahanan pengiriman (otomatis maupun manual). */
export function holdInfo(data, order, patient) {
  if (order.status !== 'disetujui') return null;
  if (order.dist === 'diterima') return null;
  if (isPuasaFor(patient, order.date, order.meal)) {
    return { kind: 'puasa', text: `Pasien puasa (${patient.puasa.alasan})` };
  }
  const c = allergyConflicts(data, order, patient);
  if (c.length) {
    return { kind: 'alergi', text: `Konflik alergi: ${c.map((a) => allergenById[a].name).join(', ')}` };
  }
  if (order.dist === 'ditahan') return { kind: 'manual', text: order.holdReason || 'Ditahan petugas' };
  return null;
}

/** Status distribusi yang ditampilkan. */
export function distState(data, order, patient) {
  if (order.status !== 'disetujui') return 'menunggu';
  if (order.dist === 'diterima') return 'diterima';
  if (holdInfo(data, order, patient)) return 'ditahan';
  if (order.dist === 'dalam_pengiriman') return 'dalam_pengiriman';
  if (order.production === 'siap') return 'siap';
  return 'menunggu';
}

export function isLate(order) {
  if (!order.receivedAt) return false;
  return parseTs(order.receivedAt) > parseTs(mealTs(order.date, order.meal));
}

export function patientMap(data) {
  return Object.fromEntries(data.patients.map((p) => [p.id, p]));
}

/** Pesanan sesuai filter global (tanggal, bangsal, waktu makan). */
export function filterOrders(data, { date, wardId, meal }, pmap = patientMap(data)) {
  return data.orders.filter((o) => {
    if (date && o.date !== date) return false;
    if (meal && meal !== 'semua' && o.meal !== meal) return false;
    if (wardId && wardId !== 'semua' && pmap[o.patientId]?.wardId !== wardId) return false;
    return true;
  });
}

/** Ringkasan operasional untuk filter aktif. */
export function summarize(data, filters) {
  const pmap = patientMap(data);
  const orders = filterOrders(data, filters, pmap);
  const active = orders.filter((o) => isActivePortion(o, pmap[o.patientId]));
  const review = orders.filter((o) => needsReview(data, o, pmap[o.patientId]));
  return {
    orders,
    active,
    patientsActive: new Set(active.map((o) => o.patientId)).size,
    review: review.length,
    reviewList: review,
    preparing: active.filter((o) => o.production === 'disiapkan').length,
    // Ready in the kitchen and not yet sent out.
    ready: active.filter((o) => o.production === 'siap' && o.dist !== 'dalam_pengiriman' && o.dist !== 'diterima').length,
    notStarted: active.filter((o) => o.production === 'belum').length,
    sent: active.filter((o) => o.dist === 'dalam_pengiriman' || o.dist === 'diterima').length,
    received: active.filter((o) => o.dist === 'diterima').length,
    // Received after the meal's deadline.
    late: active.filter((o) => o.dist === 'diterima' && isLate(o)).length,
  };
}

export function needsReview(data, o, patient) {
  if (o.status === 'menunggu' || o.status === 'revisi') return true;
  if (o.status === 'disetujui' && o.kitchenReview) return true;
  if (o.status === 'disetujui' && o.dist !== 'diterima') {
    if (otherAllergenText(patient?.allergy) || allergyConflicts(data, o, patient).length) return true;
  }
  return false;
}

export function wardProgress(data, filters) {
  const pmap = patientMap(data);
  const orders = filterOrders(data, { ...filters, wardId: 'semua' }, pmap);
  return WARDS.map((w) => {
    const act = orders.filter((o) => pmap[o.patientId]?.wardId === w.id && isActivePortion(o, pmap[o.patientId]));
    const held = act.filter((o) => holdInfo(data, o, pmap[o.patientId])).length;
    return {
      ward: w,
      total: act.length,
      prepared: act.filter((o) => o.production !== 'belum').length,
      sent: act.filter((o) => o.dist === 'dalam_pengiriman' || o.dist === 'diterima').length,
      received: act.filter((o) => o.dist === 'diterima').length,
      held,
    };
  });
}

// ---------- Kebutuhan bahan ----------
const UNIT_CONV = { g: { kg: 1 / 1000, g: 1 }, ml: { L: 1 / 1000, ml: 1 }, butir: { butir: 1 }, buah: { buah: 1 } };

export function convertQty(qty, from, to) {
  const f = UNIT_CONV[from]?.[to];
  return f == null ? null : qty * f;
}

/** Kebutuhan bahan untuk sekumpulan pesanan. Bahan dengan satuan tidak cocok ditandai, tidak dihitung. */
export function ingredientNeeds(data, orders) {
  const need = {};
  const counted = {}; // itemId -> Set of order ids, so a portion counts once even if two dishes use the item
  for (const o of orders) {
    const comps = componentsForOrder(data, o);
    for (const dishId of Object.values(comps)) {
      if (!dishId) continue;
      for (const [itemId, qty, unit] of DISHES[dishId].recipe) {
        const meta = stockMetaById[itemId];
        const conv = convertQty(qty, unit, meta.unit);
        if (!need[itemId]) need[itemId] = { itemId, qty: 0, unit: meta.unit, recipeUnit: unit, ok: conv != null, portions: 0 };
        if (!counted[itemId]) counted[itemId] = new Set();
        if (!counted[itemId].has(o.id)) { counted[itemId].add(o.id); need[itemId].portions += 1; }
        if (conv != null) need[itemId].qty += conv;
      }
    }
  }
  return Object.values(need).sort((a, b) => stockMetaById[a.itemId].name.localeCompare(stockMetaById[b.itemId].name));
}

export function stockStatus(item, today) {
  return stockFlags(item, today).flags.reduce((mostUrgent, flag) =>
    STOCK_RANK[flag.id] < STOCK_RANK[mostUrgent.id] ? flag : mostUrgent,
  );
}

// System rules shown on Pengaturan; change them here only.
export const STOCK_SOON_DAYS = 3; // "Segera kedaluwarsa" window
export const WHOLE_UNITS = ['butir', 'buah', 'botol']; // counted in whole numbers
export const REPORT_MAX_DAYS = 31; // longest custom period on Laporan

// Expiry and minimum are checked separately so one item can carry both labels.
const STOCK_RANK = { kedaluwarsa: 0, habis: 1, menipis: 2, segera: 3, aman: 4 };
export function stockFlags(s, today) {
  const batches = Array.isArray(s.batches) ? s.batches : [{ qty: s.qty, exp: s.exp }];
  const activeBatches = batches.filter((batch) => Number(batch.qty) > 0);
  const expiring = activeBatches
    .filter((batch) => batch.exp)
    .map((batch) => ({ batch, days: dayDiff(today, batch.exp) }));
  const expired = expiring.filter(({ days: value }) => value < 0);
  const soon = expiring.filter(({ days: value }) => value >= 0 && value <= STOCK_SOON_DAYS);
  const expiredCount = expired.length;
  const soonCount = soon.length;
  const expiredDays = expired.length ? Math.max(...expired.map(({ days: value }) => value)) : null;
  const soonDays = soon.length ? Math.min(...soon.map(({ days: value }) => value)) : null;
  const usableQty = usableStockQty(batches, today);
  const flags = [];
  if (s.qty <= 0) flags.push({ id: 'habis', label: 'Habis', tone: 'red' });
  else {
    if (expiredCount) flags.push({ id: 'kedaluwarsa', label: `Kedaluwarsa · ${expiredCount} batch`, tone: 'red' });
    if (soonCount) flags.push({ id: 'segera', label: `Segera kedaluwarsa · ${soonCount} batch`, tone: 'amber' });
    if (usableQty < s.min) flags.push({ id: 'menipis', label: 'Di bawah minimum', tone: 'amber' });
  }
  if (!flags.length) flags.push({ id: 'aman', label: 'Tersedia', tone: 'green' });
  const rank = Math.min(...flags.map((f) => STOCK_RANK[f.id]));
  return { flags, rank, expiredDays, soonDays, expiredCount, soonCount, has: (id) => flags.some((f) => f.id === id) };
}

/** Stock that may be cooked on `onDate`: expired stock counts as zero. */
export function usableQty(s, onDate) {
  return usableStockQty(Array.isArray(s.batches) ? s.batches : [{ qty: s.qty, exp: s.exp }], onDate);
}

export function estNutrition(components) {
  let e = 0;
  let p = 0;
  Object.values(components).forEach((d) => {
    if (d) {
      e += DISHES[d].est.e;
      p += DISHES[d].est.p;
    }
  });
  return { e: Math.round(e), p: Math.round(p * 10) / 10 };
}

export function followUpStatus(patient) {
  const a = patient.asuhan;
  if (!a.skrining?.hasil || a.skrining.hasil === 'belum') return { id: 'skrining', label: 'Perlu skrining', tone: 'amber' };
  if (a.skrining.hasil === 'tidak') return { id: 'ulang', label: 'Skrining ulang berkala', tone: 'gray' };
  if (!a.asesmen?.tanggal) return { id: 'asesmen', label: 'Perlu asesmen', tone: 'amber' };
  if (!a.intervensi?.tanggal) return { id: 'intervensi', label: 'Perlu intervensi', tone: 'amber' };
  return { id: 'monitoring', label: 'Monitoring', tone: 'green' };
}

export const ORDER_STATUS = {
  draf: { label: 'Draf', tone: 'gray' },
  menunggu: { label: 'Menunggu verifikasi', tone: 'amber' },
  disetujui: { label: 'Disetujui', tone: 'green' },
  revisi: { label: 'Perlu revisi', tone: 'red' },
  dibatalkan: { label: 'Dibatalkan', tone: 'gray' },
  diganti: { label: 'Digantikan versi baru', tone: 'gray' },
};

export const PROD_STATUS = {
  belum: { label: 'Belum dimulai', tone: 'gray' },
  disiapkan: { label: 'Disiapkan', tone: 'amber' },
  siap: { label: 'Siap dikirim', tone: 'green' },
};

export const DIST_STATUS = {
  menunggu: { label: 'Menunggu dapur', tone: 'gray' },
  siap: { label: 'Siap dikirim', tone: 'primary' },
  dalam_pengiriman: { label: 'Dalam pengiriman', tone: 'amber' },
  diterima: { label: 'Diterima', tone: 'green' },
  ditahan: { label: 'Ditahan', tone: 'red' },
};

export function intakeAvg(intake) {
  if (!intake || intake.method !== 'visual') return null;
  const vals = Object.values(intake.items).filter((v) => v != null);
  if (!vals.length) return null;
  return Math.round(vals.reduce((s, v) => s + v, 0) / vals.length);
}
