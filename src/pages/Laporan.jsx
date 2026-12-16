import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Download, Table2, BarChart3 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, LabelList } from 'recharts';
import { useStore, CAN } from '../store.js';
import { Header } from '../components/Shell.jsx';
import { Segmented, Sep } from '../components/ui.jsx';
import { WARDS, MEALS, DIETS, HOSPITAL } from '../data/master.js';
import { patientMap, isActivePortion, isLate, dietById, formById, wardById, mealById, TRAY_SLOTS, stockMetaById, intakeAvg, mealTs, REPORT_MAX_DAYS } from '../lib/logic.js';
import { addDays, todayStr, fmtShort, fmtDate, fmtTime, dayDiff } from '../lib/date.js';
import { saveFile, toCsv } from '../lib/export.js';

const C = {
  grid: '#E5E7EB', axis: '#6F7377',
  pagi: '#B5D4F4', siang: '#45799C', malam: '#0C447C',
  aktif: '#B5D4F4', diterima: '#45799C',
  tepat: '#3B6D11', telat: '#EF9F27',
};
const axisProps = { tick: { fill: C.axis, fontSize: 10.5 }, tickLine: false, axisLine: { stroke: '#D3D7DB' } };
const MAX_DAYS = REPORT_MAX_DAYS;
const pctStr = (n) => `${String(n).replace('.', ',')}%`;
const hideZero = (v) => (v ? v : '');

function TipBox({ active, payload, label, unit = '' }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 4, padding: '8px 10px', boxShadow: 'var(--shadow-pop)', fontSize: 'var(--fs-sm)' }}>
      <div className="strong">{label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="num">{p.name}: <b>{p.value}{unit}</b></div>
      ))}
    </div>
  );
}

function Legend({ items }) {
  return (
    <div className="legend report-legend">
      {items.map(([label, color]) => <span key={label}><i style={{ background: color }} />{label}</span>)}
    </div>
  );
}

function Empty({ children }) {
  return <div className="report-empty">{children}</div>;
}

function Section({ title, sub, onExport, children, def, table, empty }) {
  const [view, setView] = useState('chart');
  return (
    <section className="card">
      <div className="card-h">
        <div className="col" style={{ gap: 0, flex: 1 }}>
          <h3>{title}</h3>
          {sub && <span className="xs muted">{sub}</span>}
        </div>
        {table && !empty && (
          <Segmented
            label="Tampilan"
            value={view}
            onChange={setView}
            options={[
              { value: 'chart', label: <span title="Grafik" style={{ display: 'inline-flex' }}><BarChart3 size={14} aria-label="Grafik" /></span> },
              { value: 'table', label: <span title="Tabel" style={{ display: 'inline-flex' }}><Table2 size={14} aria-label="Tabel" /></span> },
            ]}
          />
        )}
        <button className="btn sm" onClick={onExport}><Download size={14} /> CSV</button>
      </div>
      <div className="card-b">
        {empty ? <Empty>{empty}</Empty> : view === 'chart' ? children : table}
        <div className="def">{def}</div>
      </div>
    </section>
  );
}

// "10–16 Des 2026", "28 Nov – 4 Des 2026", "30 Des 2026 – 5 Jan 2027"
function fmtRange(a, b) {
  if (a === b) return fmtDate(a);
  if (a.slice(0, 7) === b.slice(0, 7)) return `${Number(a.slice(8))}–${fmtDate(b)}`;
  if (a.slice(0, 4) === b.slice(0, 4)) return `${fmtShort(a)} – ${fmtDate(b)}`;
  return `${fmtDate(a)} – ${fmtDate(b)}`;
}

// Manual stock-out notes carry the reason; production use is written by the system.
function usageKind(note = '') {
  if (note.startsWith('Pemakaian produksi')) return 'produksi';
  if (/dibuang|kedaluwarsa|rusak/i.test(note)) return 'dibuang';
  return 'lainnya';
}

export default function Laporan({ onMenu }) {
  const data = useStore((s) => s.data);
  const role = useStore((s) => s.role);
  const canDetail = CAN.verify.includes(role);
  const today = todayStr();
  // Period and ward follow the global service filters, like the other pages.
  const filters = useStore((s) => s.filters);
  const setFilters = useStore((s) => s.setFilters);
  const ward = filters.wardId;
  const setWard = (wardId) => setFilters({ wardId });
  const anchor = filters.date;
  const [range, setRange] = useState('7');
  const [from, setFrom] = useState(addDays(anchor, -6));
  const [to, setTo] = useState(anchor);

  const pickRange = (v) => {
    // A new custom range starts from the 7 days ending on the selected service date.
    if (v === 'custom' && range !== 'custom') { setFrom(addDays(anchor, -6)); setTo(anchor); }
    setRange(v);
  };
  const custom = range === 'custom';
  const rangeErr = custom && (!from || !to ? 'Isi kedua tanggal.' : from > to ? 'Tanggal awal setelah tanggal akhir.' : dayDiff(from, to) + 1 > MAX_DAYS ? `Rentang maksimal ${MAX_DAYS} hari.` : '');
  const days = useMemo(() => {
    if (custom && !rangeErr) return Array.from({ length: dayDiff(from, to) + 1 }, (_, i) => addDays(from, i));
    const n = custom ? 7 : Number(range);
    return Array.from({ length: n }, (_, i) => addDays(anchor, i - n + 1));
  }, [custom, rangeErr, from, to, range, anchor]);
  const single = days.length === 1;
  const pm = useMemo(() => patientMap(data), [data]);

  const orders = useMemo(
    () => data.orders.filter((o) => days.includes(o.date) && (ward === 'semua' || pm[o.patientId].wardId === ward) && isActivePortion(o, pm[o.patientId])),
    [data, days, ward, pm],
  );
  const received = orders.filter((o) => o.dist === 'diterima');
  const onTimeAll = received.filter((o) => !isLate(o)).length;

  const perDay = days.map((d) => {
    const os = orders.filter((o) => o.date === d);
    const rc = os.filter((o) => o.dist === 'diterima');
    const onTime = rc.filter((o) => !isLate(o)).length;
    return {
      date: d, label: fmtShort(d), porsi: os.length, diterima: rc.length,
      pagi: os.filter((o) => o.meal === 'pagi').length, siang: os.filter((o) => o.meal === 'siang').length, malam: os.filter((o) => o.meal === 'malam').length,
      tepat: onTime, telat: rc.length - onTime, ketepatan: rc.length ? Math.round((onTime / rc.length) * 1000) / 10 : null,
    };
  });
  // One day: bars per meal instead of a single bar per day.
  const perMeal = MEALS.map((m) => {
    const os = orders.filter((o) => o.meal === m.id);
    const rc = os.filter((o) => o.dist === 'diterima');
    const onTime = rc.filter((o) => !isLate(o)).length;
    return { label: m.label, porsi: os.length, pagi: m.id === 'pagi' ? os.length : 0, siang: m.id === 'siang' ? os.length : 0, malam: m.id === 'malam' ? os.length : 0, tepat: onTime, telat: rc.length - onTime };
  });
  const chartRows = single ? perMeal : perDay;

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
      const r = (m[l.itemId] ||= { produksi: 0, dibuang: 0, lainnya: 0 });
      r[usageKind(l.note)] += l.qty;
    });
    const rnd = (q) => Math.round(q * 100) / 100;
    return Object.entries(m)
      .map(([id, r]) => ({ id, name: stockMetaById[id].name, cat: stockMetaById[id].cat, unit: stockMetaById[id].unit, produksi: rnd(r.produksi), dibuang: rnd(r.dibuang), lainnya: rnd(r.lainnya), total: rnd(r.produksi + r.dibuang + r.lainnya) }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'id'));
  }, [data.stockLog, days]);
  const q = (n, unit) => (n ? `${n.toLocaleString('id-ID')} ${unit}` : '—');

  const period = fmtRange(days[0], days[days.length - 1]);
  const tag = `${days[0]}_${days[days.length - 1]}${ward !== 'semua' ? `_${ward}` : ''}`;
  const exp = async (name, csv) => {
    try {
      const head = `# ${HOSPITAL.name} - ${HOSPITAL.system} ${HOSPITAL.module}\r\n# ${name} | Periode ${period}${ward !== 'semua' ? ` | Bangsal ${wardById[ward].name}` : ''}\r\n`;
      await saveFile(`${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}_${tag}.csv`, head + csv);
      toast.success('Berkas CSV disiapkan');
    } catch {
      toast.error('Ekspor dibatalkan');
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

  const pctOf = (a, b) => `${(Math.round((a / b) * 1000) / 10).toLocaleString('id-ID')}%`;
  const kpi = [
    ['Porsi disetujui', orders.length, 'pada periode ini'],
    ['Porsi diterima', received.length, orders.length ? `dari ${orders.length} porsi disetujui` : 'belum ada porsi disetujui'],
    ['Ketepatan waktu', received.length ? pctOf(onTimeAll, received.length) : '—', received.length ? `${onTimeAll} dari ${received.length} porsi diterima` : 'belum ada porsi diterima'],
    ['Catatan asupan', received.length ? pctOf(received.length - noIntake, received.length) : '—', received.length ? `${received.length - noIntake} dari ${received.length} porsi diterima` : 'belum ada porsi diterima'],
  ];
  const noOrders = orders.length === 0 ? 'Belum ada porsi disetujui pada periode ini.' : null;
  const noReceived = received.length === 0 ? 'Belum ada porsi diterima pada periode ini.' : null;
  const xKey = 'label';

  return (
    <>
      <Header
        title="Laporan"
        context={`${period}${ward !== 'semua' ? ` · Bangsal ${wardById[ward].name}` : ' · Semua bangsal'}`}
        onMenu={onMenu}
        filters={
          <div className="filters">
            <Segmented label="Periode" value={range} onChange={pickRange} options={[{ value: '1', label: anchor === today ? 'Hari ini' : '1 hari' }, { value: '7', label: '7 hari' }, { value: '30', label: '30 hari' }, { value: 'custom', label: 'Rentang' }]} />
            {custom && (
              <span className="range-pick">
                <input type="date" className={`input compact${rangeErr ? ' invalid' : ''}`} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Dari tanggal" />
                <span className="xs muted">sampai</span>
                <input type="date" className={`input compact${rangeErr ? ' invalid' : ''}`} value={to} onChange={(e) => setTo(e.target.value)} aria-label="Sampai tanggal" />
              </span>
            )}
            <select className="select compact" value={ward} onChange={(e) => setWard(e.target.value)} aria-label="Bangsal">
              <option value="semua">Semua bangsal</option>
              {WARDS.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            {canDetail && <button className="btn primary" onClick={exportAll}><Download size={15} /> Ekspor rincian (CSV)</button>}
          </div>
        }
      />
      <div className="content col gap16">
        {(rangeErr || !canDetail) && (
          <div className="row gap12" style={{ flexWrap: 'wrap' }}>
            {rangeErr && <span className="xs" style={{ color: 'var(--red)' }}>{rangeErr} Menampilkan 7 hari terakhir.</span>}
            {!canDetail && <span className="xs muted">Rincian pesanan berisi identitas pasien dan dapat diekspor oleh Dietisien atau Kepala Instalasi Gizi.</span>}
          </div>
        )}
        <div className="stat-row">
          {kpi.map(([k, v, d]) => (
            <div key={k} className="stat">
              <span className="stat-k">{k}</span>
              <span className="stat-v">{v}</span>
              <span className="stat-d">{d}</span>
            </div>
          ))}
        </div>

        <div className="report-grid">
          <Section
            title={single ? 'Jumlah porsi per waktu makan' : 'Jumlah porsi per hari'}
            sub="Porsi disetujui"
            empty={noOrders}
            onExport={() => exp('Porsi per hari', toCsv(perDay, [['Tanggal', 'date'], ['Pagi', 'pagi'], ['Siang', 'siang'], ['Malam', 'malam'], ['Total porsi', 'porsi'], ['Diterima', 'diterima']]))}
            def={<><b>Definisi:</b> jumlah pesanan berstatus disetujui per tanggal pelayanan, tidak termasuk draf, dibatalkan, versi yang digantikan, dan waktu makan saat pasien puasa.</>}
            table={<SimpleTable rows={perDay} cols={[['Tanggal', (r) => fmtDate(r.date)], ['Pagi', 'pagi'], ['Siang', 'siang'], ['Malam', 'malam'], ['Total', 'porsi']]} />}
          >
            <div className="chart-box">
              <ResponsiveContainer>
                <BarChart data={chartRows} margin={{ top: 18, right: 16, left: -16, bottom: 0 }} barCategoryGap="28%">
                  <CartesianGrid stroke={C.grid} vertical={false} />
                  <XAxis dataKey={xKey} {...axisProps} />
                  <YAxis allowDecimals={false} {...axisProps} axisLine={false} />
                  <Tooltip content={<TipBox />} cursor={{ fill: 'rgba(69,121,156,0.06)' }} />
                  <Bar isAnimationActive={false} stackId="m" dataKey="pagi" name="Pagi" fill={C.pagi} />
                  <Bar isAnimationActive={false} stackId="m" dataKey="siang" name="Siang" fill={C.siang} />
                  <Bar isAnimationActive={false} stackId="m" dataKey="malam" name="Malam" fill={C.malam} radius={[3, 3, 0, 0]}>
                    <LabelList dataKey="porsi" position="top" fontSize={12} fill="#55595E" formatter={hideZero} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <Legend items={[['Pagi', C.pagi], ['Siang', C.siang], ['Malam', C.malam]]} />
          </Section>

          <Section
            title="Distribusi berdasarkan bangsal"
            sub="Porsi disetujui dan porsi diterima di ruangan"
            empty={noOrders}
            onExport={() => exp('Distribusi per bangsal', toCsv(perWard, [['Bangsal', 'name'], ['Porsi disetujui', 'porsi'], ['Diterima', 'diterima']]))}
            def={<><b>Definisi:</b> porsi disetujui yang sudah dikonfirmasi diterima petugas ruangan setelah pencocokan identitas.</>}
            table={<SimpleTable rows={perWard} cols={[['Bangsal', 'name'], ['Porsi disetujui', 'porsi'], ['Diterima', 'diterima']]} />}
          >
            <div className="chart-box">
              <ResponsiveContainer>
                <BarChart data={perWard} margin={{ top: 18, right: 16, left: -16, bottom: 0 }} barCategoryGap="28%" barGap={3}>
                  <CartesianGrid stroke={C.grid} vertical={false} />
                  <XAxis dataKey="name" {...axisProps} />
                  <YAxis allowDecimals={false} {...axisProps} axisLine={false} />
                  <Tooltip content={<TipBox />} cursor={{ fill: 'rgba(69,121,156,0.06)' }} />
                  <Bar isAnimationActive={false} dataKey="porsi" name="Porsi disetujui" fill={C.aktif} radius={[3, 3, 0, 0]}>
                    <LabelList dataKey="porsi" position="top" fontSize={11} fill="#55595E" formatter={hideZero} />
                  </Bar>
                  <Bar isAnimationActive={false} dataKey="diterima" name="Diterima" fill={C.diterima} radius={[3, 3, 0, 0]}>
                    <LabelList dataKey="diterima" position="top" fontSize={11} fill="#55595E" formatter={hideZero} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <Legend items={[['Porsi disetujui', C.aktif], ['Diterima', C.diterima]]} />
          </Section>

          <Section
            title="Komposisi jenis diet"
            sub={`Dari ${orders.length} porsi disetujui`}
            empty={noOrders}
            onExport={() => exp('Komposisi jenis diet', toCsv(perDiet, [['Jenis diet', 'full'], ['Porsi', 'porsi'], ['Persentase (%)', 'pct']]))}
            def={<><b>Definisi:</b> proporsi porsi disetujui menurut jenis diet pada pesanan yang berlaku. Persentase = porsi jenis diet ÷ total porsi disetujui.</>}
            table={<SimpleTable rows={perDiet} cols={[['Jenis diet', 'full'], ['Porsi', 'porsi'], ['Persentase', (r) => pctStr(r.pct)]]} />}
          >
            <div className="col" style={{ gap: 10, padding: '4px 0' }}>
              {perDiet.map((d) => (
                <div key={d.name} className="row" title={`${d.full}: ${d.porsi} porsi (${pctStr(d.pct)})`}>
                  <span className="small diet-lbl">{d.full}</span>
                  <div className="mini-bar" style={{ flex: 1, height: 12, borderRadius: 4 }}><span style={{ width: `${(d.porsi / Math.max(...perDiet.map((x) => x.porsi))) * 100}%`, borderRadius: 4 }} /></div>
                  <span className="small num" style={{ width: 96, textAlign: 'right', flexShrink: 0 }}><b>{d.porsi}</b><span className="muted"><Sep />{pctStr(d.pct)}</span></span>
                </div>
              ))}
            </div>
          </Section>

          <Section
            title="Ketepatan waktu distribusi"
            sub="Porsi diterima tepat waktu dan terlambat"
            empty={noReceived}
            onExport={() => exp('Ketepatan waktu', toCsv(perDay, [['Tanggal', 'date'], ['Diterima', 'diterima'], ['Tepat waktu', 'tepat'], ['Terlambat', 'telat'], ['Ketepatan (%)', (r) => r.ketepatan ?? '']]))}
            def={<><b>Definisi:</b> porsi diterima pada atau sebelum batas terima (Pagi {MEALS[0].batas}, Siang {MEALS[1].batas}, Malam {MEALS[2].batas}) ÷ seluruh porsi diterima. Porsi yang belum diterima tidak dihitung.</>}
            table={<SimpleTable rows={perDay} cols={[['Tanggal', (r) => fmtDate(r.date)], ['Diterima', 'diterima'], ['Tepat waktu', 'tepat'], ['Terlambat', 'telat'], ['Ketepatan', (r) => (r.ketepatan != null ? pctStr(r.ketepatan) : '—')]]} />}
          >
            <div className="chart-box">
              <ResponsiveContainer>
                <BarChart data={chartRows} margin={{ top: 18, right: 16, left: -16, bottom: 0 }} barCategoryGap="28%">
                  <CartesianGrid stroke={C.grid} vertical={false} />
                  <XAxis dataKey={xKey} {...axisProps} />
                  <YAxis allowDecimals={false} {...axisProps} axisLine={false} />
                  <Tooltip content={<TipBox unit=" porsi" />} cursor={{ fill: 'rgba(69,121,156,0.06)' }} />
                  <Bar isAnimationActive={false} stackId="t" dataKey="tepat" name="Tepat waktu" fill={C.tepat} />
                  <Bar isAnimationActive={false} stackId="t" dataKey="telat" name="Terlambat" fill={C.telat} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <Legend items={[['Tepat waktu', C.tepat], ['Terlambat', C.telat]]} />
          </Section>
        </div>

        <div className="report-grid">
          <section className="card">
            <div className="card-h">
              <div className="col" style={{ gap: 0, flex: 1 }}>
                <h3>Catatan sisa makanan</h3>
                <span className="xs muted">{visual.length} estimasi visual<Sep />{weighed.length} penimbangan<Sep />{noIntake} belum dicatat</span>
              </div>
              <button className="btn sm" onClick={() => exp('Sisa makanan', toCsv(waste, [['Komponen', 'slot'], ['Catatan estimasi visual (n)', 'nV'], ['Rata-rata dimakan (%) - ESTIMASI', (r) => r.dimakan ?? ''], ['Catatan penimbangan (n)', 'nG'], ['Rata-rata sisa (g) - PENGUKURAN', (r) => r.sisaG ?? '']]))}><Download size={14} /> CSV</button>
            </div>
            {noReceived ? (
              <div className="card-b"><Empty>{noReceived}</Empty></div>
            ) : (
              <table className="tbl compact waste-tbl">
                <thead>
                  <tr className="group-h"><th /><th colSpan={2} className="c">Estimasi visual</th><th colSpan={2} className="c">Penimbangan</th></tr>
                  <tr><th>Komponen</th><th className="r">Dimakan</th><th className="r">Catatan</th><th className="r">Sisa</th><th className="r">Catatan</th></tr>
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
            )}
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
              <button className="btn sm" onClick={() => exp('Penggunaan bahan', toCsv(usage, [['Bahan', 'name'], ['Kategori', 'cat'], ['Produksi', 'produksi'], ['Dibuang/rusak', 'dibuang'], ['Lainnya', 'lainnya'], ['Total', 'total'], ['Satuan', 'unit']]))}><Download size={14} /> CSV</button>
            </div>
            {usage.length === 0 ? (
              <div className="card-b"><Empty>Belum ada bahan keluar pada periode ini.</Empty></div>
            ) : (
              <div style={{ maxHeight: 320, overflowY: 'auto' }}>
                <table className="tbl compact">
                  <thead><tr><th>Bahan</th><th className="r">Produksi</th><th className="r">Dibuang/rusak</th><th className="r">Lainnya</th><th className="r">Total</th></tr></thead>
                  <tbody>
                    {usage.map((u) => (
                      <tr key={u.id}>
                        <td>{u.name}<div className="xs muted">{u.cat}</div></td>
                        <td className="r nowrap">{q(u.produksi, u.unit)}</td>
                        <td className="r nowrap">{q(u.dibuang, u.unit)}</td>
                        <td className="r nowrap">{q(u.lainnya, u.unit)}</td>
                        <td className="r nowrap strong">{q(u.total, u.unit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="card-b" style={{ paddingTop: 0 }}>
              <div className="def"><b>Dasar perhitungan:</b> produksi tercatat otomatis dari resep standar saat porsi mulai disiapkan. Dibuang/rusak dan lainnya berasal dari mutasi keluar manual menurut alasannya. Bahan dengan satuan resep yang tidak dapat dikonversi (mis. kecap dalam botol) tidak terhitung otomatis.</div>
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
