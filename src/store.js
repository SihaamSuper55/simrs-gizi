import { create } from 'zustand';
import { ROLES, MEALS } from './data/master.js';
import { todayStr, nowStr, fmtTime } from './lib/date.js';
import { ingredientNeeds, dietById, formById, stockMetaById, isPuasaFor, WHOLE_UNITS, allergyDescription } from './lib/logic.js';
import { loadOnlineData, persistOnlineDataChanges } from './lib/onlineData.js';
import { expiredStockBatches, planBatchConsumption, sumStockBatches } from './lib/stockBatches.js';

export const roleById = Object.fromEntries(ROLES.map((r) => [r.id, r]));

export const CAN = {
  verify: ['dietisien', 'kepala'],
  order: ['dietisien', 'kepala'],
  asuhan: ['dietisien', 'kepala'],
  produce: ['dapur', 'kepala'],
  distribute: ['distribusi', 'kepala'],
  intake: ['dietisien', 'distribusi', 'kepala'],
  stock: ['dapur', 'kepala'],
  clinical: ['dietisien', 'kepala'],
};
export const CAN_REASON = {
  verify: 'Verifikasi hanya oleh Dietisien atau Kepala Instalasi Gizi.',
  order: 'Pesanan dikelola Dietisien atau Kepala Instalasi Gizi.',
  asuhan: 'Asuhan gizi dicatat oleh Dietisien atau Kepala Instalasi Gizi.',
  produce: 'Produksi dikelola Petugas Dapur atau Kepala Instalasi Gizi.',
  distribute: 'Pengiriman dikelola Petugas Distribusi atau Kepala Instalasi Gizi.',
  intake: 'Asupan dicatat oleh Dietisien, Petugas Distribusi, atau Kepala Instalasi Gizi.',
  stock: 'Mutasi stok dicatat oleh Petugas Dapur atau Kepala Instalasi Gizi.',
  clinical: 'Data klinis diubah oleh Dietisien atau Kepala Instalasi Gizi.',
};

function defaultMeal() {
  return 'siang';
}

const VALID_PAGES = ['ringkasan', 'pasien', 'pesanan', 'produksi', 'distribusi', 'stok', 'laporan', 'pengaturan'];
function pageFromHash() {
  const h = (typeof location !== 'undefined' ? location.hash : '').replace('#', '');
  return VALID_PAGES.includes(h) ? h : 'ringkasan';
}

export const useStore = create((set, get) => {
      const me = () => ({
        ...roleById[get().role],
        user: get().userEmail || roleById[get().role]?.user || 'Pengguna',
      });
      let mutationQueue = Promise.resolve();
      const mutate = (fn) => {
        const run = async () => {
          const previous = get().data;
          if (!previous) throw new Error('Online application data is not loaded.');
          const next = structuredClone(previous);
          const out = fn(next);
          await persistOnlineDataChanges(previous, next);
          set({ data: next });
          return out;
        };
        const operation = mutationQueue.then(run);
        mutationQueue = operation.catch(() => undefined);
        return operation;
      };
      const log = (d, text, extra = {}) => {
        d.idSeq = (d.idSeq || 0) + 1;
        d.activity.unshift({ id: `ACT-${d.idSeq}`, ts: nowStr(), by: me().user, role: me().label, text, ...extra });
      };
      const findO = (d, id) => d.orders.find((o) => o.id === id);
      const findP = (d, id) => d.patients.find((p) => p.id === id);
      const hist = (o, text) => o.history.push({ ts: nowStr(), by: me().user, text });
      const newOrderId = (d, date) => {
        d.seq += 1;
        return `ORD-${date.replace(/-/g, '').slice(2)}-${String(d.seq).padStart(4, '0')}`;
      };

      return {
        data: null,
        role: null,
        userEmail: '',
        filters: { date: todayStr(), wardId: 'semua', meal: defaultMeal() },
        page: pageFromHash(),
        panel: null, // {type:'patient'|'order', id}
        orderForm: null, // {patientId?, editId?, meal?, date?}
        modal: null, // {type, orderId}
        sidebarCollapsed: false,
        focus: null, // petunjuk sorot di halaman tujuan

        loadOnlineData: async () => {
          const data = await loadOnlineData();
          set({ data });
          return data;
        },

        // ---------- UI ----------
        setUserProfile: (role, userEmail) => set({ role, userEmail }),
        setFilters: (f) => set({ filters: { ...get().filters, ...f } }),
        go: (page, opts = {}) => {
          const st = { page, panel: opts.keepPanel ? get().panel : null, focus: opts.focus || null };
          if (opts.filters) st.filters = { ...get().filters, ...opts.filters };
          set(st);
          if (typeof location !== 'undefined' && location.hash !== `#${page}`) {
            try {
              history.replaceState(null, '', `#${page}`);
            } catch {
              location.hash = page;
            }
          }
        },
        openPatient: (id, opts = {}) => set({ panel: { type: 'patient', id, ...opts } }),
        openOrder: (id) => set({ panel: { type: 'order', id } }),
        closePanel: () => set({ panel: null }),
        openOrderForm: (opts = {}) => set({ orderForm: opts }),
        closeOrderForm: () => set({ orderForm: null }),
        openModal: (type, orderId, extra = {}) => set({ modal: { type, orderId, ...extra } }),
        closeModal: () => set({ modal: null }),
        toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),

        // ---------- Pasien & asuhan ----------
        saveAsuhan: (pid, section, values) =>
          mutate((d) => {
            const p = findP(d, pid);
            const stamp = { tanggal: todayStr(), petugas: me().user };
            if (section === 'monev') {
              p.asuhan.monev.unshift({ ...values, ...stamp });
            } else if (section === 'asesmen') {
              const prev = p.asuhan.asesmen || {};
              const bbHistory = [...(prev.bbHistory || [])];
              if (values.bb && Number(values.bb) !== Number(prev.bb)) bbHistory.push({ date: todayStr(), bb: Number(values.bb), sumber: 'Penimbangan ulang' });
              p.asuhan.asesmen = { ...prev, ...values, bb: Number(values.bb), tb: Number(values.tb), bbHistory, ...stamp };
            } else if (section === 'intervensi') {
              p.asuhan.intervensi = { ...p.asuhan.intervensi, ...values, energi: Number(values.energi), protein: Number(values.protein), ...stamp };
            } else {
              p.asuhan[section] = { ...p.asuhan[section], ...values, ...stamp };
            }
            p.updatedAt = nowStr();
            const labels = { skrining: 'Hasil skrining', asesmen: 'Asesmen gizi', diagnosis: 'Diagnosis gizi', intervensi: 'Rencana intervensi', monev: 'Monitoring & evaluasi' };
            log(d, `${labels[section]} diperbarui`, { patientId: pid, kind: 'catatan' });
          }),
        setAllergy: (pid, { status, items, other, note }) =>
          mutate((d) => {
            const p = findP(d, pid);
            p.allergy = {
              status,
              items: status === 'ada' ? items : [],
              other: status === 'ada' ? String(other || '').trim() : '',
              note,
              by: me().user,
              at: nowStr(),
            };
            p.updatedAt = nowStr();
            const txt = status === 'ada' ? `Alergi dicatat: ${allergyDescription(p.allergy)}` : status === 'tidak_ada' ? 'Dikaji: tidak ada alergi yang diketahui' : 'Status alergi diubah: belum dikaji';
            log(d, txt, { patientId: pid, kind: 'alergi' });
          }),
        setPuasa: (pid, puasa) =>
          mutate((d) => {
            const p = findP(d, pid);
            p.puasa = puasa ? { ...puasa, by: me().user, at: nowStr() } : null;
            p.updatedAt = nowStr();
            log(d, puasa ? `Status puasa ditetapkan: ${fmtTime(puasa.mulai)}–${fmtTime(puasa.selesai)}${puasa.mulai.slice(0, 10) !== puasa.selesai.slice(0, 10) ? ' (lintas hari)' : ''} (${puasa.alasan})` : 'Status puasa diakhiri', { patientId: pid, kind: 'puasa' });
            // pesanan terdampak yang sudah dalam produksi perlu ditinjau dapur
            d.orders.forEach((o) => {
              if (o.patientId === pid && o.status === 'disetujui' && o.dist !== 'diterima' && o.production !== 'belum' && puasa && isPuasaFor(p, o.date, o.meal)) {
                o.kitchenReview = true;
                hist(o, 'Pasien puasa: porsi dikeluarkan dari kebutuhan aktif, dapur perlu meninjau');
              }
            });
          }),

        // ---------- Pesanan ----------
        /** Membuat/mengubah pesanan. action: 'draf' | 'ajukan' | 'setujui'. Mengembalikan id yang dibuat. */
        saveOrder: (form, action) =>
          mutate((d) => {
            const ids = [];
            const p = findP(d, form.patientId);
            const statusFor = action === 'draf' ? 'draf' : 'menunggu';
            if (form.editId) {
              const o = findO(d, form.editId);
              Object.assign(o, {
                dietId: form.dietId,
                formId: form.formId,
                allergyNote: form.allergyNote,
                serviceNote: form.serviceNote,
                changeReason: form.changeReason || o.changeReason,
                status: statusFor,
                revisionNote: statusFor === 'menunggu' ? o.revisionNote : o.revisionNote,
              });
              hist(o, action === 'draf' ? 'Draf diperbarui' : 'Pesanan diperbarui dan diajukan untuk verifikasi');
              ids.push(o.id);
            } else {
              for (const meal of form.meals) {
                const base = {
                  patientId: p.id,
                  date: form.date,
                  meal,
                  dietId: form.dietId,
                  formId: form.formId,
                  allergyNote: form.allergyNote,
                  serviceNote: form.serviceNote,
                  status: statusFor,
                  version: 1,
                  replacesId: null,
                  replacedById: null,
                  changeReason: '',
                  revisionNote: '',
                  cancelReason: '',
                  createdAt: nowStr(),
                  createdBy: me().user,
                  approvedAt: null,
                  approvedBy: null,
                  production: 'belum',
                  prodAt: null,
                  kitchenReview: false,
                  substitution: null,
                  dist: 'menunggu',
                  holdReason: '',
                  sentAt: null,
                  courier: null,
                  receivedAt: null,
                  receivedBy: null,
                  labelPrintedAt: null,
                  labelValid: true,
                  intake: null,
                  history: [],
                };
                // Pesanan aktif yang sudah disetujui → versi baru
                const approved = d.orders.find((o) => o.patientId === p.id && o.date === form.date && o.meal === meal && o.status === 'disetujui');
                const pendingOpen = d.orders.find((o) => o.patientId === p.id && o.date === form.date && o.meal === meal && ['draf', 'menunggu', 'revisi'].includes(o.status));
                if (pendingOpen) {
                  Object.assign(pendingOpen, { dietId: form.dietId, formId: form.formId, allergyNote: form.allergyNote, serviceNote: form.serviceNote, status: statusFor, changeReason: form.changeReason || pendingOpen.changeReason });
                  hist(pendingOpen, 'Pesanan diperbarui');
                  ids.push(pendingOpen.id);
                  continue;
                }
                const o = { ...base, id: newOrderId(d, form.date) };
                if (approved) {
                  o.version = (approved.version || 1) + 1;
                  o.replacesId = approved.id;
                  o.changeReason = form.changeReason;
                  approved.replacedById = o.id;
                  const what = [];
                  if (approved.dietId !== form.dietId) what.push(`${dietById[approved.dietId].name} → ${dietById[form.dietId].name}`);
                  if (approved.formId !== form.formId) what.push(`${formById[approved.formId].name} → ${formById[form.formId].name}`);
                  hist(approved, `Perubahan diajukan sebagai ${o.id}${approved.production !== 'belum' ? '; produksi sudah dimulai' : ''}`);
                  o.history.push({ ts: nowStr(), by: me().user, text: `Perubahan pesanan (v${o.version})${what.length ? `: ${what.join(', ')}` : ''}. Alasan: ${form.changeReason}` });
                  log(d, `Perubahan pesanan ${MEALS.find((m) => m.id === meal).label.toLowerCase()} diajukan${what.length ? `: ${what.join(', ')}` : ''}`, { patientId: p.id, orderId: o.id, kind: 'diet' });
                } else {
                  o.history.push({ ts: nowStr(), by: me().user, text: action === 'draf' ? 'Draf pesanan disimpan' : 'Pesanan dibuat dan diajukan untuk verifikasi' });
                }
                d.orders.push(o);
                ids.push(o.id);
              }
            }
            return ids;
          }),
        submitOrder: (id) =>
          mutate((d) => {
            const o = findO(d, id);
            o.status = 'menunggu';
            hist(o, 'Diajukan untuk verifikasi');
          }),
        approveOrder: (id) =>
          mutate((d) => {
            const o = findO(d, id);
            const p = findP(d, o.patientId);
            o.status = 'disetujui';
            o.approvedAt = nowStr();
            o.approvedBy = me().user;
            o.revisionNote = '';
            hist(o, 'Pesanan diverifikasi dan disetujui');
            if (o.replacesId) {
              const old = findO(d, o.replacesId);
              old.status = 'diganti';
              old.labelValid = false;
              hist(old, `Digantikan oleh ${o.id} (v${o.version}); label lama tidak berlaku`);
              if (old.production !== 'belum') {
                o.kitchenReview = true;
                hist(o, 'Perlu ditinjau ulang dapur: produksi versi sebelumnya sudah dimulai');
              }
              if (old.dist === 'dalam_pengiriman') hist(o, 'Versi lama sedang dalam pengiriman; tarik kembali di ruangan');
            }
            const changed = p.dietId !== o.dietId || p.formId !== o.formId;
            if (o.date >= todayStr() && changed) {
              log(d, `Diet aktif diubah: ${dietById[p.dietId].name} (${formById[p.formId].name}) → ${dietById[o.dietId].name} (${formById[o.formId].name})`, { patientId: p.id, orderId: o.id, kind: 'diet' });
              p.dietId = o.dietId;
              p.formId = o.formId;
              p.updatedAt = nowStr();
            }
            log(d, `Pesanan ${o.id} disetujui`, { patientId: p.id, orderId: o.id, kind: 'pesanan' });
          }),
        requestRevision: (id, note) =>
          mutate((d) => {
            const o = findO(d, id);
            o.status = 'revisi';
            o.revisionNote = note;
            hist(o, `Dikembalikan untuk revisi: ${note}`);
            log(d, `Pesanan ${o.id} dikembalikan untuk revisi`, { patientId: o.patientId, orderId: o.id, kind: 'pesanan' });
          }),
        cancelOrder: (id, reason) =>
          mutate((d) => {
            const o = findO(d, id);
            o.status = 'dibatalkan';
            o.cancelReason = reason;
            o.labelValid = false;
            hist(o, `Pesanan dibatalkan: ${reason}`);
            if (o.replacesId) {
              const old = findO(d, o.replacesId);
              if (old.replacedById === o.id) old.replacedById = null;
              hist(old, `Perubahan ${o.id} dibatalkan; versi ini tetap berlaku`);
            }
            if (o.production !== 'belum') o.kitchenReview = false;
            log(d, `Pesanan ${o.id} dibatalkan (${reason})`, { patientId: o.patientId, orderId: o.id, kind: 'pesanan' });
          }),
        acknowledgeKitchen: (id) =>
          mutate((d) => {
            const o = findO(d, id);
            o.kitchenReview = false;
            hist(o, 'Perubahan ditinjau dapur');
          }),
        resolveAllergy: (id, slots) =>
          mutate((d) => {
            const o = findO(d, id);
            o.substitution = { slots: { ...(o.substitution?.slots || {}), ...slots }, by: me().user, at: nowStr() };
            if (o.production !== 'belum') o.kitchenReview = true;
            hist(o, 'Komponen menu diganti karena alergi pasien');
            log(d, `Konflik alergi diselesaikan pada ${o.id}`, { patientId: o.patientId, orderId: o.id, kind: 'alergi' });
          }),

        // ---------- Produksi ----------
        setProduction: (ids, status) =>
          mutate((d) => {
            const moved = [];
            ids.forEach((id) => {
              const o = findO(d, id);
              if (!o || o.status !== 'disetujui') return;
              if (status === 'disiapkan' && o.production === 'belum') moved.push(o);
              if (status === 'siap' && o.production === 'belum') moved.push(o);
            });

            const projectedBatches = new Map(
              d.stock.map((item) => [item.id, (item.batches || []).map((batch) => ({ ...batch }))]),
            );
            const consumptionPlan = [];
            const short = new Set();
            const byDate = new Map();
            moved.forEach((order) => {
              if (!byDate.has(order.date)) byDate.set(order.date, []);
              byDate.get(order.date).push(order);
            });
            [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).forEach(([date, orders]) => {
              ingredientNeeds(d, orders).filter((need) => need.ok).forEach((need) => {
                const item = d.stock.find((stockItem) => stockItem.id === need.itemId);
                const batches = projectedBatches.get(need.itemId);
                if (!item || !batches) {
                  short.add(stockMetaById[need.itemId].name);
                  return;
                }
                const quantity = Math.round(need.qty * 1000) / 1000;
                const plan = planBatchConsumption(batches, quantity, date);
                if (plan.shortage > 0) {
                  short.add(stockMetaById[need.itemId].name);
                  return;
                }
                plan.allocations.forEach((allocation) => {
                  const batch = batches.find((candidate) => candidate.id === allocation.batchId);
                  batch.qty = Math.round((batch.qty - allocation.qty) * 1000) / 1000;
                });
                consumptionPlan.push({ date, itemId: need.itemId, portions: need.portions, allocations: plan.allocations });
              });
            });
            if (short.size) return { moved: 0, short: [...short] };

            ids.forEach((id) => {
              const o = findO(d, id);
              if (!o || o.status !== 'disetujui' || o.production === status) return;
              o.production = status;
              o.prodAt = nowStr();
              if (status === 'siap' && o.kitchenReview) o.kitchenReview = false;
              hist(o, status === 'disiapkan' ? 'Mulai disiapkan dapur' : status === 'siap' ? 'Makanan siap dikirim' : 'Status produksi dikembalikan');
            });
            consumptionPlan.forEach((entry) => {
              const item = d.stock.find((stockItem) => stockItem.id === entry.itemId);
              entry.allocations.forEach((allocation) => {
                const batch = item.batches.find((candidate) => candidate.id === allocation.batchId);
                batch.qty = Math.round((batch.qty - allocation.qty) * 1000) / 1000;
                d.idSeq += 1;
                d.stockLog.push({
                  id: `LOG-U${d.idSeq}`,
                  ts: nowStr(),
                  itemId: entry.itemId,
                  type: 'keluar',
                  qty: allocation.qty,
                  note: `Pemakaian produksi (${entry.portions} porsi)`,
                  by: me().user,
                  batchId: batch.id,
                  batch: batch.batch,
                });
              });
              item.qty = sumStockBatches(item.batches);
            });
            if (moved.length) log(d, `${moved.length} porsi mulai diproduksi; stok bahan dikurangi sesuai resep`, { kind: 'produksi' });
            return { moved: moved.length, short: [] };
          }),

        // ---------- Distribusi ----------
        startDelivery: (ids) =>
          mutate((d) => {
            let n = 0;
            ids.forEach((id) => {
              const o = findO(d, id);
              if (o.production !== 'siap' || o.dist === 'diterima' || o.dist === 'dalam_pengiriman') return;
              o.dist = 'dalam_pengiriman';
              o.sentAt = nowStr();
              o.courier = me().user;
              hist(o, 'Pengiriman dimulai');
              n++;
            });
            return n;
          }),
        confirmReceived: (id, receiver) =>
          mutate((d) => {
            const o = findO(d, id);
            o.dist = 'diterima';
            o.receivedAt = nowStr();
            o.receivedBy = receiver;
            if (!o.sentAt) o.sentAt = nowStr();
            if (!o.courier) o.courier = me().user;
            hist(o, `Diterima di ruangan oleh ${receiver}; identitas pasien dicocokkan`);
            log(d, `Makanan ${o.id} diterima di ruangan`, { patientId: o.patientId, orderId: o.id, kind: 'distribusi' });
          }),
        holdDelivery: (id, reason) =>
          mutate((d) => {
            const o = findO(d, id);
            o.dist = 'ditahan';
            o.holdReason = reason;
            hist(o, `Pengiriman ditahan: ${reason}`);
            log(d, `Pengiriman ${o.id} ditahan: ${reason}`, { patientId: o.patientId, orderId: o.id, kind: 'distribusi' });
          }),
        // A tray still on its way when its order was replaced or cancelled: the courier confirms it was taken back.
        confirmRecall: (id) =>
          mutate((d) => {
            const o = findO(d, id);
            if (o.dist !== 'dalam_pengiriman' || o.status === 'disetujui') return;
            o.dist = 'ditarik';
            o.recalledAt = nowStr();
            hist(o, 'Baki versi lama ditarik kembali dari ruangan');
            log(d, `Baki ${o.id} ditarik kembali`, { patientId: o.patientId, orderId: o.id, kind: 'distribusi' });
          }),
        releaseHold: (id) =>
          mutate((d) => {
            const o = findO(d, id);
            o.dist = 'menunggu';
            o.holdReason = '';
            hist(o, 'Penahanan pengiriman dilepas');
          }),
        recordIntake: (id, intake) =>
          mutate((d) => {
            const o = findO(d, id);
            o.intake = { ...intake, by: me().user, at: nowStr() };
            hist(o, `Asupan dicatat (${intake.method === 'visual' ? 'estimasi visual' : 'penimbangan sisa'})`);
            const p = findP(d, o.patientId);
            p.updatedAt = nowStr();
            log(d, `Asupan ${MEALS.find((m) => m.id === o.meal).label.toLowerCase()} dicatat`, { patientId: o.patientId, orderId: o.id, kind: 'asupan' });
          }),
        markLabelPrinted: (id) =>
          mutate((d) => {
            const o = findO(d, id);
            o.labelPrintedAt = nowStr();
            hist(o, 'Label makanan dicetak');
          }),

        // ---------- Stok ----------
        stockMove: (itemId, { type, qty, note, batch, exp, batchId }) =>
          mutate((d) => {
            const item = d.stock.find((s) => s.id === itemId);
            const q = Number(qty);
            if (!item || !Number.isFinite(q) || q <= 0) throw new Error('Jumlah mutasi stok tidak valid.');
            item.batches ||= [];
            let selectedBatch;
            if (type === 'masuk') {
              if (!batch?.trim()) throw new Error('Nomor batch wajib diisi.');
              d.idSeq += 1;
              selectedBatch = {
                id: `LOT-${d.idSeq}`,
                itemId,
                batch: batch.trim(),
                exp: exp || null,
                qty: q,
                receivedAt: nowStr(),
              };
              item.batches.push(selectedBatch);
            } else {
              selectedBatch = item.batches.find((candidate) => candidate.id === batchId);
              if (!selectedBatch) throw new Error('Pilih batch stok yang akan dikurangi.');
              if (q > selectedBatch.qty) throw new Error(`Jumlah melebihi saldo batch ${selectedBatch.batch}.`);
              selectedBatch.qty = Math.round((selectedBatch.qty - q) * 1000) / 1000;
            }
            item.qty = sumStockBatches(item.batches);
            d.idSeq += 1;
            d.stockLog.push({
              id: `LOG-M${d.idSeq}`,
              ts: nowStr(),
              itemId,
              type,
              qty: q,
              note,
              by: me().user,
              batchId: selectedBatch.id,
              batch: selectedBatch.batch,
            });
            log(d, `Stok ${item.name} ${type === 'masuk' ? 'masuk' : 'keluar'} ${q.toLocaleString('id-ID')} ${item.unit}`, { kind: 'stok' });
          }),
        stockReceiveBatch: ({ batch, note, items }) =>
          mutate((d) => {
            const batchName = String(batch || '').trim();
            const description = String(note || '').trim();
            if (!batchName) throw new Error('Nama batch wajib diisi.');
            if (!description) throw new Error('Keterangan penerimaan wajib diisi.');
            if (!Array.isArray(items) || items.length === 0) throw new Error('Tambahkan jumlah untuk minimal satu bahan.');

            const today = todayStr();
            const receivedAt = nowStr();
            const seen = new Set();
            items.forEach((entry) => {
              const item = d.stock.find((candidate) => candidate.id === entry.itemId);
              const qty = Number(entry.qty);
              if (!item || seen.has(entry.itemId)) throw new Error('Daftar bahan penerimaan tidak valid.');
              if (!Number.isFinite(qty) || qty <= 0) throw new Error(`Jumlah masuk ${item.name} harus lebih dari 0.`);
              if (WHOLE_UNITS.includes(item.unit) && !Number.isInteger(qty)) throw new Error(`Satuan ${item.unit} harus bilangan bulat.`);
              if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.exp) || entry.exp < today) {
                throw new Error(`Tanggal kedaluwarsa ${item.name} tidak valid atau sudah lewat.`);
              }
              seen.add(entry.itemId);
            });

            const user = me().user;
            items.forEach((entry) => {
              const item = d.stock.find((candidate) => candidate.id === entry.itemId);
              const qty = Number(entry.qty);
              item.batches ||= [];
              d.idSeq += 1;
              const lot = {
                id: `LOT-${d.idSeq}`,
                itemId: item.id,
                batch: batchName,
                exp: entry.exp,
                qty,
                receivedAt,
              };
              item.batches.push(lot);
              item.qty = sumStockBatches(item.batches);
              d.idSeq += 1;
              d.stockLog.push({
                id: `LOG-M${d.idSeq}`,
                ts: receivedAt,
                itemId: item.id,
                type: 'masuk',
                qty,
                note: description,
                by: user,
                batchId: lot.id,
                batch: lot.batch,
              });
            });
            log(d, `Penerimaan batch ${batchName} dicatat untuk ${items.length} bahan`, { kind: 'stok' });
            return { batch: batchName, itemCount: items.length };
          }),
        disposeExpiredStock: () =>
          mutate((d) => {
            const expired = expiredStockBatches(d.stock, todayStr());
            const affectedItems = new Set();
            expired.forEach((entry) => {
              const item = d.stock.find((candidate) => candidate.id === entry.itemId);
              const batch = item.batches.find((candidate) => candidate.id === entry.id);
              const qty = Number(batch.qty);
              batch.qty = 0;
              affectedItems.add(item.id);
              d.idSeq += 1;
              d.stockLog.push({
                id: `LOG-M${d.idSeq}`,
                ts: nowStr(),
                itemId: item.id,
                type: 'keluar',
                qty,
                note: 'Dibuang (kedaluwarsa)',
                by: me().user,
                batchId: batch.id,
                batch: batch.batch,
              });
            });
            affectedItems.forEach((itemId) => {
              const item = d.stock.find((candidate) => candidate.id === itemId);
              item.qty = sumStockBatches(item.batches);
            });
            if (expired.length) {
              log(d, `${expired.length} batch kedaluwarsa dibuang dari ${affectedItems.size} bahan`, { kind: 'stok' });
            }
            return { batchCount: expired.length, itemCount: affectedItems.size };
          }),
      };
    });

export const useMe = () => useStore((s) => ({ ...roleById[s.role], user: s.userEmail }));
export const useCan = (perm) => useStore((s) => CAN[perm].includes(s.role));

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    const h = location.hash.replace('#', '');
    if (VALID_PAGES.includes(h) && useStore.getState().page !== h) useStore.setState({ page: h, panel: null });
  });
}
