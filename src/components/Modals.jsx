import { useState } from 'react';
import { toast } from 'sonner';
import { ShieldAlert, CheckCircle2, Printer, Download, UserCheck, AlertTriangle } from 'lucide-react';
import { useStore } from '../store.js';
import { Modal, Field, AllergyFlag, PuasaFlag, Kv, Sep } from './ui.jsx';
import { DISHES, HOSPITAL, INTAKE_LEVELS, STAFF } from '../data/master.js';
import { componentsForOrder, conflictSlots, alternativesFor, allergenById, allergyDescription, otherAllergenText, dietById, formById, wardById, mealById, TRAY_SLOTS } from '../lib/logic.js';
import { fmtDate, fmtTs, age, todayStr } from '../lib/date.js';
import { saveFile } from '../lib/export.js';
import { runOnlineAction } from '../lib/runOnlineAction.js';

export default function GlobalModals() {
  const modal = useStore((s) => s.modal);
  const data = useStore((s) => s.data);
  const close = useStore((s) => s.closeModal);
  if (!modal) return null;
  const o = data.orders.find((x) => x.id === modal.orderId);
  if (!o) return null;
  const p = data.patients.find((x) => x.id === o.patientId);
  const props = { o, p, data, onClose: close };
  if (modal.type === 'resolve') return <ResolveModal {...props} />;
  if (modal.type === 'intake') return o.intake ? <IntakeView {...props} /> : <IntakeModal {...props} />;
  if (modal.type === 'label') return <LabelModal {...props} />;
  if (modal.type === 'receive') return <ReceiveModal {...props} />;
  if (modal.type === 'hold') return <HoldModal {...props} />;
  return null;
}

function Ident({ o, p }) {
  return (
    <div className="note">
      <div className="strong" style={{ fontSize: 'var(--fs-md)' }}>{p.name}</div>
      <div className="small ink2">No. RM {p.rm}<Sep />{wardById[p.wardId].name} {p.bed}<Sep />{fmtDate(o.date)}<Sep />Makan {mealById[o.meal].label.toLowerCase()}</div>
    </div>
  );
}

function ResolveModal({ o, p, data, onClose }) {
  const resolve = useStore((s) => s.resolveAllergy);
  const slots = conflictSlots(data, o, p);
  const other = otherAllergenText(p.allergy);
  const [choice, setChoice] = useState(() => Object.fromEntries(slots.map((s) => [s.slot, alternativesFor(s.slot, p.allergy.items)[0]?.id || 'none'])));
  const submit = async () => {
    const result = await runOnlineAction(
      () => resolve(o.id, choice),
      () => toast.success('Komponen pengganti ditetapkan; konflik alergi selesai'),
    );
    if (result.ok) onClose();
  };
  return (
    <Modal title="Tentukan komponen pengganti" onClose={onClose} footer={slots.length === 0 ? <button className="btn" onClick={onClose}>Tutup</button> : <><button className="btn" onClick={onClose}>Batal</button><button className="btn primary" onClick={submit}>Simpan pengganti</button></>}>
      <Ident o={o} p={p} />
      <div className="mt12"><AllergyFlag allergy={p.allergy} conflict={slots.length > 0} /></div>
      {other && (
        <div className="callout amber mt8">
          <AlertTriangle size={15} />
          <div><b>Alergen tambahan perlu diperiksa manual:</b> {other}. Teks bebas tidak dicocokkan otomatis dengan resep.</div>
        </div>
      )}
      <div className="col gap12 mt16">
        {slots.length === 0 && !other && <div className="callout green"><CheckCircle2 size={16} />Tidak ada konflik alergi pada pesanan ini.</div>}
        {slots.map((s) => (
          <Field key={s.slot} label={`${TRAY_SLOTS.find((t) => t.key === s.slot).label}: ${DISHES[s.dish].name}`} htmlFor={`rs-${s.slot}`} hint={`Mengandung ${s.allergens.map((a) => allergenById[a].name.toLowerCase()).join(', ')}`}>
            <select id={`rs-${s.slot}`} className="select" value={choice[s.slot]} onChange={(e) => setChoice({ ...choice, [s.slot]: e.target.value })}>
              {alternativesFor(s.slot, p.allergy.items).map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
              <option value="none">Tidak disajikan</option>
            </select>
          </Field>
        ))}
      </div>
      <p className="xs muted mt12">Pilihan hanya menampilkan hidangan yang tidak mengandung alergen terpilih menurut data resep. {other ? 'Alergen tambahan perlu diperiksa manual.' : ''} Jika produksi sudah dimulai, dapur akan diminta meninjau ulang.</p>
    </Modal>
  );
}

function IntakeView({ o, p, data, onClose }) {
  const comps = componentsForOrder(data, o);
  const keys = TRAY_SLOTS.filter((t) => comps[t.key]);
  const it = o.intake;
  const levelLabel = (v) => INTAKE_LEVELS.find((l) => l.v === v)?.label || '—';
  return (
    <Modal title={`Asupan makan ${mealById[o.meal].label.toLowerCase()}`} sub={it.method === 'visual' ? 'Estimasi visual' : 'Penimbangan sisa'} size="wide" onClose={onClose} footer={<button className="btn" onClick={onClose}>Tutup</button>}>
      <Ident o={o} p={p} />
      <div className="table-wrap mt12">
        <table className="tbl compact">
          <thead><tr><th>Komponen</th><th>{it.method === 'visual' ? 'Sisa makanan' : 'Berat sisa'}</th></tr></thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k.key}>
                <td><div className="strong small">{k.label}</div><div className="xs muted">{DISHES[comps[k.key]].name}</div></td>
                <td>{it.method === 'visual' ? levelLabel(it.items?.[k.key]) : `${it.grams?.[k.key] ?? '—'} g`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted mt12">Dicatat {it.by}, {fmtTs(it.at)}{it.note ? <><Sep />Catatan: {it.note}</> : null}</p>
    </Modal>
  );
}

function IntakeModal({ o, p, data, onClose }) {
  const record = useStore((s) => s.recordIntake);
  const comps = componentsForOrder(data, o);
  const keys = TRAY_SLOTS.filter((t) => comps[t.key]);
  const [method, setMethod] = useState('visual');
  const [items, setItems] = useState(Object.fromEntries(keys.map((k) => [k.key, null])));
  const [grams, setGrams] = useState(Object.fromEntries(keys.map((k) => [k.key, ''])));
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState({});
  const submit = async () => {
    const e = {};
    if (method === 'visual') keys.forEach((k) => items[k.key] == null && (e[k.key] = 'Pilih estimasi'));
    else keys.forEach((k) => {
      const v = grams[k.key];
      if (v === '' || Number.isNaN(Number(v)) || Number(v) < 0 || Number(v) > 2000) e[k.key] = 'Isi berat sisa 0–2000 g';
    });
    setErrors(e);
    if (Object.keys(e).length) return toast.error('Lengkapi catatan setiap komponen');
    const result = await runOnlineAction(
      () => record(o.id, method === 'visual' ? { method, items, grams: null, note } : { method, items: null, grams: Object.fromEntries(Object.entries(grams).map(([k, v]) => [k, Number(v)])), note }),
      () => toast.success('Catatan asupan disimpan'),
    );
    if (result.ok) onClose();
  };
  return (
    <Modal title="Catat asupan dan sisa makanan" size="wide" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Batal</button><button className="btn primary" onClick={submit}>Simpan catatan</button></>}>
      <Ident o={o} p={p} />
      <div className="row wrap mt12">
        <span className="field-label">Metode</span>
        <div className="seg" role="group" aria-label="Metode pencatatan">
          <button type="button" aria-pressed={method === 'visual'} onClick={() => setMethod('visual')}>Estimasi visual</button>
          <button type="button" aria-pressed={method === 'timbang'} onClick={() => setMethod('timbang')}>Penimbangan sisa</button>
        </div>
      </div>
      <div className="row mt8" style={{ alignItems: 'flex-start' }}>
      <p className="xs muted" style={{ flex: 1, margin: 0 }}>
        {method === 'visual'
          ? 'Estimasi visual adalah perkiraan petugas dari sisa di baki, bukan hasil pengukuran. Laporan menandainya sebagai estimasi.'
          : 'Timbang sisa setiap komponen dalam gram. Hasil dicatat sebagai pengukuran.'}
      </p>
      {method === 'visual' && (
        <button type="button" className="btn sm" onClick={() => { setItems(Object.fromEntries(keys.map((k) => [k.key, 100]))); setErrors({}); }}>Semua habis</button>
      )}
      </div>
      <div className="table-wrap mt12">
        <table className="tbl compact">
          <thead><tr><th>Komponen</th><th>{method === 'visual' ? 'Sisa makanan' : 'Berat sisa'}</th></tr></thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k.key}>
                <td><div className="strong small">{k.label}</div><div className="xs muted">{DISHES[comps[k.key]].name}</div></td>
                <td>
                  {method === 'visual' ? (
                    <div className="chips" role="radiogroup" aria-label={`Asupan ${k.label}`}>
                      {INTAKE_LEVELS.map((l) => (
                        <button key={l.v} type="button" role="radio" aria-checked={items[k.key] === l.v} className="chip-toggle" aria-pressed={items[k.key] === l.v} onClick={() => setItems({ ...items, [k.key]: l.v })}>
                          {l.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="input-suffix" style={{ maxWidth: 160 }}>
                      <input className={`input num ${errors[k.key] ? 'invalid' : ''}`} inputMode="numeric" value={grams[k.key]} onChange={(e) => setGrams({ ...grams, [k.key]: e.target.value })} aria-label={`Sisa ${k.label} (gram)`} />
                      <span>g</span>
                    </div>
                  )}
                  {errors[k.key] && <div className="xs" style={{ color: 'var(--red)', marginTop: 4 }}>{errors[k.key]}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt12">
        <Field label="Catatan" htmlFor="in-n">
          <input id="in-n" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Mis. pasien mual, makan dibantu keluarga" />
        </Field>
      </div>
    </Modal>
  );
}

export function FoodLabel({ o, p }) {
  const invalid = o.status === 'diganti' || o.status === 'dibatalkan' || o.labelValid === false;
  const allergyText = p.allergy.status === 'ada' ? `ALERGI: ${allergyDescription(p.allergy).toUpperCase()}` : p.allergy.status === 'belum_dikaji' ? 'ALERGI BELUM DIKAJI, KONFIRMASI DULU' : 'Tidak ada alergi yang diketahui';
  return (
    <div className="label-sheet">
      <div className="lb-top">
        <span><b>{HOSPITAL.name}</b><br />{HOSPITAL.unit}</span>
        <span style={{ textAlign: 'right' }}>{o.id} (v{o.version})<br />{fmtDate(o.date)}, {mealById[o.meal].label.toUpperCase()}</span>
      </div>
      <div className="lb-name">{p.name}</div>
      <dl className="lb-grid">
        <dt>No. RM</dt><dd>{p.rm}</dd>
        <dt>Tgl lahir</dt><dd>{fmtDate(p.birth)} ({age(p.birth, todayStr())})</dd>
        <dt>Bangsal / TT</dt><dd>{wardById[p.wardId].name} / {p.bed}</dd>
        <dt>Diet</dt><dd>{dietById[o.dietId].name}</dd>
        <dt>Bentuk</dt><dd>{formById[o.formId].name}</dd>
      </dl>
      <div className="lb-allergy" style={p.allergy.status === 'tidak_ada' ? { borderWidth: 1, fontWeight: 500 } : undefined}>{allergyText}</div>
      {invalid && (
        <div className="lb-void"><span>LABEL TIDAK BERLAKU<br /><small style={{ fontSize: 'var(--fs-xs)' }}>{o.status === 'diganti' ? `Diganti ${o.replacedById}` : 'Pesanan dibatalkan'}</small></span></div>
      )}
    </div>
  );
}

function labelHtml(o, p) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const allergy = p.allergy.status === 'ada' ? `ALERGI: ${allergyDescription(p.allergy).toUpperCase()}` : p.allergy.status === 'belum_dikaji' ? 'ALERGI BELUM DIKAJI, KONFIRMASI DULU' : 'Tidak ada alergi yang diketahui';
  return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Label ${esc(o.id)}</title><style>body{font:13px Arial,sans-serif;margin:0;padding:8mm}.l{width:90mm;border:1.5px solid #000;border-radius:3mm;padding:4mm}.t{display:flex;justify-content:space-between;font-size:10px;border-bottom:1px dashed #888;padding-bottom:2mm}.n{font-size:17px;font-weight:700;margin:2mm 0}table td{padding:.5mm 3mm .5mm 0}.a{border:2px solid #000;padding:1.5mm;font-weight:700;margin-top:2mm}</style></head><body onload="window.print()"><div class="l"><div class="t"><span><b>${esc(HOSPITAL.name)}</b><br>${esc(HOSPITAL.unit)}</span><span style="text-align:right">${esc(o.id)} (v${o.version})<br>${esc(fmtDate(o.date))}, ${esc(mealById[o.meal].label.toUpperCase())}</span></div><div class="n">${esc(p.name)}</div><table><tr><td>No. RM</td><td><b>${esc(p.rm)}</b></td></tr><tr><td>Tgl lahir</td><td><b>${esc(fmtDate(p.birth))}</b></td></tr><tr><td>Bangsal / TT</td><td><b>${esc(wardById[p.wardId].name)} / ${esc(p.bed)}</b></td></tr><tr><td>Diet</td><td><b>${esc(dietById[o.dietId].name)}</b></td></tr><tr><td>Bentuk</td><td><b>${esc(formById[o.formId].name)}</b></td></tr></table><div class="a">${esc(allergy)}</div></div></body></html>`;
}

function LabelModal({ o, p, onClose }) {
  const mark = useStore((s) => s.markLabelPrinted);
  const invalid = o.status !== 'disetujui' || o.labelValid === false;
  const print = async () => {
    const result = await runOnlineAction(() => mark(o.id));
    if (!result.ok) return;
    try {
      window.print();
    } catch {
      /* dicetak lewat berkas unduhan */
    }
    toast.success('Label dikirim ke pencetak. Jika dialog cetak tidak muncul, gunakan Unduh label.');
  };
  const download = async () => {
    try {
      await saveFile(`label-${o.id}.html`, labelHtml(o, p), 'text/html;charset=utf-8');
      const result = await runOnlineAction(() => mark(o.id));
      if (!result.ok) return;
      toast.success('Berkas label disiapkan untuk dicetak');
    } catch {
      toast.error('Unduhan dibatalkan');
    }
  };
  return (
    <Modal
      title="Label makanan"
      sub={o.labelPrintedAt ? `Terakhir dicetak ${fmtTs(o.labelPrintedAt)}` : 'Belum pernah dicetak'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Tutup</button>
          <button className="btn" onClick={download} disabled={invalid}><Download size={15} /> Unduh label</button>
          <button className="btn primary" onClick={print} disabled={invalid}><Printer size={15} /> Cetak</button>
        </>
      }
    >
      <div className="print-area">
        <FoodLabel o={o} p={p} />
      </div>
      {invalid && <p className="small mt12" style={{ color: 'var(--red)' }}>Label ini tidak berlaku dan tidak dapat dicetak ulang.</p>}
    </Modal>
  );
}

function ReceiveModal({ o, p, onClose }) {
  const confirm = useStore((s) => s.confirmReceived);
  const [c1, setC1] = useState(false);
  const [c2, setC2] = useState(false);
  const [receiver, setReceiver] = useState('');
  const [err, setErr] = useState('');
  const ok = c1 && c2 && receiver.trim().length >= 3;
  const submit = async () => {
    if (!ok) return setErr('Lengkapi pencocokan identitas dan nama penerima.');
    const result = await runOnlineAction(
      () => confirm(o.id, receiver.trim()),
      () => toast.success(`Makanan diterima: ${p.name}`),
    );
    if (result.ok) onClose();
  };
  return (
    <Modal
      title="Konfirmasi makanan diterima"
      sub="Cocokkan identitas pasien sebelum makanan diserahkan"
      icon={<UserCheck size={20} className="muted" />}
      onClose={onClose}
      footer={<>{!ok && <span className="xs muted" style={{ marginRight: 'auto' }}>Centang kedua pencocokan dan isi nama penerima</span>}<button className="btn touch" onClick={onClose}>Batal</button><button className="btn primary touch" onClick={submit} disabled={!ok}>Konfirmasi diterima</button></>}
    >
      <Kv
        items={[
          ['Nama pasien', <b key="n" style={{ fontSize: 'var(--fs-md)' }}>{p.name}</b>],
          ['No. RM', <b key="r">{p.rm}</b>],
          ['Tanggal lahir', `${fmtDate(p.birth)} (${age(p.birth, todayStr())})`],
          ['Lokasi', `${wardById[p.wardId].name} · ${p.bed}`],
          ['Diet / bentuk', `${dietById[o.dietId].name} · ${formById[o.formId].name}`],
          ['Waktu makan', `${mealById[o.meal].label}, ${fmtDate(o.date)}`],
        ]}
      />
      <div className="row wrap mt12" style={{ gap: 6 }}>
        <AllergyFlag allergy={p.allergy} />
        <PuasaFlag puasa={p.puasa} />
      </div>
      <div className="callout gray mt12">
        <AlertTriangle size={16} />
        <div>Nomor kamar atau tempat tidur tidak boleh menjadi satu-satunya identitas. Cocokkan minimal nama dan No. RM pada gelang pasien.</div>
      </div>
      <div className="col mt12">
        <label className="check"><input type="checkbox" checked={c1} onChange={(e) => setC1(e.target.checked)} /><span>Nama dan No. RM pada label sesuai gelang identitas pasien</span></label>
        <label className="check"><input type="checkbox" checked={c2} onChange={(e) => setC2(e.target.checked)} /><span>Jenis diet, bentuk makanan, dan catatan alergi sesuai label</span></label>
      </div>
      <div className="mt8">
        <Field label="Diterima oleh (petugas ruangan)" required htmlFor="rc-n" error={err && receiver.trim().length < 3 ? 'Isi nama penerima.' : undefined}>
          <input id="rc-n" className="input" list="perawat-list" value={receiver} onChange={(e) => { setReceiver(e.target.value); setErr(''); }} placeholder="Nama perawat / petugas ruangan" />
          <datalist id="perawat-list">{STAFF.perawat.map((n) => <option key={n} value={n} />)}</datalist>
        </Field>
      </div>
    </Modal>
  );
}

function HoldModal({ o, p, onClose }) {
  const hold = useStore((s) => s.holdDelivery);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const presets = ['Pasien sedang tindakan', 'Pasien tidak di ruangan', 'Menunggu konfirmasi DPJP', 'Kemasan rusak, perlu diganti'];
  return (
    <Modal
      title="Tahan pengiriman"
      size="narrow"
      onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Batal</button><button className="btn danger" onClick={async () => {
        if (reason.trim().length < 3) return setErr('Tuliskan alasan penahanan.');
        const result = await runOnlineAction(() => hold(o.id, reason.trim()), () => toast.success('Pengiriman ditahan'));
        if (result.ok) onClose();
      }}>Tahan pengiriman</button></>}
    >
      <Ident o={o} p={p} />
      <div className="chips mt12">
        {presets.map((x) => <button key={x} type="button" className="chip-toggle" aria-pressed={reason === x} onClick={() => { setReason(x); setErr(''); }}>{x}</button>)}
      </div>
      <div className="mt12">
        <Field label="Alasan" required error={err} htmlFor="hd-r">
          <input id="hd-r" className={`input ${err ? 'invalid' : ''}`} value={reason} onChange={(e) => { setReason(e.target.value); setErr(''); }} />
        </Field>
      </div>
    </Modal>
  );
}

export { ShieldAlert };
