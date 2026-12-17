import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { X, Search, AlertTriangle, Repeat2, MoonStar, Info, Clock } from 'lucide-react';
import { useStore, CAN } from '../store.js';
import { Field, AllergyFlag, PuasaFlag, useDirtyGuard, Sep } from './ui.jsx';
import { DIETS, FORMS, MEALS } from '../data/master.js';
import { wardById, dietById, formById, isPuasaFor, conflictSlots, allergenById, allergyDescription, otherAllergenText } from '../lib/logic.js';
import { todayStr, fmtDate, nowStr } from '../lib/date.js';

// Specific default allergy note so the kitchen sees what to avoid.
const allergyDefault = (pt) => {
  const details = allergyDescription(pt?.allergy);
  return details ? `Hindari ${details.toLowerCase()}.` : '';
};
import { DISHES } from '../data/master.js';
import { runOnlineAction } from '../lib/runOnlineAction.js';

export default function OrderForm() {
  const opts = useStore((s) => s.orderForm);
  const data = useStore((s) => s.data);
  const role = useStore((s) => s.role);
  const filters = useStore((s) => s.filters);
  const close = useStore((s) => s.closeOrderForm);
  const saveOrder = useStore((s) => s.saveOrder);
  const approveOrder = useStore((s) => s.approveOrder);
  const openOrder = useStore((s) => s.openOrder);
  const editing = opts.editId ? data.orders.find((o) => o.id === opts.editId) : null;
  const source = editing || (opts.fromOrderId ? data.orders.find((o) => o.id === opts.fromOrderId) : null);
  const initPatient = opts.patientId ? data.patients.find((p) => p.id === opts.patientId) : null;

  const init = useMemo(
    () => ({
      patientId: source?.patientId || opts.patientId || '',
      date: source?.date || opts.date || (filters.date >= todayStr() ? filters.date : todayStr()),
      meals: source ? [source.meal] : opts.meals || [filters.meal === 'semua' ? 'siang' : filters.meal],
      dietId: source?.dietId || initPatient?.dietId || '',
      formId: source?.formId || initPatient?.formId || '',
      allergyNote: source?.allergyNote ?? allergyDefault(initPatient),
      serviceNote: source?.serviceNote || '',
      changeReason: editing?.changeReason || '',
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [v, setV] = useState(init);
  const [errors, setErrors] = useState({});
  const [pq, setPq] = useState('');
  const dirty = JSON.stringify(v) !== JSON.stringify(init);
  const [guard, guardDialog] = useDirtyGuard(dirty);
  const p = data.patients.find((x) => x.id === v.patientId);
  const canVerify = CAN.verify.includes(role);

  const patientsList = useMemo(() => {
    const q = pq.trim().toLowerCase();
    return data.patients.filter((x) => !q || x.name.toLowerCase().includes(q) || x.rm.replace(/-/g, '').includes(q.replace(/-/g, '')));
  }, [data.patients, pq]);

  // Pesanan yang sudah ada untuk waktu makan terpilih
  const perMeal = v.meals.map((meal) => {
    const approved = p && data.orders.find((o) => o.patientId === p.id && o.date === v.date && o.meal === meal && o.status === 'disetujui');
    const open = p && data.orders.find((o) => o.patientId === p.id && o.date === v.date && o.meal === meal && ['draf', 'menunggu', 'revisi'].includes(o.status) && o.id !== editing?.id);
    return { meal, approved, open, puasa: p && isPuasaFor(p, v.date, meal) };
  });
  const replacing = !editing && perMeal.some((m) => m.approved && !m.open);
  const needReason = replacing || !!editing?.replacesId;
  const prodStarted = perMeal.filter((m) => m.approved && m.approved.production !== 'belum');
  const received = perMeal.filter((m) => m.approved && m.approved.dist === 'diterima');
  const conflicts = p && v.formId ? v.meals.flatMap((meal) => conflictSlots(data, { date: v.date, meal, formId: v.formId, substitution: null }, p).map((c) => ({ ...c, meal }))) : [];

  const nowTime = nowStr().slice(11);
  const lateMeals = v.date === todayStr() ? MEALS.filter((m) => v.meals.includes(m.id) && nowTime > m.batas) : [];
  const set = (k, val) => setV((prev) => ({ ...prev, [k]: val }));
  const selectPatient = (id) => {
    const np = data.patients.find((x) => x.id === id);
    setV((prev) => ({ ...prev, patientId: id, dietId: np?.dietId || prev.dietId, formId: np?.formId || prev.formId, allergyNote: allergyDefault(np) }));
  };
  const toggleMeal = (m) => !editing && !opts.fromOrderId && set('meals', v.meals.includes(m) ? v.meals.filter((x) => x !== m) : MEALS.map((x) => x.id).filter((x) => x === m || v.meals.includes(x)));

  const validate = () => {
    const e = {};
    if (!v.patientId) e.patientId = 'Pilih pasien.';
    if (!v.date) e.date = 'Isi tanggal pelayanan.';
    else if (v.date < todayStr()) e.date = 'Tanggal pelayanan sudah lewat.';
    if (!v.meals.length) e.meals = 'Pilih minimal satu waktu makan.';
    if (!v.dietId) e.dietId = 'Pilih jenis diet.';
    if (!v.formId) e.formId = 'Pilih bentuk makanan.';
    if (received.length) e.meals = `Makanan ${received.map((m) => MEALS.find((x) => x.id === m.meal).label.toLowerCase()).join(', ')} sudah diterima pasien; perubahan tidak dapat diterapkan.`;
    if (needReason && v.changeReason.trim().length < 5) e.changeReason = 'Tuliskan alasan perubahan pesanan.';
    if (p?.allergy.status === 'ada' && !v.allergyNote.trim()) e.allergyNote = 'Pasien memiliki alergi; isi catatan alergi.';
    if (replacing) {
      perMeal.forEach((m) => {
        if (m.approved && m.approved.dietId === v.dietId && m.approved.formId === v.formId && (m.approved.serviceNote || '') === v.serviceNote) e.dietId = 'Tidak ada perubahan dibanding pesanan yang berlaku.';
      });
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (action) => {
    if (!validate()) {
      toast.error('Formulir belum lengkap. Periksa isian yang ditandai.');
      return;
    }
    const saved = await runOnlineAction(() => saveOrder({ ...v, editId: editing?.id }, action));
    if (!saved.ok) return;
    const ids = saved.value;
    if (action === 'setujui') {
      for (const id of ids) {
        const approved = await runOnlineAction(() => approveOrder(id));
        if (!approved.ok) return;
      }
    }
    const msg = action === 'draf' ? 'Draf pesanan disimpan' : action === 'setujui' ? `${ids.length} pesanan disetujui` : `${ids.length} pesanan diajukan untuk verifikasi`;
    toast.success(msg);
    close();
    if (ids[0]) openOrder(ids[0]);
  };

  const title = editing ? `Ubah ${editing.status === 'draf' ? 'draf' : 'pesanan'} ${editing.id}` : opts.fromOrderId ? 'Ubah pesanan diet' : 'Pesanan diet baru';

  return (
    <>
      <div className="drawer-scrim" onClick={() => guard(close)} />
      <aside className="drawer form" role="dialog" aria-modal="true" aria-labelledby="of-title">
        <div className="drawer-h">
          <div className="col" style={{ flex: 1 }}>
            <h2 id="of-title" style={{ fontSize: 'var(--fs-lg)' }}>{title}</h2>
            <span className="small muted">Kolom bertanda * wajib diisi</span>
          </div>
          <button className="btn ghost icon" onClick={() => guard(close)} aria-label="Tutup formulir">
            <X size={18} />
          </button>
        </div>
        <form className="drawer-b col gap16" onSubmit={(e) => { e.preventDefault(); submit('ajukan'); }} noValidate>
          {/* Pasien */}
          <Field label="Pasien" required error={errors.patientId} htmlFor="of-p">
            {source || opts.patientId ? (
              <div className="note">
                <b>{p?.name}</b><span className="muted"><Sep />{p?.rm}<Sep />{p && wardById[p.wardId].name} {p?.bed}</span>
              </div>
            ) : (
              <div className="col gap4">
                <div className="search" style={{ maxWidth: 'none' }}>
                  <Search size={15} aria-hidden />
                  <input id="of-p" className="input" placeholder="Cari nama atau No. RM" value={pq} onChange={(e) => setPq(e.target.value)} aria-label="Cari nama atau No. RM pasien" />
                </div>
                {patientsList.length === 0 && <div className="note muted">Tidak ada pasien yang cocok.</div>}
                {patientsList.length > 0 && (
                  <div className="patient-results" role="group" aria-label="Hasil pencarian pasien">
                    {patientsList.map((x) => (
                      <button
                        key={x.id}
                        type="button"
                        className="patient-option"
                        aria-pressed={v.patientId === x.id}
                        onClick={() => selectPatient(x.id)}
                      >
                        <span className="patient-option-name">{x.name}</span>
                        <span className="patient-option-meta">{x.rm}<Sep />{wardById[x.wardId].name} {x.bed}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Field>
          {p && (
            <div className="row wrap" style={{ gap: 6, marginTop: -8 }}>
              <AllergyFlag allergy={p.allergy} />
              <PuasaFlag puasa={p.puasa} />
            </div>
          )}
          {p && otherAllergenText(p.allergy) && (
            <div className="callout amber" style={{ marginTop: -6 }}>
              <Info size={16} />
              <div>
                <div className="callout-t">Alergen tambahan perlu diperiksa manual</div>
                {otherAllergenText(p.allergy)}. Alergen teks bebas belum dicocokkan otomatis dengan resep menu.
              </div>
            </div>
          )}

          {/* Jadwal */}
          <div className="grid2">
            <Field label="Tanggal pelayanan" required error={errors.date} htmlFor="of-d">
              <input id="of-d" type="date" className={`input ${errors.date ? 'invalid' : ''}`} value={v.date} min={todayStr()} disabled={!!source} onChange={(e) => set('date', e.target.value)} />
            </Field>
            <Field label="Waktu makan (bisa lebih dari satu)" required error={errors.meals}>
              <div className="chips" role="group" aria-label="Waktu makan">
                {MEALS.map((m) => (
                  <button key={m.id} type="button" className="chip-toggle" aria-pressed={v.meals.includes(m.id)} disabled={!!source && !v.meals.includes(m.id)} onClick={() => toggleMeal(m.id)}>
                    {m.label}
                  </button>
                ))}
              </div>
            </Field>
          </div>
          <div className="xs muted" style={{ marginTop: -8 }}>
            Berlaku: {fmtDate(v.date, { weekday: true })}<Sep />{v.meals.length ? v.meals.map((m) => MEALS.find((x) => x.id === m).label).join(', ') : '—'}
          </div>

          {!editing && perMeal.some((m) => m.open) && (
            <div className="callout primary">
              <Info size={16} />
              <div>
                <div className="callout-t">Sudah ada pesanan untuk waktu makan ini</div>
                {perMeal.filter((m) => m.open).map((m) => (
                  <div key={m.meal}>{MEALS.find((x) => x.id === m.meal).label}: {m.open.id} ({m.open.status === 'draf' ? 'Draf' : m.open.status === 'revisi' ? 'Perlu revisi' : 'Menunggu verifikasi'})</div>
                ))}
                <div className="small mt4">Menyimpan akan memperbarui pesanan tersebut, bukan membuat yang baru.</div>
              </div>
            </div>
          )}
          {lateMeals.length > 0 && (
            <div className="callout amber">
              <Clock size={16} />
              <div>
                Batas terima {lateMeals.map((m) => `makan ${m.label.toLowerCase()} (${m.batas})`).join(', ')} sudah lewat. Konfirmasi dengan dapur sebelum mengajukan.
              </div>
            </div>
          )}
          {perMeal.some((m) => m.puasa) && (
            <div className="callout amber">
              <MoonStar size={16} />
              <div>
                <div className="callout-t">Pasien puasa pada waktu makan terpilih</div>
                Pesanan {perMeal.filter((m) => m.puasa).map((m) => MEALS.find((x) => x.id === m.meal).label.toLowerCase()).join(', ')} dapat disimpan, tetapi tidak disiapkan dan tidak dikirim selama puasa.
              </div>
            </div>
          )}

          {/* Diet */}
          <Field label="Jenis diet" required error={errors.dietId} htmlFor="of-diet">
            <select id="of-diet" className={`select ${errors.dietId ? 'invalid' : ''}`} value={v.dietId} onChange={(e) => set('dietId', e.target.value)}>
              <option value="">Pilih jenis diet</option>
              {DIETS.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </Field>
          {v.dietId && <div className="xs muted" style={{ marginTop: -10 }}>{dietById[v.dietId].note}</div>}

          <Field label="Bentuk makanan" required error={errors.formId}>
            <div className="seg" role="group" aria-label="Bentuk makanan">
              {FORMS.map((f) => (
                <button key={f.id} type="button" aria-pressed={v.formId === f.id} onClick={() => set('formId', f.id)}>
                  {f.name}
                </button>
              ))}
            </div>
          </Field>

          <Field label="Catatan alergi / pembatasan" required={p?.allergy.status === 'ada'} error={errors.allergyNote} htmlFor="of-al" hint="Tulis alergen atau pantangan yang perlu dihindari dapur.">
            <input id="of-al" className={`input ${errors.allergyNote ? 'invalid' : ''}`} value={v.allergyNote} onChange={(e) => set('allergyNote', e.target.value)} placeholder="Mis. hindari telur dan olahannya" />
          </Field>
          {conflicts.length > 0 && (
            <div className="callout red" style={{ marginTop: -6 }}>
              <AlertTriangle size={16} />
              <div>
                <div className="callout-t">Menu standar mengandung alergen pasien</div>
                {conflicts.map((c, i) => (
                  <div key={i}>
                    {MEALS.find((x) => x.id === c.meal).label}: {DISHES[c.dish].name} ({c.allergens.map((a) => allergenById[a].name).join(', ')})
                  </div>
                ))}
                <div className="xs mt4">Setelah disetujui, tentukan komponen pengganti di detail pesanan. Pengiriman ditahan sampai konflik diselesaikan.</div>
              </div>
            </div>
          )}

          <Field label="Catatan pelayanan" htmlFor="of-sn" hint="Mis. preferensi penyajian, alat makan khusus">
            <textarea id="of-sn" className="textarea" value={v.serviceNote} onChange={(e) => set('serviceNote', e.target.value)} />
          </Field>

          {needReason && (
            <>
              <div className="callout amber">
                <Repeat2 size={16} />
                <div>
                  <div className="callout-t">Perubahan atas pesanan yang sudah disetujui</div>
                  Versi baru akan menunggu verifikasi. Sampai disetujui, versi lama tetap berlaku (tidak ada porsi ganda).
                  {prodStarted.length > 0 && <div className="mt4"><b>Produksi sudah dimulai.</b> Setelah disetujui, dapur diminta meninjau ulang dan label lama tidak berlaku.</div>}
                </div>
              </div>
              <Field label="Alasan perubahan" required error={errors.changeReason} htmlFor="of-cr">
                <textarea id="of-cr" className={`textarea ${errors.changeReason ? 'invalid' : ''}`} value={v.changeReason} onChange={(e) => set('changeReason', e.target.value)} placeholder="Mis. instruksi DPJP, kondisi pasien" />
              </Field>
              {perMeal.filter((m) => m.approved).map((m) => (
                <div key={m.meal} className="small ink2">
                  {MEALS.find((x) => x.id === m.meal).label} berlaku: {m.approved.id}<Sep />{dietById[m.approved.dietId].name}, {formById[m.approved.formId].name}
                </div>
              ))}
            </>
          )}
          {editing?.status === 'revisi' && editing.revisionNote && (
            <div className="callout red">
              <AlertTriangle size={16} />
              <div>
                <div className="callout-t">Catatan revisi</div>
                {editing.revisionNote}
              </div>
            </div>
          )}
          <button type="submit" hidden />
        </form>
        <div className="drawer-f">
          <button className="btn" onClick={() => submit('draf')} disabled={needReason && !editing}>Simpan draf</button>
          <span className="spacer" />
          <button className="btn" onClick={() => submit('ajukan')}>Ajukan verifikasi</button>
          {canVerify && (
            <button className="btn primary" onClick={() => submit('setujui')}>
              Setujui pesanan
            </button>
          )}
        </div>
      </aside>
      {guardDialog}
    </>
  );
}
