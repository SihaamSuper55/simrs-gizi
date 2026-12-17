import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { X, Plus, ShieldQuestion, MoonStar, Check, ChevronDown, Lock, ClipboardList, AlertTriangle } from 'lucide-react';
import { useStore, CAN, CAN_REASON } from '../store.js';
import { AllergyFlag, PuasaFlag, Field, Modal, Kv, OrderStatus, DistStatus, useDirtyGuard, ConfirmDialog, Drawer, EmptyState, Sep } from './ui.jsx';
import { ALLERGENS, MEALS } from '../data/master.js';
import { dietById, formById, wardById, followUpStatus, distState, intakeAvg, mealById } from '../lib/logic.js';
import { age, fmtDate, fmtTs, todayStr, nowStr, addDays, parseTs } from '../lib/date.js';
import { runOnlineAction } from '../lib/runOnlineAction.js';

const STEPS = [
  { id: 'skrining', label: 'Skrining' },
  { id: 'asesmen', label: 'Asesmen' },
  { id: 'diagnosis', label: 'Diagnosis' },
  { id: 'intervensi', label: 'Intervensi' },
  { id: 'monev', label: 'Monev' },
];

function stepDone(p, id) {
  const a = p.asuhan;
  if (id === 'skrining') return a.skrining?.hasil && a.skrining.hasil !== 'belum';
  if (id === 'asesmen') return !!a.asesmen?.tanggal;
  if (id === 'diagnosis') return !!a.diagnosis?.teks;
  if (id === 'intervensi') return !!a.intervensi?.tanggal;
  if (id === 'monev') return a.monev.length > 0;
  return false;
}

export default function PatientPanel() {
  const panel = useStore((s) => s.panel);
  const data = useStore((s) => s.data);
  const role = useStore((s) => s.role);
  const close = useStore((s) => s.closePanel);
  const openOrder = useStore((s) => s.openOrder);
  const openOrderForm = useStore((s) => s.openOrderForm);
  const p = data.patients.find((x) => x.id === panel.id);
  const [tab, setTab] = useState('asuhan');
  const [step, setStep] = useState(panel.step || (stepDone(p, 'skrining') ? 'asesmen' : 'skrining'));
  const [dirty, setDirty] = useState(false);
  const [guard, guardDialog] = useDirtyGuard(dirty);
  const [modal, setModal] = useState(null);

  useEffect(() => {
    setStep(panel.step || 'skrining');
    setTab('asuhan');
    setDirty(false);
  }, [panel.id, panel.step]);

  if (!p) return null;
  // Fast still running or scheduled; an ended fast is history only.
  const puasaActive = Boolean(p.puasa && p.puasa.selesai > nowStr());
  const canEdit = CAN.asuhan.includes(role);
  const canOrder = CAN.order.includes(role);
  const today = todayStr();
  const todays = MEALS.map((m) => {
    const list = data.orders.filter((o) => o.patientId === p.id && o.date === today && o.meal === m.id && o.status !== 'dibatalkan');
    const current = list.find((o) => o.status === 'disetujui') || list.find((o) => ['menunggu', 'revisi', 'draf'].includes(o.status));
    const pending = list.find((o) => o.status === 'menunggu' && o.replacesId);
    return { meal: m, order: current, pending };
  });
  const f = followUpStatus(p);

  return (
    <Drawer onClose={() => guard(close)} label={`Detail pasien ${p.name}`}>
      <div className="drawer-h">
        <div className="col" style={{ flex: 1 }}>
          <div className="xs muted">Detail pasien</div>
          <h2 style={{ fontSize: 'var(--fs-lg)', lineHeight: 1.25, overflowWrap: 'anywhere' }}>{p.name}</h2>
          <div className="small ink2">
            No. RM <b>{p.rm}</b><Sep />{p.sex === 'L' ? 'Laki-laki' : 'Perempuan'}<Sep />{age(p.birth, today)}
          </div>
        </div>
        <button className="btn ghost icon" onClick={() => guard(close)} aria-label="Tutup panel">
          <X size={18} />
        </button>
      </div>
      <div className="drawer-b">
        <div className="row wrap" style={{ gap: 6 }}>
          <AllergyFlag allergy={p.allergy} size="lg" />
          <PuasaFlag puasa={p.puasa} size="lg" />
        </div>
        {p.allergy.status === 'belum_dikaji' && (
          <div className="callout amber mt8">
            <ShieldQuestion size={16} />
            <div>Pasien belum pernah ditanya soal alergi. Konfirmasi dengan pasien atau keluarga sebelum makanan disajikan.</div>
          </div>
        )}
        {puasaActive && (
          <div className="callout amber mt8">
            <MoonStar size={16} />
            <div>
              <div className="callout-t">Puasa: {p.puasa.alasan}</div>
              Berlaku {fmtTs(p.puasa.mulai)} sampai {fmtTs(p.puasa.selesai)}. Makanan pada rentang ini tidak dikirim ke pasien. Ditetapkan oleh {p.puasa.by}.
            </div>
          </div>
        )}

        <div className="mt16">
          <Kv
            items={[
              ['Tanggal lahir', fmtDate(p.birth)],
              ['Lokasi perawatan', `Bangsal ${wardById[p.wardId].name} (${wardById[p.wardId].desc}) · TT ${p.bed}`],
              ['Masuk rawat', fmtDate(p.admitDate)],
              ['Diet aktif', <b key="d">{dietById[p.dietId].name}</b>],
              ['Bentuk makanan', formById[p.formId].name],
              ['Penanggung jawab', p.pj],
              ['Tindak lanjut', f.id === 'ulang' ? 'Skrining ulang' : f.label],
            ]}
          />
        </div>

        {(canOrder || CAN.clinical.includes(role)) && <div className="row wrap mt12">
          {canOrder && <button className="btn primary sm" onClick={() => guard(() => openOrderForm({ patientId: p.id }))}>
            <Plus size={15} /> Buat pesanan diet
          </button>}
          {CAN.clinical.includes(role) && <button className="btn sm" onClick={() => setModal('alergi')}>
            {p.allergy.status === 'belum_dikaji' ? 'Kaji alergi' : 'Perbarui alergi'}
          </button>}
          {CAN.clinical.includes(role) && <button className="btn sm" onClick={() => setModal('puasa')}>
            {puasaActive ? 'Ubah status puasa' : 'Atur puasa'}
          </button>}
        </div>}
        {!canOrder && <div className="xs muted mt12">{CAN.clinical.includes(role) ? CAN_REASON.order : 'Pesanan, alergi, dan puasa dikelola Dietisien atau Kepala Instalasi Gizi. Anda dapat melihat data pasien.'}</div>}

        <div className="section-title mt16">Pesanan hari ini</div>
        <div className="table-wrap mt8">
          <table className="tbl compact">
            <tbody>
              {todays.map(({ meal, order, pending }) => (
                <tr key={meal.id} className={order ? 'clickable' : ''} onClick={() => order && guard(() => openOrder(order.id))} tabIndex={order ? 0 : -1} onKeyDown={(e) => order && e.key === 'Enter' && openOrder(order.id)}>
                  <td style={{ width: 64 }} className="strong">{meal.label}</td>
                  <td>
                    {order ? (
                      <div className="col" style={{ gap: 2 }}>
                        <span className="small">
                          {dietById[order.dietId].name}<Sep />{formById[order.formId].name}
                          {pending && <span className="muted"> → perubahan menunggu verifikasi</span>}
                        </span>
                      </div>
                    ) : (
                      <span className="muted small">Belum ada pesanan</span>
                    )}
                  </td>
                  <td className="r">{order ? order.status === 'disetujui' ? <DistStatus state={distState(data, order, p)} /> : <OrderStatus status={order.status} /> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="tabs mt16" role="tablist" aria-label="Detail pasien">
          <button role="tab" aria-selected={tab === 'asuhan'} onClick={() => guard(() => setTab('asuhan'))}>Asuhan gizi</button>
          <button role="tab" aria-selected={tab === 'riwayat'} onClick={() => guard(() => { setDirty(false); setTab('riwayat'); })}>Riwayat</button>
        </div>

        {tab === 'asuhan' ? (
          <div className="mt12">
            <div className="stepper" role="tablist" aria-label="Langkah asuhan gizi">
              {STEPS.map((s, i) => {
                const done = stepDone(p, s.id);
                // Not at risk at screening: later steps are not required (still editable).
                const skip = !done && s.id !== 'skrining' && p.asuhan.skrining?.hasil === 'tidak';
                return (
                  <button
                    key={s.id}
                    role="tab"
                    aria-selected={step === s.id}
                    className={`step ${done ? 'done' : skip ? 'skip' : 'todo'}`}
                    onClick={() => guard(() => { setDirty(false); setStep(s.id); })}
                  >
                    <span className="step-name">{s.label}</span>
                    <span className="step-top">
                      <span className="step-dot">{done ? <Check size={11} strokeWidth={3} /> : <span style={{ fontSize: 10, fontWeight: 700 }}>{i + 1}</span>}</span>
                      {done ? 'Tercatat' : skip ? 'Tidak perlu' : 'Belum'}
                    </span>
                  </button>
                );
              })}
            </div>
            {!canEdit && (
              <div className="callout gray mt12">
                <Lock size={15} />
                <div>{CAN_REASON.asuhan} Anda melihat data dalam mode baca.</div>
              </div>
            )}
            <div className="mt12">
              <StepForm key={`${p.id}-${step}`} p={p} step={step} canEdit={canEdit} setDirty={setDirty} data={data} onOpenOrderForm={() => guard(() => openOrderForm({ patientId: p.id }))} />
            </div>
          </div>
        ) : (
          <History p={p} data={data} />
        )}
      </div>
      {guardDialog}
      {modal === 'alergi' && <AllergyModal p={p} onClose={() => setModal(null)} />}
      {modal === 'puasa' && <PuasaModal p={p} onClose={() => setModal(null)} />}
    </Drawer>
  );
}

// ---------------- Langkah asuhan ----------------
function initialFor(p, step) {
  const a = p.asuhan;
  switch (step) {
    case 'skrining':
      return { hasil: a.skrining.hasil || 'belum', instrumen: a.skrining.instrumen || '', catatan: a.skrining.catatan || '' };
    case 'asesmen':
      return { bb: a.asesmen.bb ?? '', tb: a.asesmen.tb ?? '', riwayatAsupan: a.asesmen.riwayatAsupan || '', catatanKlinis: a.asesmen.catatanKlinis || '', biokimia: a.asesmen.biokimia || '' };
    case 'diagnosis':
      return { teks: a.diagnosis.teks || '' };
    case 'intervensi':
      return { energi: a.intervensi.energi ?? '', protein: a.intervensi.protein ?? '', rencana: a.intervensi.rencana || '' };
    default:
      return { evaluasi: '', tindakLanjut: '' };
  }
}

function validate(step, v) {
  const e = {};
  const num = (x) => x !== '' && !Number.isNaN(Number(x));
  if (step === 'skrining') {
    if (v.hasil === 'belum') e.hasil = 'Pilih hasil skrining yang diperoleh.';
    if (!v.instrumen.trim()) e.instrumen = 'Sebutkan formulir/instrumen yang digunakan.';
  }
  if (step === 'asesmen') {
    if (!num(v.bb)) e.bb = 'Isi berat badan dalam kilogram.';
    else if (Number(v.bb) <= 0 || Number(v.bb) > 300) e.bb = 'Periksa kembali nilai berat badan (0–300 kg).';
    if (!num(v.tb)) e.tb = 'Isi tinggi/panjang badan dalam sentimeter.';
    else if (Number(v.tb) < 30 || Number(v.tb) > 250) e.tb = 'Periksa kembali nilai tinggi badan (30–250 cm).';
    if (!v.riwayatAsupan.trim()) e.riwayatAsupan = 'Riwayat asupan wajib diisi.';
  }
  if (step === 'diagnosis' && v.teks.trim().length < 10) e.teks = 'Tuliskan diagnosis gizi (minimal 10 karakter).';
  if (step === 'intervensi') {
    if (!num(v.energi)) e.energi = 'Isi target energi.';
    else if (Number(v.energi) < 100 || Number(v.energi) > 6000) e.energi = 'Nilai di luar rentang input (100–6000 kkal).';
    if (!num(v.protein)) e.protein = 'Isi target protein.';
    else if (Number(v.protein) < 1 || Number(v.protein) > 300) e.protein = 'Nilai di luar rentang input (1–300 g).';
    if (!v.rencana.trim()) e.rencana = 'Rencana intervensi wajib diisi.';
  }
  if (step === 'monev' && v.evaluasi.trim().length < 5) e.evaluasi = 'Tuliskan hasil evaluasi.';
  return e;
}

function StepForm({ p, step, canEdit, setDirty, data, onOpenOrderForm }) {
  const save = useStore((s) => s.saveAsuhan);
  const init = useMemo(() => initialFor(p, step), [p, step]);
  const [v, setV] = useState(init);
  const [errors, setErrors] = useState({});
  const [showBio, setShowBio] = useState(!!init.biokimia);
  const isDirty = JSON.stringify(v) !== JSON.stringify(init);
  useEffect(() => setDirty(isDirty), [isDirty, setDirty]);
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const meta = step !== 'monev' ? p.asuhan[step] : null;

  const submit = async (e) => {
    e.preventDefault();
    const er = validate(step, v);
    setErrors(er);
    if (Object.keys(er).length) {
      toast.error('Periksa kembali isian yang ditandai');
      return;
    }
    const result = await runOnlineAction(() => save(p.id, step, v), () => toast.success('Catatan asuhan disimpan'));
    if (!result.ok) return;
    setDirty(false);
    if (step === 'monev') setV(initialFor(p, 'monev'));
  };

  const dis = !canEdit;
  const err = (k) => errors[k];
  const inv = (k) => (errors[k] ? 'invalid' : '');

  return (
    <form onSubmit={submit} noValidate>
      {meta?.tanggal && (
        <div className="xs muted" style={{ marginBottom: 10 }}>
          Terakhir dicatat {fmtDate(meta.tanggal)} oleh {meta.petugas}
        </div>
      )}

      {step === 'skrining' && (
        <div className="col gap12">
          <Field label="Hasil skrining" required error={err('hasil')} htmlFor="s-hasil" hint="Hasil diisi petugas berdasarkan formulir skrining yang berlaku.">
            <select id="s-hasil" className={`select ${inv('hasil')}`} value={v.hasil} onChange={set('hasil')} disabled={dis}>
              <option value="belum">Belum dilakukan</option>
              <option value="tidak">Tidak berisiko (skrining ulang)</option>
              <option value="berisiko">Berisiko (rujuk asesmen gizi)</option>
            </select>
          </Field>
          <Field label="Formulir / instrumen" required error={err('instrumen')} htmlFor="s-ins">
            <input id="s-ins" className={`input ${inv('instrumen')}`} value={v.instrumen} onChange={set('instrumen')} disabled={dis} placeholder="Nama formulir sesuai kebijakan RS" />
          </Field>
          <Field label="Catatan" htmlFor="s-cat">
            <textarea id="s-cat" className="textarea" value={v.catatan} onChange={set('catatan')} disabled={dis} />
          </Field>
        </div>
      )}

      {step === 'asesmen' && (
        <div className="col gap12">
          <div className="grid2">
            <Field label="Berat badan" required error={err('bb')} htmlFor="a-bb">
              <div className="input-suffix">
                <input id="a-bb" inputMode="decimal" className={`input num ${inv('bb')}`} value={v.bb} onChange={set('bb')} disabled={dis} />
                <span>kg</span>
              </div>
            </Field>
            <Field label="Tinggi / panjang badan" required error={err('tb')} htmlFor="a-tb">
              <div className="input-suffix">
                <input id="a-tb" inputMode="decimal" className={`input num ${inv('tb')}`} value={v.tb} onChange={set('tb')} disabled={dis} />
                <span>cm</span>
              </div>
            </Field>
          </div>
          {(() => {
            const bb = parseFloat(String(v.bb).replace(',', '.'));
            const tb = parseFloat(String(v.tb).replace(',', '.'));
            if (!(bb > 0 && tb > 0)) return null;
            const imt = bb / (tb / 100) ** 2;
            return <div className="small ink2">IMT: <b className="num">{imt.toFixed(1).replace('.', ',')}</b> kg/m²</div>;
          })()}
          {(p.asuhan.asesmen.bbHistory || []).length > 0 && (
            <div>
              <div className="field-label">Riwayat perubahan berat badan</div>
              <div className="table-wrap mt4">
                <table className="tbl compact">
                  <thead><tr><th>Tanggal</th><th className="r">BB (kg)</th><th>Sumber</th></tr></thead>
                  <tbody>
                    {p.asuhan.asesmen.bbHistory.map((h, i) => (
                      <tr key={i}><td className="nowrap">{fmtDate(h.date)}</td><td className="r">{h.bb}</td><td className="small ink2">{h.sumber}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <Field label="Riwayat asupan" required error={err('riwayatAsupan')} htmlFor="a-ra">
            <textarea id="a-ra" className={`textarea ${inv('riwayatAsupan')}`} value={v.riwayatAsupan} onChange={set('riwayatAsupan')} disabled={dis} />
          </Field>
          <Field label="Catatan klinis yang relevan" htmlFor="a-ck">
            <textarea id="a-ck" className="textarea" value={v.catatanKlinis} onChange={set('catatanKlinis')} disabled={dis} />
          </Field>
          {showBio ? (
            <Field label="Data biokimia" htmlFor="a-bio" hint="Salin dari hasil laboratorium terbaru beserta tanggalnya.">
              <textarea id="a-bio" className="textarea" value={v.biokimia} onChange={set('biokimia')} disabled={dis} />
            </Field>
          ) : (
            !dis && (
              <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => setShowBio(true)}>
                <Plus size={14} /> Tambah data biokimia
              </button>
            )
          )}
        </div>
      )}

      {step === 'diagnosis' && (
        <Field label="Diagnosis gizi" required error={err('teks')} htmlFor="d-t" hint="Gunakan format PES: masalah, penyebab, tanda/gejala.">
          <textarea id="d-t" className={`textarea ${inv('teks')}`} style={{ minHeight: 110 }} value={v.teks} onChange={set('teks')} disabled={dis} />
        </Field>
      )}

      {step === 'intervensi' && (
        <div className="col gap12">
          <div className="grid2">
            <Field label="Target energi" required error={err('energi')} htmlFor="i-e">
              <div className="input-suffix">
                <input id="i-e" inputMode="numeric" className={`input num ${inv('energi')}`} value={v.energi} onChange={set('energi')} disabled={dis} />
                <span>kkal</span>
              </div>
            </Field>
            <Field label="Target protein" required error={err('protein')} htmlFor="i-p">
              <div className="input-suffix">
                <input id="i-p" inputMode="numeric" className={`input num ${inv('protein')}`} value={v.protein} onChange={set('protein')} disabled={dis} />
                <span>g</span>
              </div>
            </Field>
          </div>
          <Field label="Rencana intervensi" required error={err('rencana')} htmlFor="i-r">
            <textarea id="i-r" className={`textarea ${inv('rencana')}`} value={v.rencana} onChange={set('rencana')} disabled={dis} />
          </Field>
          <div className="note row">
            <ClipboardList size={16} className="muted" />
            <span style={{ flex: 1 }}>
              Diet berjalan: <b>{dietById[p.dietId].name}</b>, bentuk {formById[p.formId].name.toLowerCase()}. Perubahan diet dilakukan melalui pesanan diet.
            </span>
            <button type="button" className="btn sm" onClick={onOpenOrderForm} disabled={!CAN.order.includes(useStore.getState().role)}>Buat pesanan</button>
          </div>
        </div>
      )}

      {step === 'monev' && <Monev p={p} data={data} v={v} set={set} err={err} inv={inv} dis={dis} />}

      {canEdit && (
        <div className="row mt16">
          <button type="submit" className="btn primary">Simpan</button>
          {isDirty && (
            <button type="button" className="btn ghost" onClick={() => { setV(init); setErrors({}); }}>
              Batalkan perubahan
            </button>
          )}
          {isDirty && <span className="xs muted">Ada perubahan yang belum disimpan</span>}
        </div>
      )}
    </form>
  );
}

function Monev({ p, data, v, set, err, inv, dis }) {
  const openModal = useStore((s) => s.openModal);
  const since = addDays(todayStr(), -6);
  const intakes = data.orders
    .filter((o) => o.patientId === p.id && o.status === 'disetujui' && o.dist === 'diterima' && o.date >= since)
    .sort((a, b) => (b.date + b.meal).localeCompare(a.date + a.meal));
  const avgs = intakes.map((o) => intakeAvg(o.intake)).filter((x) => x != null);
  const mean = avgs.length ? Math.round(avgs.reduce((s, x) => s + x, 0) / avgs.length) : null;
  const [open, setOpen] = useState(false);
  const shown = open ? intakes : intakes.slice(0, 5);
  return (
    <div className="col gap12">
      {intakes.length === 0 ? (
        <div className="note">
          <b>Asupan 7 hari</b>
          <div className="xs muted mt4">Belum ada makanan yang diterima. Catatan asupan muncul setelah makanan dikonfirmasi diterima di ruangan.</div>
        </div>
      ) : (
      <div className="note">
        <div className="row">
          <b>Asupan 7 hari</b>
          <span className="spacer" />
          <span className="small">Rata-rata estimasi visual: <b className="num">{mean != null ? `${mean}%` : '—'}</b> dari porsi disajikan</span>
        </div>
        <div className="xs muted mt4">Dihitung dari {avgs.length} catatan estimasi visual. Catatan penimbangan ditampilkan dalam gram dan tidak dirata-rata.</div>
      </div>
      )}
      {intakes.length > 0 && (
        <div className="table-wrap">
          <table className="tbl compact">
            <thead><tr><th>Tanggal</th><th>Waktu</th><th>Metode</th><th className="r">Asupan</th><th></th></tr></thead>
            <tbody>
              {shown.map((o) => {
                const avg = intakeAvg(o.intake);
                return (
                  <tr key={o.id}>
                    <td className="nowrap">{fmtDate(o.date)}</td>
                    <td>{mealById[o.meal].label}</td>
                    <td className="small">{o.intake ? (o.intake.method === 'visual' ? 'Estimasi visual' : 'Penimbangan sisa') : <span className="muted">Belum dicatat</span>}</td>
                    <td className="r">
                      {avg != null ? `${avg}%` : o.intake?.grams ? <span className="small">sisa {Object.values(o.intake.grams).reduce((s, g) => s + Number(g || 0), 0)} g</span> : '—'}
                    </td>
                    <td className="r">
                      {!o.intake && CAN.intake.includes(useStore.getState().role) && (
                        <button type="button" className="btn sm" onClick={() => openModal('intake', o.id)}>Catat</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {intakes.length > 5 && (
            <div className="pager">
              <button type="button" className="btn ghost sm" onClick={() => setOpen(!open)}>
                {open ? 'Ringkas' : `Tampilkan ${intakes.length - 5} lainnya`} <ChevronDown size={14} />
              </button>
            </div>
          )}
        </div>
      )}
      <Field label="Evaluasi asupan" required error={err('evaluasi')} htmlFor="m-e">
        <textarea id="m-e" className={`textarea ${inv('evaluasi')}`} value={v.evaluasi} onChange={set('evaluasi')} disabled={dis} placeholder="Ringkasan perkembangan asupan dan respons pasien" />
      </Field>
      <Field label="Tindak lanjut" htmlFor="m-t">
        <textarea id="m-t" className="textarea" value={v.tindakLanjut} onChange={set('tindakLanjut')} disabled={dis} placeholder="Rencana berikutnya, jadwal evaluasi ulang" />
      </Field>
      {p.asuhan.monev.length > 0 && (
        <div>
          <div className="field-label">Evaluasi sebelumnya</div>
          <ul className="timeline mt8">
            {p.asuhan.monev.map((m, i) => (
              <li key={i}>
                <div className="tl-t">{m.evaluasi}</div>
                {m.tindakLanjut && <div className="small ink2">Tindak lanjut: {m.tindakLanjut}</div>}
                <div className="tl-m">{fmtDate(m.tanggal)}<Sep />{m.petugas}</div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function History({ p, data }) {
  const items = data.activity.filter((a) => a.patientId === p.id);
  const [kind, setKind] = useState('semua');
  const kinds = [
    ['semua', 'Semua'],
    ['diet', 'Perubahan diet'],
    ['puasa', 'Puasa'],
    ['alergi', 'Alergi'],
    ['catatan', 'Catatan'],
    ['asupan', 'Asupan'],
  ];
  const list = items.filter((a) => kind === 'semua' || a.kind === kind || (kind === 'diet' && a.kind === 'pesanan'));
  return (
    <div className="mt12">
      <div className="chips">
        {kinds.map(([k, l]) => (
          <button key={k} className="chip-toggle" aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>
        ))}
      </div>
      {list.length === 0 ? (
        kind === 'semua' ? (
          <EmptyState title="Belum ada riwayat">Perubahan diet, status puasa, alergi, dan catatan asuhan akan tercatat di sini beserta waktu dan petugasnya.</EmptyState>
        ) : (
          <EmptyState title={`Belum ada riwayat ${kinds.find(([k]) => k === kind)[1].toLowerCase()}`}>Pilih &quot;Semua&quot; untuk melihat seluruh riwayat pasien.</EmptyState>
        )
      ) : (
        <ul className="timeline mt16">
          {list.map((a) => (
            <li key={a.id} className={`k-${a.kind}`}>
              <div className="tl-t">{a.text}</div>
              <div className="tl-m">{fmtTs(a.ts)}<Sep />{a.by}{a.role ? ` (${a.role})` : ''}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------- Modal alergi & puasa ----------------
function AllergyModal({ p, onClose }) {
  const setAllergy = useStore((s) => s.setAllergy);
  const [status, setStatus] = useState(p.allergy.status);
  const [items, setItems] = useState(p.allergy.items || []);
  const [other, setOther] = useState(p.allergy.other || '');
  const [note, setNote] = useState(p.allergy.note || '');
  const [err, setErr] = useState('');
  const toggle = (id) => setItems(items.includes(id) ? items.filter((x) => x !== id) : [...items, id]);
  const submit = async () => {
    if (status === 'ada' && items.length === 0 && !other.trim()) return setErr('Pilih alergen atau isi alergen lain.');
    if (status === 'ada' && !note.trim()) return setErr('Catat sumber konfirmasi (mis. pasien, keluarga, rekam medis).');
    const result = await runOnlineAction(() => setAllergy(p.id, { status, items, other, note }), () => toast.success('Informasi alergi diperbarui'));
    if (result.ok) onClose();
  };
  return (
    <Modal
      title="Kaji informasi alergi"
      sub={`${p.name} · ${p.rm}`}
      onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Batal</button><button className="btn primary" onClick={submit}>Simpan</button></>}
    >
      <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="col gap4">
        <legend className="field-label" style={{ marginBottom: 6 }}>Hasil pengkajian</legend>
        {[
          ['tidak_ada', 'Tidak ada alergi yang diketahui', 'Pasien atau keluarga sudah ditanya; tidak ada alergi makanan.'],
          ['ada', 'Ada alergi makanan', 'Pilih alergen setelah opsi ini dipilih.'],
          ['belum_dikaji', 'Belum dapat dikaji', 'Pasien atau keluarga belum dapat ditanya.'],
        ].map(([v, l, h]) => (
          <label key={v} className="check">
            <input type="radio" name="al-status" checked={status === v} onChange={() => { setStatus(v); setErr(''); }} />
            <span><b>{l}</b><br /><span className="small muted">{h}</span></span>
          </label>
        ))}
      </fieldset>
      {status === 'ada' && (
        <div className="mt12">
          <div className="field-label">Pilih alergen yang sesuai</div>
          <div className="chips mt8">
            {ALLERGENS.map((a) => (
              <button key={a.id} type="button" className="chip-toggle" aria-pressed={items.includes(a.id)} onClick={() => toggle(a.id)}>
                {items.includes(a.id) && <Check size={13} />} {a.name}
              </button>
            ))}
          </div>
          <Field label="Alergen lain (teks bebas)" htmlFor="al-other" hint="Tulis alergen yang tidak ada pada pilihan di atas.">
            <textarea id="al-other" className="textarea" value={other} onChange={(e) => setOther(e.target.value)} placeholder="Mis. wijen, jagung, pewarna tartrazin" />
          </Field>
          <div className="callout amber mt8">
            <AlertTriangle size={15} />
            <div>Alergen teks bebas ditampilkan pada pesanan dan label, tetapi belum dicocokkan otomatis dengan resep. Komposisi perlu diperiksa manual.</div>
          </div>
        </div>
      )}
      <div className="mt12">
        <Field label="Sumber konfirmasi / catatan" htmlFor="al-note">
          <textarea id="al-note" className="textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Mis. dikonfirmasi dengan keluarga pasien" />
        </Field>
      </div>
      {err && <div className="callout red mt12" role="alert">{err}</div>}
    </Modal>
  );
}

function PuasaModal({ p, onClose }) {
  const active = Boolean(p.puasa && p.puasa.selesai > nowStr());
  const setPuasa = useStore((s) => s.setPuasa);
  const now = nowStr();
  const [mulai, setMulai] = useState(p.puasa?.mulai || now);
  const [selesai, setSelesai] = useState(p.puasa?.selesai || `${now.slice(0, 10)}T13:00`);
  const [alasan, setAlasan] = useState(p.puasa?.alasan || '');
  const [errors, setErrors] = useState({});
  const [confirmEnd, setConfirmEnd] = useState(false);
  const submit = async () => {
    const e = {};
    if (!mulai) e.mulai = 'Isi waktu mulai.';
    if (!selesai) e.selesai = 'Isi waktu selesai.';
    if (mulai && selesai && parseTs(selesai) <= parseTs(mulai)) e.selesai = 'Waktu selesai harus setelah waktu mulai.';
    if (!alasan.trim()) e.alasan = 'Alasan puasa wajib diisi.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const result = await runOnlineAction(
      () => setPuasa(p.id, { mulai, selesai, alasan }),
      () => toast.success('Status puasa disimpan; pesanan pada rentang ini ditahan'),
    );
    if (result.ok) onClose();
  };
  return (
    <>
      <Modal
        title={active ? 'Ubah status puasa' : 'Atur puasa'}
        sub={`${p.name} · ${p.rm}`}
        onClose={onClose}
        footer={
          <>
            {active && <button className="btn danger-soft" style={{ marginRight: 'auto' }} onClick={() => setConfirmEnd(true)}>Akhiri puasa</button>}
            <button className="btn" onClick={onClose}>Batal</button>
            <button className="btn primary" onClick={submit}>Simpan</button>
          </>
        }
      >
        <div className="grid2">
          <Field label="Mulai" required error={errors.mulai} htmlFor="pu-m">
            <input id="pu-m" type="datetime-local" className={`input ${errors.mulai ? 'invalid' : ''}`} value={mulai} onChange={(e) => setMulai(e.target.value)} />
          </Field>
          <Field label="Selesai" required error={errors.selesai} htmlFor="pu-s">
            <input id="pu-s" type="datetime-local" className={`input ${errors.selesai ? 'invalid' : ''}`} value={selesai} onChange={(e) => setSelesai(e.target.value)} />
          </Field>
        </div>
        <div className="mt12">
          <Field label="Alasan" required error={errors.alasan} htmlFor="pu-a">
            <input id="pu-a" className={`input ${errors.alasan ? 'invalid' : ''}`} value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Mis. persiapan operasi" />
          </Field>
        </div>
        <p className="xs muted mt12">Makanan dengan batas terima di dalam rentang ini tidak akan dikirim ke pasien.</p>
      </Modal>
      {confirmEnd && (
        <ConfirmDialog
          title="Akhiri status puasa?"
          body="Pesanan yang ditahan karena puasa akan kembali disiapkan dan dikirim."
          confirmLabel="Akhiri puasa"
          tone="primary"
          onCancel={() => setConfirmEnd(false)}
          onConfirm={async () => {
            const result = await runOnlineAction(() => setPuasa(p.id, null), () => toast.success('Status puasa diakhiri'));
            if (!result.ok) return;
            setConfirmEnd(false);
            onClose();
          }}
        />
      )}
    </>
  );
}
