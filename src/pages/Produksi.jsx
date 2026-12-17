import { useMemo, useState, Fragment } from 'react';
import { toast } from 'sonner';
import { ChevronRight, ChevronDown, ChefHat, PackageCheck, Play, Repeat2, Info, CalendarDays, ShieldAlert } from 'lucide-react';
import { useStore, CAN, CAN_REASON } from '../store.js';
import { Header, GlobalFilters, useDateDeadlineContext } from '../components/Shell.jsx';
import { Tabs, Segmented, ProdStatus, Pill, EmptyState, Sep } from '../components/ui.jsx';
import Tray from '../components/Tray.jsx';
import { DISHES, MEALS, DIETS, FORMS, POKOK_BY_FORM, MENU_CYCLE } from '../data/master.js';
import {
  patientMap, filterOrders, isActivePortion, isPuasaFor, dietById, formById, wardById, mealById, componentsForOrder, menuFor, ingredientNeeds, stockMetaById, usableQty,
  cycleIndex, estNutrition, allergensOf, allergenById, TRAY_SLOTS, conflictSlots, otherAllergenText,
} from '../lib/logic.js';
import { addDays, fmtDate, fmtDay, todayStr, nowStr } from '../lib/date.js';
import { runOnlineAction } from '../lib/runOnlineAction.js';

const fmtQty = (q, unit) => {
  const n = unit === 'butir' || unit === 'buah' ? Math.ceil(q) : Math.round(q * 100) / 100;
  return `${n.toLocaleString('id-ID')} ${unit}`;
};

export default function Produksi({ onMenu }) {
  const [tab, setTab] = useState('rekap');
  const ctx = useDateDeadlineContext();
  const filters = useStore((s) => s.filters);
  const isMenu = tab === 'menu';
  // The menu is the same for every ward, and the tray has its own meal control.
  const menuCtx = `${fmtDate(filters.date, { weekday: true, long: true })}${filters.date === todayStr() ? ' (hari ini)' : ''}`;
  return (
    <>
      <Header title="Menu dan Produksi" context={isMenu ? menuCtx : ctx} filters={isMenu ? <GlobalFilters showMeal={false} showWard={false} /> : <GlobalFilters allowAllMeals />} onMenu={onMenu} />
      <div className="content">
        <Tabs value={tab} onChange={setTab} tabs={[{ value: 'rekap', label: 'Rekap produksi' }, { value: 'menu', label: 'Perencanaan menu' }]} label="Menu dan produksi" />
        <div className="mt16">{tab === 'rekap' ? <Rekap /> : <MenuPlan />}</div>
      </div>
    </>
  );
}

function Rekap() {
  const data = useStore((s) => s.data);
  const filters = useStore((s) => s.filters);
  const role = useStore((s) => s.role);
  const setProduction = useStore((s) => s.setProduction);
  const openOrder = useStore((s) => s.openOrder);
  const ack = useStore((s) => s.acknowledgeKitchen);
  const [groupByRaw, setGroupBy] = useState('diet');
  const go = useStore((s) => s.go);
  const allMeals = filters.meal === 'semua';
  // 'Waktu makan' grouping only makes sense when all meals are shown.
  const groupBy = groupByRaw === 'meal' && !allMeals ? 'diet' : groupByRaw;
  const [open, setOpen] = useState({});
  const canProduce = CAN.produce.includes(role);

  const pm = useMemo(() => patientMap(data), [data]);
  const orders = useMemo(() => filterOrders(data, filters, pm), [data, filters, pm]);
  const active = orders.filter((o) => isActivePortion(o, pm[o.patientId]));
  const heldPuasa = orders.filter((o) => o.status === 'disetujui' && isPuasaFor(pm[o.patientId], o.date, o.meal));
  const excluded = orders.filter((o) => ['draf', 'menunggu', 'revisi'].includes(o.status) && !o.replacesId).length;
  const reviews = active.filter((o) => o.kitchenReview);
  const pendingChanges = orders.filter((o) => o.status === 'menunggu' && o.replacesId && data.orders.find((x) => x.id === o.replacesId)?.production !== 'belum');

  const keyOf = (o) => {
    if (groupBy === 'diet') return [`${o.dietId}|${o.formId}`, `${dietById[o.dietId].name}`, formById[o.formId].name];
    if (groupBy === 'ward') {
      const w = wardById[pm[o.patientId].wardId];
      return [w.id, `Bangsal ${w.name}`, w.desc];
    }
    if (groupBy === 'meal') return [o.meal, `Makan ${mealById[o.meal].label.toLowerCase()}`, `Kirim ${mealById[o.meal].kirim}`];
    const c = componentsForOrder(data, o);
    return [`${c.pokok}|${c.lauk}`, c.lauk ? `${DISHES[c.pokok].name} + ${DISHES[c.lauk].name}` : DISHES[c.pokok].name, c.sayur ? `Sayur: ${DISHES[c.sayur].name}` : 'Makanan cair'];
  };
  const groups = useMemo(() => {
    const m = new Map();
    active.forEach((o) => {
      const [k, l, s] = keyOf(o);
      if (!m.has(k)) m.set(k, { key: k, label: l, sub: s, orders: [] });
      m.get(k).orders.push(o);
    });
    return [...m.values()].sort((a, b) => b.orders.length - a.orders.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, groupBy]);

  const count = (list, st) => list.filter((o) => o.production === st).length;
  const mealSel = mealById[filters.meal];
  // Kitchen is late: today, one meal, past its send time, portions not started.
  const late = Boolean(mealSel && filters.date === todayStr() && nowStr().slice(11) > mealSel.kirim && count(active, 'belum') > 0);
  const notCounted = [excluded > 0 && `${excluded} belum disetujui`, heldPuasa.length > 0 && `${heldPuasa.length} ditahan puasa`].filter(Boolean);
  const excludedNote = notCounted.length ? `Tidak termasuk ${notCounted.join(' dan ')}` : '';
  const move = async (list, to, label) => {
    const result = await runOnlineAction(() => setProduction(list.map((o) => o.id), to));
    if (!result.ok) return;
    const r = result.value;
    if (r?.short?.length) {
      toast.error(`Stok bahan tidak mencukupi: ${r.short.join(', ')}`);
      return;
    }
    toast.success(`${list.length} porsi ${label}${r?.moved ? '; stok bahan dikurangi sesuai resep' : ''}`);
  };

  const needsAll = ingredientNeeds(data, active);
  const needsLeft = Object.fromEntries(ingredientNeeds(data, active.filter((o) => o.production === 'belum')).map((n) => [n.itemId, n]));
  // Shortages first, then below-minimum, then enough, then not countable; A–Z within each.
  const needsSorted = needsAll
    .map((n) => {
      const st = data.stock.find((s) => s.id === n.itemId);
      const left = needsLeft[n.itemId]?.qty || 0;
      const usable = usableQty(st, filters.date > todayStr() ? filters.date : todayStr());
      const expired = usable < st.qty;
      const rank = !n.ok ? 3 : usable < left ? 0 : usable - left < st.min ? 1 : 2;
      return { n, st, left, usable, expired, rank };
    })
    .sort((a, b) => a.rank - b.rank || stockMetaById[a.n.itemId].name.localeCompare(stockMetaById[b.n.itemId].name, 'id'));

  return (
    <div className="col gap16">
      <div className="flowbar" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr))' }}>
        {[
          ['Porsi disetujui', active.length, excludedNote],
          ['Belum dimulai', count(active, 'belum'), mealSel ? (late ? `Lewat jam kirim ${mealSel.label.toLowerCase()} ${mealSel.kirim}` : `Kirim ${mealSel.label.toLowerCase()} ${mealSel.kirim}`) : '', late],
          ['Disiapkan', count(active, 'disiapkan'), ''],
          ['Siap dikirim', count(active, 'siap'), ''],
        ].map(([k, v, d, warn]) => (
          <div key={k} className={`flow-step static${warn ? ' late' : ''}`}>
            <span className="flow-k">{k}</span>
            <span className="flow-v">{v}</span>
            <span className="flow-d">{d}</span>
          </div>
        ))}
      </div>

      {(reviews.length > 0 || pendingChanges.length > 0) && (
        <section className="card" style={{ borderColor: '#efc6bd' }}>
          <div className="card-h">
            <Repeat2 size={16} style={{ color: 'var(--red)' }} />
            <h3>Perubahan yang perlu ditinjau</h3>
            <span className="tab-n">{reviews.length + pendingChanges.length}</span>
          </div>
          <div>
            {pendingChanges.map((o) => {
              const old = data.orders.find((x) => x.id === o.replacesId);
              const p = pm[o.patientId];
              return (
                <div key={o.id} className="row" style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="strong">{p.name}<span className="muted small"><Sep />{wardById[p.wardId].name} {p.bed}<Sep />{mealById[o.meal].label}</span></div>
                    <div className="small ink2">{formById[old.formId].name} → <b>{formById[o.formId].name}</b>{old.dietId !== o.dietId && <><Sep />{dietById[old.dietId].name} → <b>{dietById[o.dietId].name}</b></>}<Sep />menunggu verifikasi dietisien. Porsi lama ({old.id}) tetap dihitung satu kali.</div>
                  </div>
                  <Pill tone="amber">Menunggu verifikasi</Pill>
                  <button className="btn sm" onClick={() => openOrder(o.id)}>Buka</button>
                </div>
              );
            })}
            {reviews.map((o) => {
              const p = pm[o.patientId];
              return (
                <div key={o.id} className="row" style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="strong">{p.name}<span className="muted small"><Sep />{wardById[p.wardId].name} {p.bed}<Sep />{mealById[o.meal].label}</span></div>
                    <div className="small ink2">Versi {o.version} disetujui: {dietById[o.dietId].name}, {formById[o.formId].name}. Siapkan ulang; label lama tidak berlaku.</div>
                  </div>
                  <ProdStatus status={o.production} />
                  {canProduce && <button className="btn sm" onClick={() => runOnlineAction(() => ack(o.id), () => toast.success('Perubahan ditinjau dapur'))}>Tandai sudah ditinjau</button>}
                  <button className="btn sm" onClick={() => openOrder(o.id)}>Buka</button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="card">
        <div className="card-h">
          <h3>Rekap kebutuhan porsi</h3>
          <span className="spacer" />
          <span className="xs muted">Kelompokkan</span>
          <Segmented value={groupBy} onChange={(v) => { setGroupBy(v); setOpen({}); }} label="Kelompokkan" options={[{ value: 'diet', label: 'Diet dan bentuk' }, { value: 'menu', label: 'Menu' }, { value: 'ward', label: 'Bangsal' }, ...(allMeals ? [{ value: 'meal', label: 'Waktu makan' }] : [])]} />
        </div>
        {!canProduce && <div className="xs muted" style={{ padding: '8px 16px 0' }}>{CAN_REASON.produce} Anda dapat melihat status.</div>}
        {groups.length === 0 ? (
          <EmptyState icon={ChefHat} title="Belum ada porsi disetujui" action={<button className="btn sm" onClick={() => go('pesanan')}>Buka Pesanan Diet</button>}>Porsi muncul di sini setelah pesanan diet disetujui.</EmptyState>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th style={{ width: 28 }} />
                  <th>Kelompok</th>
                  <th className="r">Disetujui</th>
                  <th className="r">Belum dimulai</th>
                  <th className="r">Disiapkan</th>
                  <th className="r">Siap dikirim</th>
                  <th>{canProduce ? 'Tindakan' : ''}</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => {
                  const belum = g.orders.filter((o) => o.production === 'belum');
                  const prep = g.orders.filter((o) => o.production === 'disiapkan');
                  const isOpen = open[g.key];
                  const rev = g.orders.filter((o) => o.kitchenReview).length;
                  const conf = g.orders.filter((o) => conflictSlots(data, o, pm[o.patientId]).length > 0).length;
                  return (
                    <Fragment key={g.key}>
                      <tr className="clickable" onClick={() => setOpen({ ...open, [g.key]: !isOpen })} aria-expanded={!!isOpen}>
                        <td>{isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</td>
                        <td>
                          <div className="cell-name">{g.label}</div>
                          <div className="cell-sub">{g.sub}{conf ? <span style={{ color: 'var(--red)' }}><Sep />{conf} konflik alergi</span> : null}{rev ? <span style={{ color: 'var(--red)' }}><Sep />{rev} perubahan perlu ditinjau</span> : null}</div>
                        </td>
                        <td className="r strong">{g.orders.length}</td>
                        <td className="r">{belum.length}</td>
                        <td className="r">{prep.length}</td>
                        <td className="r">{count(g.orders, 'siap')}</td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="row gap4">
                            {canProduce && belum.length > 0 && (
                              <button className="btn sm" onClick={() => move(belum, 'disiapkan', 'mulai disiapkan')}>
                                <Play size={13} /> Siapkan ({belum.length})
                              </button>
                            )}
                            {canProduce && prep.length > 0 && (
                              <button className="btn sm" onClick={() => move(prep, 'siap', 'siap dikirim')}>
                                <PackageCheck size={13} /> Tandai siap ({prep.length})
                              </button>
                            )}
                            {!belum.length && !prep.length && <span className="xs muted">Selesai</span>}
                          </div>
                        </td>
                      </tr>
                      {isOpen &&
                        g.orders.map((o) => {
                          const p = pm[o.patientId];
                          const hasConflict = conflictSlots(data, o, p).length > 0;
                          // Only what the group heading does not already say.
                          const subBits = [
                            o.id,
                            groupBy !== 'ward' && `${wardById[p.wardId].name} ${p.bed}`,
                            groupBy === 'ward' && p.bed,
                            allMeals && groupBy !== 'meal' && mealById[o.meal].label,
                            groupBy !== 'diet' && `${dietById[o.dietId].name}, ${formById[o.formId].name}`,
                            o.substitution && 'ada pengganti',
                          ].filter(Boolean);
                          return (
                            <tr key={o.id} className="prod-child">
                              <td />
                              <td>
                                <div className="row gap4" style={{ alignItems: 'center' }}>
                                  <button className="btn ghost sm" style={{ padding: 0, minHeight: 0, fontWeight: 600 }} onClick={() => openOrder(o.id)}>{p.name}</button>
                                  {hasConflict && <span className="flag allergy solid" title="Menu mengandung alergen pasien"><ShieldAlert size={13} aria-hidden /> Konflik alergi</span>}
                                  {otherAllergenText(p.allergy) && <span className="flag unknown" title={`Periksa manual: ${otherAllergenText(p.allergy)}`}><ShieldAlert size={13} aria-hidden /> Alergen tambahan</span>}
                                </div>
                                <div className="cell-sub">{subBits.map((b, i) => <Fragment key={i}>{i > 0 && <Sep />}{b}</Fragment>)}</div>
                              </td>
                              <td colSpan={4}><ProdStatus status={o.production} /></td>
                              <td>
                                <div className="row gap4">
                                  {canProduce && o.production === 'belum' && <button className="btn sm" onClick={() => move([o], 'disiapkan', 'mulai disiapkan')}>Siapkan</button>}
                                  {canProduce && o.production === 'disiapkan' && <button className="btn sm" onClick={() => move([o], 'siap', 'siap dikirim')}>Tandai siap</button>}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                    </Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td />
                  <td className="strong" style={{ padding: '10px 12px' }}>Total</td>
                  <td className="r strong" style={{ padding: '10px 12px' }}>{active.length}</td>
                  <td className="r" style={{ padding: '10px 12px' }}>{count(active, 'belum')}</td>
                  <td className="r" style={{ padding: '10px 12px' }}>{count(active, 'disiapkan')}</td>
                  <td className="r" style={{ padding: '10px 12px' }}>{count(active, 'siap')}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <div className="def" style={{ margin: '0 16px 14px' }}>
          Hanya pesanan disetujui yang dihitung. Selama perubahan menunggu verifikasi, versi lama tetap dihitung.
        </div>
      </section>

      <section className="card">
        <div className="card-h">
          <h3>Kebutuhan bahan</h3>
          <span className="spacer" />
          {active.length > 0 && <span className="xs muted">Untuk {active.length} porsi disetujui</span>}
        </div>
        {needsAll.length === 0 ? (
          <EmptyState icon={ChefHat} title="Belum ada kebutuhan bahan">Kebutuhan muncul setelah pesanan disetujui.</EmptyState>
        ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="tbl compact needs-tbl">
            <thead>
              <tr>
                <th>Bahan</th>
                <th className="r">Total kebutuhan</th>
                <th className="r">Sisa kebutuhan</th>
                <th className="r">Stok tersedia</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {needsSorted.map(({ n, st, left, usable, expired }) => {
                const meta = stockMetaById[n.itemId];
                return (
                  <tr key={n.itemId}>
                    <td><div className="strong small">{meta.name}</div><div className="cell-sub">{meta.cat}<Sep />{n.portions} porsi</div></td>
                    <td className="r">{n.ok ? fmtQty(n.qty, n.unit) : '—'}</td>
                    <td className="r">{n.ok ? fmtQty(left, n.unit) : '—'}</td>
                    <td className="r">{fmtQty(st.qty, st.unit)}{expired && <div className="cell-sub rel-red">kedaluwarsa</div>}</td>
                    <td>
                      {!n.ok ? (
                        <Pill tone="gray" icon={Info} title={`Resep dalam ${n.recipeUnit}, stok dalam ${n.unit}`}>Tidak dihitung</Pill>
                      ) : expired && usable < left ? (
                        <Pill tone="red">Stok kedaluwarsa</Pill>
                      ) : usable < left ? (
                        <Pill tone="red">Kurang {fmtQty(left - usable, n.unit)}</Pill>
                      ) : usable - left < st.min ? (
                        <Pill tone="amber">Cukup, sisa di bawah minimum</Pill>
                      ) : (
                        <Pill tone="green">Cukup</Pill>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
        {needsAll.length > 0 && (
          <div className="def" style={{ margin: '0 16px 14px' }}>
            Dihitung dari resep standar per porsi. Stok berkurang otomatis saat porsi mulai disiapkan.
          </div>
        )}
      </section>
    </div>
  );
}

function MenuPlan() {
  const data = useStore((s) => s.data);
  const filters = useStore((s) => s.filters);
  const baseIdx = cycleIndex(data, filters.date);
  const [day, setDay] = useState(baseIdx);
  const [meal, setMeal] = useState(filters.meal === 'semua' ? 'siang' : filters.meal);
  const [form, setForm] = useState('biasa');
  const dateFor = (i) => addDays(filters.date, i - baseIdx);
  const m = MENU_CYCLE[day][meal];
  const comps = form === 'cair'
    ? { pokok: 'formula', lauk: null, sayur: null, buah: null, tambahan: null }
    : { pokok: POKOK_BY_FORM[form], lauk: m[0], tambahan: m[1], sayur: m[2], buah: m[3] };
  const nut = estNutrition(comps);
  const allergens = [...allergensOf(comps)];

  return (
    <div className="col gap16">
      <div className="card">
        <div className="card-h">
          <CalendarDays size={16} className="muted" />
          <h3>Siklus menu 7 hari</h3>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(110px, 1fr))', overflowX: 'auto' }}>
          {MENU_CYCLE.map((c, i) => (
            <button
              key={i}
              onClick={() => setDay(i)}
              aria-pressed={day === i}
              style={{
                border: 0, borderRight: i < 6 ? '1px solid var(--border)' : 0, background: day === i ? 'var(--primary-soft)' : 'transparent',
                padding: '10px 12px', textAlign: 'left', cursor: 'pointer', boxShadow: day === i ? 'inset 0 -3px 0 var(--primary)' : 'none', minWidth: 0,
              }}
            >
              <div className="strong small">Hari {i + 1}{i === baseIdx && <span className="day-chip">{filters.date === todayStr() ? 'hari ini' : 'tanggal filter'}</span>}</div>
              <div className="xs muted">{fmtDay(dateFor(i))}, {fmtDate(dateFor(i)).replace(/ \d{4}$/, '')}</div>
              <div className="xs ink2 truncate mt4" title={DISHES[c[meal][0]].name}>{DISHES[c[meal][0]].name}</div>
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: 16, alignItems: 'start' }} className="menu-grid">
        <section className="card">
          <div className="card-h wrap">
            <h3>Baki makan<Sep />Hari {day + 1}</h3>
            <span className="spacer" />
            <Segmented value={meal} onChange={setMeal} label="Waktu makan" options={MEALS.map((x) => ({ value: x.id, label: x.label }))} />
          </div>
          <div className="card-b">
            <div className="row wrap" style={{ marginBottom: 12 }}>
              <span className="field-label">Bentuk makanan</span>
              <Segmented value={form} onChange={setForm} label="Bentuk makanan" options={FORMS.map((f) => ({ value: f.id, label: f.name }))} />
            </div>
            <div className="tray-wrap">
              <Tray components={comps} />
            </div>
            <p className="xs muted mt8">Ilustrasi membantu mengenali isi menu. Ukuran sekat tidak mewakili proporsi klinis atau rekomendasi gizi.</p>
          </div>
        </section>

        <section className="card">
          <div className="card-h"><h3>Komponen dan alergen</h3></div>
          <table className="tbl compact">
            <thead><tr><th>Komponen</th><th>Hidangan</th><th className="r">Energi (kkal)*</th><th className="r">Protein (g)*</th></tr></thead>
            <tbody>
              {TRAY_SLOTS.map((s) => {
                const d = comps[s.key];
                return (
                  <tr key={s.key}>
                    <td className="muted">{s.label}</td>
                    <td>
                      {d ? DISHES[d].name : <span className="muted">—</span>}
                      {d && DISHES[d].allergens.length > 0 && (
                        <div className="chips mt4">
                          {DISHES[d].allergens.map((a) => <span key={a} className="flag allergy soft" style={{ minHeight: 20, fontSize: 'var(--fs-xs)' }}>{allergenById[a].name}</span>)}
                        </div>
                      )}
                    </td>
                    <td className="r">{d ? DISHES[d].est.e : '—'}</td>
                    <td className="r">{d ? DISHES[d].est.p.toLocaleString('id-ID') : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr><td colSpan={2} className="strong" style={{ padding: '8px 12px' }}>Estimasi per porsi</td><td className="r strong" style={{ padding: '8px 12px' }}>{nut.e} kkal</td><td className="r strong" style={{ padding: '8px 12px' }}>{nut.p.toLocaleString('id-ID')} g</td></tr>
            </tfoot>
          </table>
          <p className="xs muted" style={{ margin: '6px 12px 0' }}>*Perkiraan dari resep standar per porsi, bukan hasil analisis laboratorium.</p>
          <div className="card-b">
            <div className="section-title">Alergen pada menu ini</div>
            <div className="chips mt8">
              {allergens.length ? allergens.map((a) => <span key={a} className="flag allergy">{allergenById[a].name}</span>) : <span className="small muted">Tidak ada alergen terdaftar</span>}
            </div>
            <div className="section-title mt16">Bahan per porsi</div>
            <ul className="small ink2" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
              {Object.values(comps).filter(Boolean).flatMap((d) => DISHES[d].recipe.map(([it, q, u]) => <li key={d + it}>{stockMetaById[it].name}: {q} {u} <span className="muted">({DISHES[d].name})</span></li>))}
            </ul>
            <div className="section-title mt16">Penyesuaian per jenis diet</div>
            <ul className="small ink2" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
              {DIETS.map((d) => <li key={d.id}><b>{d.name}:</b> {d.note}</li>)}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
