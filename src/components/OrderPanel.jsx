import { useState } from 'react';
import { toast } from 'sonner';
import { X, Repeat2, ShieldAlert, MoonStar, ChefHat, ArrowRight, History as HistoryIcon, Printer, PauseCircle, Utensils } from 'lucide-react';
import { useStore, CAN, CAN_REASON } from '../store.js';
import { Drawer, OrderStatus, ProdStatus, DistStatus, AllergyFlag, PuasaFlag, Kv, ConfirmDialog, Modal, Field } from './ui.jsx';
import { DISHES } from '../data/master.js';
import {
  dietById, formById, wardById, mealById, componentsForOrder, conflictSlots, isPuasaFor, distState, holdInfo, estNutrition, TRAY_SLOTS, allergenById, intakeAvg,
} from '../lib/logic.js';
import { fmtDate, fmtTs, todayStr } from '../lib/date.js';
import { runOnlineAction } from '../lib/runOnlineAction.js';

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
            Pesanan diet <span className="num">{o.id}</span> <span className="version-chip">v{o.version}</span>
          </div>
          <button className="btn ghost" style={{ padding: 0, minHeight: 0, justifyContent: 'flex-start', fontSize: 18, fontWeight: 600, textAlign: 'left', whiteSpace: 'normal' }} onClick={() => openPatient(p.id)}>
            {p.name}
          </button>
          <div className="small ink2">
            {p.rm} · {wardById[p.wardId].name} {p.bed} · {fmtDate(o.date, { weekday: true })} · Makan {mealById[o.meal].label.toLowerCase()}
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
        <div className="col gap12 mt12">
          {old && (
            <div className="callout amber">
              <Repeat2 size={16} />
              <div style={{ flex: 1 }}>
                <div className="callout-t">Perubahan dari {old.id} (v{old.version})</div>
                <div>
                  {old.dietId !== o.dietId && <>Diet: {dietById[old.dietId].short} → <b>{dietById[o.dietId].short}</b>. </>}
                  {old.formId !== o.formId && <>Bentuk: {formById[old.formId].name} → <b>{formById[o.formId].name}</b>. </>}
                  {old.dietId === o.dietId && old.formId === o.formId && <>Catatan pelayanan diperbarui. </>}
                </div>
                <div className="small">Alasan: {o.changeReason}</div>
                {o.status === 'menunggu' && old.production !== 'belum' && <div className="small mt4"><b>Produksi versi lama sudah dimulai.</b> Versi lama tetap dihitung sampai perubahan ini disetujui.</div>}
                <button className="btn sm mt8" onClick={() => openOrder(old.id)}>Lihat versi sebelumnya</button>
              </div>
            </div>
          )}
          {next && next.status !== 'dibatalkan' && (
            <div className={`callout ${o.status === 'diganti' ? 'gray' : 'amber'}`}>
              <Repeat2 size={16} />
              <div style={{ flex: 1 }}>
                <div className="callout-t">{o.status === 'diganti' ? `Digantikan oleh ${next.id} (v${next.version})` : `Perubahan ${next.id} menunggu verifikasi`}</div>
                {o.status === 'diganti' ? 'Versi ini tidak lagi dihitung dan labelnya tidak berlaku.' : 'Versi ini masih berlaku sampai perubahan disetujui.'}
                <div><button className="btn sm mt8" onClick={() => openOrder(next.id)}>Buka {next.id} <ArrowRight size={14} /></button></div>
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
                  <button className="btn sm" disabled={!can('produce')} onClick={() => act(() => A.acknowledgeKitchen(o.id), 'Perubahan ditandai sudah ditinjau dapur')}>Tandai sudah ditinjau</button>
                  {!can('produce') && <span className="xs muted" style={{ marginLeft: 8 }}>{CAN_REASON.produce}</span>}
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
                  <button className="btn sm" disabled={!can('clinical') || o.status !== 'disetujui'} onClick={() => openModal('resolve', o.id)}>Tentukan pengganti</button>
                  {!can('clinical') && <span className="xs muted" style={{ marginLeft: 8 }}>{CAN_REASON.clinical}</span>}
                </div>
              </div>
            </div>
          )}
          {puasa && o.status === 'disetujui' && o.dist !== 'diterima' && (
            <div className="callout amber">
              <MoonStar size={16} />
              <div>
                <div className="callout-t">Ditahan karena puasa</div>
                {p.puasa.alasan}, sampai {fmtTs(p.puasa.selesai)}. Porsi ini tidak masuk kebutuhan produksi aktif.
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
                  <button className="btn sm" disabled={!can('distribute')} onClick={() => act(() => A.releaseHold(o.id), 'Penahanan dilepas')}>Lepas penahanan</button>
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
            <div className="callout gray"><div><div className="callout-t">Dibatalkan</div>{o.cancelReason}</div></div>
          )}
        </div>

        <div className="section-title mt16">Detail pesanan</div>
        <div className="mt8">
          <Kv
            items={[
              ['Jenis diet', <b key="d">{dietById[o.dietId].name}</b>],
              ['Bentuk makanan', formById[o.formId].name],
              ['Catatan alergi', o.allergyNote || <span className="muted" key="n">—</span>],
              ['Status puasa', puasa ? 'Puasa pada waktu makan ini' : p.puasa ? 'Puasa di luar waktu makan ini' : 'Tidak puasa'],
              ['Catatan pelayanan', o.serviceNote || <span className="muted" key="s">—</span>],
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
                      {sub && <span className="pill tone-primary" style={{ height: 18, fontSize: 11, marginLeft: 6 }}>Pengganti</span>}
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
        <div className="xs muted mt4">Estimasi per porsi: ±{nut.e} kkal, ±{nut.p.toLocaleString('id-ID')} g protein (perkiraan dari resep standar).</div>

        <button className="btn ghost sm mt16" onClick={() => setShowHistory(!showHistory)} aria-expanded={showHistory}>
          <HistoryIcon size={14} /> {showHistory ? 'Sembunyikan riwayat' : 'Lihat Riwayat'} ({o.history.length})
        </button>
        {showHistory && (
          <ul className="timeline mt8">
            {[...o.history].reverse().map((h, i) => (
              <li key={i}>
                <div className="tl-t">{h.text}</div>
                <div className="tl-m">{fmtTs(h.ts)} · {h.by}</div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Tindakan */}
      <div className="drawer-f">
        {o.status === 'draf' && (
          <>
            <button className="btn" disabled={!can('order')} onClick={() => openOrderForm({ editId: o.id })}>Ubah</button>
            <button className="btn primary" disabled={!can('order')} onClick={() => act(() => A.submitOrder(o.id), 'Pesanan diajukan untuk verifikasi')}>Ajukan Verifikasi</button>
          </>
        )}
        {o.status === 'menunggu' && (
          <>
            <button className="btn primary" disabled={!can('verify')} onClick={() => act(() => A.approveOrder(o.id), o.replacesId ? 'Perubahan disetujui; versi lama digantikan dan kebutuhan produksi diperbarui' : 'Pesanan disetujui; kebutuhan produksi bertambah')}>
              Setujui Pesanan
            </button>
            <button className="btn" disabled={!can('verify')} onClick={() => setDialog('revisi')}>Revisi Pesanan</button>
          </>
        )}
        {o.status === 'revisi' && (
          <button className="btn primary" disabled={!can('order')} onClick={() => openOrderForm({ editId: o.id })}>Perbaiki & ajukan ulang</button>
        )}
        {o.status === 'disetujui' && (
          <>
            <button className="btn" disabled={!can('order') || o.dist === 'diterima' || !!next || isPast} onClick={() => openOrderForm({ fromOrderId: o.id })}>Ubah pesanan</button>
            <button className="btn" onClick={() => openModal('label', o.id)}><Printer size={15} /> Cetak Label</button>
            {o.dist === 'diterima' && !o.intake && (
              <button className="btn primary" disabled={!can('intake')} onClick={() => openModal('intake', o.id)}><Utensils size={15} /> Catat asupan</button>
            )}
          </>
        )}
        {o.status === 'diganti' && <button className="btn" onClick={() => openModal('label', o.id)}><Printer size={15} /> Lihat label lama</button>}
        <span className="spacer" />
        {['draf', 'menunggu', 'revisi', 'disetujui'].includes(o.status) && o.dist !== 'diterima' && !isPast && (
          <button className="btn danger-soft" disabled={!can('order')} onClick={() => setDialog('batal')}>Batalkan</button>
        )}
        {(!can('verify') && o.status === 'menunggu') && <div className="xs muted" style={{ width: '100%' }}>{CAN_REASON.verify}</div>}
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
          () => toast.success(o.status === 'disetujui' ? 'Pesanan dibatalkan; kebutuhan produksi aktif berkurang' : 'Pesanan dibatalkan'),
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
