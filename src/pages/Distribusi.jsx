import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Truck, CheckCircle2, Printer, PauseCircle, Utensils, Play, LayoutGrid, List, PackageOpen, ShieldAlert, MoonStar, Undo2 } from 'lucide-react';
import { useStore, CAN, CAN_REASON } from '../store.js';
import { Header, GlobalFilters, useDateDeadlineContext } from '../components/Shell.jsx';
import { Segmented, DistStatus, AllergyFlag, PuasaFlag, EmptyState, Pill, Sep } from '../components/ui.jsx';
import { WARDS } from '../data/master.js';
import { patientMap, filterOrders, distState, holdInfo, dietById, formById, wardById, mealById, isLate, isPuasaFor, conflictSlots } from '../lib/logic.js';
import { fmtTime } from '../lib/date.js';
import { runOnlineAction } from '../lib/runOnlineAction.js';

// Short reason under the status: what the tray is waiting for, or why it is held.
function statusNote(r) {
  if (r.recall) return r.recall === 'dibatalkan' ? 'Pesanan dibatalkan' : 'Pesanan diubah';
  if (r.hold) return r.hold.kind === 'alergi' ? 'Menunggu pengganti' : r.hold.text;
  if (r.st === 'menunggu') return r.o.production === 'disiapkan' ? 'Sedang disiapkan' : 'Belum dimulai';
  return '';
}

export default function Distribusi({ onMenu }) {
  const data = useStore((s) => s.data);
  const filters = useStore((s) => s.filters);
  const role = useStore((s) => s.role);
  const go = useStore((s) => s.go);
  const startDelivery = useStore((s) => s.startDelivery);
  const [view, setView] = useState('board');
  const [stateF, setStateF] = useState('semua');
  const ctx = useDateDeadlineContext();
  const canDist = CAN.distribute.includes(role);
  const allMeals = filters.meal === 'semua';

  const pm = useMemo(() => patientMap(data), [data]);
  const inFilter = useMemo(() => filterOrders(data, filters, pm), [data, filters, pm]);
  const orders = useMemo(
    () =>
      inFilter
        .filter((o) => o.status === 'disetujui')
        .map((o) => ({ o, p: pm[o.patientId], st: distState(data, o, pm[o.patientId]), hold: holdInfo(data, o, pm[o.patientId]) }))
        .sort((a, b) => (a.p.bed + a.o.meal).localeCompare(b.p.bed + b.o.meal)),
    [data, inFilter, pm],
  );
  // Trays already on their way whose order was replaced or cancelled: always shown, first.
  const recalls = useMemo(
    () =>
      inFilter
        .filter((o) => (o.status === 'diganti' || o.status === 'dibatalkan') && o.dist === 'dalam_pengiriman')
        .map((o) => ({ o, p: pm[o.patientId], st: 'tarik', hold: null, recall: o.status })),
    [inFilter, pm],
  );
  const shown = orders.filter((r) => stateF === 'semua' || r.st === stateF);
  const counts = ['menunggu', 'siap', 'dalam_pengiriman', 'diterima', 'ditahan'].reduce((m, k) => ((m[k] = orders.filter((r) => r.st === k).length), m), {});
  const wards = filters.wardId === 'semua' ? WARDS : WARDS.filter((w) => w.id === filters.wardId);
  const empty = orders.length === 0 && recalls.length === 0;

  const sendAll = async (list) => {
    const result = await runOnlineAction(() => startDelivery(list.map((r) => r.o.id)));
    if (result.ok) toast.success(`${result.value} pengiriman dimulai`);
  };

  return (
    <>
      <Header title="Distribusi" context={ctx} filters={<GlobalFilters allowAllMeals />} onMenu={onMenu} />
      <div className="content dist-page">
        {!empty && (
          <div className="toolbar">
            <Segmented
              label="Tampilan"
              value={view}
              onChange={setView}
              options={[
                { value: 'board', label: <><LayoutGrid size={14} /> Per bangsal</> },
                { value: 'list', label: <><List size={14} /> Daftar</> },
              ]}
            />
            <span className="spacer" />
            <Segmented
              label="Status distribusi"
              value={stateF}
              onChange={setStateF}
              options={[
                { value: 'semua', label: 'Semua', n: orders.length },
                { value: 'menunggu', label: 'Menunggu dapur', n: counts.menunggu },
                { value: 'siap', label: 'Siap dikirim', n: counts.siap },
                { value: 'dalam_pengiriman', label: 'Dalam pengiriman', n: counts.dalam_pengiriman },
                { value: 'diterima', label: 'Diterima', n: counts.diterima },
                { value: 'ditahan', label: 'Ditahan', n: counts.ditahan },
              ]}
            />
          </div>
        )}
        {!canDist && !empty && <div className="xs muted" style={{ marginBottom: 10 }}>{CAN_REASON.distribute} Anda dapat melihat status dan mencetak label.</div>}

        {empty ? (
          <div className="card">
            <EmptyState icon={PackageOpen} title="Belum ada makanan untuk didistribusikan" action={<button className="btn sm" onClick={() => go('pesanan')}>Buka Pesanan Diet</button>}>
              Makanan muncul setelah pesanan disetujui.
            </EmptyState>
          </div>
        ) : view === 'board' ? (
          <>
            <div className="legend dist-legend">
              <span><i style={{ background: 'var(--accent)' }} />Dikirim</span>
              <span><i style={{ background: 'var(--green)' }} />Diterima</span>
            </div>
            <div className="board" style={{ gridTemplateColumns: wards.length === 1 ? 'minmax(0, 520px)' : undefined }}>
              {wards.map((w) => {
                const all = orders.filter((r) => r.p.wardId === w.id);
                const back = recalls.filter((r) => r.p.wardId === w.id);
                const list = shown.filter((r) => r.p.wardId === w.id);
                const active = all.filter((r) => !isPuasaFor(r.p, r.o.date, r.o.meal));
                const recv = active.filter((r) => r.st === 'diterima').length;
                const ready = all.filter((r) => r.st === 'siap');
                const none = all.length === 0 && back.length === 0;
                return (
                  <section key={w.id} className="trolley" aria-label={`Bangsal ${w.name}`}>
                    <div className="trolley-h">
                      <div className="trolley-title">
                        <h3>{w.name}</h3>
                        <span className="xs muted">{w.desc}</span>
                        <span className="spacer" />
                        {active.length > 0 && <span className="small"><b>{recv}</b><span className="muted">/{active.length} diterima</span></span>}
                      </div>
                      {active.length > 0 && (
                        <div className="wardbar" style={{ margin: '8px 0 0' }} aria-hidden>
                          <span className="b-sent" style={{ width: `${(active.filter((r) => r.st === 'dalam_pengiriman' || r.st === 'diterima').length / active.length) * 100}%` }} />
                          <span className="b-recv" style={{ width: `${(recv / active.length) * 100}%` }} />
                        </div>
                      )}
                    </div>
                    <div className="trolley-b">
                      {none && <div className="small muted" style={{ padding: '10px 4px' }}>Belum ada pesanan.</div>}
                      {back.map((r) => <DeliveryCard key={r.o.id} r={r} canDist={canDist} allMeals={allMeals} />)}
                      {!none && all.length > 0 && list.length === 0 && <div className="small muted" style={{ padding: '10px 4px' }}>Tidak ada porsi dengan status ini.</div>}
                      {list.map((r) => <DeliveryCard key={r.o.id} r={r} canDist={canDist} allMeals={allMeals} />)}
                    </div>
                    {canDist && ready.length > 0 && (
                      <div className="trolley-actions">
                        <button className="btn primary touch" style={{ width: '100%' }} onClick={() => sendAll(ready)}>
                          <Truck size={16} /> Kirim semua yang siap ({ready.length})
                        </button>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          </>
        ) : (
          <div className="table-wrap" style={{ maxHeight: 'calc(100vh - 230px)' }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Pasien</th>
                  <th>Lokasi</th>
                  <th>Diet<Sep />bentuk</th>
                  <th>Alergi</th>
                  {allMeals && <th>Waktu</th>}
                  <th>Status</th>
                  <th>Pengiriman</th>
                  <th>Tindakan</th>
                </tr>
              </thead>
              <tbody>
                {[...recalls, ...shown].map((r) => {
                  const note = statusNote(r);
                  return (
                    <tr key={r.o.id} className={r.recall ? 'recall-row' : undefined}>
                      <td style={{ maxWidth: 220 }}><div className="cell-name truncate">{r.p.name}</div><div className="cell-sub">{r.p.rm}{r.recall ? <><Sep />v{r.o.version}</> : null}</div></td>
                      <td className="nowrap">{wardById[r.p.wardId].name}<Sep />{r.p.bed}</td>
                      <td><div>{dietById[r.o.dietId].name}</div><div className="cell-sub">{formById[r.o.formId].name}</div></td>
                      <td><AllergyFlag allergy={r.p.allergy} compact conflict={!r.recall && conflictSlots(data, r.o, r.p).length > 0} /></td>
                      {allMeals && <td>{mealById[r.o.meal].label}</td>}
                      <td>
                        {r.recall ? <Pill tone="red" square icon={Undo2}>Tarik kembali</Pill> : <DistStatus state={r.st} />}
                        {note && <div className="xs" style={{ color: r.hold || r.recall ? 'var(--red)' : 'var(--ink-3)', marginTop: 3 }}>{note}</div>}
                      </td>
                      <td className="small"><Delivery o={r.o} /></td>
                      <td><Actions r={r} canDist={canDist} compact /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {shown.length === 0 && recalls.length === 0 && <EmptyState title="Tidak ada porsi dengan status ini">Pilih status lain di atas.</EmptyState>}
          </div>
        )}
      </div>
    </>
  );
}

function Delivery({ o }) {
  if (!o.sentAt && !o.receivedAt) return <span className="muted">Belum dikirim</span>;
  return (
    <>
      <div className="nowrap">
        {o.sentAt && <>Kirim {fmtTime(o.sentAt)}</>}
        {o.receivedAt && <><Sep />Terima {fmtTime(o.receivedAt)}{isLate(o) && <span style={{ color: 'var(--amber)' }}> (lewat batas)</span>}</>}
      </div>
      {o.courier && <div className="cell-sub">{o.courier}</div>}
    </>
  );
}

function DeliveryCard({ r, canDist, allMeals }) {
  const { o, p, st, hold, recall } = r;
  const openOrder = useStore((s) => s.openOrder);
  const data = useStore((s) => s.data);
  const conflict = !recall && conflictSlots(data, o, p).length > 0;
  return (
    <article className={`dcard${st === 'ditahan' || recall ? ' held' : ''}${st === 'diterima' ? ' done' : ''}`}>
      <div className="dc-top">
        <span className="bed">{p.bed}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <button className="dc-name btn ghost" style={{ padding: 0, minHeight: 0, height: 'auto', whiteSpace: 'normal', textAlign: 'left', justifyContent: 'flex-start' }} onClick={() => openOrder(o.id)}>
            {p.name}
          </button>
          <div className="dc-meta">{p.rm}</div>
        </div>
      </div>
      <div className="row" style={{ gap: 6 }}>
        {recall ? <Pill tone="red" square icon={Undo2}>Tarik kembali</Pill> : <DistStatus state={st} />}
        {recall && <span className="xs muted">versi lama v{o.version}</span>}
        {allMeals && <span className="xs muted">Makan {mealById[o.meal].label.toLowerCase()}</span>}
      </div>
      {recall ? (
        <div className="dc-hold">
          <Undo2 size={14} />
          <span>{recall === 'dibatalkan' ? 'Pesanan dibatalkan.' : 'Pesanan diubah.'} Jangan serahkan baki ini.</span>
        </div>
      ) : (
        <>
          <div className="small">
            <b>{dietById[o.dietId].name}</b><Sep />{formById[o.formId].name}
          </div>
          <div className="row wrap" style={{ gap: 5 }}>
            <AllergyFlag allergy={p.allergy} compact conflict={conflict} />
            {isPuasaFor(p, o.date, o.meal) && <PuasaFlag puasa={p.puasa} />}
          </div>
        </>
      )}
      {hold && (
        <div className="dc-hold">
          {hold.kind === 'alergi' ? <ShieldAlert size={14} /> : hold.kind === 'puasa' ? <MoonStar size={14} /> : <PauseCircle size={14} />}
          <span>{hold.kind === 'alergi' ? 'Menunggu menu pengganti dari dietisien' : hold.text}</span>
        </div>
      )}
      {st === 'menunggu' && <div className="dc-meta">Dapur: {o.production === 'disiapkan' ? 'sedang disiapkan' : 'belum dimulai'}</div>}
      {(o.sentAt || o.receivedAt) && (
        <div className="dc-meta">
          {o.sentAt && <>Kirim {fmtTime(o.sentAt)}</>}
          {o.receivedAt && <><Sep />Terima {fmtTime(o.receivedAt)}{isLate(o) ? ' (lewat batas)' : ''}</>}
          {o.courier && <><Sep />{o.courier}</>}
        </div>
      )}
      <Actions r={r} canDist={canDist} />
    </article>
  );
}

function Actions({ r, canDist, compact }) {
  const { o, st, hold, recall } = r;
  const openModal = useStore((s) => s.openModal);
  const openOrder = useStore((s) => s.openOrder);
  const startDelivery = useStore((s) => s.startDelivery);
  const release = useStore((s) => s.releaseHold);
  const confirmRecall = useStore((s) => s.confirmRecall);
  const role = useStore((s) => s.role);
  const cls = `btn ${compact ? 'sm' : 'touch sm'}`;
  if (recall) {
    return (
      <div className="dc-actions">
        {canDist && <button className={`${cls} primary`} onClick={() => runOnlineAction(() => confirmRecall(o.id), () => toast.success('Baki versi lama ditarik'))}>
          <Undo2 size={14} /> Sudah ditarik
        </button>}
      </div>
    );
  }
  return (
    <div className="dc-actions">
      {canDist && st === 'siap' && (
        <button className={`${cls} primary`} onClick={() => runOnlineAction(() => startDelivery([o.id]), () => toast.success('Pengiriman dimulai'))}>
          <Play size={14} /> Mulai pengiriman
        </button>
      )}
      {canDist && st === 'dalam_pengiriman' && (
        <button className={`${cls} primary`} onClick={() => openModal('receive', o.id)}>
          <CheckCircle2 size={14} /> Konfirmasi diterima
        </button>
      )}
      {st === 'diterima' && !o.intake && CAN.intake.includes(role) && (
        <button className={cls} onClick={() => openModal('intake', o.id)}>
          <Utensils size={14} /> Catat asupan
        </button>
      )}
      {st === 'diterima' && o.intake && (
        <button className={`${cls} intake-done`} onClick={() => openModal('intake', o.id)}>
          <CheckCircle2 size={14} /> Lihat asupan
        </button>
      )}
      {canDist && st === 'ditahan' && hold?.kind === 'manual' && (
        <button className={cls} onClick={() => runOnlineAction(() => release(o.id), () => toast.success('Penahanan dilepas'))}>Lepas penahanan</button>
      )}
      {st === 'ditahan' && hold?.kind !== 'manual' && (
        <button className={cls} onClick={() => openOrder(o.id)}>Lihat pesanan</button>
      )}
      {canDist && (st === 'siap' || st === 'dalam_pengiriman') && (
        <button className={cls} onClick={() => openModal('hold', o.id)}>
          <PauseCircle size={14} /> {compact ? 'Tahan' : 'Tahan pengiriman'}
        </button>
      )}
      {st !== 'diterima' && (
        <button className={cls} onClick={() => openModal('label', o.id)} aria-label={`Cetak label ${r.p.name}`} title="Cetak label">
          <Printer size={14} /> {compact ? '' : 'Cetak label'}
        </button>
      )}
    </div>
  );
}
