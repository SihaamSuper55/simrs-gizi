import { useMemo, useState } from 'react';
import { ShieldAlert, Repeat2, Hourglass, RotateCcw, PauseCircle, ShieldQuestion, Stethoscope, MoonStar, Utensils, ChevronRight, Users, ClipboardCheck, ChefHat, PackageCheck, CheckCircle2 } from 'lucide-react';
import { useStore } from '../store.js';
import { Header, GlobalFilters, useFilterContext } from '../components/Shell.jsx';
import { EmptyState } from '../components/ui.jsx';
import { summarize, wardProgress } from '../lib/logic.js';
import { buildTasks } from '../lib/tasks.js';
import { relTime } from '../lib/date.js';

const GROUP_ICON = { konflik: ShieldAlert, perubahan: Repeat2, verifikasi: Hourglass, revisi: RotateCcw, ditahan: PauseCircle, alergi: ShieldQuestion, skrining: Stethoscope, puasa: MoonStar, asupan: Utensils };
const TONE_BG = { red: ['var(--red-bg)', 'var(--red)'], amber: ['var(--amber-bg)', 'var(--amber)'], gray: ['var(--gray-bg)', 'var(--gray)'] };

export default function Ringkasan({ onMenu }) {
  const data = useStore((s) => s.data);
  const filters = useStore((s) => s.filters);
  const role = useStore((s) => s.role);
  const go = useStore((s) => s.go);
  const openOrder = useStore((s) => s.openOrder);
  const openPatient = useStore((s) => s.openPatient);
  const openModal = useStore((s) => s.openModal);
  const ctx = useFilterContext();

  const sum = useMemo(() => summarize(data, filters), [data, filters]);
  const wards = useMemo(() => wardProgress(data, filters), [data, filters]);
  const tasks = useMemo(() => buildTasks(data, filters, role), [data, filters, role]);
  const recent = data.activity.slice(0, 6);
  const [expanded, setExpanded] = useState({});
  const totalTasks = tasks.reduce((n, g) => n + g.items.length, 0);

  const openTarget = (t) => {
    if (t.type === 'order') openOrder(t.id);
    else if (t.type === 'intake') openModal('intake', t.id);
    else openPatient(t.id, { step: t.step });
  };

  const flow = [
    { k: 'Pasien dengan pesanan aktif', icon: Users, v: sum.patientsActive, d: `${sum.active.length} porsi aktif disetujui`, onClick: () => go('pesanan', { focus: 'disetujui' }) },
    { k: 'Pesanan perlu ditinjau', icon: ClipboardCheck, v: sum.review, d: 'Verifikasi, perubahan, konflik alergi', alert: sum.review > 0, onClick: () => go('pesanan', { focus: 'tinjau' }) },
    { k: 'Porsi sedang disiapkan', icon: ChefHat, v: sum.preparing, unit: 'porsi', d: `${sum.ready} porsi siap dikirim`, onClick: () => go('produksi') },
    { k: 'Porsi sudah diterima', icon: PackageCheck, v: sum.received, unit: `/ ${sum.active.length}`, d: `${sum.sent - sum.received} dalam pengiriman`, onClick: () => go('distribusi') },
  ];

  return (
    <>
      <Header title="Pelayanan Gizi Hari Ini" context={ctx} filters={<GlobalFilters />} onMenu={onMenu} />
      <div className="content">
        <section className="flowbar" aria-label="Ringkasan operasional">
          {flow.map((f) => (
            <button key={f.k} className={`flow-step${f.alert ? ' alert' : ''}`} onClick={f.onClick}>
              <span className="flow-k">
                <f.icon size={14} aria-hidden /> {f.k}
              </span>
              <span className="flow-v">
                {f.v}
                {f.unit && <small>{f.unit}</small>}
              </span>
              <span className="flow-d">{f.d}</span>
            </button>
          ))}
        </section>

        <div className="dash">
          <section className="card" aria-labelledby="tasks-h">
            <div className="card-h">
              <h2 id="tasks-h">Perlu tindak lanjut</h2>
              <span className="tab-n">{totalTasks}</span>
              <span className="spacer" />
              <span className="xs muted">Disusun untuk peran aktif</span>
            </div>
            {tasks.length === 0 ? (
              <EmptyState icon={CheckCircle2} title="Tidak ada pekerjaan tertunda">
                Semua pesanan, alergi, dan catatan asupan untuk filter ini sudah ditangani. Ganti waktu makan atau bangsal untuk melihat pekerjaan lain.
              </EmptyState>
            ) : (
              <ul className="tasks">
                {tasks.map((g) => {
                  const Icon = GROUP_ICON[g.id];
                  const [bg, fg] = TONE_BG[g.tone];
                  const show = expanded[g.id] ? g.items : g.items.slice(0, 4);
                  return (
                    <li key={g.id} className="task-group">
                      <div className="task-gh">
                        <span>{g.title}</span>
                        <span className="tab-n">{g.items.length}</span>
                        {g.id === 'asupan' && <span className="xs muted" style={{ fontWeight: 400 }}>· semua waktu makan</span>}
                      </div>
                      {show.map((t) => (
                        <button key={t.key} className="task" onClick={() => openTarget(t.target)}>
                          <span className="task-ic" style={{ background: bg, color: fg }}>
                            <Icon size={16} aria-hidden />
                          </span>
                          <span className="task-main">
                            <span className="task-t">
                              <span className="truncate">{t.title}</span>
                              <span className="xs muted nowrap" style={{ fontWeight: 500 }}>
                                {t.patient.bed}
                              </span>
                            </span>
                            <span className="task-s" title={t.sub}>
                              {t.sub}
                            </span>
                          </span>
                          <ChevronRight size={16} className="task-go" aria-hidden />
                        </button>
                      ))}
                      {g.items.length > 4 && (
                        <button className="more-btn" onClick={() => setExpanded({ ...expanded, [g.id]: !expanded[g.id] })}>
                          {expanded[g.id] ? 'Tampilkan lebih sedikit' : `Tampilkan ${g.items.length - 4} lainnya`}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <div className="col gap16">
            <section className="card" aria-labelledby="ward-h">
              <div className="card-h">
                <h2 id="ward-h">Progres per Bangsal</h2>
                <span className="spacer" />
              </div>
              <div className="legend" style={{ padding: '10px 16px 0' }}>
                <span><i style={{ background: '#e6d3a2' }} />Disiapkan</span>
                <span><i style={{ background: 'var(--mustard)' }} />Dikirim</span>
                <span><i style={{ background: 'var(--green)' }} />Diterima</span>
              </div>
              {wards.map((w) => {
                const pct = (n) => (w.total ? `${(n / w.total) * 100}%` : '0%');
                return (
                  <button key={w.ward.id} className="wardrow" onClick={() => go('distribusi', { filters: { wardId: w.ward.id } })} aria-label={`Bangsal ${w.ward.name}: ${w.received} dari ${w.total} porsi diterima. Buka papan distribusi.`}>
                    <div className="wardrow-top">
                      <span className="wardrow-name">{w.ward.name}</span>
                      <span className="xs muted truncate">{w.ward.desc}</span>
                      <span className="spacer" />
                      {w.held > 0 && (
                        <span className="pill square tone-red" style={{ height: 20, fontSize: 11.5 }}>
                          <PauseCircle size={12} aria-hidden />
                          {w.held} ditahan
                        </span>
                      )}
                      <ChevronRight size={15} className="muted" aria-hidden />
                    </div>
                    <div className="wardbar" aria-hidden>
                      <span className="b-prep" style={{ width: pct(w.prepared) }} />
                      <span className="b-sent" style={{ width: pct(w.sent) }} />
                      <span className="b-recv" style={{ width: pct(w.received) }} />
                    </div>
                    <div className="wardstats">
                      <span><b>{w.total}</b>Porsi</span>
                      <span><b>{w.prepared}</b>Disiapkan</span>
                      <span><b>{w.sent}</b>Dikirim</span>
                      <span><b>{w.received}</b>Diterima</span>
                    </div>
                  </button>
                );
              })}
            </section>

            <section className="card" aria-labelledby="act-h">
              <div className="card-h">
                <h2 id="act-h">Riwayat Aktivitas</h2>
              </div>
              <div className="card-b">
                <ul className="timeline">
                  {recent.map((a) => (
                    <li key={a.id} className={`k-${a.kind}`}>
                      <div className="tl-t">{a.text}</div>
                      <div className="tl-m">
                        {a.patientId ? (
                          <button className="btn ghost sm" style={{ padding: 0, minHeight: 0, height: 'auto', color: 'var(--primary)' }} onClick={() => openPatient(a.patientId)}>
                            {data.patients.find((p) => p.id === a.patientId)?.name}
                          </button>
                        ) : null}
                        {a.patientId ? ' · ' : ''}
                        {a.by} · {relTime(a.ts)}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
