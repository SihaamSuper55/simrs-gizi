import { MEALS, DISHES } from '../data/master.js';
import { patientMap, filterOrders, conflictSlots, isPuasaFor, followUpStatus, allergenById, holdInfo, dietById, formById, mealById } from './logic.js';
import { fmtTime, parseTs, ts } from './date.js';

const ROLE_GROUPS = {
  dietisien: ['konflik', 'perubahan', 'verifikasi', 'revisi', 'alergi', 'skrining', 'puasa', 'asupan'],
  dapur: ['perubahan', 'konflik', 'puasa', 'ditahan'],
  distribusi: ['ditahan', 'konflik', 'puasa', 'asupan'],
  kepala: ['konflik', 'perubahan', 'verifikasi', 'revisi', 'ditahan', 'alergi', 'skrining', 'puasa', 'asupan'],
};

export const GROUP_META = {
  konflik: { title: 'Konflik alergi pada menu', tone: 'red' },
  perubahan: { title: 'Perubahan diet setelah produksi dimulai', tone: 'red' },
  verifikasi: { title: 'Pesanan diet baru menunggu verifikasi', tone: 'amber' },
  revisi: { title: 'Pesanan dikembalikan untuk revisi', tone: 'amber' },
  ditahan: { title: 'Pengiriman ditahan petugas', tone: 'red' },
  alergi: { title: 'Informasi alergi belum dikaji', tone: 'amber' },
  skrining: { title: 'Pasien perlu skrining atau asesmen gizi', tone: 'amber' },
  puasa: { title: 'Pasien dengan status puasa', tone: 'amber' },
  asupan: { title: 'Catatan asupan belum dilengkapi', tone: 'amber' },
};

export function buildTasks(data, filters, role) {
  const pm = patientMap(data);
  const orders = filterOrders(data, filters, pm);
  const groups = Object.fromEntries(Object.keys(GROUP_META).map((k) => [k, []]));
  const where = (p) => `${p.bed} · ${p.rm}`;
  const mealL = (m) => mealById[m].label;

  orders.forEach((o) => {
    const p = pm[o.patientId];
    if (o.status === 'disetujui' && o.dist !== 'diterima') {
      const slots = conflictSlots(data, o, p);
      if (slots.length && !isPuasaFor(p, o.date, o.meal)) {
        groups.konflik.push({
          key: `k-${o.id}`, target: { type: 'order', id: o.id }, patient: p,
          title: p.name, sub: `${mealL(o.meal)} · ${slots.map((s) => `${DISHES[s.dish].name} mengandung ${s.allergens.map((a) => allergenById[a].name.toLowerCase()).join(', ')}`).join('; ')}`,
        });
      }
      if (o.kitchenReview) {
        groups.perubahan.push({ key: `kr-${o.id}`, target: { type: 'order', id: o.id }, patient: p, title: p.name, sub: `${mealL(o.meal)} · Versi ${o.version} disetujui — dapur perlu meninjau ulang porsi` });
      }
      const h = holdInfo(data, o, p);
      if (h?.kind === 'manual') groups.ditahan.push({ key: `h-${o.id}`, target: { type: 'order', id: o.id }, patient: p, title: p.name, sub: `${mealL(o.meal)} · ${h.text}` });
    }
    if (o.status === 'menunggu') {
      const old = o.replacesId && data.orders.find((x) => x.id === o.replacesId);
      if (old && old.production !== 'belum') {
        groups.perubahan.push({
          key: `pc-${o.id}`, target: { type: 'order', id: o.id }, patient: p, title: p.name,
          sub: `${mealL(o.meal)} · ${formById[old.formId].name} → ${formById[o.formId].name}${old.dietId !== o.dietId ? `, ${dietById[old.dietId].short} → ${dietById[o.dietId].short}` : ''} · menunggu verifikasi`,
        });
      } else {
        groups.verifikasi.push({ key: `v-${o.id}`, target: { type: 'order', id: o.id }, patient: p, title: p.name, sub: `${mealL(o.meal)} · ${dietById[o.dietId].name}, ${formById[o.formId].name}${o.replacesId ? ' · perubahan pesanan' : ''}` });
      }
    }
    if (o.status === 'revisi') groups.revisi.push({ key: `r-${o.id}`, target: { type: 'order', id: o.id }, patient: p, title: p.name, sub: `${mealL(o.meal)} · ${o.revisionNote}` });
  });

  // Asupan: semua waktu makan pada tanggal terpilih
  filterOrders(data, { ...filters, meal: 'semua' }, pm).forEach((o) => {
    if (o.status === 'disetujui' && o.dist === 'diterima' && !o.intake) {
      const p = pm[o.patientId];
      groups.asupan.push({ key: `a-${o.id}`, target: { type: 'intake', id: o.id }, patient: p, title: p.name, sub: `Makan ${mealL(o.meal).toLowerCase()} diterima ${fmtTime(o.receivedAt)} · ${where(p)}` });
    }
  });

  const dayStart = parseTs(ts(filters.date, '00:00'));
  const dayEnd = parseTs(ts(filters.date, '23:59'));
  data.patients.forEach((p) => {
    if (filters.wardId !== 'semua' && p.wardId !== filters.wardId) return;
    if (p.allergy.status === 'belum_dikaji') groups.alergi.push({ key: `al-${p.id}`, target: { type: 'patient', id: p.id, tab: 'identitas' }, patient: p, title: p.name, sub: `${where(p)} · konfirmasi dengan pasien/keluarga sebelum makanan disajikan` });
    const f = followUpStatus(p);
    if (f.id === 'skrining' || f.id === 'asesmen' || f.id === 'intervensi')
      groups.skrining.push({ key: `s-${p.id}`, target: { type: 'patient', id: p.id, step: f.id === 'skrining' ? 'skrining' : f.id }, patient: p, title: p.name, sub: `${f.label}${p.admitDate === filters.date ? ' · pasien baru hari ini' : ''}` });
    if (p.puasa && parseTs(p.puasa.mulai) <= dayEnd && parseTs(p.puasa.selesai) >= dayStart) {
      const affected = MEALS.filter((m) => isPuasaFor(p, filters.date, m.id)).map((m) => m.label.toLowerCase());
      groups.puasa.push({ key: `pu-${p.id}`, target: { type: 'patient', id: p.id }, patient: p, title: p.name, sub: `${fmtTime(p.puasa.mulai)}–${fmtTime(p.puasa.selesai)} · ${p.puasa.alasan}${affected.length ? ` · makan ${affected.join(', ')} ditahan` : ''}` });
    }
  });

  return (ROLE_GROUPS[role] || ROLE_GROUPS.kepala).map((k) => ({ id: k, ...GROUP_META[k], items: groups[k] })).filter((g) => g.items.length);
}
