import { useMemo } from 'react';
import {
  LayoutDashboard, Users, ClipboardList, ChefHat, Truck, Boxes, BarChart3, Settings, PanelLeftClose, PanelLeftOpen, Menu, LogOut,
} from 'lucide-react';
import { useStore, roleById, CAN } from '../store.js';
import { ROLES, WARDS, MEALS, HOSPITAL } from '../data/master.js';
import { Segmented, Sep, withSeps } from './ui.jsx';
import { patientMap, distState, stockFlags } from '../lib/logic.js';
import { buildTasks } from '../lib/tasks.js';
import { todayStr, fmtDate } from '../lib/date.js';
import logoUrl from '../assets/logo-tekdok-192.png';
const NAMING = { name: 'SIMRS Instalasi Gizi', sub: HOSPITAL.name };

export function Logo({ size = 36 }) {
  return <img className="logo" src={logoUrl} width={size} height={size} alt="Logo Teknologi Kedokteran" />;
}

const NAV = [
  { id: 'ringkasan', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'pasien', label: 'Pasien', icon: Users },
  { id: 'pesanan', label: 'Pesanan Diet', icon: ClipboardList },
  { id: 'produksi', label: 'Menu dan Produksi', icon: ChefHat },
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

  const filters = useStore((s) => s.filters);
  // Badges follow the selected service date; stock is always current stock.
  const counts = useMemo(() => {
    const t = filters.date;
    const pm = patientMap(data);
    const todays = data.orders.filter((o) => o.date === t);
    return {
      pesanan: todays.filter((o) => o.status === 'menunggu').length,
      distribusi: todays.filter((o) => distState(data, o, pm[o.patientId]) === 'siap').length,
      // Only roles that record stock get a count; it matches the stock tasks on Ringkasan.
      stok: CAN.stock.includes(role) ? data.stock.filter((s) => !stockFlags(s, todayStr()).has('aman')).length : 0,
      produksi: todays.filter((o) => o.status === 'disetujui' && o.kitchenReview).length,
    };
  }, [data, filters.date, role]);

  const nav = (id) => {
    go(id);
    onNavigate?.();
  };
  const meal = MEALS.find((m) => m.id === filters.meal);
  // Same number as "Perlu tindak lanjut" on Ringkasan.
  const todo = useMemo(() => buildTasks(data, filters, role).reduce((n, g) => n + g.items.length, 0), [data, filters, role]);

  return (
    <nav className="sidebar" aria-label="Navigasi utama">
      <div className="brand">
        <div className="brand-mark">
          <Logo size={36} />
        </div>
        <div className="brand-text" style={{ minWidth: 0 }}>
          <div className="brand-name">{NAMING.name}</div>
          <div className="brand-sub">{NAMING.sub}</div>
        </div>
      </div>
      <div className="nav">
        <div className="nav-label">Layanan</div>
        {NAV.map((n) => (
          <button key={n.id} className="nav-item" aria-current={page === n.id ? 'page' : undefined} onClick={() => nav(n.id)} title={n.label}>
            <n.icon size={18} aria-hidden />
            <span className="nav-text">{n.label}</span>
            {counts[n.id] > 0 && <span className="nav-count" aria-label={n.id === 'pesanan' ? `${counts[n.id]} menunggu verifikasi` : n.id === 'stok' ? `${counts[n.id]} bahan perlu perhatian` : `${counts[n.id]} perlu tindakan`} title={n.id === 'pesanan' ? `${counts[n.id]} menunggu verifikasi` : undefined}>{counts[n.id]}</span>}
          </button>
        ))}
      </div>
      <div className="side-today" aria-label="Ringkasan layanan aktif">
        <div className="side-today-label">Layanan aktif</div>
        <div className="side-today-date">{fmtDate(filters.date, { weekday: true })}</div>
        <div className="side-today-meal">
          {meal ? <>Makan {meal.label.toLowerCase()}<Sep />batas terima {meal.batas}</> : 'Semua waktu makan'}
        </div>
        <button className={`side-today-todo${todo > 0 ? ' has' : ''}`} onClick={() => nav('ringkasan')}>
          {todo > 0 ? `${todo} perlu tindak lanjut` : 'Tidak ada tindak lanjut'}
        </button>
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
            <div className="profile-role">Pengguna Aktif<Sep />{me.label}</div>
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
        <button className="nav-item nav-logout" onClick={onSignOut} title="Keluar">
          <LogOut size={18} aria-hidden />
          <span className="nav-text">Keluar</span>
        </button>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <button className="nav-item" style={{ width: 'auto', flex: 1 }} aria-current={page === 'pengaturan' ? 'page' : undefined} onClick={() => nav('pengaturan')} title="Pengaturan">
            <Settings size={18} aria-hidden />
            <span className="nav-text">Pengaturan</span>
          </button>
          <button className="collapse-btn desktop-only" onClick={toggle} onMouseDown={(e) => e.preventDefault()} aria-label={collapsed ? 'Lebarkan sidebar' : 'Lipat sidebar'} title={collapsed ? 'Lebarkan sidebar' : 'Lipat sidebar'}>
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        </div>
      </div>
    </nav>
  );
}

// Variant D (Round 1): full-width steel app bar, like the Computrition top bar.
export function AppBar({ onSignOut }) {
  const role = useStore((s) => s.role);
  const setRole = useStore((s) => s.setRole);
  const me = roleById[role];
  return (
    <div className="appbar">
      <div className="appbar-brand">
        <span className="appbar-logo"><Logo size={28} /></span>
        <span className="appbar-name">{NAMING.name}</span>
        <span className="appbar-name-short" aria-hidden>SIMRS Gizi</span>
        <span className="appbar-sub">{NAMING.sub}</span>
      </div>
      <div className="spacer" />
      <div className="appbar-user">
        <span className="avatar" aria-hidden>{me.initials}</span>
        <span className="appbar-username truncate" title={me.user}>{me.user}</span>
        <label className="sr-only" htmlFor="role-select-bar">Peran pengguna</label>
        <select id="role-select-bar" className="appbar-select" value={role} onChange={(e) => setRole(e.target.value)}>
          {ROLES.map((r) => (
            <option key={r.id} value={r.id}>{r.label}</option>
          ))}
        </select>
        <button className="appbar-btn" onClick={onSignOut} title="Keluar" aria-label="Keluar">
          <LogOut size={16} aria-hidden />
          <span className="appbar-btn-text">Keluar</span>
        </button>
      </div>
    </div>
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
                {w.name} ({w.desc})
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
        {context && <div className="context">{withSeps(context)}</div>}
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

/** Subtitle for pages with the global filters: only what the filters do not already show. */
export function useDateDeadlineContext() {
  const f = useStore((s) => s.filters);
  const meal = MEALS.find((m) => m.id === f.meal);
  return `${fmtDate(f.date, { weekday: true, long: true })}${f.date === todayStr() ? ' (hari ini)' : ''}${meal ? ` · Batas terima makan ${meal.label.toLowerCase()} ${meal.batas}` : ''}`;
}

export function useFilterContext() {
  const f = useStore((s) => s.filters);
  const ward = WARDS.find((w) => w.id === f.wardId);
  const meal = MEALS.find((m) => m.id === f.meal);
  const isToday = f.date === todayStr();
  return `${fmtDate(f.date, { weekday: true, long: true })}${isToday ? ' (hari ini)' : ''} · ${ward ? `Bangsal ${ward.name}` : 'Semua bangsal'}${meal ? ` · Makan ${meal.label.toLowerCase()} (batas terima ${meal.batas})` : ''}`;
}
