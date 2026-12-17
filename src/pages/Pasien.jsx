import { useMemo, useState, useEffect } from 'react';
import { Search, ArrowUpDown, ArrowUp, ArrowDown, UserX } from 'lucide-react';
import { useStore } from '../store.js';
import { Header } from '../components/Shell.jsx';
import { AllergyFlag, PuasaFlag, Pill, EmptyState, Sep, useSlashFocus } from '../components/ui.jsx';
import { MEALS, WARDS } from '../data/master.js';
import { dietById, formById, followUpStatus, wardById, isPuasaNow } from '../lib/logic.js';
import { age, relTime, todayStr, nowStr, fmtDate } from '../lib/date.js';
import { latestPatientMealOrders } from '../lib/orderIndicators.js';

const FOLLOW = [
  { id: 'semua', label: 'Semua tindak lanjut' },
  { id: 'skrining', label: 'Perlu skrining' },
  { id: 'asesmen', label: 'Perlu asesmen' },
  { id: 'intervensi', label: 'Perlu intervensi' },
  { id: 'monitoring', label: 'Monitoring' },
  { id: 'ulang', label: 'Skrining ulang' },
];

export default function Pasien({ onMenu }) {
  const data = useStore((s) => s.data);
  const panel = useStore((s) => s.panel);
  const openPatient = useStore((s) => s.openPatient);
  const gWard = useStore((s) => s.filters.wardId);
  const serviceDate = useStore((s) => s.filters.date);
  const [q, setQ] = useState('');
  const [ward, setWard] = useState(gWard);
  // Follow the global ward filter when it changes on another page.
  useEffect(() => setWard(gWard), [gWard]);
  const [follow, setFollow] = useState('semua');
  const [alergi, setAlergi] = useState('semua');
  const [sort, setSort] = useState({ key: 'bed', dir: 1 });
  const searchRef = useSlashFocus();
  const mealOrders = useMemo(() => latestPatientMealOrders(data.orders, serviceDate), [data.orders, serviceDate]);

  const rows = useMemo(() => {
    const qq = q.trim().toLowerCase().replace(/[-\s]/g, '');
    const now = nowStr();
    let list = data.patients.map((p) => ({ p, f: followUpStatus(p), puasa: isPuasaNow(p, now) || Boolean(p.puasa && p.puasa.selesai > now) }));
    list = list.filter(({ p, f }) => {
      if (ward !== 'semua' && p.wardId !== ward) return false;
      if (follow !== 'semua' && f.id !== follow) return false;
      if (alergi !== 'semua' && p.allergy.status !== alergi) return false;
      if (qq && !p.name.toLowerCase().replace(/\s/g, '').includes(qq) && !p.rm.replace(/-/g, '').includes(qq)) return false;
      return true;
    });
    const FOLLOW_RANK = { skrining: 0, asesmen: 1, intervensi: 2, monitoring: 3, ulang: 4 };
    const byBed = (a, b) => a.p.bed.localeCompare(b.p.bed, 'id', { numeric: true });
    if (sort.key === 'name') return list.sort((a, b) => a.p.name.localeCompare(b.p.name, 'id', { sensitivity: 'base' }) * sort.dir || byBed(a, b));
    if (sort.key === 'follow') return list.sort((a, b) => (FOLLOW_RANK[a.f.id] - FOLLOW_RANK[b.f.id]) * sort.dir || byBed(a, b));
    const key = {
      name: (r) => r.p.name,
      rm: (r) => r.p.rm,
      bed: (r) => r.p.bed,
      diet: (r) => dietById[r.p.dietId].name,
      follow: (r) => r.f.label,
      updated: (r) => r.p.updatedAt,
    }[sort.key];
    return list.sort((a, b) => (key(a) > key(b) ? 1 : key(a) < key(b) ? -1 : 0) * sort.dir);
  }, [data, q, ward, follow, alergi, sort]);

  const SortTh = ({ k, children, className }) => (
    <th className={className} aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button className="sort" onClick={() => setSort({ key: k, dir: sort.key === k ? -sort.dir : k === 'updated' ? -1 : 1 })}>
        {children}
        {sort.key === k ? sort.dir === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} /> : <ArrowUpDown size={12} className="muted sort-idle" />}
      </button>
    </th>
  );

  return (
    <>
      <Header title="Pasien" context={rows.length === data.patients.length ? `${data.patients.length} pasien rawat inap` : `${rows.length} dari ${data.patients.length} pasien rawat inap`} onMenu={onMenu} />
      <div className="content">
        <div className="toolbar">
          <div className="search">
            <Search size={15} aria-hidden />
            <label className="sr-only" htmlFor="p-search">Cari nama atau nomor rekam medis</label>
            <input id="p-search" ref={searchRef} className="input" placeholder="Cari nama atau No. RM" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <label className="sr-only" htmlFor="p-ward">Bangsal</label>
          <select id="p-ward" className="select compact" value={ward} onChange={(e) => setWard(e.target.value)}>
            <option value="semua">Semua bangsal</option>
            {WARDS.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.desc})</option>)}
          </select>
          <label className="sr-only" htmlFor="p-follow">Status tindak lanjut</label>
          <select id="p-follow" className="select compact" value={follow} onChange={(e) => setFollow(e.target.value)}>
            {FOLLOW.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
          <label className="sr-only" htmlFor="p-al">Status alergi</label>
          <select id="p-al" className="select compact" value={alergi} onChange={(e) => setAlergi(e.target.value)}>
            <option value="semua">Semua status alergi</option>
            <option value="ada">Ada alergi</option>
            <option value="belum_dikaji">Alergi belum dikaji</option>
            <option value="tidak_ada">Tidak ada alergi yang diketahui</option>
          </select>
          <span className="spacer" />
          <span className="xs muted">Urutan titik: Pagi · Siang · Malam · {fmtDate(serviceDate)}<Sep />Tekan <span className="kbd">/</span> untuk mencari</span>
        </div>

        <div className="table-wrap" style={{ maxHeight: 'calc(100vh - 190px)' }}>
          <table className="tbl">
            <thead>
              <tr>
                <SortTh k="name">Pasien</SortTh>
                <SortTh k="rm">No. RM</SortTh>
                <SortTh k="bed">{ward === 'semua' ? 'Bangsal / TT' : 'TT'}</SortTh>
                <SortTh k="diet">Diet aktif</SortTh>
                <th>Bentuk</th>
                <SortTh k="follow">Tindak lanjut</SortTh>
                <th>Alergi</th>
                <SortTh k="updated" className="r">Diperbarui</SortTh>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ p, f, puasa }) => (
                <tr
                  key={p.id}
                  className={`clickable${panel?.id === p.id ? ' selected' : ''}`}
                  tabIndex={0}
                  onClick={() => openPatient(p.id)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), openPatient(p.id))}
                  aria-label={`Buka detail ${p.name}`}
                >
                  <td style={{ maxWidth: 260 }}>
                    <div className="patient-name-row">
                      <div className="cell-name truncate" title={p.name}>{p.name}</div>
                      <MealOrderDots patientName={p.name} date={serviceDate} orders={mealOrders} patientId={p.id} />
                    </div>
                    <div className="cell-sub row gap4">
                      <span>{p.sex === 'L' ? 'Laki-laki' : 'Perempuan'}<Sep />{age(p.birth, todayStr())}</span>
                      {p.admitDate === todayStr() && <span className="pill tone-primary" style={{ height: 18, fontSize: 'var(--fs-xs)' }}>Baru</span>}
                    </div>
                  </td>
                  <td className="nowrap">{p.rm}</td>
                  <td className="nowrap">
                    {ward === 'semua' ? <>{wardById[p.wardId].name}<span className="muted"><Sep />{p.bed}</span></> : p.bed}
                  </td>
                  <td>
                    <div className="row gap4 wrap">
                      <span>{dietById[p.dietId].name}</span>
                      {puasa && <PuasaFlag puasa={p.puasa} />}
                    </div>
                  </td>
                  <td>{formById[p.formId].name}</td>
                  <td className="cell-follow"><Pill tone={f.tone}>{f.id === 'ulang' ? 'Skrining ulang' : f.label}</Pill></td>
                  <td>{p.allergy.status === 'tidak_ada' ? <span className="muted">Tidak ada</span> : <AllergyFlag allergy={p.allergy} compact />}</td>
                  <td className="r xs muted nowrap">{relTime(p.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && (
            <EmptyState icon={UserX} title="Tidak ada pasien yang cocok" action={<button className="btn sm" onClick={() => { setQ(''); setWard('semua'); setFollow('semua'); setAlergi('semua'); }}>Hapus semua filter</button>}>
              Periksa ejaan nama atau nomor rekam medis, atau longgarkan filter bangsal dan status.
            </EmptyState>
          )}
        </div>
      </div>
    </>
  );
}

const MEAL_ORDER_LABELS = {
  draf: 'Draf',
  menunggu: 'Menunggu verifikasi',
  revisi: 'Perlu revisi',
  disetujui: 'Disetujui',
};

function MealOrderDots({ patientId, patientName, date, orders }) {
  const statusLabels = MEALS.map((meal) => {
    const order = orders.get(`${patientId}:${meal.id}`);
    const status = order?.status || 'kosong';
    const label = status === 'kosong' ? 'Belum ada pesanan' : MEAL_ORDER_LABELS[status] || status;
    const replacement = order?.replacesId ? ', perubahan; versi lama tetap berlaku' : '';
    return { meal, status, label, replacement };
  });

  return (
    <span
      className="meal-order-dots"
      role="img"
      aria-label={`Status pesanan ${patientName} untuk ${fmtDate(date)}: ${statusLabels.map(({ meal, label, replacement }) => `${meal.label}, ${label}${replacement}`).join('; ')}`}
    >
      {statusLabels.map(({ meal, status, label, replacement }) => (
        <span
          key={meal.id}
          className={`meal-order-dot ${status === 'kosong' ? 'is-empty' : `is-${status}`}`}
          title={`${meal.label}: ${label}${replacement}`}
        />
      ))}
    </span>
  );
}
