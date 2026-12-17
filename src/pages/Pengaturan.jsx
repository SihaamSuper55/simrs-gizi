import { useCallback, useEffect, useState } from 'react';
import { Check, Database, Minus, RefreshCw } from 'lucide-react';
import { useStore, CAN } from '../store.js';
import { Header } from '../components/Shell.jsx';
import { Kv, Sep } from '../components/ui.jsx';
import { HOSPITAL, MEALS, DIETS, FORMS, ROLES, WARDS, ALLERGENS, INTAKE_LEVELS } from '../data/master.js';
import { STOCK_SOON_DAYS, WHOLE_UNITS, REPORT_MAX_DAYS } from '../lib/logic.js';
import { version } from '../../package.json';
import { supabase } from '../lib/supabaseClient.js';

const PERMS = [
  ['order', 'Membuat dan mengubah pesanan diet'],
  ['verify', 'Memverifikasi pesanan'],
  ['asuhan', 'Mencatat asuhan gizi'],
  ['produce', 'Memperbarui status produksi'],
  ['distribute', 'Mengirim dan konfirmasi penerimaan'],
  ['intake', 'Mencatat asupan'],
  ['stock', 'Mencatat mutasi stok'],
  // Same rule as the detail export on Laporan.
  ['verify', 'Mengekspor rincian pesanan (identitas pasien)', 'export'],
];
// Every rule below is read from the code that applies it.
const RULES = [
  ['Pesanan dan distribusi', [
    'Waktu makan ditahan otomatis jika batas terimanya jatuh dalam rentang puasa pasien.',
    'Pengiriman ditahan otomatis jika menu mengandung alergen pasien, atau ditahan petugas dengan alasan.',
    'Porsi tepat waktu jika diterima pada atau sebelum batas terima.',
  ]],
  ['Stok bahan', [
    `Segera kedaluwarsa: ${STOCK_SOON_DAYS} hari atau kurang sebelum tanggal kedaluwarsa.`,
    'Stok kedaluwarsa tidak dihitung tersedia untuk kebutuhan produksi.',
    'Di bawah minimum: jumlah tersedia kurang dari stok minimum bahan.',
    `Satuan ${WHOLE_UNITS.join(', ')} dicatat dalam bilangan bulat.`,
  ]],
  ['Asupan dan laporan', [
    `Estimasi visual asupan: ${INTAKE_LEVELS.map((l) => l.label.toLowerCase()).join(', ')}.`,
    `Rentang laporan paling lama ${REPORT_MAX_DAYS} hari.`,
  ]],
];
const fmtClock = (d) => d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

export default function Pengaturan({ onMenu }) {
  const collapsed = useStore((s) => s.sidebarCollapsed);
  const toggle = useStore((s) => s.toggleSidebar);
  const role = useStore((s) => s.role);
  const isKepala = role === 'kepala';
  const [database, setDatabase] = useState({ status: 'loading', counts: null, error: '', at: null });

  const checkDatabase = useCallback(async () => {
    setDatabase((d) => ({ ...d, status: 'loading' }));
    try {
      const results = await Promise.all([
        supabase.from('patients').select('id', { count: 'exact', head: true }),
        supabase.from('orders').select('id', { count: 'exact', head: true }),
        supabase.from('stock_items').select('id', { count: 'exact', head: true }),
        supabase.from('stock_batches').select('id', { count: 'exact', head: true }),
      ]);
      const failed = results.find((result) => result.error);
      if (failed) throw new Error(failed.error.message);

      setDatabase({
        status: 'connected',
        counts: {
          patients: results[0].count ?? 0,
          orders: results[1].count ?? 0,
          stock: results[2].count ?? 0,
          batches: results[3].count ?? 0,
        },
        error: '',
        at: new Date(),
      });
    } catch (error) {
      setDatabase({
        status: 'error',
        counts: null,
        error: error instanceof Error ? error.message : '',
        at: new Date(),
      });
    }
  }, []);

  useEffect(() => {
    if (isKepala) checkDatabase();
  }, [checkDatabase, isKepala]);

  return (
    <>
      <Header title="Pengaturan" context="Informasi sistem, jadwal, dan hak akses. Hanya baca." onMenu={onMenu} />
      <div className="content" style={{ maxWidth: 1080 }}>
        <div className="settings">
          <section className="set-row">
            <div className="set-h">
              <h3>Identitas sistem</h3>
              <p>Dipakai pada sidebar, header, laporan, label makanan, dan hasil cetak.</p>
            </div>
            <div className="set-b">
              <Kv items={[['Rumah sakit', <b key="r">{HOSPITAL.name}</b>], ['Sistem', HOSPITAL.system], ['Modul', HOSPITAL.module], ['Alamat', HOSPITAL.address], ['Bangsal terlayani', <div key="w" className="chips">{WARDS.map((w) => <span key={w.id} className="flag none">{w.name} <span style={{ fontWeight: 400 }}>({w.desc})</span></span>)}</div>]]} />
            </div>
          </section>

          <section className="set-row">
            <div className="set-h">
              <h3>Jadwal distribusi</h3>
              <p>Batas terima menjadi dasar indikator ketepatan waktu dan penentuan waktu makan yang tertahan puasa.</p>
            </div>
            <div className="set-b">
              <div className="set-table">
                <table className="tbl compact">
                  <thead><tr><th>Waktu makan</th><th className="r">Mulai kirim</th><th className="r">Batas terima</th></tr></thead>
                  <tbody>{MEALS.map((m) => <tr key={m.id}><td>{m.label}</td><td className="r">{m.kirim}</td><td className="r">{m.batas}</td></tr>)}</tbody>
                </table>
              </div>
            </div>
          </section>

          <section className="set-row">
            <div className="set-h">
              <h3>Aturan sistem</h3>
              <p>Ketentuan yang dipakai aplikasi untuk menahan pengiriman, menandai stok, dan menghitung laporan.</p>
            </div>
            <div className="set-b col gap12">
              {RULES.map(([group, items]) => (
                <div key={group}>
                  <div className="field-label">{group}</div>
                  <ul className="rules">{items.map((t) => <li key={t}>{t}</li>)}</ul>
                </div>
              ))}
            </div>
          </section>

          <section className="set-row">
            <div className="set-h">
              <h3>Master diet dan bentuk makanan</h3>
              <p>Diubah melalui pengelola SIMRS.</p>
            </div>
            <div className="set-b col gap12">
              <div>
                <div className="field-label">Jenis diet</div>
                <div className="chips mt4">{DIETS.map((d) => <span key={d.id} className="flag none">{d.name}</span>)}</div>
              </div>
              <div>
                <div className="field-label">Bentuk makanan</div>
                <div className="chips mt4">{FORMS.map((f) => <span key={f.id} className="flag none">{f.name}</span>)}</div>
              </div>
              <div>
                <div className="field-label">Daftar alergen</div>
                <div className="chips mt4">{ALLERGENS.map((a) => <span key={a.id} className="flag none">{a.name}</span>)}</div>
              </div>
            </div>
          </section>

          <section className="set-row">
            <div className="set-h">
              <h3>Peran pengguna dan hak akses</h3>
              <p>Apa yang boleh dilakukan setiap peran di modul ini.</p>
            </div>
            <div className="set-b">
              <div className="set-table" style={{ overflowX: 'auto' }}>
                <table className="tbl compact">
                  <thead><tr><th>Hak akses</th>{ROLES.map((r) => <th key={r.id} className={r.id === role ? 'perm-me' : undefined} style={{ textAlign: 'center' }}>{r.label}{r.id === role && <span className="xs" style={{ fontWeight: 400 }}> (Anda)</span>}</th>)}</tr></thead>
                  <tbody>
                    {PERMS.map(([k, l, id]) => (
                      <tr key={id || k}>
                        <td>{l}</td>
                        {ROLES.map((r) => (
                          <td key={r.id} className={r.id === role ? 'perm-me' : undefined} style={{ textAlign: 'center' }}>
                            {CAN[k].includes(r.id) ? <Check size={16} style={{ color: 'var(--green)' }} aria-label="Ya" /> : <Minus size={16} className="muted" aria-label="Tidak" />}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section className="set-row">
            <div className="set-h">
              <h3>Tampilan</h3>
              <p>Atur tampilan menu samping dan pintasan keyboard.</p>
            </div>
            <div className="set-b">
              <label className="check">
                <input type="checkbox" checked={collapsed} onChange={toggle} />
                <span>Lipat sidebar menjadi ikon</span>
              </label>
              <p className="xs muted">Pintasan: <span className="kbd">/</span> fokus ke kolom pencarian di Pasien, Pesanan Diet, dan Stok Bahan. <span className="kbd">Esc</span> menutup panel atau dialog.</p>
            </div>
          </section>

          {isKepala && (
            <section className="set-row">
              <div className="set-h">
                <h3>Status koneksi</h3>
                <p>Memastikan aplikasi dapat membaca data tersimpan. Hanya terlihat oleh Kepala Instalasi Gizi.</p>
              </div>
              <div className="set-b col gap12">
                <div className="row gap12" style={{ flexWrap: 'wrap' }}>
                  {database.status === 'loading' && <div className="callout gray" role="status" style={{ flex: 1 }}>Memeriksa koneksi…</div>}
                  {database.status === 'error' && (
                    <div className="callout red" role="alert" style={{ flex: 1 }} title={database.error || undefined}>
                      <div><div className="callout-t">Tidak dapat terhubung ke database</div>Periksa koneksi internet lalu coba lagi.{database.at && <span className="muted"><Sep />diperiksa {fmtClock(database.at)}</span>}</div>
                    </div>
                  )}
                  {database.status === 'connected' && (
                    <div className="callout green" role="status" style={{ flex: 1 }}><Database size={16} aria-hidden />Terhubung<Sep />diperiksa {fmtClock(database.at)}</div>
                  )}
                  <button className="btn sm" onClick={checkDatabase} disabled={database.status === 'loading'}>
                    <RefreshCw size={14} aria-hidden />
                    Periksa ulang
                  </button>
                </div>
                {database.counts && (
                  <div>
                    <div className="field-label">Data tersimpan</div>
                    <div className="db-counts mt4">
                      <div className="db-count"><span>Pasien</span><strong>{database.counts.patients}</strong></div>
                      <div className="db-count"><span>Pesanan (semua versi)</span><strong>{database.counts.orders}</strong></div>
                      <div className="db-count"><span>Bahan</span><strong>{database.counts.stock}</strong></div>
                      <div className="db-count"><span>Batch stok</span><strong>{database.counts.batches}</strong></div>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          <section className="set-row">
            <div className="set-h">
              <h3>Tentang aplikasi</h3>
              <p>Versi dan bantuan.</p>
            </div>
            <div className="set-b">
              <Kv items={[['Aplikasi', `${HOSPITAL.system} ${HOSPITAL.module}`], ['Versi', version], ['Bantuan', 'Hubungi pengelola SIMRS rumah sakit untuk akun, perubahan master, atau kendala aplikasi.']]} />
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
