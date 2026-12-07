import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Download, Table2, BarChart3 } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, LabelList } from 'recharts';
import { useStore } from '../store.js';
import { Header } from '../components/Shell.jsx';
import { Segmented } from '../components/ui.jsx';
import { WARDS, MEALS, DIETS, HOSPITAL } from '../data/master.js';
import { patientMap, isActivePortion, isLate, dietById, formById, wardById, mealById, TRAY_SLOTS, stockMetaById, intakeAvg, mealTs } from '../lib/logic.js';
import { addDays, todayStr, fmtShort, fmtDate, fmtTime } from '../lib/date.js';
import { saveFile, toCsv } from '../lib/export.js';

const C = { line: '#173F3A', grid: '#E9ECE5', axis: '#7A8681', bar: '#173F3A', bar2: '#C9A44C' };
const axisProps = { tick: { fill: C.axis, fontSize: 12 }, tickLine: false, axisLine: { stroke: '#D5DAD2' } };

function TipBox({ active, payload, label, unit = '', fmt }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', boxShadow: 'var(--shadow-2)', fontSize: 12.5 }}>
      <div className="strong">{label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="num">{p.name}: <b>{fmt ? fmt(p.value, p.payload) : p.value}{unit}</b></div>
      ))}
    </div>
  );
}

function Section({ title, sub, onExport, children, def, table }) {
  const [view, setView] = useState('chart');
  return (
    <section className="card">
      <div className="card-h">
        <div className="col" style={{ gap: 0, flex: 1 }}>
          <h3>{title}</h3>
          {sub && <span className="xs muted">{sub}</span>}
        </div>
        {table && (
          <Segmented label="Tampilan" value={view} onChange={setView} options={[{ value: 'chart', label: <BarChart3 size={14} aria-label="Grafik" /> }, { value: 'table', label: <Table2 size={14} aria-label="Tabel" /> }]} />
        )}
        <button className="btn sm" onClick={onExport}><Download size={14} /> CSV</button>
      </div>
      <div className="card-b">
        {view === 'chart' ? children : table}
        <div className="def">{def}</div>
      </div>
    </section>
  );
}

export default function Laporan({ onMenu }) {
  const data = useStore((s) => s.data);
  const [range, setRange] = useState('7');
  const [ward, setWard] = useState('semua');
  const today = todayStr();
  const days = useMemo(() => Array.from({ length: Number(range) }, (_, i) => addDays(today, i - Number(range) + 1)), [range, today]);
  const pm = useMemo(() => patientMap(data), [data]);

  const orders = useMemo(
    () => data.orders.filter((o) => days.includes(o.date) && (ward === 'semua' || pm[o.patientId].wardId === ward) && isActivePortion(o, pm[o.patientId])),
    [data, days, ward, pm],
  );
  const received = orders.filter((o) => o.dist === 'diterima');

  const perDay = days.map((d) => {
    const os = orders.filter((o) => o.date === d);
    const rc = os.filter((o) => o.dist === 'diterima');
    const onTime = rc.filter((o) => !isLate(o)).length;
    return { date: d, label: fmtShort(d), porsi: os.length, diterima: rc.length, pagi: os.filter((o) => o.meal === 'pagi').length, siang: os.filter((o) => o.meal === 'siang').length, malam: os.filter((o) => o.meal === 'malam').length, tepat: onTime, ketepatan: rc.length ? Math.round((onTime / rc.length) * 1000) / 10 : null };
  });
  const perWard = WARDS.filter((w) => ward === 'semua' || w.id === ward).map((w) => {
    const os = orders.filter((o) => pm[o.patientId].wardId === w.id);
    return { name: w.name, porsi: os.length, diterima: os.filter((o) => o.dist === 'diterima').length };
  });
  const perDiet = DIETS.map((d) => ({ name: d.short, full: d.name, porsi: orders.filter((o) => o.dietId === d.id).length }))
    .filter((d) => d.porsi)
    .sort((a, b) => b.porsi - a.porsi)
    .map((d) => ({ ...d, pct: orders.length ? Math.round((d.porsi / orders.length) * 1000) / 10 : 0 }));

  const visual = received.filter((o) => o.intake?.method === 'visual');
  const weighed = received.filter((o) => o.intake?.method === 'timbang');
  const waste = TRAY_SLOTS.map((s) => {
    const vs = visual.map((o) => o.intake.items[s.key]).filter((x) => x != null);
    const gs = weighed.map((o) => o.intake.grams[s.key]).filter((x) => x != null);
    return {
      slot: s.label,
      nV: vs.length,
      dimakan: vs.length ? Math.round(vs.reduce((a, b) => a + b, 0) / vs.length) : null,
      nG: gs.length,
      sisaG: gs.length ? Math.round(gs.reduce((a, b) => a + b, 0) / gs.length) : null,
    };
  });
  const noIntake = received.filter((o) => !o.intake).length;

  const usage = useMemo(() => {
    const m = {};
    data.stockLog.filter((l) => l.type === 'keluar' && days.includes(l.ts.slice(0, 10))).forEach((l) => {
      m[l.itemId] = (m[l.itemId] || 0) + l.qty;
    });
    return Object.entries(m).map(([id, q]) => ({ id, name: stockMetaById[id].name, cat: stockMetaById[id].cat, qty: Math.round(q * 100) / 100, unit: stockMetaById[id].unit })).sort((a, b) => a.cat.localeCompare(b.cat) || a.name.localeCompare(b.name));
  }, [data.stockLog, days]);

  const period = `${fmtDate(days[0])} – ${fmtDate(days[days.length - 1])}`;
  const tag = `${days[0]}_${days[days.length - 1]}${ward !== 'semua' ? `_${ward}` : ''}`;
  const exp = async (name, csv) => {
    try {
      const head = `# ${HOSPITAL.name} - ${HOSPITAL.system} ${HOSPITAL.module}\r\n# ${name} | Periode ${period}${ward !== 'semua' ? ` | Bangsal ${wardById[ward].name}` : ''}\r\n`;
      await saveFile(`${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}_${tag}.csv`, head + csv);
      toast.success('Berkas CSV disiapkan');
    } catch {
      toast.error('Ekspor dibatalkan.');
    }
  };

  const exportAll = () =>
    exp(
      'Rincian pesanan',
      toCsv(orders, [
        ['No. pesanan', 'id'], ['Tanggal', 'date'], ['Waktu makan', (o) => mealById[o.meal].label], ['Nama pasien', (o) => pm[o.patientId].name], ['No. RM', (o) => pm[o.patientId].rm],
        ['Bangsal', (o) => wardById[pm[o.patientId].wardId].name], ['TT', (o) => pm[o.patientId].bed], ['Jenis diet', (o) => dietById[o.dietId].name], ['Bentuk', (o) => formById[o.formId].name],
        ['Versi', 'version'], ['Produksi', 'production'], ['Distribusi', 'dist'], ['Jam kirim', (o) => fmtTime(o.sentAt)], ['Jam terima', (o) => fmtTime(o.receivedAt)], ['Batas terima', (o) => mealTs(o.date, o.meal).slice(11)],
        ['Tepat waktu', (o) => (o.receivedAt ? (isLate(o) ? 'Tidak' : 'Ya') : '')], ['Metode asupan', (o) => (o.intake ? (o.intake.method === 'visual' ? 'Estimasi visual' : 'Penimbangan') : '')], ['Asupan rata-rata (%) estimasi', (o) => intakeAvg(o.intake) ?? ''],
      ]),
    );

  const kpi = [
    ['Porsi aktif', orders.length],
    ['Porsi diterima', received.length],
    ['Ketepatan waktu', received.length ? `${(Math.round((received.filter((o) => !isLate(o)).length / received.length) * 1000) / 10).toLocaleString('id-ID')}%` : '—'],
    ['Catatan asupan', received.length ? `${Math.round(((received.length - noIntake) / received.length) * 100)}%` : '—'],
  ];

  return (
    <>
      <Header
        title="Laporan"
        context={`${period}${ward !== 'semua' ? ` · Bangsal ${wardById[ward].name}` : ' · Semua bangsal'}`}
        onMenu={onMenu}
        filters={
          <div className="filters">
            <Segmented label="Periode" value={range} onChange={setRange} options={[{ value: '1', label: 'Hari ini' }, { value: '3', label: '3 hari' }, { value: '7', label: '7 hari' }]} />
            <select className="select compact" value={ward} onChange={(e) => setWard(e.target.value)} aria-label="Bangsal">
              <option value="semua">Semua bangsal</option>
              {WARDS.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <button className="btn primary" onClick={exportAll}><Download size={15} /> Ekspor rincian (CSV)</button>
          </div>
        }
      />
      <div className="content col gap16">
        <div className="flowbar">
          {kpi.map(([k, v]) => (
            <div key={k} className="flow-step" style={{ cursor: 'default' }}>
              <span className="flow-k">{k}</span>
              <span className="flow-v">{v}</span>
            </div>
          ))}
        </div>

        <div className="report-grid">
          <Section
            title="Jumlah porsi per hari"
            sub="Porsi aktif disetujui"
            onExport={() => exp('Porsi per hari', toCsv(perDay, [['Tanggal', 'date'], ['Pagi', 'pagi'], ['Siang', 'siang'], ['Malam', 'malam'], ['Total porsi', 'porsi'], ['Diterima', 'diterima']]))}
            def={<><b>Definisi:</b> jumlah pesanan berstatus disetujui per tanggal pelayanan, tidak termasuk draf, dibatalkan, versi yang digantikan, dan waktu makan saat pasien puasa.</>}
            table={<SimpleTable rows={perDay} cols={[['Tanggal', (r) => fmtDate(r.date)], ['Pagi', 'pagi'], ['Siang', 'siang'], ['Malam', 'malam'], ['Total', 'porsi']]} />}
          >
            <div className="chart-box">
              <ResponsiveContainer>
                <LineChart data={perDay} margin={{ top: 16, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke={C.grid} vertical={false} />
                  <XAxis dataKey="label" {...axisProps} />
                  <YAxis allowDecimals={false} {...axisProps} axisLine={false} />
                  <Tooltip content={<TipBox />} cursor={{ stroke: '#C9A44C', strokeDasharray: '3 3' }} />
                  <Line isAnimationActive={false} type="monotone" dataKey="porsi" name="Porsi" stroke={C.line} strokeWidth={2} dot={{ r: 4, fill: '#fff', strokeWidth: 2 }} activeDot={{ r: 5 }}>
                    <LabelList dataKey="porsi" position="top" fontSize={11} fill="#4f5d58" />
                  </Line>
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Section>

          <Section
            title="Distribusi berdasarkan bangsal"
            sub="Porsi diterima di ruangan"
            onExport={() => exp('Distribusi per bangsal', toCsv(perWard, [['Bangsal', 'name'], ['Porsi aktif', 'porsi'], ['Diterima', 'diterima']]))}
            def={<><b>Definisi:</b> porsi aktif yang sudah dikonfirmasi diterima petugas ruangan setelah pencocokan identitas.</>}
            table={<SimpleTable rows={perWard} cols={[['Bangsal', 'name'], ['Porsi aktif', 'porsi'], ['Diterima', 'diterima']]} />}
          >
            <div className="chart-box">
              <ResponsiveContainer>
                <BarChart data={perWard} margin={{ top: 16, right: 16, left: -16, bottom: 0 }} barCategoryGap="32%">
                  <CartesianGrid stroke={C.grid} vertical={false} />
                  <XAxis dataKey="name" {...axisProps} />
                  <YAxis allowDecimals={false} {...axisProps} axisLine={false} />
                  <Tooltip content={<TipBox />} cursor={{ fill: 'rgba(23,63,58,0.05)' }} />
                  <Bar isAnimationActive={false} dataKey="diterima" name="Diterima" fill={C.bar} radius={[4, 4, 0, 0]}>
                    <LabelList dataKey="diterima" position="top" fontSize={11} fill="#4f5d58" />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Section>

          <Section
            title="Komposisi jenis diet"
            sub={`Dari ${orders.length} porsi aktif`}
            onExport={() => exp('Komposisi jenis diet', toCsv(perDiet, [['Jenis diet', 'full'], ['Porsi', 'porsi'], ['Persentase (%)', 'pct']]))}
            def={<><b>Definisi:</b> proporsi porsi aktif menurut jenis diet pada pesanan yang berlaku. Persentase = porsi jenis diet ÷ total porsi aktif.</>}
            table={<SimpleTable rows={perDiet} cols={[['Jenis diet', 'full'], ['Porsi', 'porsi'], ['%', 'pct']]} />}
          >
            <div className="col" style={{ gap: 10, padding: '4px 0' }}>
              {perDiet.map((d) => (
                <div key={d.name} className="row" title={`${d.full}: ${d.porsi} porsi (${d.pct}%)`}>
                  <span className="small" style={{ width: 190, flexShrink: 0 }}>{d.full}</span>
                  <div className="mini-bar" style={{ flex: 1, height: 12, borderRadius: 4 }}><span style={{ width: `${(d.porsi / Math.max(...perDiet.map((x) => x.porsi))) * 100}%`, borderRadius: 4 }} /></div>
                  <span className="small num" style={{ width: 96, textAlign: 'right', flexShrink: 0 }}><b>{d.porsi}</b> <span className="muted">· {String(d.pct).replace('.', ',')}%</span></span>
                </div>
              ))}
            </div>
          </Section>

          <Section
            title="Ketepatan waktu distribusi"
            sub="Persentase diterima sebelum batas jadwal"
            onExport={() => exp('Ketepatan waktu', toCsv(perDay, [['Tanggal', 'date'], ['Diterima', 'diterima'], ['Tepat waktu', 'tepat'], ['Ketepatan (%)', (r) => r.ketepatan ?? '']]))}
            def={<><b>Definisi:</b> porsi diterima pada atau sebelum batas jadwal (Pagi {MEALS[0].batas}, Siang {MEALS[1].batas}, Malam {MEALS[2].batas}) ÷ seluruh porsi diterima. Porsi yang belum diterima tidak dihitung.</>}
            table={<SimpleTable rows={perDay} cols={[['Tanggal', (r) => fmtDate(r.date)], ['Diterima', 'diterima'], ['Tepat waktu', 'tepat'], ['Ketepatan', (r) => (r.ketepatan != null ? `${r.ketepatan}%` : '—')]]} />}
          >
            <div className="chart-box">
              <ResponsiveContainer>
                <LineChart data={perDay} margin={{ top: 16, right: 16, left: -10, bottom: 0 }}>
                  <CartesianGrid stroke={C.grid} vertical={false} />
                  <XAxis dataKey="label" {...axisProps} />
                  <YAxis domain={[0, 100]} unit="%" {...axisProps} axisLine={false} />
                  <Tooltip content={<TipBox unit="%" fmt={(v) => (v == null ? '—' : v.toLocaleString('id-ID'))} />} cursor={{ stroke: '#C9A44C', strokeDasharray: '3 3' }} />
                  <Line isAnimationActive={false} type="monotone" dataKey="ketepatan" name="Ketepatan" stroke={C.line} strokeWidth={2} connectNulls dot={{ r: 4, fill: '#fff', strokeWidth: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Section>
        </div>

        <div className="report-grid">
          <section className="card">
            <div className="card-h">
              <div className="col" style={{ gap: 0, flex: 1 }}>
                <h3>Catatan sisa makanan</h3>
                <span className="xs muted">{visual.length} estimasi visual · {weighed.length} penimbangan · {noIntake} belum dicatat</span>
              </div>
              <button className="btn sm" onClick={() => exp('Sisa makanan', toCsv(waste, [['Komponen', 'slot'], ['Catatan estimasi visual (n)', 'nV'], ['Rata-rata dimakan (%) - ESTIMASI', (r) => r.dimakan ?? ''], ['Catatan penimbangan (n)', 'nG'], ['Rata-rata sisa (g) - PENGUKURAN', (r) => r.sisaG ?? '']]))}><Download size={14} /> CSV</button>
            </div>
            <table className="tbl compact">
              <thead>
                <tr><th>Komponen</th><th className="r">Dimakan · estimasi visual</th><th className="r">n</th><th className="r">Sisa · ditimbang</th><th className="r">n</th></tr>
              </thead>
              <tbody>
                {waste.map((w) => (
                  <tr key={w.slot}>
                    <td>{w.slot}</td>
                    <td className="r">{w.dimakan != null ? <span title="Perkiraan petugas, dibulatkan ke kelipatan 25%">±{w.dimakan}%</span> : '—'}</td>
                    <td className="r muted">{w.nV}</td>
                    <td className="r">{w.sisaG != null ? `${w.sisaG} g` : '—'}</td>
                    <td className="r muted">{w.nG}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="card-b" style={{ paddingTop: 0 }}>
              <div className="def"><b>Estimasi vs pengukuran:</b> estimasi visual adalah perkiraan petugas dalam kelipatan ¼ porsi (ditandai ±) dan tidak setara pengukuran. Penimbangan sisa adalah hasil timbang dalam gram. Keduanya dilaporkan terpisah dan tidak digabung.</div>
            </div>
          </section>

          <section className="card">
            <div className="card-h">
              <div className="col" style={{ gap: 0, flex: 1 }}>
                <h3>Ringkasan penggunaan bahan</h3>
                <span className="xs muted">Mutasi keluar selama periode (semua bangsal)</span>
              </div>
              <button className="btn sm" onClick={() => exp('Penggunaan bahan', toCsv(usage, [['Bahan', 'name'], ['Kategori', 'cat'], ['Jumlah keluar', 'qty'], ['Satuan', 'unit']]))}><Download size={14} /> CSV</button>
            </div>
            <div style={{ maxHeight: 320, overflowY: 'auto' }}>
              <table className="tbl compact">
                <thead><tr><th>Bahan</th><th>Kategori</th><th className="r">Keluar</th></tr></thead>
                <tbody>
                  {usage.map((u) => (
                    <tr key={u.id}><td>{u.name}</td><td className="small muted">{u.cat}</td><td className="r">{u.qty.toLocaleString('id-ID')} {u.unit}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card-b" style={{ paddingTop: 0 }}>
              <div className="def"><b>Dasar perhitungan:</b> pemakaian produksi tercatat otomatis dari resep standar saat porsi mulai disiapkan, ditambah mutasi keluar manual. Bahan dengan satuan resep yang tidak dapat dikonversi (mis. kecap dalam botol) tidak terhitung otomatis.</div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function SimpleTable({ rows, cols }) {
  return (
    <div className="table-wrap" style={{ maxHeight: 240 }}>
      <table className="tbl compact">
        <thead><tr>{cols.map(([h], i) => <th key={h} className={i ? 'r' : ''}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{cols.map(([h, k], j) => <td key={h} className={j ? 'r' : ''}>{typeof k === 'function' ? k(r) : r[k]}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
