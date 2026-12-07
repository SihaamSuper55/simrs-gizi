import { useMemo, useState, useRef, useEffect } from 'react';
import { Search, ArrowUpDown, ArrowUp, ArrowDown, UserX } from 'lucide-react';
import { useStore } from '../store.js';
import { Header } from '../components/Shell.jsx';
import { AllergyFlag, PuasaFlag, Pill, EmptyState } from '../components/ui.jsx';
import { WARDS } from '../data/master.js';
import { dietById, formById, followUpStatus, wardById, isPuasaNow } from '../lib/logic.js';
import { age, relTime, todayStr, nowStr } from '../lib/date.js';

const FOLLOW = [
  { id: 'semua', label: 'Semua status' },
  { id: 'skrining', label: 'Perlu skrining' },
  { id: 'asesmen', label: 'Perlu asesmen' },
  { id: 'intervensi', label: 'Perlu intervensi' },
  { id: 'monitoring', label: 'Monitoring' },
  { id: 'ulang', label: 'Skrining ulang berkala' },
];

export default function Pasien({ onMenu }) {
  const data = useStore((s) => s.data);
  const panel = useStore((s) => s.panel);
  const openPatient = useStore((s) => s.openPatient);
  const gWard = useStore((s) => s.filters.wardId);
  const [q, setQ] = useState('');
  const [ward, setWard] = useState(gWard);
  const [follow, setFollow] = useState('semua');
  const [alergi, setAlergi] = useState('semua');
  const [sort, setSort] = useState({ key: 'bed', dir: 1 });
  const searchRef = useRef(null);

  useEffect(() => {
    const h = (e) => {
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const rows = useMemo(() => {
    const qq = q.trim().toLowerCase().replace(/[-\s]/g, '');
    const now = nowStr();
    let list = data.patients.map((p) => ({ p, f: followUpStatus(p), puasa: isPuasaNow(p, now) || (p.puasa && p.puasa.selesai.slice(0, 10) >= todayStr()) }));
    list = list.filter(({ p, f }) => {
      if (ward !== 'semua' && p.wardId !== ward) return false;
      if (follow !== 'semua' && f.id !== follow) return false;
      if (alergi !== 'semua' && p.allergy.status !== alergi) return false;
      if (qq && !p.name.toLowerCase().replace(/\s/g, '').includes(qq) && !p.rm.replace(/-/g, '').includes(qq)) return false;
      return true;
    });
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
      <button className="sort" onClick={() => setSort({ key: k, dir: sort.key === k ? -sort.dir : 1 })}>
        {children}
        {sort.key === k ? sort.dir === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} /> : <ArrowUpDown size={12} className="muted" />}
      </button>
    </th>
  );

  return (
    <>
      <Header title="Pasien & Asuhan Gizi" context={`${data.patients.length} pasien rawat inap · ${rows.length} ditampilkan`} onMenu={onMenu} />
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
            {WARDS.map((w) => <option key={w.id} value={w.id}>{w.name} · {w.desc}</option>)}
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
          <span className="xs muted">Tekan <span className="kbd">/</span> untuk mencari</span>
        </div>

        <div className="table-wrap" style={{ maxHeight: 'calc(100vh - 190px)' }}>
          <table className="tbl">
            <thead>
              <tr>
                <SortTh k="name">Pasien</SortTh>
                <SortTh k="rm">No. RM</SortTh>
                <SortTh k="bed">Bangsal / TT</SortTh>
                <SortTh k="diet">Diet aktif</SortTh>
                <th>Bentuk</th>
                <SortTh k="follow">Tindak lanjut</SortTh>
                <th>Alergi</th>
                <SortTh k="updated" className="r">Pembaruan</SortTh>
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
                    <div className="cell-name truncate" title={p.name}>{p.name}</div>
                    <div className="cell-sub row gap4">
                      <span>{p.sex === 'L' ? 'Laki-laki' : 'Perempuan'} · {age(p.birth, todayStr())}</span>
                      {p.admitDate === todayStr() && <span className="pill tone-primary" style={{ height: 18, fontSize: 11 }}>Baru</span>}
                    </div>
                  </td>
                  <td className="num nowrap">{p.rm}</td>
                  <td className="nowrap">
                    {wardById[p.wardId].name} <span className="muted">· {p.bed}</span>
                  </td>
                  <td>
                    <div className="row gap4 wrap">
                      <span>{dietById[p.dietId].name}</span>
                      {puasa && <PuasaFlag puasa={p.puasa} />}
                    </div>
                  </td>
                  <td>{formById[p.formId].name}</td>
                  <td><Pill tone={f.tone}>{f.label}</Pill></td>
                  <td><AllergyFlag allergy={p.allergy} compact /></td>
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
