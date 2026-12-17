import { useMemo, useState, useEffect } from 'react';
import { toast } from 'sonner';
import { Plus, Search, ShieldAlert, ShieldQuestion, MoonStar, ClipboardX, ChefHat, CheckCheck } from 'lucide-react';
import { useStore, CAN, CAN_REASON } from '../store.js';
import { Header, GlobalFilters, useDateDeadlineContext } from '../components/Shell.jsx';
import { OrderStatus, ProdStatus, DistStatus, Tabs, EmptyState, Sep, useSlashFocus } from '../components/ui.jsx';
import { patientMap, filterOrders, needsReview, dietById, formById, wardById, mealById, distState, conflictSlots, isPuasaFor, otherAllergenText } from '../lib/logic.js';
import { runOnlineAction } from '../lib/runOnlineAction.js';
import { MEALS } from '../data/master.js';

const MEAL_ORDER = Object.fromEntries(MEALS.map((m, i) => [m.id, i]));
const isClosed = (o) => o.status === 'dibatalkan' || o.status === 'diganti';

const TABS = [
  { value: 'semua', label: 'Semua' },
  { value: 'tinjau', label: 'Perlu perhatian' },
  { value: 'menunggu', label: 'Menunggu verifikasi' },
  { value: 'disetujui', label: 'Disetujui' },
  { value: 'revisi', label: 'Perlu revisi' },
  { value: 'draf', label: 'Draf' },
  { value: 'tutup', label: 'Dibatalkan / diganti' },
];

export default function Pesanan({ onMenu }) {
  const data = useStore((s) => s.data);
  const filters = useStore((s) => s.filters);
  // Hide what the filters already say: one ward -> bed only; one meal -> no Waktu column.
  const allWards = filters.wardId === 'semua';
  const allMeals = filters.meal === 'semua';
  const focus = useStore((s) => s.focus);
  const role = useStore((s) => s.role);
  const panel = useStore((s) => s.panel);
  const openOrder = useStore((s) => s.openOrder);
  const openOrderForm = useStore((s) => s.openOrderForm);
  const approve = useStore((s) => s.approveOrder);
  const ctx = useDateDeadlineContext();
  const [tab, setTab] = useState(focus && TABS.some((t) => t.value === focus) ? focus : 'semua');
  const [q, setQ] = useState('');
  const searchRef = useSlashFocus();
  const [sel, setSel] = useState([]);
  useEffect(() => {
    if (focus && TABS.some((t) => t.value === focus)) setTab(focus);
  }, [focus]);

  // Never act on rows the user can no longer see.
  useEffect(() => setSel([]), [q, filters]);
  const pm = useMemo(() => patientMap(data), [data]);
  const base = useMemo(() => filterOrders(data, filters, pm), [data, filters, pm]);
  const match = (o, t) => {
    if (t === 'semua') return true;
    if (t === 'tinjau') return needsReview(data, o, pm[o.patientId]);
    if (t === 'tutup') return o.status === 'dibatalkan' || o.status === 'diganti';
    return o.status === t;
  };
  const counts = Object.fromEntries(TABS.map((t) => [t.value, base.filter((o) => match(o, t.value)).length]));
  // No orders at all for this date, ward and meal: no zero tabs, search or empty table header.
  const noOrders = counts.semua === 0;
  const rows = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return base
      .filter((o) => match(o, tab))
      .filter((o) => {
        if (!qq) return true;
        const p = pm[o.patientId];
        return p.name.toLowerCase().includes(qq) || p.rm.replace(/-/g, '').includes(qq.replace(/-/g, '')) || o.id.toLowerCase().includes(qq);
      })
      // Active orders first, then cancelled/replaced; within each: Pagi > Siang > Malam, then bed, then version.
      .sort((a, b) =>
        isClosed(a) - isClosed(b) ||
        (MEAL_ORDER[a.meal] ?? 9) - (MEAL_ORDER[b.meal] ?? 9) ||
        pm[a.patientId].bed.localeCompare(pm[b.patientId].bed, 'id', { numeric: true }) ||
        a.version - b.version
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, tab, q, pm]);

  const canVerify = CAN.verify.includes(role);
  const selectable = rows.filter((o) => o.status === 'menunggu');
  // Checkbox column only when there is something this role can approve.
  const showSel = canVerify && selectable.length > 0;
  // Peringatan column only when at least one visible row has a warning.
  const anyWarn = rows.some((o) => {
    const p = pm[o.patientId];
    // Closed rows (cancelled / replaced) never carry warnings.
    return !isClosed(o) && (conflictSlots(data, o, p).length > 0 || isPuasaFor(p, o.date, o.meal) || p.allergy.status === 'belum_dikaji' || otherAllergenText(p.allergy));
  });
  const bulkApprove = async () => {
    const visible = new Set(selectable.map((o) => o.id));
    const ids = sel.filter((id) => visible.has(id));
    for (const id of ids) {
      const result = await runOnlineAction(() => approve(id));
      if (!result.ok) return;
    }
    toast.success(`${ids.length} pesanan disetujui`);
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
        {!noOrders && <Tabs value={tab} onChange={(v) => { setTab(v); setSel([]); }} tabs={TABS.map((t) => ({ ...t, n: counts[t.value] }))} label="Status pesanan" />}
        <div className={`toolbar${noOrders ? '' : ' mt12'}`}>
          {!noOrders && (
            <div className="search">
              <Search size={15} aria-hidden />
              <input ref={searchRef} className="input" placeholder="Cari pasien, No. RM, atau nomor pesanan" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari pesanan" />
            </div>
          )}
          {canVerify && sel.length > 0 && (
            <button className="btn primary" onClick={bulkApprove}><CheckCheck size={16} /> Setujui {sel.length} pesanan</button>
          )}
          <span className="spacer" />
          {q.trim() && rows.length > 0 && <span className="xs muted">{rows.length} dari {counts[tab]} pesanan</span>}
          {CAN.order.includes(role) && (
            <button className="btn primary" onClick={() => openOrderForm({})}>
              <Plus size={16} /> Pesanan baru
            </button>
          )}
        </div>
        {!CAN.order.includes(role) && <div className="xs muted" style={{ marginTop: -6, marginBottom: 10 }}>{CAN_REASON.order} Anda dapat melihat pesanan.</div>}

        <div className="table-wrap" style={{ maxHeight: 'calc(100vh - 250px)' }}>
          <table className="tbl orders-tbl" style={{ '--stk-left': showSel ? '36px' : '0px' }}>
            <thead hidden={noOrders}>
              <tr>
                {showSel && (
                  <th className="stk-chk" style={{ width: 36 }}>
                    <input
                      type="checkbox"
                      aria-label="Pilih semua pesanan menunggu verifikasi"
                      disabled={!selectable.length}
                      checked={selectable.length > 0 && sel.length === selectable.length}
                      onChange={(e) => setSel(e.target.checked ? selectable.map((o) => o.id) : [])}
                    />
                  </th>
                )}
                <th className="stk">Pasien</th>
                <th>{allWards ? 'Lokasi' : 'TT'}</th>
                {allMeals && <th>Waktu</th>}
                <th>Diet / bentuk</th>
                <th>Persetujuan</th>
                <th>Produksi</th>
                <th>Distribusi</th>
                {anyWarn && <th>Peringatan</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => {
                const p = pm[o.patientId];
                const conflict = !isClosed(o) && conflictSlots(data, o, p).length > 0;
                const puasa = !isClosed(o) && isPuasaFor(p, o.date, o.meal);
                const otherAllergens = !isClosed(o) && otherAllergenText(p.allergy);
                const closed = isClosed(o);
                return (
                  <tr key={o.id} className={`clickable${closed ? ' row-closed' : ''}${panel?.id === o.id ? ' selected' : ''}`} tabIndex={0} onClick={() => openOrder(o.id)} onKeyDown={(e) => e.key === 'Enter' && openOrder(o.id)}>
                    {showSel && (
                      <td className="stk-chk" onClick={(e) => e.stopPropagation()}>
                        {o.status === 'menunggu' && (
                          <input type="checkbox" aria-label={`Pilih ${o.id}`} checked={sel.includes(o.id)} onChange={(e) => setSel(e.target.checked ? [...sel, o.id] : sel.filter((x) => x !== o.id))} />
                        )}
                      </td>
                    )}
                    <td className="stk" style={{ maxWidth: 240 }}>
                      <div className="cell-name truncate">{p.name}</div>
                      <div className="cell-sub row gap4">
                        <span>{p.rm}</span>
                        {o.version > 1 && <span className="version-chip">v{o.version}</span>}
                      </div>
                    </td>
                    <td className="nowrap">{allWards ? <>{wardById[p.wardId].name}<span className="muted"><Sep />{p.bed}</span></> : p.bed}</td>
                    {allMeals && <td>{mealById[o.meal].label}</td>}
                    <td>
                      <div className="diet-cell">{dietById[o.dietId].name}</div>
                      <div className="cell-sub">{formById[o.formId].name}{o.replacesId && ['menunggu', 'revisi', 'draf'].includes(o.status) ? <><Sep />perubahan</> : ''}</div>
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
                    {anyWarn && (
                      <td>
                        <div className="row gap4">
                          {conflict && <span className="flag allergy solid" title="Menu mengandung alergen pasien"><ShieldAlert size={13} /> Konflik alergi</span>}
                          {puasa && <span className="flag fasting" title="Puasa"><MoonStar size={13} /> Puasa</span>}
                          {!isClosed(o) && p.allergy.status === 'belum_dikaji' && <span className="flag unknown"><ShieldQuestion size={13} aria-hidden /> Alergi belum dikaji</span>}
                          {otherAllergens && <span className="flag unknown" title={`Periksa manual: ${otherAllergens}`}><ShieldAlert size={13} aria-hidden /> Alergen tambahan</span>}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && (
            <EmptyState
              icon={ClipboardX}
              title={q.trim() ? 'Tidak ada pesanan yang cocok' : tab === 'semua' ? 'Belum ada pesanan untuk filter ini' : 'Tidak ada pesanan dengan status ini'}
            >
              {q.trim() ? <>Tidak ada yang cocok dengan "{q.trim()}".<br />Coba nama pasien, No. RM, atau nomor pesanan.</> : tab === 'semua' ? 'Ganti tanggal, bangsal, atau waktu makan, atau buat pesanan baru.' : 'Pilih tab lain atau ubah filter tanggal, bangsal, dan waktu makan.'}
            </EmptyState>
          )}
        </div>
      </div>
    </>
  );
}
