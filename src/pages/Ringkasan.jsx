import { useMemo, useState } from 'react';
import { ShieldAlert, Repeat2, Hourglass, RotateCcw, PauseCircle, ShieldQuestion, Stethoscope, MoonStar, Utensils, Undo2, Clock, CookingPot, Truck, ChevronRight, Users, ClipboardCheck, ChefHat, PackageCheck, CheckCircle2, AlertTriangle, CalendarX, PackageMinus, CalendarClock } from 'lucide-react';
import { useStore } from '../store.js';
import { Header, GlobalFilters, useDateDeadlineContext } from '../components/Shell.jsx';
import { EmptyState, Sep, withSeps } from '../components/ui.jsx';
import { summarize, wardProgress } from '../lib/logic.js';
import { buildTasks } from '../lib/tasks.js';
import { relTime } from '../lib/date.js';

const GROUP_ICON = { konflik: ShieldAlert, perubahan: Repeat2, verifikasi: Hourglass, revisi: RotateCcw, ditahan: PauseCircle, alergi: ShieldQuestion, skrining: Stethoscope, puasa: MoonStar, asupan: Utensils, tarik: Undo2, telat: Clock, proses: CookingPot, kirim: PackageCheck, konfirmasi: Truck, bahan: AlertTriangle, stokExp: CalendarX, stokMin: PackageMinus, stokSoon: CalendarClock };
const TONE_BG = { red: ['var(--red-bg)', 'var(--red)'], amber: ['var(--amber-bg)', 'var(--amber)'], gray: ['var(--gray-bg)', 'var(--gray)'] };

export default function Ringkasan({ onMenu }) {
  const data = useStore((s) => s.data);
  const filters = useStore((s) => s.filters);
  const role = useStore((s) => s.role);
  const go = useStore((s) => s.go);
  const openOrder = useStore((s) => s.openOrder);
  const openPatient = useStore((s) => s.openPatient);
  const openModal = useStore((s) => s.openModal);
  const ctx = useDateDeadlineContext();

  const sum = useMemo(() => summarize(data, filters), [data, filters]);
  const wards = useMemo(() => wardProgress(data, filters), [data, filters]);
  const tasks = useMemo(() => buildTasks(data, filters, role), [data, filters, role]);
  const recent = data.activity.slice(0, 6);
  const [expanded, setExpanded] = useState({});
  const totalTasks = tasks.reduce((n, g) => n + g.items.length, 0);

  const openTarget = (t) => {
    if (t.type === 'order') openOrder(t.id);
    else if (t.type === 'intake') openModal('intake', t.id);
    else if (t.type === 'stok') go('stok', { focus: t.focus });
    else if (t.type === 'page') go(t.page);
    else openPatient(t.id, { step: t.step });
  };

  const noPortion = sum.active.length === 0;
  const anyWardData = wards.some((w) => w.total > 0);
  const flow = [
    { k: 'Pasien dengan pesanan', icon: Users, v: sum.patientsActive, d: noPortion ? 'Belum ada porsi disetujui' : `${sum.active.length} porsi disetujui`, onClick: () => go('pesanan', { focus: 'disetujui' }) },
    { k: 'Perlu perhatian', icon: ClipboardCheck, v: sum.review, d: 'Pesanan: verifikasi, perubahan, alergi', alert: sum.review > 0, onClick: () => go('pesanan', { focus: 'tinjau' }) },
    { k: 'Dalam produksi', icon: ChefHat, v: sum.preparing, unit: 'porsi', d: `${sum.notStarted} belum dimulai · ${sum.ready} siap dikirim`, onClick: () => go('produksi') },
    { k: 'Diterima pasien', icon: PackageCheck, v: sum.received, unit: noPortion ? null : `dari ${sum.active.length} porsi`, d: noPortion ? 'Belum ada porsi disetujui' : `${sum.sent - sum.received} dalam pengiriman`, late: sum.late, onClick: () => go('distribusi') },
  ];

  return (
    <>
      <Header title="Ringkasan" context={ctx} filters={<GlobalFilters allowAllMeals />} onMenu={onMenu} />
      <div className="content page-ringkasan">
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
              <span className="flow-d">{withSeps(f.d)}{f.late > 0 && <><Sep /><span className="flow-late">{f.late} terlambat</span></>}</span>
            </button>
          ))}
        </section>

        <div className="dash">
          <div className="col gap16">
            <section className="card" aria-labelledby="tasks-h">
              <div className="card-h">
                <h2 id="tasks-h">Perlu tindak lanjut</h2>
                <span className="tab-n">{totalTasks}</span>
                <span className="spacer" />
              </div>
              {tasks.length === 0 ? (
                <EmptyState icon={CheckCircle2} title="Tidak ada pekerjaan tertunda">
                  Tidak ada pekerjaan untuk peran ini pada filter ini. Ganti waktu makan atau bangsal untuk melihat pekerjaan lain.
                </EmptyState>
              ) : (
                <ul className="tasks">
                  {tasks.map((g) => {
                    const Icon = GROUP_ICON[g.id] || Hourglass;
                    const fg = TONE_BG[g.tone][1];
                    const show = expanded[g.id] ? g.items : g.items.slice(0, 4);
                    return (
                      <li key={g.id} className="task-group">
                        <div className="task-gh">
                          <span>{g.title}</span>
                          <span className="tab-n">{g.items.length}</span>
                          {(g.id === 'asupan' || g.note) && <span className="xs muted" style={{ fontWeight: 400 }}><Sep />{g.note || 'semua waktu makan'}</span>}
                        </div>
                        {show.map((t) => (
                          <button key={t.key} className="task" onClick={() => openTarget(t.target)}>
                            <span className="task-ic" style={{ color: fg }}>
                              <Icon size={16} aria-hidden />
                            </span>
                            <span className="task-main">
                              <span className="task-t">
                                <span className="truncate">{t.title}</span>
                              </span>
                              <span className="task-s" title={t.sub}>
                                {withSeps(t.sub)}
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

            <section className="card" aria-labelledby="act-h">
              <div className="card-h">
                <h2 id="act-h">Aktivitas terbaru</h2>
              </div>
              <div className="card-b">
                {recent.length === 0 && <p className="small muted" style={{ margin: 0 }}>Belum ada aktivitas. Perubahan pesanan, produksi, dan distribusi akan muncul di sini.</p>}
                <ul className="timeline">
                  {recent.map((a) => {
                    const ap = a.patientId && data.patients.find((p) => p.id === a.patientId);
                    return (
                    <li key={a.id} className={`k-${a.kind}`}>
                      <div className="tl-t">{a.text}</div>
                      <div className="tl-m">
                        {ap ? (
                          <>
                            <button className="btn ghost sm" style={{ padding: 0, minHeight: 0, height: 'auto', color: 'var(--primary)' }} onClick={() => openPatient(ap.id)}>
                              {ap.name}
                            </button>
                            <Sep />
                          </>
                        ) : null}
                        {a.by}<Sep />{relTime(a.ts)}
                      </div>
                    </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          </div>

          <div className="col gap16">
            <section className="card" aria-labelledby="ward-h">
              <div className="card-h">
                <h2 id="ward-h">Progres per bangsal</h2>
                <span className="spacer" />
              </div>
              {anyWardData && <div className="legend" style={{ padding: '10px 16px 0' }}>
                <span><i style={{ background: '#b5d6ee' }} />Disiapkan</span>
                <span><i style={{ background: 'var(--accent)' }} />Dikirim</span>
                <span><i style={{ background: 'var(--green)' }} />Diterima</span>
              </div>}
              {wards.map((w) => {
                const pct = (n) => (w.total ? `${(n / w.total) * 100}%` : '0%');
                return (
                  <button key={w.ward.id} className={`wardrow${filters.wardId === w.ward.id ? ' is-selected' : ''}`} aria-current={filters.wardId === w.ward.id || undefined} onClick={() => go('distribusi', { filters: { wardId: w.ward.id } })} aria-label={`Bangsal ${w.ward.name}: ${w.received} dari ${w.total} porsi diterima. Buka papan distribusi.`}>
                    <span className="wardrow-name truncate">
                      {w.ward.name}
                      <span className="wardrow-desc xs muted">{w.ward.desc}</span>
                    </span>
                    {w.total > 0 ? (
                      <>
                        <span className="wardbar" aria-hidden title={`${w.prepared} disiapkan, ${w.sent} dikirim, ${w.received} diterima`}>
                          <span className="b-prep" style={{ width: pct(w.prepared) }} />
                          <span className="b-sent" style={{ width: pct(w.sent) }} />
                          <span className="b-recv" style={{ width: pct(w.received) }} />
                        </span>
                        <span className="wardrow-n small">
                          <b className="num">{w.received}</b>/{w.total} diterima
                        </span>
                      </>
                    ) : (
                      <span className="wardrow-empty xs muted">Belum ada porsi</span>
                    )}
                    {w.held > 0 ? (
                      <span className="pill square tone-red" style={{ height: 20, fontSize: 'var(--fs-xs)' }}>
                        <PauseCircle size={12} aria-hidden />
                        {w.held} ditahan
                      </span>
                    ) : <span />}
                    <ChevronRight size={15} className="muted" aria-hidden />
                  </button>
                );
              })}
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
