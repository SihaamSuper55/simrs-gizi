import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Search, ArrowDownToLine, ArrowUpFromLine, History, PackageSearch, AlertTriangle } from 'lucide-react';
import { useStore, CAN, CAN_REASON } from '../store.js';
import { Header } from '../components/Shell.jsx';
import { Pill, Modal, Field, Segmented, EmptyState, useDirtyGuard, Sep, useSlashFocus } from '../components/ui.jsx';
import { fmtDate, fmtTs, todayStr, dayDiff } from '../lib/date.js';
import { runOnlineAction } from '../lib/runOnlineAction.js';
import { stockFlags, WHOLE_UNITS } from '../lib/logic.js';

const WHOLE = WHOLE_UNITS;
const fmtN = (n, unit) => (WHOLE.includes(unit) ? Math.round(n) : Math.round(n * 100) / 100).toLocaleString('id-ID');
const fmtQ = (n, unit) => `${fmtN(n, unit)} ${unit}`;

function relExp(days) {
  if (days === null) return null;
  if (days < 0) return { text: `lewat ${-days} hari`, cls: 'red' };
  if (days === 0) return { text: 'hari ini', cls: 'red' };
  if (days <= 3) return { text: `${days} hari lagi`, cls: 'amber' };
  if (days <= 7) return { text: `${days} hari lagi`, cls: 'muted' };
  return null;
}

const EMPTY = {
  kedaluwarsa: 'Tidak ada stok kedaluwarsa.',
  segera: 'Tidak ada stok yang segera kedaluwarsa.',
  menipis: 'Tidak ada stok di bawah minimum.',
};

export default function Stok({ onMenu }) {
  const data = useStore((s) => s.data);
  const role = useStore((s) => s.role);
  const [q, setQ] = useState('');
  const searchRef = useSlashFocus();
  const focus = useStore((s) => s.focus);
  const FILTERS = ['kedaluwarsa', 'segera', 'menipis'];
  const [f, setF] = useState(FILTERS.includes(focus) ? focus : 'semua');
  useEffect(() => {
    if (FILTERS.includes(focus)) setF(focus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);
  const [cat, setCat] = useState('semua');
  const [modal, setModal] = useState(null);
  const today = todayStr();
  const canStock = CAN.stock.includes(role);
  const cats = useMemo(() => [...new Set(data.stock.map((s) => s.cat))].sort((a, b) => a.localeCompare(b, 'id')), [data.stock]);

  const all = useMemo(
    () =>
      data.stock
        .map((s) => ({ s, st: stockFlags(s, today) }))
        .sort((a, b) => a.st.rank - b.st.rank || a.s.name.localeCompare(b.s.name, 'id')),
    [data.stock, today],
  );
  const nExp = all.filter(({ st }) => st.has('kedaluwarsa')).length;
  const nSoon = all.filter(({ st }) => st.has('segera')).length;
  const nLow = all.filter(({ st }) => st.has('menipis') || st.has('habis')).length;

  const rows = all.filter(({ s, st }) => {
    const term = q.trim().toLowerCase();
    if (term && !s.name.toLowerCase().includes(term) && !String(s.batch || '').toLowerCase().includes(term)) return false;
    if (cat !== 'semua' && s.cat !== cat) return false;
    if (f === 'kedaluwarsa') return st.has('kedaluwarsa');
    if (f === 'segera') return st.has('segera');
    if (f === 'menipis') return st.has('menipis') || st.has('habis');
    return true;
  });
  const emptyText = q.trim() || cat !== 'semua' ? null : EMPTY[f];

  return (
    <>
      <Header
        title="Stok Bahan"
        context={`${data.stock.length} bahan · ${nExp} kedaluwarsa · ${nSoon} segera kedaluwarsa · ${nLow} di bawah minimum`}
        onMenu={onMenu}
      />
      <div className="content stock-page">
        <div className="toolbar">
          <div className="search">
            <Search size={15} aria-hidden />
            <input ref={searchRef} className="input" placeholder="Cari bahan atau batch" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari bahan" />
          </div>
          <select className="select compact" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Kategori">
            <option value="semua">Semua kategori</option>
            {cats.map((c) => <option key={c}>{c}</option>)}
          </select>
          <Segmented
            label="Filter stok"
            value={f}
            onChange={setF}
            options={[
              { value: 'semua', label: 'Semua' },
              { value: 'kedaluwarsa', label: 'Kedaluwarsa', n: nExp },
              { value: 'segera', label: 'Segera kedaluwarsa', n: nSoon },
              { value: 'menipis', label: 'Di bawah minimum', n: nLow },
            ]}
          />
        </div>
        {!canStock && <p className="xs muted mb8">{CAN_REASON.stock} Anda dapat melihat stok.</p>}
        <div className="table-wrap" style={{ maxHeight: 'calc(100vh - 190px)' }}>
          {rows.length > 0 ? (
            <table className="tbl stock-tbl">
              <thead>
                <tr>
                  <th>Bahan</th>
                  <th className="r">Tersedia</th>
                  <th className="r">Minimum</th>
                  <th>Batch</th>
                  <th>Kedaluwarsa</th>
                  <th>Status</th>
                  <th>Tindakan</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ s, st }) => {
                  const rel = relExp(st.days);
                  return (
                    <tr key={s.id}>
                      <td className="cell-name">
                        {s.name}
                        <div className="xs muted">{s.cat}</div>
                      </td>
                      <td className="r strong nowrap">{fmtQ(s.qty, s.unit)}</td>
                      <td className="r muted nowrap">{fmtQ(s.min, s.unit)}</td>
                      <td className="small num nowrap">{s.batch}</td>
                      <td className="nowrap small">
                        {fmtDate(s.exp)}
                        {rel && <div className={`xs rel-${rel.cls}`}>{rel.text}</div>}
                      </td>
                      <td>
                        <div className="stock-flags">
                          {st.flags.map((fl) => <Pill key={fl.id} tone={fl.tone}>{fl.label}</Pill>)}
                        </div>
                      </td>
                      <td>
                        <div className="row gap4 nowrap">
                          {canStock && (
                            <>
                              <button className="btn sm" onClick={() => setModal({ type: 'masuk', s })}><ArrowDownToLine size={13} /> Masuk</button>
                              <button className="btn sm" onClick={() => setModal({ type: 'keluar', s })}><ArrowUpFromLine size={13} /> Keluar</button>
                            </>
                          )}
                          <button className="btn sm ghost" onClick={() => setModal({ type: 'riwayat', s })} aria-label={`Riwayat ${s.name}`}><History size={13} /> Riwayat</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : emptyText ? (
            <EmptyState icon={PackageSearch} title={emptyText} />
          ) : (
            <EmptyState icon={PackageSearch} title="Tidak ada bahan yang cocok">Ubah kata pencarian atau kategori.</EmptyState>
          )}
        </div>
        <p className="xs muted mt8">Pemakaian produksi tercatat otomatis saat dapur mulai menyiapkan porsi.</p>
      </div>
      {modal && modal.type !== 'riwayat' && <MoveModal type={modal.type} item={data.stock.find((x) => x.id === modal.s.id)} onClose={() => setModal(null)} />}
      {modal?.type === 'riwayat' && <HistoryModal item={data.stock.find((x) => x.id === modal.s.id)} log={data.stockLog} onClose={() => setModal(null)} />}
    </>
  );
}

const OUT_REASONS = ['Dibuang (kedaluwarsa)', 'Rusak', 'Retur'];

function MoveModal({ type, item, onClose }) {
  const move = useStore((s) => s.stockMove);
  const today = todayStr();
  const expiredOld = type === 'masuk' && item.qty > 0 && item.exp && dayDiff(today, item.exp) < 0;
  const init = { qty: '', note: type === 'masuk' ? 'Penerimaan rekanan' : '', batch: '', exp: '', discard: true };
  const [v, setV] = useState(init);
  const [errors, setErrors] = useState({});
  const [guard, dialog] = useDirtyGuard(JSON.stringify(v) !== JSON.stringify(init));
  const submit = async () => {
    const e = {};
    const q = Number(String(v.qty).replace(',', '.'));
    if (!v.qty || Number.isNaN(q) || q <= 0) e.qty = 'Isi jumlah lebih dari 0.';
    else if (WHOLE.includes(item.unit) && !Number.isInteger(q)) e.qty = `Satuan ${item.unit} harus bilangan bulat.`;
    else if (type === 'keluar' && q > item.qty) e.qty = `Melebihi stok tersedia (${fmtQ(item.qty, item.unit)}).`;
    if (!v.note.trim()) e.note = 'Isi keterangan.';
    if (type === 'masuk' && !v.batch.trim()) e.batch = 'Isi nomor batch.';
    if (type === 'masuk' && !v.exp) e.exp = 'Isi tanggal kedaluwarsa.';
    else if (type === 'masuk' && v.exp < today) e.exp = 'Tanggal kedaluwarsa tidak boleh lewat.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const discard = expiredOld && v.discard;
    const oldQty = item.qty;
    const result = await runOnlineAction(
      async () => {
        // Write off the expired stock first so it does not take on the new batch's date.
        if (discard) await move(item.id, { type: 'keluar', qty: oldQty, note: 'Dibuang (kedaluwarsa)', batch: item.batch });
        return move(item.id, { type, qty: q, note: v.note.trim(), batch: v.batch.trim(), exp: v.exp });
      },
      () =>
        toast.success(
          discard
            ? `${fmtQ(oldQty, item.unit)} ${item.name} kedaluwarsa dibuang, ${fmtQ(q, item.unit)} baru masuk`
            : `Stok ${item.name} ${type === 'masuk' ? 'bertambah' : 'berkurang'} ${fmtQ(q, item.unit)}`,
        ),
    );
    if (result.ok) onClose();
  };
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  return (
    <>
      <Modal
        title={type === 'masuk' ? 'Catat bahan masuk' : 'Catat bahan keluar'}
        sub={`${item.name} · tersedia ${fmtQ(item.qty, item.unit)}`}
        size="narrow"
        onClose={() => guard(onClose)}
        footer={<><button className="btn" onClick={() => guard(onClose)}>Batal</button><button className="btn primary" onClick={submit}>Simpan</button></>}
      >
        <div className="col gap12">
          {expiredOld && (
            <div className="stock-warn">
              <div className="row gap6"><AlertTriangle size={14} aria-hidden /> Stok lama {fmtQ(item.qty, item.unit)} (batch {item.batch}) sudah kedaluwarsa.</div>
              <label className="row gap6 mt4">
                <input type="checkbox" checked={v.discard} onChange={(e) => setV({ ...v, discard: e.target.checked })} />
                Buang stok lama dulu
              </label>
            </div>
          )}
          <Field label="Jumlah" required error={errors.qty} htmlFor="mv-q">
            <div className="row gap6">
              <div className="input-suffix" style={{ flex: 1 }}>
                <input id="mv-q" inputMode="decimal" className={`input num ${errors.qty ? 'invalid' : ''}`} value={v.qty} onChange={set('qty')} />
                <span>{item.unit}</span>
              </div>
              {type === 'keluar' && item.qty > 0 && (
                <button type="button" className="btn" onClick={() => setV({ ...v, qty: String(item.qty).replace('.', ',') })}>Semua ({fmtQ(item.qty, item.unit)})</button>
              )}
            </div>
          </Field>
          {type === 'masuk' && (
            <div className="grid2">
              <Field label="Batch" required error={errors.batch} htmlFor="mv-b">
                <input id="mv-b" className={`input ${errors.batch ? 'invalid' : ''}`} value={v.batch} onChange={set('batch')} />
              </Field>
              <Field label="Kedaluwarsa" required error={errors.exp} htmlFor="mv-e">
                <input id="mv-e" type="date" min={today} className={`input ${errors.exp ? 'invalid' : ''}`} value={v.exp} onChange={set('exp')} />
              </Field>
            </div>
          )}
          <Field label={type === 'keluar' ? 'Alasan' : 'Keterangan'} required error={errors.note} htmlFor="mv-n">
            {type === 'keluar' && (
              <div className="chips mb8">
                {OUT_REASONS.map((r) => (
                  <button key={r} type="button" className="chip-toggle" aria-pressed={v.note === r} onClick={() => setV({ ...v, note: r })}>{r}</button>
                ))}
              </div>
            )}
            <input id="mv-n" className={`input ${errors.note ? 'invalid' : ''}`} value={v.note} onChange={set('note')} placeholder={type === 'keluar' ? 'Atau tulis alasan lain' : ''} />
          </Field>
        </div>
      </Modal>
      {dialog}
    </>
  );
}

function HistoryModal({ item, log, onClose }) {
  const entries = log.filter((l) => l.itemId === item.id).sort((a, b) => b.ts.localeCompare(a.ts));
  let bal = item.qty;
  const rows = entries.map((l) => {
    const after = bal;
    bal = Math.round((bal + (l.type === 'masuk' ? -l.qty : l.qty)) * 1000) / 1000;
    return { ...l, after };
  });
  return (
    <Modal title={`Riwayat ${item.name}`} sub={`Saldo saat ini ${fmtQ(item.qty, item.unit)}`} size="wide" onClose={onClose} footer={<button className="btn" onClick={onClose}>Tutup</button>}>
      {rows.length === 0 ? (
        <EmptyState title="Belum ada mutasi">Mutasi masuk, keluar, dan pemakaian produksi akan tercatat di sini.</EmptyState>
      ) : (
        <div className="table-wrap stock-hist" style={{ maxHeight: 420 }}>
          <table className="tbl compact">
            <thead><tr><th>Waktu</th><th>Jenis</th><th className="r">Jumlah</th><th className="r">Saldo</th><th>Keterangan</th><th>Petugas</th></tr></thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.id}>
                  <td className="nowrap small">{fmtTs(l.ts)}</td>
                  <td>{l.type === 'masuk' ? <Pill tone="green" icon={ArrowDownToLine}>Masuk</Pill> : <Pill tone="gray" icon={ArrowUpFromLine}>Keluar</Pill>}</td>
                  <td className={`r strong nowrap ${l.type === 'masuk' ? 'rel-green' : ''}`}>{l.type === 'masuk' ? '+' : '−'}{fmtN(l.qty, item.unit)}</td>
                  <td className="r muted">{fmtN(l.after, item.unit)}</td>
                  <td className="small">{l.note}{l.batch ? <span className="muted"><Sep />{l.batch}</span> : null}</td>
                  <td className="small">{l.by}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
