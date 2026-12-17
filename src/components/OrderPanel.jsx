import { useState } from 'react';
import { toast } from 'sonner';
import { X, Repeat2, ShieldAlert, MoonStar, ChefHat, History as HistoryIcon, Printer, PauseCircle, Utensils, Info } from 'lucide-react';
import { useStore, CAN, CAN_REASON } from '../store.js';
import { Drawer, OrderStatus, ProdStatus, DistStatus, AllergyFlag, PuasaFlag, Kv, ConfirmDialog, Modal, Field, Sep } from './ui.jsx';
import { DISHES } from '../data/master.js';
import {
  dietById, formById, wardById, mealById, componentsForOrder, conflictSlots, isPuasaFor, distState, holdInfo, estNutrition, TRAY_SLOTS, allergenById, intakeAvg, otherAllergenText,
} from '../lib/logic.js';
import { fmtDate, fmtTs, todayStr } from '../lib/date.js';
import { runOnlineAction } from '../lib/runOnlineAction.js';


/** Empty notes (blank or a lone dash) show the same muted em dash. */
const orDash = (text, key) => (text && !/^\s*[-—–]?\s*$/.test(text) ? text : <span className="muted" key={key}>—</span>);
export default function OrderPanel() {
  const panel = useStore((s) => s.panel);
  const data = useStore((s) => s.data);
  const role = useStore((s) => s.role);
  const close = useStore((s) => s.closePanel);
  const openOrder = useStore((s) => s.openOrder);
  const openPatient = useStore((s) => s.openPatient);
  const openOrderForm = useStore((s) => s.openOrderForm);
  const openModal = useStore((s) => s.openModal);
  const A = useStore.getState();
  const [dialog, setDialog] = useState(null);
  const [showHistory, setShowHistory] = useState(false);

  const o = data.orders.find((x) => x.id === panel.id);
  if (!o) return null;
  const p = data.patients.find((x) => x.id === o.patientId);
  const comps = componentsForOrder(data, o);
  const slots = conflictSlots(data, o, p);
  const puasa = isPuasaFor(p, o.date, o.meal);
  const ds = distState(data, o, p);
  const hold = holdInfo(data, o, p);
  const old = o.replacesId ? data.orders.find((x) => x.id === o.replacesId) : null;
  const next = o.replacedById ? data.orders.find((x) => x.id === o.replacedById) : null;
  const otherAllergens = otherAllergenText(p.allergy);
  const nut = estNutrition(comps);
  const can = (k) => CAN[k].includes(role);
  const isPast = o.date < todayStr();

  const act = (fn, msg) => {
    runOnlineAction(fn, () => toast.success(msg));
  };

  return (
    <Drawer onClose={close} label={`Detail pesanan ${o.id}`}>
      <div className="drawer-h">
        <div className="col" style={{ flex: 1 }}>
          <div className="row xs muted">
            Pesanan diet <span className="num">{o.id}</span> {o.version > 1 && <span className="version-chip">v{o.version}</span>}
          </div>
          <button className="btn ghost" style={{ padding: 0, minHeight: 0, justifyContent: 'flex-start', fontSize: 'var(--fs-lg)', fontWeight: 600, textAlign: 'left', whiteSpace: 'normal' }} onClick={() => openPatient(p.id)}>
            {p.name}
          </button>
          <div className="small ink2">
            {p.rm}<Sep />{wardById[p.wardId].name} {p.bed}<Sep />{fmtDate(o.date, { weekday: true })}<Sep />Makan {mealById[o.meal].label.toLowerCase()}
          </div>
        </div>
        <button className="btn ghost icon" onClick={close} aria-label="Tutup panel">
          <X size={18} />
        </button>
      </div>

      <div className="drawer-b">
        {/* Tiga status dipisahkan dengan jelas */}
        <div className="table-wrap">
          <table className="tbl compact">
            <tbody>
              <tr><td className="muted" style={{ width: 120 }}>Persetujuan</td><td><OrderStatus status={o.status} /></td></tr>
              <tr><td className="muted">Produksi</td><td>{o.status === 'disetujui' || o.status === 'diganti' ? <ProdStatus status={o.production} /> : <span className="small muted">Menunggu persetujuan</span>}</td></tr>
              <tr><td className="muted">Distribusi</td><td>{o.status === 'disetujui' ? <DistStatus state={ds} /> : <span className="small muted">—</span>}</td></tr>
            </tbody>
          </table>
        </div>

        <div className="row wrap mt12" style={{ gap: 6 }}>
          <AllergyFlag allergy={p.allergy} conflict={slots.length > 0} />
          <PuasaFlag puasa={p.puasa} />
        </div>

        {/* Peringatan */}
        <div className="col gap12 mt12 panel-warnings">
          {otherAllergens && o.status === 'disetujui' && o.dist !== 'diterima' && (
            <div className="callout amber">
              <Info size={16} />
              <div>
                <div className="callout-t">Alergen tambahan perlu diperiksa manual</div>
                {otherAllergens}. Teks bebas belum dicocokkan otomatis dengan resep menu; konfirmasikan komposisi sebelum makanan disiapkan atau dikirim.
              </div>
            </div>
          )}
          {old && (
            // Amber while this change is still pending (old version still counts); grey once settled.
            <div className={`callout ${['menunggu', 'revisi', 'draf'].includes(o.status) ? 'amber' : 'gray'}`}>
              <Repeat2 size={16} />
              <div style={{ flex: 1 }}>
                <div className="callout-t">Perubahan dari {old.id} (v{old.version})</div>
                <dl className="change-list">
                  {old.dietId !== o.dietId && <><dt>Diet</dt><dd>{dietById[old.dietId].name} → <b>{dietById[o.dietId].name}</b></dd></>}
                  {old.formId !== o.formId && <><dt>Bentuk</dt><dd>{formById[old.formId].name} → <b>{formById[o.formId].name}</b></dd></>}
                  {old.dietId === o.dietId && old.formId === o.formId && <><dt>Perubahan</dt><dd>Catatan pelayanan diperbarui</dd></>}
                  {o.changeReason && <><dt>Alasan</dt><dd>{o.changeReason}</dd></>}
                </dl>
                {o.status === 'menunggu' && old.production !== 'belum' && <div className="small mt4"><b>Produksi versi lama sudah dimulai.</b> Versi lama tetap dihitung sampai perubahan ini disetujui.</div>}
                <button className="btn sm mt8" onClick={() => openOrder(old.id)}>Lihat versi sebelumnya</button>
              </div>
            </div>
          )}
          {next && next.status !== 'dibatalkan' && (
            <div className={`callout ${o.status === 'diganti' ? 'gray' : 'amber'}`}>
              <Repeat2 size={16} />
              <div style={{ flex: 1 }}>
                <div className="callout-t">{o.status === 'diganti' ? `Digantikan oleh ${next.id} (v${next.version})` : next.status === 'revisi' ? `Perubahan ${next.id} perlu revisi` : next.status === 'draf' ? `Draf perubahan ${next.id}` : `Perubahan ${next.id} menunggu verifikasi`}</div>
                {o.status === 'diganti' ? 'Versi ini tidak lagi dihitung dan labelnya tidak berlaku.' : 'Versi ini masih berlaku sampai perubahan disetujui.'}
                <div><button className="btn sm mt8" onClick={() => openOrder(next.id)}>Buka {next.id}</button></div>
              </div>
            </div>
          )}
          {o.kitchenReview && o.status === 'disetujui' && (
            <div className="callout red">
              <ChefHat size={16} />
              <div style={{ flex: 1 }}>
                <div className="callout-t">Perlu ditinjau ulang dapur</div>
                Pesanan berubah setelah produksi dimulai. Siapkan ulang sesuai versi ini, lalu tandai sudah ditinjau.
                <div className="mt8">
                  {can('produce') ? <button className="btn sm" onClick={() => act(() => A.acknowledgeKitchen(o.id), 'Perubahan ditinjau dapur')}>Tandai sudah ditinjau</button>
                    : <span className="xs muted">{CAN_REASON.produce}</span>}
                </div>
              </div>
            </div>
          )}
          {slots.length > 0 && o.status !== 'dibatalkan' && o.status !== 'diganti' && (
            <div className="callout red">
              <ShieldAlert size={16} />
              <div style={{ flex: 1 }}>
                <div className="callout-t">Konflik alergi belum diselesaikan</div>
                {slots.map((s) => (
                  <div key={s.slot}>{DISHES[s.dish].name} mengandung {s.allergens.map((a) => allergenById[a].name.toLowerCase()).join(', ')}.</div>
                ))}
                <div className="small mt4">Pengiriman ditahan sampai komponen diganti.</div>
                <div className="mt8">
                  {can('clinical') ? <button className="btn sm" disabled={o.status !== 'disetujui'} onClick={() => openModal('resolve', o.id)}>Tentukan pengganti</button>
                    : <span className="xs muted">{CAN_REASON.clinical}</span>}
                </div>
              </div>
            </div>
          )}
          {puasa && o.status === 'disetujui' && o.dist !== 'diterima' && (
            <div className="callout amber">
              <MoonStar size={16} />
              <div>
                <div className="callout-t">Ditahan karena puasa</div>
                {p.puasa.alasan}, sampai {fmtTs(p.puasa.selesai)}. Porsi ini tidak disiapkan dapur selama puasa.
              </div>
            </div>
          )}
          {hold?.kind === 'manual' && (
            <div className="callout red">
              <PauseCircle size={16} />
              <div style={{ flex: 1 }}>
                <div className="callout-t">Pengiriman ditahan</div>
                {hold.text}
                <div className="mt8">
                  {can('distribute') ? <button className="btn sm" onClick={() => act(() => A.releaseHold(o.id), 'Penahanan dilepas')}>Lepas penahanan</button>
                    : <span className="xs muted">{CAN_REASON.distribute}</span>}
                </div>
              </div>
            </div>
          )}
          {o.status === 'revisi' && (
            <div className="callout red">
              <ShieldAlert size={16} />
              <div><div className="callout-t">Perlu revisi</div>{o.revisionNote}</div>
            </div>
          )}
          {o.status === 'dibatalkan' && (
            <div className="callout gray"><div><div className="callout-t">Dibatalkan</div>{o.cancelReason && <>Alasan: {o.cancelReason}</>}</div></div>
          )}
        </div>

        <div className="section-title mt16">Detail pesanan</div>
        <div className="mt8">
          <Kv
            items={[
              ['Jenis diet', <b key="d">{dietById[o.dietId].name}</b>],
              ['Bentuk makanan', formById[o.formId].name],
              ['Catatan alergi', orDash(o.allergyNote, 'n')],
              ['Status puasa', puasa ? 'Puasa pada waktu makan ini' : p.puasa ? 'Puasa di luar waktu makan ini' : 'Tidak puasa'],
              ['Catatan pelayanan', orDash(o.serviceNote, 's')],
              ['Dibuat', `${fmtTs(o.createdAt)} · ${o.createdBy}`],
              o.approvedAt && ['Disetujui', `${fmtTs(o.approvedAt)} · ${o.approvedBy}`],
              o.sentAt && ['Dikirim', `${fmtTs(o.sentAt)} · ${o.courier}`],
              o.receivedAt && ['Diterima', `${fmtTs(o.receivedAt)} · ${o.receivedBy}`],
              o.intake && ['Asupan', o.intake.method === 'visual' ? `Estimasi visual rata-rata ${intakeAvg(o.intake)}%` : 'Penimbangan sisa (gram)'],
            ]}
          />
        </div>

        <div className="section-title mt16">Isi baki</div>
        <div className="table-wrap mt8">
          <table className="tbl compact">
            <tbody>
              {TRAY_SLOTS.map((s) => {
                const d = comps[s.key];
                const sub = o.substitution?.slots?.[s.key];
                return (
                  <tr key={s.key}>
                    <td className="muted" style={{ width: 120 }}>{s.label}</td>
                    <td>
                      {d ? DISHES[d].name : <span className="muted">Tidak disajikan</span>}
                      {sub && <span className="pill tone-primary" style={{ height: 18, fontSize: 'var(--fs-xs)', marginLeft: 6 }}>Pengganti</span>}
                    </td>
                    <td className="r">
                      {d && DISHES[d].allergens.length > 0 && <span className="xs muted">{DISHES[d].allergens.map((a) => allergenById[a].name).join(', ')}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="xs muted mt4">Perkiraan per porsi: {nut.e} kkal, {nut.p.toLocaleString('id-ID')} g protein (resep standar).</div>

        <button className="btn ghost sm mt16" onClick={() => setShowHistory(!showHistory)} aria-expanded={showHistory}>
          <HistoryIcon size={14} /> {showHistory ? 'Sembunyikan riwayat' : 'Lihat riwayat'} ({o.history.length})
        </button>
        {showHistory && (
          <ul className="timeline mt8">
            {[...o.history].reverse().map((h, i) => (
              <li key={i}>
                <div className="tl-t">{h.text}</div>
                <div className="tl-m">{fmtTs(h.ts)}<Sep />{h.by}</div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Tindakan */}
      <div className="drawer-f">
        {o.status === 'draf' && can('order') && (
          <>
            <button className="btn" onClick={() => openOrderForm({ editId: o.id })}>Ubah pesanan</button>
            <button className="btn primary" onClick={() => act(() => A.submitOrder(o.id), 'Pesanan diajukan untuk verifikasi')}>Ajukan verifikasi</button>
          </>
        )}
        {o.status === 'menunggu' && can('verify') && (
          <>
            <button className="btn primary" onClick={() => act(() => A.approveOrder(o.id), o.replacesId ? 'Perubahan disetujui; versi lama digantikan' : 'Pesanan disetujui')}>
              Setujui pesanan
            </button>
            <button className="btn" onClick={() => setDialog('revisi')}>Revisi pesanan</button>
          </>
        )}
        {o.status === 'revisi' && can('order') && (
          <button className="btn primary" onClick={() => openOrderForm({ editId: o.id })}>Perbaiki dan ajukan ulang</button>
        )}
        {o.status === 'disetujui' && (
          <>
            {can('order') && <button className="btn" disabled={o.dist === 'diterima' || !!next || isPast} onClick={() => openOrderForm({ fromOrderId: o.id })}>Ubah pesanan</button>}
            <button className="btn" onClick={() => openModal('label', o.id)}><Printer size={15} /> Cetak label</button>
            {o.dist === 'diterima' && !o.intake && can('intake') && (
              <button className="btn primary" onClick={() => openModal('intake', o.id)}><Utensils size={15} /> Catat asupan</button>
            )}
          </>
        )}
        {o.status === 'diganti' && <button className="btn" onClick={() => openModal('label', o.id)}><Printer size={15} /> Lihat label lama</button>}
        <span className="spacer" />
        {['draf', 'menunggu', 'revisi', 'disetujui'].includes(o.status) && o.dist !== 'diterima' && !isPast && can('order') && (
          <button className="btn danger-soft" onClick={() => setDialog('batal')}>Batalkan</button>
        )}
        {(!can('verify') && o.status === 'menunggu') && <div className="xs muted" style={{ width: '100%' }}>{CAN_REASON.verify} Anda dapat melihat pesanan.</div>}
        {!can('order') && (['draf', 'revisi'].includes(o.status) || (o.status === 'disetujui' && o.dist !== 'diterima')) && <div className="xs muted" style={{ width: '100%' }}>{CAN_REASON.order} Anda dapat melihat pesanan.</div>}
        {o.status === 'disetujui' && o.dist !== 'diterima' && next && <div className="xs muted" style={{ width: '100%' }}>Perubahan {next.id} masih {next.status === 'revisi' ? 'perlu revisi' : next.status === 'draf' ? 'berupa draf' : 'menunggu verifikasi'}.</div>}
        {o.status === 'disetujui' && o.dist !== 'diterima' && !next && isPast && <div className="xs muted" style={{ width: '100%' }}>Tanggal pelayanan sudah lewat.</div>}
        {o.status === 'disetujui' && o.dist === 'diterima' && <div className="xs muted" style={{ width: '100%' }}>Makanan sudah diterima pasien; pesanan tidak dapat diubah atau dibatalkan.</div>}
      </div>

      {dialog === 'batal' && <CancelDialog o={o} onClose={() => setDialog(null)} />}
      {dialog === 'revisi' && <RevisionDialog o={o} onClose={() => setDialog(null)} />}
    </Drawer>
  );
}

function CancelDialog({ o, onClose }) {
  const cancel = useStore((s) => s.cancelOrder);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  return (
    <ConfirmDialog
      title={`Batalkan ${o.id}?`}
      confirmLabel="Batalkan pesanan"
      cancelLabel="Kembali"
      onCancel={onClose}
      onConfirm={async () => {
        if (reason.trim().length < 3) return setErr('Tuliskan alasan pembatalan.');
        const result = await runOnlineAction(
          () => cancel(o.id, reason.trim()),
          () => toast.success(o.status === 'disetujui' ? 'Pesanan dibatalkan dan dikeluarkan dari produksi' : 'Pesanan dibatalkan'),
        );
        if (result.ok) onClose();
      }}
    >
      <p className="ink2">
        {o.status === 'disetujui' ? 'Porsi ini akan dikeluarkan dari kebutuhan produksi dan distribusi.' : 'Pesanan tidak akan diproses.'}
        {o.replacesId ? ' Versi sebelumnya tetap berlaku.' : ''}
      </p>
      <div className="mt12">
        <Field label="Alasan pembatalan" required error={err} htmlFor="c-r">
          <input id="c-r" className={`input ${err ? 'invalid' : ''}`} value={reason} onChange={(e) => { setReason(e.target.value); setErr(''); }} placeholder="Mis. pasien pulang, instruksi DPJP" />
        </Field>
      </div>
    </ConfirmDialog>
  );
}

function RevisionDialog({ o, onClose }) {
  const rev = useStore((s) => s.requestRevision);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  return (
    <Modal
      title="Kembalikan untuk revisi"
      sub={o.id}
      onClose={onClose}
      size="narrow"
      footer={
        <>
          <button className="btn" onClick={onClose}>Batal</button>
          <button className="btn primary" onClick={async () => {
            if (note.trim().length < 5) return setErr('Jelaskan bagian yang perlu diperbaiki.');
            const result = await runOnlineAction(
              () => rev(o.id, note.trim()),
              () => toast.success('Pesanan dikembalikan untuk revisi'),
            );
            if (result.ok) onClose();
          }}>Kirim catatan revisi</button>
        </>
      }
    >
      <Field label="Catatan revisi" required error={err} htmlFor="rv">
        <textarea id="rv" className={`textarea ${err ? 'invalid' : ''}`} value={note} onChange={(e) => { setNote(e.target.value); setErr(''); }} />
      </Field>
    </Modal>
  );
}
