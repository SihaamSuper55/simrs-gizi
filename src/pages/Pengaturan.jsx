import { Check, Minus } from 'lucide-react';
import { useStore, CAN } from '../store.js';
import { Header } from '../components/Shell.jsx';
import { Kv } from '../components/ui.jsx';
import { HOSPITAL, MEALS, DIETS, FORMS, ROLES, WARDS, ALLERGENS } from '../data/master.js';

const PERMS = [
  ['order', 'Membuat & mengubah pesanan diet'],
  ['verify', 'Memverifikasi pesanan'],
  ['asuhan', 'Mencatat asuhan gizi'],
  ['produce', 'Memperbarui status produksi'],
  ['distribute', 'Mengirim & konfirmasi penerimaan'],
  ['intake', 'Mencatat asupan'],
  ['stock', 'Mencatat mutasi stok'],
];

export default function Pengaturan({ onMenu }) {
  const collapsed = useStore((s) => s.sidebarCollapsed);
  const toggle = useStore((s) => s.toggleSidebar);
  return (
    <>
      <Header title="Pengaturan" context={`${HOSPITAL.name} · ${HOSPITAL.system} · ${HOSPITAL.module}`} onMenu={onMenu} />
      <div className="content col gap16" style={{ maxWidth: 1080 }}>
        <section className="card">
          <div className="card-h"><h3>Identitas sistem</h3></div>
          <div className="card-b">
            <Kv items={[['Rumah sakit', <b key="r">{HOSPITAL.name}</b>], ['Sistem', HOSPITAL.system], ['Modul', HOSPITAL.module], ['Alamat', HOSPITAL.address], ['Bangsal terlayani', WARDS.map((w) => `${w.name} (${w.desc})`).join(', ')]]} />
            <p className="xs muted mt12">Identitas ini dipakai pada sidebar, header, laporan, label makanan, dan hasil cetak.</p>
          </div>
        </section>

        <div className="report-grid">
          <section className="card">
            <div className="card-h"><h3>Jadwal distribusi</h3></div>
            <table className="tbl compact">
              <thead><tr><th>Waktu makan</th><th className="r">Mulai kirim</th><th className="r">Batas terima</th></tr></thead>
              <tbody>{MEALS.map((m) => <tr key={m.id}><td>{m.label}</td><td className="r">{m.kirim}</td><td className="r">{m.batas}</td></tr>)}</tbody>
            </table>
            <div className="card-b"><p className="xs muted">Batas terima menjadi dasar indikator ketepatan waktu dan penentuan waktu makan yang tertahan puasa.</p></div>
          </section>
          <section className="card">
            <div className="card-h"><h3>Master diet & bentuk makanan</h3></div>
            <div className="card-b col gap12">
              <div>
                <div className="field-label">Jenis diet</div>
                <ul className="small" style={{ margin: '6px 0 0', paddingLeft: 18 }}>{DIETS.map((d) => <li key={d.id}><b>{d.name}</b> <span className="muted">({d.short})</span></li>)}</ul>
              </div>
              <div>
                <div className="field-label">Bentuk makanan</div>
                <div className="chips mt4">{FORMS.map((f) => <span key={f.id} className="flag none">{f.name}</span>)}</div>
              </div>
              <div>
                <div className="field-label">Daftar alergen</div>
                <div className="chips mt4">{ALLERGENS.map((a) => <span key={a.id} className="flag none">{a.name}</span>)}</div>
              </div>
              <p className="xs muted">Perubahan master dilakukan oleh Kepala Instalasi Gizi melalui pengelola SIMRS.</p>
            </div>
          </section>
        </div>

        <section className="card">
          <div className="card-h"><h3>Peran pengguna & hak akses</h3></div>
          <div style={{ overflowX: 'auto' }}>
            <table className="tbl compact">
              <thead><tr><th>Hak akses</th>{ROLES.map((r) => <th key={r.id} style={{ textAlign: 'center' }}>{r.label}</th>)}</tr></thead>
              <tbody>
                {PERMS.map(([k, l]) => (
                  <tr key={k}>
                    <td>{l}</td>
                    {ROLES.map((r) => (
                      <td key={r.id} style={{ textAlign: 'center' }}>
                        {CAN[k].includes(r.id) ? <Check size={16} style={{ color: 'var(--green)' }} aria-label="Ya" /> : <Minus size={16} className="muted" aria-label="Tidak" />}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <div className="card-h"><h3>Tampilan</h3></div>
          <div className="card-b">
            <label className="check">
              <input type="checkbox" checked={collapsed} onChange={toggle} />
              <span>Lipat sidebar menjadi ikon</span>
            </label>
            <p className="xs muted">Pintasan: <span className="kbd">/</span> mencari pasien, <span className="kbd">Esc</span> menutup panel atau dialog.</p>
          </div>
        </section>
      </div>
    </>
  );
}
