import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Truck, CheckCircle2, Printer, PauseCircle, Utensils, Play, LayoutGrid, List, PackageOpen, ShieldAlert, MoonStar } from 'lucide-react';
import { useStore, CAN, CAN_REASON } from '../store.js';
import { Header, GlobalFilters, useFilterContext } from '../components/Shell.jsx';
import { Segmented, DistStatus, AllergyFlag, PuasaFlag, EmptyState } from '../components/ui.jsx';
import { WARDS } from '../data/master.js';
import { patientMap, filterOrders, distState, holdInfo, dietById, formById, wardById, mealById, isLate, isPuasaFor, conflictSlots } from '../lib/logic.js';
import { fmtTime } from '../lib/date.js';
import { runOnlineAction } from '../lib/runOnlineAction.js';

export default function Distribusi({ onMenu }) {
  const data = useStore((s) => s.data);
  const filters = useStore((s) => s.filters);
  const role = useStore((s) => s.role);
  const startDelivery = useStore((s) => s.startDelivery);
  const [view, setView] = useState('board');
  const [stateF, setStateF] = useState('semua');
  const ctx = useFilterContext();
  const canDist = CAN.distribute.includes(role);

  const pm = useMemo(() => patientMap(data), [data]);
  const orders = useMemo(
    () =>
      filterOrders(data, filters, pm)
        .filter((o) => o.status === 'disetujui')
        .map((o) => ({ o, p: pm[o.patientId], st: distState(data, o, pm[o.patientId]), hold: holdInfo(data, o, pm[o.patientId]) }))
        .sort((a, b) => (a.p.bed + a.o.meal).localeCompare(b.p.bed + b.o.meal)),
    [data, filters, pm],
  );
  const shown = orders.filter((r) => stateF === 'semua' || r.st === stateF);
  const counts = ['menunggu', 'siap', 'dalam_pengiriman', 'diterima', 'ditahan'].reduce((m, k) => ((m[k] = orders.filter((r) => r.st === k).length), m), {});
  const wards = filters.wardId === 'semua' ? WARDS : WARDS.filter((w) => w.id === filters.wardId);

  const sendAll = async (list) => {
    const result = await runOnlineAction(() => startDelivery(list.map((r) => r.o.id)));
    if (result.ok) toast.success(`${result.value} pengiriman dimulai`);
  };

  return (
    <>
      <Header title="Distribusi" context={ctx} filters={<GlobalFilters />} onMenu={onMenu} />
      <div className="content">
        <div className="toolbar">
          <Segmented
            label="Tampilan"
            value={view}
            onChange={setView}
            options={[
              { value: 'board', label: <><LayoutGrid size={14} /> Per bangsal</> },
              { value: 'list', label: <><List size={14} /> Daftar seluruh pesanan</> },
            ]}
          />
          <span className="spacer" />
          <Segmented
            label="Status distribusi"
            value={stateF}
            onChange={setStateF}
            options={[
              { value: 'semua', label: 'Semua', n: orders.length },
              { value: 'menunggu', label: 'Menunggu', n: counts.menunggu },
              { value: 'siap', label: 'Siap dikirim', n: counts.siap },
              { value: 'dalam_pengiriman', label: 'Dalam pengiriman', n: counts.dalam_pengiriman },
              { value: 'diterima', label: 'Diterima', n: counts.diterima },
              { value: 'ditahan', label: 'Ditahan', n: counts.ditahan },
            ]}
          />
        </div>
        {!canDist && <div className="xs muted" style={{ marginBottom: 10 }}>{CAN_REASON.distribute} Anda dapat melihat status dan mencetak label.</div>}

        {orders.length === 0 ? (
          <div className="card">
            <EmptyState icon={PackageOpen} title="Belum ada makanan untuk didistribusikan">
              Makanan muncul di papan ini setelah pesanan disetujui. Periksa filter tanggal dan waktu makan, atau verifikasi pesanan di halaman Pesanan Diet.
            </EmptyState>
          </div>
        ) : view === 'board' ? (
          <div className="board" style={{ gridTemplateColumns: wards.length === 1 ? 'minmax(0, 520px)' : undefined }}>
            {wards.map((w) => {
              const all = orders.filter((r) => r.p.wardId === w.id);
              const list = shown.filter((r) => r.p.wardId === w.id);
              const active = all.filter((r) => !isPuasaFor(r.p, r.o.date, r.o.meal));
              const recv = active.filter((r) => r.st === 'diterima').length;
              const ready = all.filter((r) => r.st === 'siap');
              return (
                <section key={w.id} className="trolley" aria-label={`Bangsal ${w.name}`}>
                  <div className="trolley-h">
                    <div className="trolley-title">
                      <h3>{w.name}</h3>
                      <span className="xs muted">{w.desc}</span>
                      <span className="spacer" />
                      <span className="small num"><b>{recv}</b><span className="muted">/{active.length} diterima</span></span>
                    </div>
                    <div className="wardbar" style={{ margin: '8px 0 0' }} aria-hidden>
                      <span className="b-sent" style={{ width: `${active.length ? (active.filter((r) => r.st === 'dalam_pengiriman' || r.st === 'diterima').length / active.length) * 100 : 0}%` }} />
                      <span className="b-recv" style={{ width: `${active.length ? (recv / active.length) * 100 : 0}%` }} />
                    </div>
                  </div>
                  <div className="trolley-b">
                    {list.length === 0 && <div className="small muted" style={{ padding: '10px 4px' }}>Tidak ada item dengan status ini.</div>}
                    {list.map((r) => <DeliveryCard key={r.o.id} r={r} canDist={canDist} />)}
                  </div>
                  {ready.length > 0 && (
                    <div className="trolley-actions">
                      <button className="btn primary touch" style={{ width: '100%' }} disabled={!canDist} onClick={() => sendAll(ready)}>
                        <Truck size={16} /> Kirim semua yang siap ({ready.length})
                      </button>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <div className="table-wrap" style={{ maxHeight: 'calc(100vh - 230px)' }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Pasien</th>
                  <th>Lokasi</th>
                  <th>Diet · bentuk</th>
                  <th>Alergi</th>
                  <th>Waktu</th>
                  <th>Status</th>
                  <th className="r">Kirim</th>
                  <th className="r">Terima</th>
                  <th>Petugas</th>
                  <th>Tindakan</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.o.id}>
                    <td style={{ maxWidth: 220 }}><div className="cell-name truncate">{r.p.name}</div><div className="cell-sub num">{r.p.rm}</div></td>
                    <td className="nowrap">{wardById[r.p.wardId].name} · {r.p.bed}</td>
                    <td><div>{dietById[r.o.dietId].short}</div><div className="cell-sub">{formById[r.o.formId].name}</div></td>
                    <td><AllergyFlag allergy={r.p.allergy} compact conflict={conflictSlots(data, r.o, r.p).length > 0} /></td>
                    <td>{mealById[r.o.meal].label}</td>
                    <td>
                      <DistStatus state={r.st} />
                      {r.hold && <div className="xs" style={{ color: 'var(--red)', marginTop: 3 }}>{r.hold.text}</div>}
                    </td>
                    <td className="r">{fmtTime(r.o.sentAt)}</td>
                    <td className="r">{fmtTime(r.o.receivedAt)}{isLate(r.o) && <div className="xs" style={{ color: 'var(--amber)' }}>lewat batas</div>}</td>
                    <td className="small">{r.o.courier || '—'}</td>
                    <td><Actions r={r} canDist={canDist} compact /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shown.length === 0 && <EmptyState title="Tidak ada item dengan status ini">Pilih status lain di atas.</EmptyState>}
          </div>
        )}
      </div>
    </>
  );
}

function DeliveryCard({ r, canDist }) {
  const { o, p, st, hold } = r;
  const openOrder = useStore((s) => s.openOrder);
  const data = useStore((s) => s.data);
  const conflict = conflictSlots(data, o, p).length > 0;
  return (
    <article className={`dcard${st === 'ditahan' ? ' held' : ''}${st === 'diterima' ? ' done' : ''}`}>
      <div className="dc-top">
        <span className="bed">{p.bed}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <button className="dc-name btn ghost" style={{ padding: 0, minHeight: 0, height: 'auto', whiteSpace: 'normal', textAlign: 'left', justifyContent: 'flex-start' }} onClick={() => openOrder(o.id)}>
            {p.name}
          </button>
          <div className="dc-meta num">{p.rm}</div>
        </div>
      </div>
      <div className="row" style={{ gap: 6 }}>
        <DistStatus state={st} />
        <span className="xs muted">Makan {mealById[o.meal].label.toLowerCase()}</span>
      </div>
      <div className="small">
        <b>{dietById[o.dietId].name}</b> · {formById[o.formId].name}
      </div>
      <div className="row wrap" style={{ gap: 5 }}>
        <AllergyFlag allergy={p.allergy} compact conflict={conflict} />
        {isPuasaFor(p, o.date, o.meal) && <PuasaFlag puasa={p.puasa} />}
      </div>
      {hold && (
        <div className="dc-hold">
          {hold.kind === 'alergi' ? <ShieldAlert size={14} /> : hold.kind === 'puasa' ? <MoonStar size={14} /> : <PauseCircle size={14} />}
          <span>{hold.text}{hold.kind === 'alergi' ? ' — menunggu pengganti dari dietisien' : ''}</span>
        </div>
      )}
      {(o.sentAt || o.receivedAt) && (
        <div className="dc-meta">
          {o.sentAt && <>Kirim {fmtTime(o.sentAt)}</>}
          {o.receivedAt && <> · Terima {fmtTime(o.receivedAt)}{isLate(o) ? ' (lewat batas)' : ''}</>}
          {o.courier && <> · {o.courier}</>}
        </div>
      )}
      <Actions r={r} canDist={canDist} />
    </article>
  );
}

function Actions({ r, canDist, compact }) {
  const { o, st, hold } = r;
  const openModal = useStore((s) => s.openModal);
  const openOrder = useStore((s) => s.openOrder);
  const startDelivery = useStore((s) => s.startDelivery);
  const release = useStore((s) => s.releaseHold);
  const role = useStore((s) => s.role);
  const cls = `btn ${compact ? 'sm' : 'touch sm'}`;
  return (
    <div className="dc-actions">
      {st === 'menunggu' && <span className="xs muted">Menunggu dapur ({o.production === 'disiapkan' ? 'sedang disiapkan' : 'belum dimulai'})</span>}
      {st === 'siap' && (
        <button className={`${cls} primary`} disabled={!canDist} onClick={() => runOnlineAction(() => startDelivery([o.id]), () => toast.success('Pengiriman dimulai'))}>
          <Play size={14} /> Mulai Pengiriman
        </button>
      )}
      {st === 'dalam_pengiriman' && (
        <button className={`${cls} primary`} disabled={!canDist} onClick={() => openModal('receive', o.id)}>
          <CheckCircle2 size={14} /> Konfirmasi Diterima
        </button>
      )}
      {st === 'diterima' && !o.intake && (
        <button className={cls} disabled={!CAN.intake.includes(role)} onClick={() => openModal('intake', o.id)}>
          <Utensils size={14} /> Catat asupan
        </button>
      )}
      {st === 'diterima' && o.intake && <span className="xs" style={{ color: 'var(--green)', display: 'inline-flex', gap: 4, alignItems: 'center' }}><CheckCircle2 size={12} /> Asupan tercatat</span>}
      {st === 'ditahan' && hold?.kind === 'manual' && (
        <button className={cls} disabled={!canDist} onClick={() => runOnlineAction(() => release(o.id), () => toast.success('Penahanan dilepas'))}>Lepas penahanan</button>
      )}
      {st === 'ditahan' && hold?.kind !== 'manual' && (
        <button className={cls} onClick={() => openOrder(o.id)}>Lihat pesanan</button>
      )}
      {(st === 'siap' || st === 'dalam_pengiriman') && (
        <button className={`${cls} ghost`} disabled={!canDist} onClick={() => openModal('hold', o.id)}>
          <PauseCircle size={14} /> {compact ? 'Tahan' : 'Tahan Pengiriman'}
        </button>
      )}
      {st !== 'diterima' && (
        <button className={`${cls} ghost`} onClick={() => openModal('label', o.id)} aria-label={`Cetak label ${r.p.name}`}>
          <Printer size={14} /> {compact ? '' : 'Cetak Label'}
        </button>
      )}
    </div>
  );
}
