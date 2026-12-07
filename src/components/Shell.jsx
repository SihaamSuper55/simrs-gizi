import { useMemo } from 'react';
import {
  LayoutDashboard, Users, ClipboardList, ChefHat, Truck, Boxes, BarChart3, Settings, PanelLeftClose, PanelLeftOpen, Menu, LogOut,
} from 'lucide-react';
import { useStore, roleById } from '../store.js';
import { ROLES, WARDS, MEALS, HOSPITAL } from '../data/master.js';
import { Segmented } from './ui.jsx';
import { patientMap, distState, stockStatus } from '../lib/logic.js';
import { todayStr, fmtDate } from '../lib/date.js';

export function BrandMark({ size = 22 }) {
  // Baki makan bersekat — identitas modul gizi
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="2.5" y="5" width="19" height="14" rx="3" stroke="#C9A44C" strokeWidth="1.8" />
      <path d="M12 5v14M12 12h9.5" stroke="#C9A44C" strokeWidth="1.6" />
      <circle cx="7.2" cy="12" r="2.4" fill="#BE7057" />
    </svg>
  );
}

const NAV = [
  { id: 'ringkasan', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'pasien', label: 'Pasien & Asuhan Gizi', icon: Users },
  { id: 'pesanan', label: 'Pesanan Diet', icon: ClipboardList },
  { id: 'produksi', label: 'Menu & Produksi', icon: ChefHat },
  { id: 'distribusi', label: 'Distribusi', icon: Truck },
  { id: 'stok', label: 'Stok Bahan', icon: Boxes },
  { id: 'laporan', label: 'Laporan', icon: BarChart3 },
];

export function Sidebar({ onNavigate, onSignOut }) {
  const page = useStore((s) => s.page);
  const go = useStore((s) => s.go);
  const role = useStore((s) => s.role);
  const setRole = useStore((s) => s.setRole);
  const data = useStore((s) => s.data);
  const collapsed = useStore((s) => s.sidebarCollapsed);
  const toggle = useStore((s) => s.toggleSidebar);
  const me = roleById[role];

  const counts = useMemo(() => {
    const t = todayStr();
    const pm = patientMap(data);
    const todays = data.orders.filter((o) => o.date === t);
    return {
      pesanan: todays.filter((o) => o.status === 'menunggu').length,
      distribusi: todays.filter((o) => distState(data, o, pm[o.patientId]) === 'siap').length,
      stok: data.stock.filter((s) => stockStatus(s, t).tone !== 'green').length,
      produksi: todays.filter((o) => o.status === 'disetujui' && o.kitchenReview).length,
    };
  }, [data]);

  const nav = (id) => {
    go(id);
    onNavigate?.();
  };

  return (
    <nav className="sidebar" aria-label="Navigasi utama">
      <div className="brand">
        <div className="brand-mark">
          <BrandMark />
        </div>
        <div className="brand-text" style={{ minWidth: 0 }}>
          <div className="brand-name">{HOSPITAL.name}</div>
          <div className="brand-sub">
            {HOSPITAL.system} · {HOSPITAL.module}
          </div>
        </div>
      </div>
      <div className="nav">
        <div className="nav-label">Layanan</div>
        {NAV.map((n) => (
          <button key={n.id} className="nav-item" aria-current={page === n.id ? 'page' : undefined} onClick={() => nav(n.id)} title={n.label}>
            <n.icon size={18} aria-hidden />
            <span className="nav-text">{n.label}</span>
            {counts[n.id] > 0 && <span className="nav-count" aria-label={`${counts[n.id]} perlu tindakan`}>{counts[n.id]}</span>}
          </button>
        ))}
      </div>
      <div className="side-foot">
        <div className="profile">
          <div className="avatar" aria-hidden>
            {me.initials}
          </div>
          <div className="profile-text" style={{ minWidth: 0 }}>
            <div className="profile-name truncate" title={me.user}>
              {me.user}
            </div>
            <div className="profile-role">Pengguna Aktif · {me.label}</div>
          </div>
        </div>
        <div className="side-role col">
          <label className="side-field-label" htmlFor="role-select">
            Peran Pengguna
          </label>
          <select id="role-select" className="side-select" value={role} onChange={(e) => setRole(e.target.value)}>
            {ROLES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <button className="nav-item" onClick={onSignOut} title="Keluar">
          <LogOut size={18} aria-hidden />
          <span className="nav-text">Keluar</span>
        </button>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <button className="nav-item" style={{ width: 'auto', flex: 1 }} aria-current={page === 'pengaturan' ? 'page' : undefined} onClick={() => nav('pengaturan')} title="Pengaturan">
            <Settings size={18} aria-hidden />
            <span className="nav-text">Pengaturan</span>
          </button>
          <button className="collapse-btn desktop-only" onClick={toggle} aria-label={collapsed ? 'Lebarkan sidebar' : 'Lipat sidebar'} title={collapsed ? 'Lebarkan sidebar' : 'Lipat sidebar'}>
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        </div>
      </div>
    </nav>
  );
}

export function GlobalFilters({ showMeal = true, showWard = true, allowAllMeals = false }) {
  const filters = useStore((s) => s.filters);
  const setFilters = useStore((s) => s.setFilters);
  return (
    <div className="filters">
      <label className="sr-only" htmlFor="f-date">
        Tanggal pelayanan
      </label>
      <input id="f-date" type="date" className="input compact" value={filters.date} onChange={(e) => e.target.value && setFilters({ date: e.target.value })} />
      {showWard && (
        <>
          <label className="sr-only" htmlFor="f-ward">
            Bangsal
          </label>
          <select id="f-ward" className="select compact" value={filters.wardId} onChange={(e) => setFilters({ wardId: e.target.value })}>
            <option value="semua">Semua bangsal</option>
            {WARDS.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} · {w.desc}
              </option>
            ))}
          </select>
        </>
      )}
      {showMeal && (
        <Segmented
          label="Waktu makan"
          value={filters.meal}
          onChange={(v) => setFilters({ meal: v })}
          options={[...(allowAllMeals ? [{ value: 'semua', label: 'Semua' }] : []), ...MEALS.map((m) => ({ value: m.id, label: m.label }))]}
        />
      )}
    </div>
  );
}

export function Header({ title, context, filters, actions, onMenu }) {
  return (
    <header className="header">
      <button className="btn ghost icon menu-toggle" onClick={onMenu} aria-label="Buka menu">
        <Menu size={18} />
      </button>
      <div style={{ minWidth: 0 }}>
        <h1>{title}</h1>
        {context && <div className="context">{context}</div>}
      </div>
      {(filters || actions) && (
        <div className="filters">
          {filters}
          {actions}
        </div>
      )}
    </header>
  );
}

export function useFilterContext() {
  const f = useStore((s) => s.filters);
  const ward = WARDS.find((w) => w.id === f.wardId);
  const meal = MEALS.find((m) => m.id === f.meal);
  const isToday = f.date === todayStr();
  return `${fmtDate(f.date, { weekday: true, long: true })}${isToday ? ' (hari ini)' : ''} · ${ward ? `Bangsal ${ward.name}` : 'Semua bangsal'}${meal ? ` · Makan ${meal.label.toLowerCase()} (batas terima ${meal.batas})` : ''}`;
}
