import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Search, ArrowDownToLine, ArrowUpFromLine, History, PackageSearch, Trash2, PackagePlus } from 'lucide-react';
import { useStore, CAN, CAN_REASON } from '../store.js';
import { Header } from '../components/Shell.jsx';
import { Pill, Modal, Field, Segmented, EmptyState, useDirtyGuard, Sep, useSlashFocus } from '../components/ui.jsx';
import { fmtDate, fmtTs, todayStr, dayDiff } from '../lib/date.js';
import { runOnlineAction } from '../lib/runOnlineAction.js';
import { stockFlags, STOCK_SOON_DAYS, WHOLE_UNITS } from '../lib/logic.js';
import { expiredStockBatches, sortStockBatches } from '../lib/stockBatches.js';

const WHOLE = WHOLE_UNITS;
const fmtN = (n, unit) => (WHOLE.includes(unit) ? Math.round(n) : Math.round(n * 100) / 100).toLocaleString('id-ID');
const fmtQ = (n, unit) => `${fmtN(n, unit)} ${unit}`;

function relExp(days) {
  if (days === null) return null;
  if (days < 0) return { text: `lewat ${-days} hari`, cls: 'red' };
  if (days === 0) return { text: 'hari ini', cls: 'red' };
  if (days <= STOCK_SOON_DAYS) return { text: `${days} hari lagi`, cls: 'amber' };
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
  const expiredLots = useMemo(() => expiredStockBatches(data.stock, today), [data.stock, today]);
  const cats = useMemo(() => [...new Set(data.stock.map((s) => s.cat))].sort((a, b) => a.localeCompare(b, 'id')), [data.stock]);

  const all = useMemo(
    () =>
      data.stock
        .map((s) => ({ s, st: stockFlags(s, today) }))
        .sort((a, b) => a.st.rank - b.st.rank || a.s.name.localeCompare(b.s.name, 'id')),
    [data.stock, today],
  );
  const nExp = all.reduce((count, { st }) => count + st.expiredCount, 0);
  const nSoon = all.reduce((count, { st }) => count + st.soonCount, 0);
  const nLow = all.filter(({ st }) => st.has('menipis') || st.has('habis')).length;

  const rows = all.filter(({ s, st }) => {
    const term = q.trim().toLowerCase();
    if (term && !s.name.toLowerCase().includes(term) && !s.batches.some((batch) => batch.batch.toLowerCase().includes(term))) return false;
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
        context={`${data.stock.length} bahan · ${nExp} batch kedaluwarsa · ${nSoon} segera kedaluwarsa · ${nLow} di bawah minimum`}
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
          {canStock && (
            <>
              <button className="btn" onClick={() => setModal({ type: 'bulkMasuk' })}>
                <PackagePlus size={14} /> Penerimaan banyak bahan
              </button>
              <button className="btn danger-soft" disabled={expiredLots.length === 0} onClick={() => setModal({ type: 'expired' })}>
                <Trash2 size={14} /> Buang stok kedaluwarsa ({expiredLots.length})
              </button>
            </>
          )}
        </div>
        {!canStock && <p className="xs muted mb8">{CAN_REASON.stock} Anda dapat melihat stok.</p>}
        <div className="table-wrap" style={{ maxHeight: 'calc(100vh - 190px)' }}>
          {rows.length > 0 ? (
            <table className="tbl stock-tbl">
              <thead>
                <tr>
                  <th>Bahan</th>
                  <th className="r">Saldo total</th>
                  <th className="r">Minimum</th>
                  <th>Batch / saldo</th>
                  <th>Kedaluwarsa</th>
                  <th>Status</th>
                  <th>Tindakan</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ s, st }) => {
                  return (
                    <tr key={s.id}>
                      <td className="cell-name">
                        {s.name}
                        <div className="xs muted">{s.cat}</div>
                      </td>
                      <td className="r strong nowrap">{fmtQ(s.qty, s.unit)}</td>
                      <td className="r muted nowrap">{fmtQ(s.min, s.unit)}</td>
                      <td className="small">
                        <div className="stock-batch-list">
                          {sortStockBatches(s.batches).map((batch) => (
                            <div key={batch.id} className="stock-batch-entry">
                              <span className="num">{batch.batch}</span>
                              <span className="muted">{fmtQ(batch.qty, s.unit)}</span>
                              <span className="xs muted">{batch.receivedAt ? `Diterima ${fmtDate(batch.receivedAt.slice(0, 10))}` : 'Tanggal terima tidak diketahui'}</span>
                            </div>
                          ))}
                          {s.batches.length === 0 && <span className="muted">Belum ada batch</span>}
                        </div>
                      </td>
                      <td className="small">
                        <div className="stock-batch-list">
                          {sortStockBatches(s.batches).map((batch) => {
                            const rel = batch.exp ? relExp(dayDiff(today, batch.exp)) : null;
                            return (
                              <div key={batch.id} className="stock-batch-entry">
                                <span className="nowrap">{batch.exp ? fmtDate(batch.exp) : '—'}</span>
                                {rel && <span className={`xs rel-${rel.cls}`}>{rel.text}</span>}
                              </div>
                            );
                          })}
                        </div>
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
      {(modal?.type === 'masuk' || modal?.type === 'keluar') && <MoveModal type={modal.type} item={data.stock.find((x) => x.id === modal.s.id)} onClose={() => setModal(null)} />}
      {modal?.type === 'bulkMasuk' && <BulkReceiveModal items={data.stock} onClose={() => setModal(null)} />}
      {modal?.type === 'expired' && <ExpiredStockModal batches={expiredLots} onClose={() => setModal(null)} />}
      {modal?.type === 'riwayat' && <HistoryModal item={data.stock.find((x) => x.id === modal.s.id)} log={data.stockLog} onClose={() => setModal(null)} />}
    </>
  );
}

const OUT_REASONS = ['Dibuang (kedaluwarsa)', 'Rusak', 'Retur'];

function BulkReceiveModal({ items, onClose }) {
  const receive = useStore((s) => s.stockReceiveBatch);
  const today = todayStr();
  const [batch, setBatch] = useState('');
  const [note, setNote] = useState('Penerimaan rekanan');
  const [quantities, setQuantities] = useState({});
  const [expiries, setExpiries] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const sortedItems = useMemo(() => [...items].sort((a, b) => a.name.localeCompare(b.name, 'id')), [items]);
  const enteredCount = sortedItems.filter((item) => Number(String(quantities[item.id] || '').replace(',', '.')) > 0).length;
  const isDirty = Boolean(batch || note !== 'Penerimaan rekanan' || Object.values(quantities).some(Boolean) || Object.values(expiries).some(Boolean));
  const [guard, dialog] = useDirtyGuard(isDirty);

  const close = () => {
    if (!busy) guard(onClose);
  };
  const submit = async () => {
    if (busy) return;
    const nextErrors = {};
    const entries = [];
    sortedItems.forEach((item) => {
      const rawQty = String(quantities[item.id] || '').trim();
      if (!rawQty) return;
      const qty = Number(rawQty.replace(',', '.'));
      if (!Number.isFinite(qty) || qty < 0) {
        nextErrors[`qty-${item.id}`] = 'Masukkan jumlah yang valid.';
        return;
      }
      if (qty === 0) return;
      if (WHOLE.includes(item.unit) && !Number.isInteger(qty)) {
        nextErrors[`qty-${item.id}`] = `Satuan ${item.unit} harus bilangan bulat.`;
        return;
      }
      const exp = expiries[item.id] || '';
      if (!exp) nextErrors[`exp-${item.id}`] = 'Isi tanggal kedaluwarsa.';
      else if (exp < today) nextErrors[`exp-${item.id}`] = 'Tanggal kedaluwarsa tidak boleh lewat.';
      entries.push({ itemId: item.id, qty, exp });
    });
    if (!entries.length && !Object.keys(nextErrors).length) nextErrors.items = 'Isi jumlah masuk untuk minimal satu bahan.';
    if (entries.length && !batch.trim()) nextErrors.batch = 'Isi nama batch.';
    if (entries.length && !note.trim()) nextErrors.note = 'Isi keterangan penerimaan.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setBusy(true);
    const result = await runOnlineAction(
      () => receive({ batch: batch.trim(), note: note.trim(), items: entries }),
      ({ batch: batchName, itemCount }) => toast.success(`Batch ${batchName} berhasil diterima untuk ${itemCount} bahan.`),
    );
    setBusy(false);
    if (result.ok) onClose();
  };

  return (
    <>
      <Modal
        title="Penerimaan banyak bahan"
        sub="Gunakan satu nama batch; masukkan jumlah dan tanggal kedaluwarsa untuk setiap bahan yang diterima."
        size="wide"
        onClose={close}
        footer={<><button className="btn" disabled={busy} onClick={close}>Batal</button><button className="btn primary" disabled={busy} onClick={submit}><PackagePlus size={14} /> {busy ? 'Menyimpan…' : `Simpan penerimaan${enteredCount ? ` (${enteredCount} bahan)` : ''}`}</button></>}
      >
        <div className="col gap12">
          <div className="grid2">
            <Field label="Nama batch (dipakai untuk semua bahan)" required error={errors.batch} htmlFor="bulk-batch">
              <input id="bulk-batch" className={`input ${errors.batch ? 'invalid' : ''}`} value={batch} onChange={(e) => setBatch(e.target.value)} />
            </Field>
            <Field label="Keterangan penerimaan" required error={errors.note} htmlFor="bulk-note">
              <input id="bulk-note" className={`input ${errors.note ? 'invalid' : ''}`} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
          </div>
          {errors.items && <span className="error" role="alert">{errors.items}</span>}
          <div className="table-wrap" style={{ maxHeight: 420 }}>
            <table className="tbl compact">
              <thead><tr><th>Bahan</th><th className="r">Saldo saat ini</th><th>Jumlah masuk</th><th>Kedaluwarsa</th></tr></thead>
              <tbody>
                {sortedItems.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}<div className="xs muted">{item.cat}</div></td>
                    <td className="r muted nowrap">{fmtQ(item.qty, item.unit)}</td>
                    <td>
                      <Field error={errors[`qty-${item.id}`]}>
                        <div className="input-suffix">
                          <input
                            inputMode="decimal"
                            aria-label={`Jumlah masuk ${item.name}`}
                            className={`input num ${errors[`qty-${item.id}`] ? 'invalid' : ''}`}
                            value={quantities[item.id] || ''}
                            onChange={(e) => setQuantities((current) => ({ ...current, [item.id]: e.target.value }))}
                          />
                          <span>{item.unit}</span>
                        </div>
                      </Field>
                    </td>
                    <td>
                      <Field error={errors[`exp-${item.id}`]}>
                        <input
                          type="date"
                          min={today}
                          aria-label={`Tanggal kedaluwarsa ${item.name}`}
                          className={`input ${errors[`exp-${item.id}`] ? 'invalid' : ''}`}
                          value={expiries[item.id] || ''}
                          onChange={(e) => setExpiries((current) => ({ ...current, [item.id]: e.target.value }))}
                        />
                      </Field>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Modal>
      {dialog}
    </>
  );
}

function ExpiredStockModal({ batches, onClose }) {
  const dispose = useStore((s) => s.disposeExpiredStock);
  const [busy, setBusy] = useState(false);
  const itemCount = new Set(batches.map((batch) => batch.itemId)).size;

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    const result = await runOnlineAction(
      dispose,
      ({ batchCount, itemCount: disposedItemCount }) => {
        if (batchCount) {
          toast.success(`${batchCount} batch kedaluwarsa dibuang dari ${disposedItemCount} bahan.`);
        } else {
          toast.info('Tidak ada stok kedaluwarsa yang perlu dibuang.');
        }
      },
    );
    setBusy(false);
    if (result.ok) onClose();
  };

  return (
    <Modal
      title="Buang semua stok kedaluwarsa?"
      sub={`${batches.length} batch dari ${itemCount} bahan akan dikeluarkan dari stok dan dicatat sebagai mutasi buang.`}
      size="wide"
      onClose={onClose}
      footer={<><button className="btn" disabled={busy} onClick={onClose}>Batal</button><button className="btn danger" disabled={busy || batches.length === 0} onClick={submit}><Trash2 size={14} /> {busy ? 'Menyimpan…' : 'Buang semua'}</button></>}
    >
      <div className="table-wrap" style={{ maxHeight: 360 }}>
        <table className="tbl compact">
          <thead><tr><th>Bahan</th><th>Batch</th><th>Kedaluwarsa</th><th className="r">Jumlah dibuang</th></tr></thead>
          <tbody>
            {batches.map((batch) => (
              <tr key={batch.id}>
                <td>{batch.itemName}</td>
                <td>{batch.batch}</td>
                <td className="nowrap">{fmtDate(batch.exp)}</td>
                <td className="r nowrap">{fmtQ(batch.qty, batch.unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted mt8">Stok dengan tanggal kedaluwarsa hari ini atau tanpa tanggal kedaluwarsa tidak ikut dibuang.</p>
    </Modal>
  );
}

function MoveModal({ type, item, onClose }) {
  const move = useStore((s) => s.stockMove);
  const today = todayStr();
  const batches = sortStockBatches(item.batches);
  const init = { qty: '', note: type === 'masuk' ? 'Penerimaan rekanan' : '', batch: '', exp: '', batchId: '' };
  const [v, setV] = useState(init);
  const [errors, setErrors] = useState({});
  const selectedBatch = batches.find((batch) => batch.id === v.batchId);
  const selectedExpired = selectedBatch?.exp && dayDiff(today, selectedBatch.exp) < 0;
  const [guard, dialog] = useDirtyGuard(JSON.stringify(v) !== JSON.stringify(init));
  const submit = async () => {
    const e = {};
    const q = Number(String(v.qty).replace(',', '.'));
    if (!v.qty || Number.isNaN(q) || q <= 0) e.qty = 'Isi jumlah lebih dari 0.';
    else if (WHOLE.includes(item.unit) && !Number.isInteger(q)) e.qty = `Satuan ${item.unit} harus bilangan bulat.`;
    else if (type === 'keluar' && !selectedBatch) e.batchId = 'Pilih batch yang akan dikurangi.';
    else if (type === 'keluar' && q > selectedBatch.qty) e.qty = `Melebihi saldo batch (${fmtQ(selectedBatch.qty, item.unit)}).`;
    if (!v.note.trim()) e.note = 'Isi keterangan.';
    if (type === 'masuk' && !v.batch.trim()) e.batch = 'Isi nomor batch.';
    if (type === 'masuk' && !v.exp) e.exp = 'Isi tanggal kedaluwarsa.';
    else if (type === 'masuk' && v.exp < today) e.exp = 'Tanggal kedaluwarsa tidak boleh lewat.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const result = await runOnlineAction(
      () => move(item.id, { type, qty: q, note: v.note.trim(), batch: v.batch.trim(), exp: v.exp, batchId: v.batchId }),
      () =>
        toast.success(
          `Stok ${item.name} ${type === 'masuk' ? 'bertambah' : 'berkurang'} ${fmtQ(q, item.unit)}${type === 'keluar' ? ` dari batch ${selectedBatch.batch}` : ''}`,
        ),
    );
    if (result.ok) onClose();
  };
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  return (
    <>
      <Modal
        title={type === 'masuk' ? 'Catat bahan masuk' : 'Catat bahan keluar'}
        sub={type === 'masuk' ? `${item.name} · saldo total ${fmtQ(item.qty, item.unit)}` : `${item.name} · batch ${selectedBatch?.batch || 'belum dipilih'} · tersedia ${fmtQ(selectedBatch?.qty || 0, item.unit)}`}
        size="narrow"
        onClose={() => guard(onClose)}
        footer={<><button className="btn" onClick={() => guard(onClose)}>Batal</button><button className="btn primary" onClick={submit}>Simpan</button></>}
      >
        <div className="col gap12">
          {type === 'keluar' && selectedExpired && (
            <div className="stock-warn">Batch ini sudah kedaluwarsa. Catat sebagai dibuang atau retur, bukan pemakaian.</div>
          )}
          {type === 'keluar' && (
            <Field label="Batch yang dikurangi" required error={errors.batchId} htmlFor="mv-batch">
              <select id="mv-batch" className={`select ${errors.batchId ? 'invalid' : ''}`} value={v.batchId} onChange={(e) => setV({ ...v, batchId: e.target.value })}>
                <option value="">Pilih batch</option>
                {batches.filter((batch) => batch.qty > 0).map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.batch} · {fmtQ(batch.qty, item.unit)} · {batch.exp ? fmtDate(batch.exp) : 'tanpa kedaluwarsa'} · {batch.receivedAt ? fmtDate(batch.receivedAt.slice(0, 10)) : 'saldo awal'}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Jumlah" required error={errors.qty} htmlFor="mv-q">
            <div className="row gap6">
              <div className="input-suffix" style={{ flex: 1 }}>
                <input id="mv-q" inputMode="decimal" className={`input num ${errors.qty ? 'invalid' : ''}`} value={v.qty} onChange={set('qty')} />
                <span>{item.unit}</span>
              </div>
              {type === 'keluar' && selectedBatch?.qty > 0 && (
                <button type="button" className="btn" onClick={() => setV({ ...v, qty: String(selectedBatch.qty).replace('.', ',') })}>Semua ({fmtQ(selectedBatch.qty, item.unit)})</button>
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
                  <td className="small">{l.note}{l.batch ? <span className="muted"><Sep />batch {l.batch}</span> : null}</td>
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
