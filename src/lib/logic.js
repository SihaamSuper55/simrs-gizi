// Aturan operasional turunan. Semua angka di aplikasi berasal dari fungsi-fungsi ini.
import { DISHES, MENU_CYCLE, POKOK_BY_FORM, MEALS, WARDS, DIETS, FORMS, ALLERGENS, STOCK_ITEMS } from '../data/master.js';
import { dayDiff, ts, parseTs } from './date.js';

export const mealById = Object.fromEntries(MEALS.map((m) => [m.id, m]));
export const wardById = Object.fromEntries(WARDS.map((w) => [w.id, w]));
export const dietById = Object.fromEntries(DIETS.map((d) => [d.id, d]));
export const formById = Object.fromEntries(FORMS.map((f) => [f.id, f]));
export const allergenById = Object.fromEntries(ALLERGENS.map((a) => [a.id, a]));
export const stockMetaById = Object.fromEntries(STOCK_ITEMS.map((s) => [s.id, s]));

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
    ready: active.filter((o) => o.production === 'siap').length,
    sent: active.filter((o) => o.dist === 'dalam_pengiriman' || o.dist === 'diterima').length,
    received: active.filter((o) => o.dist === 'diterima').length,
  };
}

export function needsReview(data, o, patient) {
  if (o.status === 'menunggu' || o.status === 'revisi') return true;
  if (o.status === 'disetujui' && o.kitchenReview) return true;
  if (o.status === 'disetujui' && o.dist !== 'diterima' && allergyConflicts(data, o, patient).length) return true;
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
  for (const o of orders) {
    const comps = componentsForOrder(data, o);
    for (const dishId of Object.values(comps)) {
      if (!dishId) continue;
      for (const [itemId, qty, unit] of DISHES[dishId].recipe) {
        const meta = stockMetaById[itemId];
        const conv = convertQty(qty, unit, meta.unit);
        if (!need[itemId]) need[itemId] = { itemId, qty: 0, unit: meta.unit, recipeUnit: unit, ok: conv != null, portions: 0 };
        need[itemId].portions += 1;
        if (conv != null) need[itemId].qty += conv;
      }
    }
  }
  return Object.values(need).sort((a, b) => stockMetaById[a.itemId].name.localeCompare(stockMetaById[b.itemId].name));
}

export function stockStatus(item, today) {
  const daysToExp = item.exp ? dayDiff(today, item.exp) : 999;
  if (item.qty <= 0) return { id: 'habis', label: 'Habis', tone: 'red' };
  if (daysToExp < 0) return { id: 'kedaluwarsa', label: 'Kedaluwarsa', tone: 'red' };
  if (item.qty < item.min) return { id: 'menipis', label: 'Di bawah minimum', tone: 'amber' };
  if (daysToExp <= 3) return { id: 'segera', label: `Kedaluwarsa ${daysToExp === 0 ? 'hari ini' : `${daysToExp} hari lagi`}`, tone: 'amber' };
  return { id: 'aman', label: 'Tersedia', tone: 'green' };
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
  menunggu: { label: 'Menunggu', tone: 'gray' },
  siap: { label: 'Siap dikirim', tone: 'amber' },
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
