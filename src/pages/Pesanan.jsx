import { useMemo, useState, useEffect } from 'react';
import { toast } from 'sonner';
import { Plus, Search, ShieldAlert, MoonStar, ClipboardX, ChefHat, CheckCheck } from 'lucide-react';
import { useStore, CAN, CAN_REASON } from '../store.js';
import { Header, GlobalFilters, useFilterContext } from '../components/Shell.jsx';
import { OrderStatus, ProdStatus, DistStatus, Tabs, EmptyState } from '../components/ui.jsx';
import { patientMap, filterOrders, needsReview, dietById, formById, wardById, mealById, distState, conflictSlots, isPuasaFor } from '../lib/logic.js';
import { runOnlineAction } from '../lib/runOnlineAction.js';

const TABS = [
  { value: 'semua', label: 'Semua' },
  { value: 'tinjau', label: 'Perlu ditinjau' },
  { value: 'menunggu', label: 'Menunggu verifikasi' },
  { value: 'disetujui', label: 'Disetujui' },
  { value: 'revisi', label: 'Perlu revisi' },
  { value: 'draf', label: 'Draf' },
  { value: 'tutup', label: 'Dibatalkan / diganti' },
];

export default function Pesanan({ onMenu }) {
  const data = useStore((s) => s.data);
  const filters = useStore((s) => s.filters);
  const focus = useStore((s) => s.focus);
  const role = useStore((s) => s.role);
  const panel = useStore((s) => s.panel);
  const openOrder = useStore((s) => s.openOrder);
  const openOrderForm = useStore((s) => s.openOrderForm);
  const approve = useStore((s) => s.approveOrder);
  const ctx = useFilterContext();
  const [tab, setTab] = useState(focus && TABS.some((t) => t.value === focus) ? focus : 'semua');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState([]);
  useEffect(() => {
    if (focus && TABS.some((t) => t.value === focus)) setTab(focus);
  }, [focus]);

  const pm = useMemo(() => patientMap(data), [data]);
  const base = useMemo(() => filterOrders(data, filters, pm), [data, filters, pm]);
  const match = (o, t) => {
    if (t === 'semua') return true;
    if (t === 'tinjau') return needsReview(data, o, pm[o.patientId]);
    if (t === 'tutup') return o.status === 'dibatalkan' || o.status === 'diganti';
    return o.status === t;
  };
  const counts = Object.fromEntries(TABS.map((t) => [t.value, base.filter((o) => match(o, t.value)).length]));
  const rows = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return base
      .filter((o) => match(o, tab))
      .filter((o) => {
        if (!qq) return true;
        const p = pm[o.patientId];
        return p.name.toLowerCase().includes(qq) || p.rm.replace(/-/g, '').includes(qq.replace(/-/g, '')) || o.id.toLowerCase().includes(qq);
      })
      .sort((a, b) => {
        const pa = pm[a.patientId];
        const pb = pm[b.patientId];
        return (a.meal + pa.bed + a.version).localeCompare(b.meal + pb.bed + b.version);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, tab, q, pm]);

  const canVerify = CAN.verify.includes(role);
  const selectable = rows.filter((o) => o.status === 'menunggu');
  const bulkApprove = async () => {
    for (const id of sel) {
      const result = await runOnlineAction(() => approve(id));
      if (!result.ok) return;
    }
    toast.success(`${sel.length} pesanan disetujui; kebutuhan produksi diperbarui`);
    setSel([]);
  };

  return (
    <>
      <Header
        title="Pesanan Diet"
        context={ctx}
        filters={<GlobalFilters allowAllMeals />}
        onMenu={onMenu}
      />
      <div className="content">
        <Tabs value={tab} onChange={(v) => { setTab(v); setSel([]); }} tabs={TABS.map((t) => ({ ...t, n: counts[t.value] }))} label="Status pesanan" />
        <div className="toolbar mt12">
          <div className="search">
            <Search size={15} aria-hidden />
            <input className="input" placeholder="Cari pasien, No. RM, atau nomor pesanan" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari pesanan" />
          </div>
          {canVerify && sel.length > 0 && (
            <button className="btn primary" onClick={bulkApprove}><CheckCheck size={16} /> Setujui {sel.length} pesanan</button>
          )}
          <span className="spacer" />
          <span className="xs muted">{rows.length} pesanan</span>
          <button className="btn primary" disabled={!CAN.order.includes(role)} title={CAN.order.includes(role) ? undefined : CAN_REASON.order} onClick={() => openOrderForm({})}>
            <Plus size={16} /> Pesanan baru
          </button>
        </div>
        {!CAN.order.includes(role) && <div className="xs muted" style={{ marginTop: -6, marginBottom: 10 }}>{CAN_REASON.order}</div>}

        <div className="table-wrap" style={{ maxHeight: 'calc(100vh - 250px)' }}>
          <table className="tbl">
            <thead>
              <tr>
                {canVerify && (
                  <th style={{ width: 36 }}>
                    <input
                      type="checkbox"
                      aria-label="Pilih semua pesanan menunggu verifikasi"
                      disabled={!selectable.length}
                      checked={selectable.length > 0 && sel.length === selectable.length}
                      onChange={(e) => setSel(e.target.checked ? selectable.map((o) => o.id) : [])}
                    />
                  </th>
                )}
                <th>Pasien</th>
                <th>Lokasi</th>
                <th>Waktu</th>
                <th>Diet · bentuk</th>
                <th>Persetujuan</th>
                <th>Produksi</th>
                <th>Distribusi</th>
                <th>Klinis</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => {
                const p = pm[o.patientId];
                const conflict = o.status !== 'dibatalkan' && o.status !== 'diganti' && conflictSlots(data, o, p).length > 0;
                const puasa = isPuasaFor(p, o.date, o.meal);
                return (
                  <tr key={o.id} className={`clickable${panel?.id === o.id ? ' selected' : ''}`} tabIndex={0} onClick={() => openOrder(o.id)} onKeyDown={(e) => e.key === 'Enter' && openOrder(o.id)}>
                    {canVerify && (
                      <td onClick={(e) => e.stopPropagation()}>
                        {o.status === 'menunggu' && (
                          <input type="checkbox" aria-label={`Pilih ${o.id}`} checked={sel.includes(o.id)} onChange={(e) => setSel(e.target.checked ? [...sel, o.id] : sel.filter((x) => x !== o.id))} />
                        )}
                      </td>
                    )}
                    <td style={{ maxWidth: 240 }}>
                      <div className="cell-name truncate">{p.name}</div>
                      <div className="cell-sub row gap4">
                        <span className="num">{p.rm}</span>
                        <span className="version-chip">v{o.version}</span>
                      </div>
                    </td>
                    <td className="nowrap">{wardById[p.wardId].name} <span className="muted">· {p.bed}</span></td>
                    <td>{mealById[o.meal].label}</td>
                    <td>
                      <div>{dietById[o.dietId].name}</div>
                      <div className="cell-sub">{formById[o.formId].name}{o.replacesId ? ' · perubahan' : ''}</div>
                    </td>
                    <td><OrderStatus status={o.status} /></td>
                    <td>
                      {o.status === 'disetujui' ? (
                        <div className="col" style={{ gap: 3 }}>
                          <ProdStatus status={o.production} />
                          {o.kitchenReview && <span className="xs" style={{ color: 'var(--red)', display: 'inline-flex', gap: 4, alignItems: 'center' }}><ChefHat size={12} /> Tinjau ulang</span>}
                        </div>
                      ) : <span className="muted small">—</span>}
                    </td>
                    <td>{o.status === 'disetujui' ? <DistStatus state={distState(data, o, p)} /> : <span className="muted small">—</span>}</td>
                    <td>
                      <div className="row gap4">
                        {conflict && <span className="flag allergy solid" title="Konflik alergi"><ShieldAlert size={13} /> Alergi</span>}
                        {puasa && <span className="flag fasting" title="Puasa"><MoonStar size={13} /> Puasa</span>}
                        {p.allergy.status === 'belum_dikaji' && <span className="flag unknown" title="Alergi belum dikaji">?</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && (
            <EmptyState
              icon={ClipboardX}
              title={tab === 'semua' ? 'Belum ada pesanan untuk filter ini' : 'Tidak ada pesanan dengan status ini'}
              action={CAN.order.includes(role) && <button className="btn primary sm" onClick={() => openOrderForm({})}><Plus size={14} /> Buat pesanan</button>}
            >
              {tab === 'semua' ? 'Ganti tanggal atau waktu makan di atas, atau buat pesanan diet baru dari daftar pasien.' : 'Pilih tab lain atau ubah filter tanggal, bangsal, dan waktu makan.'}
            </EmptyState>
          )}
        </div>
      </div>
    </>
  );
}
