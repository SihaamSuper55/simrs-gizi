import { useState, useEffect } from 'react';
import { Toaster } from 'sonner';
import clsx from 'clsx';
import { useStore } from './store.js';
import { Sidebar, AppBar } from './components/Shell.jsx';
import PatientPanel from './components/PatientPanel.jsx';
import OrderPanel from './components/OrderPanel.jsx';
import OrderForm from './components/OrderForm.jsx';
import GlobalModals from './components/Modals.jsx';
import Ringkasan from './pages/Ringkasan.jsx';
import Pasien from './pages/Pasien.jsx';
import Pesanan from './pages/Pesanan.jsx';
import Produksi from './pages/Produksi.jsx';
import Distribusi from './pages/Distribusi.jsx';
import Stok from './pages/Stok.jsx';
import Laporan from './pages/Laporan.jsx';
import Pengaturan from './pages/Pengaturan.jsx';

const PAGES = { ringkasan: Ringkasan, pasien: Pasien, pesanan: Pesanan, produksi: Produksi, distribusi: Distribusi, stok: Stok, laporan: Laporan, pengaturan: Pengaturan };

export default function App({ onSignOut }) {
  const page = useStore((s) => s.page);
  const panel = useStore((s) => s.panel);
  const orderForm = useStore((s) => s.orderForm);
  const collapsed = useStore((s) => s.sidebarCollapsed);
  const [expanded, setExpanded] = useState(false);
  const Page = PAGES[page] || Ringkasan;

  useEffect(() => {
    document.title = 'SIMRS Instalasi Gizi — RS ITS';
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);

  return (
    <div className={clsx('app', collapsed && 'collapsed', panel && 'has-panel', expanded && 'expanded')}>
      <AppBar onSignOut={onSignOut} />
      <Sidebar onNavigate={() => setExpanded(false)} onSignOut={onSignOut} />
      {expanded && <div className="drawer-scrim" style={{ zIndex: 29 }} onClick={() => setExpanded(false)} />}
      <main className="main" id="main">
        <Page onMenu={() => setExpanded(!expanded)} />
      </main>
      {panel?.type === 'patient' && <PatientPanel key={`p-${panel.id}`} />}
      {panel?.type === 'order' && <OrderPanel key={`o-${panel.id}`} />}
      {orderForm && <OrderForm />}
      <GlobalModals />
      <Toaster position="bottom-right" toastOptions={{ style: { fontFamily: 'var(--font)', fontSize: 'var(--fs-base)', borderRadius: 4, border: '1px solid var(--border)', boxShadow: 'var(--shadow-pop)' } }} richColors closeButton duration={3500} />
    </div>
  );
}
