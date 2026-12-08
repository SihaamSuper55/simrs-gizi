import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Search, ArrowDownToLine, ArrowUpFromLine, History, PackageSearch } from 'lucide-react';
import { useStore, CAN, CAN_REASON } from '../store.js';
import { Header } from '../components/Shell.jsx';
import { Pill, Modal, Field, Segmented, EmptyState, useDirtyGuard } from '../components/ui.jsx';
import { stockStatus } from '../lib/logic.js';
import { fmtDate, fmtTs, todayStr, addDays } from '../lib/date.js';
import { runOnlineAction } from '../lib/runOnlineAction.js';

const fmtN = (n, unit) => (unit === 'butir' || unit === 'buah' || unit === 'botol' ? Math.round(n) : Math.round(n * 100) / 100).toLocaleString('id-ID');

export default function Stok({ onMenu }) {
  const data = useStore((s) => s.data);
  const role = useStore((s) => s.role);
  const [q, setQ] = useState('');
  const [f, setF] = useState('semua');
  const [cat, setCat] = useState('semua');
  const [modal, setModal] = useState(null);
  const today = todayStr();
  const canStock = CAN.stock.includes(role);
  const cats = [...new Set(data.stock.map((s) => s.cat))];

  const rows = useMemo(
    () =>
      data.stock
        .map((s) => ({ s, st: stockStatus(s, today) }))
        .filter(({ s, st }) => {
          if (q && !s.name.toLowerCase().includes(q.toLowerCase()) && !s.batch.toLowerCase().includes(q.toLowerCase())) return false;
          if (cat !== 'semua' && s.cat !== cat) return false;
          if (f === 'menipis') return st.id === 'menipis' || st.id === 'habis';
          if (f === 'kedaluwarsa') return st.id === 'segera' || st.id === 'kedaluwarsa';
          return true;
        }),
    [data.stock, q, f, cat, today],
  );
  const nLow = data.stock.filter((s) => ['menipis', 'habis'].includes(stockStatus(s, today).id)).length;
  const nExp = data.stock.filter((s) => ['segera', 'kedaluwarsa'].includes(stockStatus(s, today).id)).length;

  return (
    <>
      <Header title="Stok Bahan" context={`${data.stock.length} bahan · ${nLow} di bawah minimum · ${nExp} mendekati kedaluwarsa`} onMenu={onMenu} />
      <div className="content">
        <div className="toolbar">
          <div className="search">
            <Search size={15} aria-hidden />
            <input className="input" placeholder="Cari bahan atau batch" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari bahan" />
          </div>
          <select className="select compact" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Kategori">
            <option value="semua">Semua kategori</option>
            {cats.map((c) => <option key={c}>{c}</option>)}
          </select>
          <Segmented label="Filter stok" value={f} onChange={setF} options={[{ value: 'semua', label: 'Semua' }, { value: 'menipis', label: 'Stok menipis', n: nLow }, { value: 'kedaluwarsa', label: 'Segera kedaluwarsa', n: nExp }]} />
          <span className="spacer" />
          {!canStock && <span className="xs muted">{CAN_REASON.stock}</span>}
        </div>
        <div className="table-wrap" style={{ maxHeight: 'calc(100vh - 190px)' }}>
          <table className="tbl">
            <thead>
              <tr>
                <th>Bahan</th>
                <th>Kategori</th>
                <th className="r">Tersedia</th>
                <th>Satuan</th>
                <th className="r">Minimum</th>
                <th>Batch</th>
                <th>Kedaluwarsa</th>
                <th>Status</th>
                <th>Tindakan</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ s, st }) => (
                <tr key={s.id}>
                  <td className="cell-name">{s.name}</td>
                  <td className="small ink2">{s.cat}</td>
                  <td className="r strong">{fmtN(s.qty, s.unit)}</td>
                  <td>{s.unit}</td>
                  <td className="r muted">{fmtN(s.min, s.unit)}</td>
                  <td className="small num">{s.batch}</td>
                  <td className="nowrap small">{fmtDate(s.exp)}</td>
                  <td><Pill tone={st.tone}>{st.label}</Pill></td>
                  <td>
                    <div className="row gap4">
                      <button className="btn sm" disabled={!canStock} onClick={() => setModal({ type: 'masuk', s })}><ArrowDownToLine size={13} /> Masuk</button>
                      <button className="btn sm" disabled={!canStock} onClick={() => setModal({ type: 'keluar', s })}><ArrowUpFromLine size={13} /> Keluar</button>
                      <button className="btn sm ghost" onClick={() => setModal({ type: 'riwayat', s })} aria-label={`Riwayat ${s.name}`}><History size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <EmptyState icon={PackageSearch} title="Tidak ada bahan yang cocok">Ubah kata pencarian atau pilih filter “Semua”.</EmptyState>}
        </div>
        <p className="xs muted mt8">Satuan stok menjadi acuan perhitungan kebutuhan resep. Pemakaian produksi tercatat otomatis saat dapur mulai menyiapkan porsi.</p>
      </div>
      {modal && modal.type !== 'riwayat' && <MoveModal type={modal.type} item={data.stock.find((x) => x.id === modal.s.id)} onClose={() => setModal(null)} />}
      {modal?.type === 'riwayat' && <HistoryModal item={data.stock.find((x) => x.id === modal.s.id)} log={data.stockLog} onClose={() => setModal(null)} />}
    </>
  );
}

function MoveModal({ type, item, onClose }) {
  const move = useStore((s) => s.stockMove);
  const init = { qty: '', note: type === 'masuk' ? 'Penerimaan rekanan' : '', batch: '', exp: addDays(todayStr(), 7) };
  const [v, setV] = useState(init);
  const [errors, setErrors] = useState({});
  const [guard, dialog] = useDirtyGuard(JSON.stringify(v) !== JSON.stringify(init));
  const submit = async () => {
    const e = {};
    const q = Number(String(v.qty).replace(',', '.'));
    if (!v.qty || Number.isNaN(q) || q <= 0) e.qty = 'Isi jumlah lebih dari 0.';
    else if ((item.unit === 'butir' || item.unit === 'buah' || item.unit === 'botol') && !Number.isInteger(q)) e.qty = `Satuan ${item.unit} harus bilangan bulat.`;
    else if (type === 'keluar' && q > item.qty) e.qty = `Melebihi stok tersedia (${fmtN(item.qty, item.unit)} ${item.unit}).`;
    if (!v.note.trim()) e.note = 'Isi keterangan.';
    if (type === 'masuk' && !v.batch.trim()) e.batch = 'Isi nomor batch.';
    if (type === 'masuk' && (!v.exp || v.exp < todayStr())) e.exp = 'Tanggal kedaluwarsa tidak boleh lewat.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const result = await runOnlineAction(
      () => move(item.id, { type, qty: q, note: v.note.trim(), batch: v.batch.trim(), exp: v.exp }),
      () => toast.success(`Stok ${item.name} ${type === 'masuk' ? 'bertambah' : 'berkurang'} ${q} ${item.unit}`),
    );
    if (result.ok) onClose();
  };
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  return (
    <>
      <Modal
        title={type === 'masuk' ? 'Catat bahan masuk' : 'Catat bahan keluar'}
        sub={`${item.name} · tersedia ${fmtN(item.qty, item.unit)} ${item.unit}`}
        size="narrow"
        onClose={() => guard(onClose)}
        footer={<><button className="btn" onClick={() => guard(onClose)}>Batal</button><button className="btn primary" onClick={submit}>Simpan</button></>}
      >
        <div className="col gap12">
          <Field label={`Jumlah (${item.unit})`} required error={errors.qty} htmlFor="mv-q">
            <div className="input-suffix">
              <input id="mv-q" inputMode="decimal" className={`input num ${errors.qty ? 'invalid' : ''}`} value={v.qty} onChange={set('qty')} />
              <span>{item.unit}</span>
            </div>
          </Field>
          {type === 'masuk' && (
            <div className="grid2">
              <Field label="Batch" required error={errors.batch} htmlFor="mv-b">
                <input id="mv-b" className={`input ${errors.batch ? 'invalid' : ''}`} value={v.batch} onChange={set('batch')} />
              </Field>
              <Field label="Kedaluwarsa" required error={errors.exp} htmlFor="mv-e">
                <input id="mv-e" type="date" className={`input ${errors.exp ? 'invalid' : ''}`} value={v.exp} onChange={set('exp')} />
              </Field>
            </div>
          )}
          <Field label="Keterangan" required error={errors.note} htmlFor="mv-n">
            <input id="mv-n" className={`input ${errors.note ? 'invalid' : ''}`} value={v.note} onChange={set('note')} placeholder={type === 'keluar' ? 'Mis. rusak, retur, pemakaian di luar resep' : ''} />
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
    <Modal title={`Riwayat ${item.name}`} sub={`Saldo saat ini ${fmtN(item.qty, item.unit)} ${item.unit}`} size="wide" onClose={onClose} footer={<button className="btn" onClick={onClose}>Tutup</button>}>
      {rows.length === 0 ? (
        <EmptyState title="Belum ada mutasi">Mutasi masuk, keluar, dan pemakaian produksi akan tercatat di sini.</EmptyState>
      ) : (
        <div className="table-wrap" style={{ maxHeight: 420 }}>
          <table className="tbl compact">
            <thead><tr><th>Waktu</th><th>Jenis</th><th className="r">Jumlah</th><th className="r">Saldo</th><th>Keterangan</th><th>Petugas</th></tr></thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.id}>
                  <td className="nowrap small">{fmtTs(l.ts)}</td>
                  <td>{l.type === 'masuk' ? <Pill tone="green" icon={ArrowDownToLine}>Masuk</Pill> : <Pill tone="gray" icon={ArrowUpFromLine}>Keluar</Pill>}</td>
                  <td className="r">{l.type === 'masuk' ? '+' : '−'}{fmtN(l.qty, item.unit)}</td>
                  <td className="r muted">{fmtN(l.after, item.unit)}</td>
                  <td className="small">{l.note}{l.batch ? <span className="muted"> · {l.batch}</span> : null}</td>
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
