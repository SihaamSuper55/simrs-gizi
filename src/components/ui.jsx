import { useEffect, useRef, useState, useCallback } from 'react';
import clsx from 'clsx';
import {
  CheckCircle2, Clock, AlertTriangle, XCircle, Circle, FileEdit, Ban, RotateCcw, Truck, PackageCheck, Hourglass, PauseCircle,
  ShieldCheck, ShieldQuestion, ShieldAlert, MoonStar, X, Inbox,
} from 'lucide-react';
import { ORDER_STATUS, PROD_STATUS, DIST_STATUS, allergyDescription, otherAllergenText } from '../lib/logic.js';
import { fmtTime, fmtShort, nowStr } from '../lib/date.js';

const TONE_ICON = { green: CheckCircle2, amber: Clock, red: AlertTriangle, gray: Circle };

export function Pill({ tone = 'gray', icon: Icon, children, square, title }) {
  const I = Icon || TONE_ICON[tone];
  return (
    <span className={clsx('pill', `tone-${tone}`, square && 'square')} title={title}>
      <I size={13} strokeWidth={2.2} aria-hidden />
      {children}
    </span>
  );
}

const ORDER_ICONS = { draf: FileEdit, menunggu: Hourglass, disetujui: CheckCircle2, revisi: RotateCcw, dibatalkan: Ban, diganti: XCircle };
export function OrderStatus({ status }) {
  const s = ORDER_STATUS[status];
  return <Pill tone={s.tone} icon={ORDER_ICONS[status]}>{s.label}</Pill>;
}

export function ProdStatus({ status }) {
  const n = status === 'belum' ? 1 : status === 'disiapkan' ? 2 : 3;
  return (
    <span className={`prodsteps s${n}`} title={`Produksi: ${PROD_STATUS[status].label}`}>
      <span className="dots" aria-hidden><i /><i /><i /></span>
      {PROD_STATUS[status].label}
    </span>
  );
}

const DIST_ICONS = { menunggu: Circle, siap: PackageCheck, dalam_pengiriman: Truck, diterima: CheckCircle2, ditahan: PauseCircle };
export function DistStatus({ state }) {
  const s = DIST_STATUS[state];
  return <Pill square tone={s.tone} icon={DIST_ICONS[state]}>{s.label}</Pill>;
}

export function AllergyFlag({ allergy, conflict, size, compact }) {
  if (allergy.status === 'belum_dikaji')
    return (
      <span className={clsx('flag unknown', size === 'lg' && 'lg')}>
        <ShieldQuestion size={14} aria-hidden />
        {compact ? 'Alergi belum dikaji' : 'Informasi alergi belum dikaji'}
      </span>
    );
  if (allergy.status === 'tidak_ada')
    return (
      <span className={clsx('flag none', size === 'lg' && 'lg')}>
        <ShieldCheck size={14} aria-hidden />
        {compact ? 'Tidak ada alergi' : 'Tidak ada alergi yang diketahui'}
      </span>
    );
  const details = allergyDescription(allergy);
  const other = otherAllergenText(allergy);
  return (
    <span
      className={clsx('flag allergy', conflict && 'solid', size === 'lg' && 'lg', other && 'has-other', compact && 'compact')}
      title={other ? `Alergen lain tidak dicocokkan otomatis dengan resep: ${other}` : conflict ? 'Alergen terdapat pada menu' : undefined}
    >
      <ShieldAlert size={14} aria-hidden />
      {conflict ? 'Konflik alergi' : 'Alergi'}: {details}
      {other && <span className="xs">· perlu periksa manual</span>}
    </span>
  );
}

export function PuasaFlag({ puasa, size }) {
  // A fast that has already ended is no longer shown.
  if (!puasa || puasa.selesai <= nowStr()) return null;
  const sameDay = puasa.mulai.slice(0, 10) === puasa.selesai.slice(0, 10);
  return (
    <span className={clsx('flag fasting', size === 'lg' && 'lg')} title={puasa.alasan}>
      <MoonStar size={14} aria-hidden />
      Puasa {fmtTime(puasa.mulai)}–{sameDay ? '' : `${fmtShort(puasa.selesai.slice(0, 10))} `}
      {fmtTime(puasa.selesai)}
    </span>
  );
}

export function Field({ label, required, error, hint, children, htmlFor }) {
  return (
    <div className="field">
      {label && (
        <label htmlFor={htmlFor}>
          {label}
          {required && <span className="req" aria-hidden>*</span>}
        </label>
      )}
      {children}
      {error ? (
        <span className="error" role="alert" id={htmlFor ? `${htmlFor}-err` : undefined}>
          <AlertTriangle size={12} aria-hidden /> {error}
        </span>
      ) : hint ? (
        <span className="hint">{hint}</span>
      ) : null}
    </div>
  );
}

export function Segmented({ value, onChange, options, label }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
          {o.n != null && <span className="seg-n">{o.n}</span>}
        </button>
      ))}
    </div>
  );
}

export function Tabs({ value, onChange, tabs, label }) {
  // Fade the right edge while more tabs are hidden off-screen.
  const ref = useRef(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const check = () => setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    check();
    el.addEventListener('scroll', check, { passive: true });
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => { el.removeEventListener('scroll', check); ro.disconnect(); };
  }, [tabs.length]);
  return (
    <div ref={ref} className={clsx('tabs', more && 'more-right')} role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button key={t.value} role="tab" type="button" aria-selected={value === t.value} onClick={() => onChange(t.value)}>
          {t.label}
          {t.n != null && <span className="tab-n">{t.n}</span>}
        </button>
      ))}
    </div>
  );
}

function useEscape(onClose, active = true) {
  useEffect(() => {
    if (!active) return undefined;
    const h = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose, active]);
}

function useFocusFirst(ref) {
  useEffect(() => {
    const prev = document.activeElement;
    const el = ref.current?.querySelector('[data-autofocus], input:not([type=hidden]):not([disabled]), select, textarea, button:not([disabled])');
    el?.focus?.({ preventScroll: true });
    return () => prev?.focus?.({ preventScroll: true });
  }, [ref]);
}

export function Modal({ title, sub, onClose, children, footer, size, icon }) {
  const ref = useRef(null);
  useEscape(onClose);
  useFocusFirst(ref);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={clsx('modal', size)} role="dialog" aria-modal="true" aria-labelledby="modal-title" ref={ref}>
        <div className="modal-h">
          {icon}
          <div className="col" style={{ flex: 1 }}>
            <h2 id="modal-title">{title}</h2>
            {sub && <p className="small muted">{withSeps(sub)}</p>}
          </div>
          <button className="btn ghost sm icon" onClick={onClose} aria-label="Tutup">
            <X size={16} />
          </button>
        </div>
        <div className="modal-b">{children}</div>
        {footer && <div className="modal-f">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, body, confirmLabel = 'Ya, lanjutkan', cancelLabel = 'Kembali', tone = 'danger', onConfirm, onCancel, children, confirmDisabled }) {
  return (
    <Modal
      title={title}
      onClose={onCancel}
      size="narrow"
      footer={
        <>
          <button className="btn" onClick={onCancel} data-autofocus>
            {cancelLabel}
          </button>
          <button className={clsx('btn', tone === 'danger' ? 'danger' : 'primary')} onClick={onConfirm} disabled={confirmDisabled}>
            {confirmLabel}
          </button>
        </>
      }
    >
      {body && <p className="ink2">{body}</p>}
      {children}
    </Modal>
  );
}

export function Drawer({ children, onClose, label, className }) {
  const ref = useRef(null);
  useEscape(onClose);
  return (
    <aside className={clsx('drawer', className)} role="complementary" aria-label={label} ref={ref}>
      {children}
    </aside>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, children, action }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon size={20} aria-hidden />
      </div>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

/** Peringatan ketika menutup formulir yang belum disimpan. */
export function useDirtyGuard(dirty) {
  const [pending, setPending] = useState(null);
  useEffect(() => {
    if (!dirty) return undefined;
    const h = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);
  const guard = useCallback(
    (fn) => {
      if (dirty) setPending(() => fn);
      else fn();
    },
    [dirty],
  );
  const dialog = pending ? (
    <ConfirmDialog
      title="Tutup tanpa menyimpan?"
      body="Perubahan pada formulir ini belum disimpan dan akan hilang."
      confirmLabel="Tutup tanpa menyimpan"
      cancelLabel="Lanjutkan mengisi"
      onCancel={() => setPending(null)}
      onConfirm={() => {
        const f = pending;
        setPending(null);
        f();
      }}
    />
  ) : null;
  return [guard, dialog];
}

export function Disabled({ ok, reason, children }) {
  if (ok) return children;
  return (
    <span className="col gap4" style={{ alignItems: 'flex-start' }}>
      {children}
      <span className="xs muted">{reason}</span>
    </span>
  );
}

export function Kv({ items }) {
  return (
    <dl className="kv">
      {items.filter(Boolean).map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{k}</dt>
          <dd>{withSeps(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

// Thin vertical separator between inline items (replaces the "·" middle dot).
// Screen readers hear a comma pause instead of a symbol.
export function Sep() {
  return <span className="sep"><span className="sr-only">, </span></span>;
}

// Render a plain string, turning every " · " into <Sep />. Non-strings pass through.
export function withSeps(value) {
  if (typeof value !== 'string' || !value.includes(' · ')) return value;
  return value.split(' · ').map((part, i) => (
    <span key={i} style={{ display: 'contents' }}>{i > 0 && <Sep />}{part}</span>
  ));
}

/** "/" focuses this page's search box, unless the user is typing or a dialog is open. */
export function useSlashFocus() {
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = document.activeElement;
      if (t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable)) return;
      if (document.querySelector('[role="dialog"]') || !ref.current) return;
      e.preventDefault();
      ref.current.focus();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  return ref;
}
