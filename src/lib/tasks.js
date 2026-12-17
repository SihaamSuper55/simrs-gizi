import { MEALS, DISHES } from '../data/master.js';
import { patientMap, filterOrders, conflictSlots, isPuasaFor, followUpStatus, allergenById, otherAllergenText, holdInfo, dietById, formById, mealById, distState, isActivePortion, ingredientNeeds, stockMetaById, stockFlags, usableQty, WHOLE_UNITS } from './logic.js';
import { fmtTime, parseTs, ts, todayStr, nowStr } from './date.js';

const WHOLE = WHOLE_UNITS;
const fmtQ = (n, unit) => `${(WHOLE.includes(unit) ? Math.round(n) : Math.round(n * 100) / 100).toLocaleString('id-ID')} ${unit}`;

const ROLE_GROUPS = {
  dietisien: ['konflik', 'alergiTambahan', 'perubahan', 'verifikasi', 'revisi', 'alergi', 'skrining', 'puasa', 'asupan'],
  dapur: ['konflik', 'alergiTambahan', 'telat', 'bahan', 'stokExp', 'perubahan', 'proses', 'puasa', 'ditahan', 'stokMin', 'stokSoon'],
  distribusi: ['tarik', 'ditahan', 'konflik', 'alergiTambahan', 'konfirmasi', 'kirim', 'puasa', 'asupan'],
  kepala: ['konflik', 'alergiTambahan', 'tarik', 'telat', 'bahan', 'stokExp', 'perubahan', 'verifikasi', 'revisi', 'ditahan', 'alergi', 'skrining', 'puasa', 'asupan', 'stokMin', 'stokSoon'],
};

export const GROUP_META = {
  konflik: { title: 'Konflik alergi pada menu', tone: 'red' },
  alergiTambahan: { title: 'Alergen tambahan perlu diperiksa', tone: 'amber' },
  perubahan: { title: 'Perubahan diet setelah produksi dimulai', tone: 'red' },
  verifikasi: { title: 'Pesanan diet baru menunggu verifikasi', tone: 'amber' },
  revisi: { title: 'Pesanan dikembalikan untuk revisi', tone: 'amber' },
  ditahan: { title: 'Pengiriman ditahan petugas', tone: 'red' },
  alergi: { title: 'Informasi alergi belum dikaji', tone: 'amber' },
  skrining: { title: 'Pasien perlu skrining atau asesmen gizi', tone: 'amber' },
  puasa: { title: 'Pasien dengan status puasa', tone: 'amber' },
  asupan: { title: 'Catatan asupan belum dilengkapi', tone: 'amber' },
  tarik: { title: 'Tarik kembali baki versi lama', tone: 'red' },
  telat: { title: 'Belum dimulai, lewat jam kirim', tone: 'red' },
  proses: { title: 'Sedang disiapkan, belum ditandai siap', tone: 'gray' },
  kirim: { title: 'Siap dikirim', tone: 'amber' },
  konfirmasi: { title: 'Menunggu konfirmasi diterima', tone: 'amber' },
  bahan: { title: 'Bahan kurang untuk produksi', tone: 'red' },
  stokExp: { title: 'Stok kedaluwarsa', tone: 'red', note: 'stok saat ini' },
  stokMin: { title: 'Stok di bawah minimum', tone: 'amber', note: 'stok saat ini' },
  stokSoon: { title: 'Stok segera kedaluwarsa', tone: 'amber', note: 'stok saat ini' },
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
      const otherAllergens = otherAllergenText(p.allergy);
      if (slots.length && !isPuasaFor(p, o.date, o.meal)) {
        groups.konflik.push({
          key: `k-${o.id}`, target: { type: 'order', id: o.id }, patient: p,
          title: p.name, sub: `${mealL(o.meal)} · ${slots.map((s) => `${DISHES[s.dish].name} mengandung ${s.allergens.map((a) => allergenById[a].name.toLowerCase()).join(', ')}`).join('; ')}`,
        });
      }
      if (otherAllergens) {
        groups.alergiTambahan.push({
          key: `ao-${o.id}`,
          target: { type: 'order', id: o.id },
          patient: p,
          title: p.name,
          sub: `${mealL(o.meal)} · ${otherAllergens} · periksa komposisi menu secara manual`,
        });
      }
      if (o.kitchenReview) {
        groups.perubahan.push({ key: `kr-${o.id}`, target: { type: 'order', id: o.id }, patient: p, title: p.name, sub: `${mealL(o.meal)} · Versi ${o.version} disetujui · dapur perlu meninjau ulang porsi` });
      }
      const h = holdInfo(data, o, p);
      if (h?.kind === 'manual') groups.ditahan.push({ key: `h-${o.id}`, target: { type: 'order', id: o.id }, patient: p, title: p.name, sub: `${mealL(o.meal)} · ${h.text}` });
    }
    if (o.status === 'menunggu') {
      const old = o.replacesId && data.orders.find((x) => x.id === o.replacesId);
      if (old && old.production !== 'belum') {
        groups.perubahan.push({
          key: `pc-${o.id}`, target: { type: 'order', id: o.id }, patient: p, title: p.name,
          sub: `${mealL(o.meal)} · ${[old.dietId !== o.dietId && `${dietById[old.dietId].name} → ${dietById[o.dietId].name}`, old.formId !== o.formId && `${formById[old.formId].name} → ${formById[o.formId].name}`].filter(Boolean).join(', ') || 'Catatan pelayanan diperbarui'} · menunggu verifikasi`,
        });
      } else {
        groups.verifikasi.push({ key: `v-${o.id}`, target: { type: 'order', id: o.id }, patient: p, title: p.name, sub: `${mealL(o.meal)} · ${dietById[o.dietId].name}, ${formById[o.formId].name}${o.replacesId ? ' · perubahan pesanan' : ''}` });
      }
    }
    // Kitchen and delivery work for the selected date.
    if (o.status === 'disetujui' && !isPuasaFor(p, o.date, o.meal)) {
      const st = distState(data, o, p);
      const dish = `${dietById[o.dietId].name}, ${formById[o.formId].name}`;
      const kirim = mealById[o.meal].kirim;
      if (o.production === 'belum' && o.date === todayStr() && nowStr().slice(11) > kirim)
        groups.telat.push({ key: `t-${o.id}`, target: { type: 'order', id: o.id }, patient: p, title: p.name, sub: `${mealL(o.meal)} · ${dish} · kirim ${kirim}` });
      if (o.production === 'disiapkan') groups.proses.push({ key: `pr-${o.id}`, target: { type: 'order', id: o.id }, patient: p, title: p.name, sub: `${mealL(o.meal)} · ${dish}` });
      if (st === 'siap') groups.kirim.push({ key: `ki-${o.id}`, target: { type: 'order', id: o.id }, patient: p, title: p.name, sub: `${mealL(o.meal)} · ${where(p)}` });
      if (st === 'dalam_pengiriman') groups.konfirmasi.push({ key: `ko-${o.id}`, target: { type: 'order', id: o.id }, patient: p, title: p.name, sub: `${mealL(o.meal)} · ${where(p)} · dikirim ${fmtTime(o.sentAt)}` });
    }
    if ((o.status === 'diganti' || o.status === 'dibatalkan') && o.dist === 'dalam_pengiriman')
      groups.tarik.push({ key: `tk-${o.id}`, target: { type: 'order', id: o.id }, patient: p, title: p.name, sub: `${mealL(o.meal)} · ${where(p)} · ${o.status === 'dibatalkan' ? 'pesanan dibatalkan' : 'pesanan diubah'}` });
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
    if (p.allergy.status === 'belum_dikaji') groups.alergi.push({ key: `al-${p.id}`, target: { type: 'patient', id: p.id, tab: 'identitas' }, patient: p, title: p.name, sub: `${where(p)} · konfirmasi dengan pasien atau keluarga sebelum makanan disajikan` });
    const f = followUpStatus(p);
    if (f.id === 'skrining' || f.id === 'asesmen' || f.id === 'intervensi')
      groups.skrining.push({ key: `s-${p.id}`, target: { type: 'patient', id: p.id, step: f.id === 'skrining' ? 'skrining' : f.id }, patient: p, title: p.name, sub: `${f.label}${p.admitDate === filters.date ? ' · pasien baru hari ini' : ''}` });
    if (p.puasa && parseTs(p.puasa.mulai) <= dayEnd && parseTs(p.puasa.selesai) >= dayStart) {
      const affected = MEALS.filter((m) => isPuasaFor(p, filters.date, m.id)).map((m) => m.label.toLowerCase());
      groups.puasa.push({ key: `pu-${p.id}`, target: { type: 'patient', id: p.id }, patient: p, title: p.name, sub: `${fmtTime(p.puasa.mulai)}–${fmtTime(p.puasa.selesai)} · ${p.puasa.alasan}${affected.length ? ` · makan ${affected.join(', ')} ditahan` : ''}` });
    }
  });

  // Stock is always current stock, whatever date or meal is selected.
  const today = todayStr();
  [...data.stock].sort((a, b) => a.name.localeCompare(b.name, 'id')).forEach((s) => {
    const st = stockFlags(s, today);
    const base = { patient: null, title: s.name };
    if (st.has('kedaluwarsa'))
      groups.stokExp.push({ ...base, key: `se-${s.id}`, target: { type: 'stok', focus: 'kedaluwarsa' }, sub: `${s.cat} · ${st.expiredCount} batch · lewat ${-st.expiredDays} hari` });
    if (st.has('menipis') || st.has('habis'))
      groups.stokMin.push({ ...base, key: `sm-${s.id}`, target: { type: 'stok', focus: 'menipis' }, sub: st.has('habis') ? `${s.cat} · habis · minimum ${fmtQ(s.min, s.unit)}` : `${fmtQ(usableQty(s, today), s.unit)} dapat digunakan dari minimum ${fmtQ(s.min, s.unit)}` });
    if (st.has('segera'))
      groups.stokSoon.push({ ...base, key: `ss-${s.id}`, target: { type: 'stok', focus: 'segera' }, sub: `${s.cat} · ${st.soonCount} batch · ${st.soonDays === 0 ? 'kedaluwarsa hari ini' : `${st.soonDays} hari lagi`}` });
  });

  // Ingredients short for portions not started yet on the selected date (all wards).
  const onDate = filters.date > today ? filters.date : today;
  const notStarted = filterOrders(data, { ...filters, wardId: 'semua' }, pm).filter((o) => o.production === 'belum' && isActivePortion(o, pm[o.patientId]));
  ingredientNeeds(data, notStarted).forEach((n) => {
    if (!n.ok) return;
    const s = data.stock.find((x) => x.id === n.itemId);
    const usable = usableQty(s, onDate);
    if (usable >= n.qty) return;
    const expired = usable < s.qty;
    groups.bahan.push({
      key: `b-${n.itemId}`, target: { type: 'page', page: 'produksi' }, patient: null, title: stockMetaById[n.itemId].name,
      sub: `Perlu ${fmtQ(n.qty, n.unit)} untuk ${n.portions} porsi · ${expired ? `stok ${fmtQ(s.qty, s.unit)} kedaluwarsa` : `tersedia ${fmtQ(usable, n.unit)}`}`,
    });
  });

  return (ROLE_GROUPS[role] || ROLE_GROUPS.kepala).map((k) => ({ id: k, ...GROUP_META[k], items: groups[k] })).filter((g) => g.items.length);
}
