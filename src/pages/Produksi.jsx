import { useMemo, useState, Fragment } from 'react';
import { toast } from 'sonner';
import { ChevronRight, ChevronDown, ChefHat, PackageCheck, Play, Repeat2, Info, CalendarDays } from 'lucide-react';
import { useStore, CAN, CAN_REASON } from '../store.js';
import { Header, GlobalFilters, useFilterContext } from '../components/Shell.jsx';
import { Tabs, Segmented, ProdStatus, Pill, EmptyState } from '../components/ui.jsx';
import Tray from '../components/Tray.jsx';
import { DISHES, MEALS, DIETS, FORMS, POKOK_BY_FORM, MENU_CYCLE } from '../data/master.js';
import {
  patientMap, filterOrders, isActivePortion, isPuasaFor, dietById, formById, wardById, mealById, componentsForOrder, menuFor, ingredientNeeds, stockMetaById,
  cycleIndex, estNutrition, allergensOf, allergenById, TRAY_SLOTS,
} from '../lib/logic.js';
import { addDays, fmtDate, fmtDay } from '../lib/date.js';
import { runOnlineAction } from '../lib/runOnlineAction.js';

const fmtQty = (q, unit) => {
  const n = unit === 'butir' || unit === 'buah' ? Math.ceil(q) : Math.round(q * 100) / 100;
  return `${n.toLocaleString('id-ID')} ${unit}`;
};

export default function Produksi({ onMenu }) {
  const [tab, setTab] = useState('rekap');
  const ctx = useFilterContext();
  return (
    <>
      <Header title="Menu & Produksi" context={ctx} filters={<GlobalFilters allowAllMeals />} onMenu={onMenu} />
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
  const [groupBy, setGroupBy] = useState('diet');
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
    return [`${c.pokok}|${c.lauk}`, `${DISHES[c.pokok].name} + ${c.lauk ? DISHES[c.lauk].name : 'tanpa lauk'}`, c.sayur ? DISHES[c.sayur].name : 'Formula'];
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
  const move = async (list, to, label) => {
    const result = await runOnlineAction(() => setProduction(list.map((o) => o.id), to));
    if (!result.ok) return;
    const r = result.value;
    toast.success(`${list.length} porsi ${label}${r?.moved ? '; stok bahan dikurangi sesuai resep' : ''}`);
    if (r?.short?.length) toast.warning(`Stok tidak mencukupi: ${r.short.join(', ')}`);
  };

  const needsAll = ingredientNeeds(data, active);
  const needsLeft = Object.fromEntries(ingredientNeeds(data, active.filter((o) => o.production === 'belum')).map((n) => [n.itemId, n]));

  return (
    <div className="col gap16">
      <div className="flowbar" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr))' }}>
        {[
          ['Porsi disetujui (aktif)', active.length, `${heldPuasa.length} ditahan puasa, ${excluded} belum disetujui — tidak dihitung`],
          ['Belum dimulai', count(active, 'belum'), 'Menunggu dapur'],
          ['Mulai disiapkan', count(active, 'disiapkan'), 'Sedang diolah'],
          ['Siap dikirim', count(active, 'siap'), 'Diserahkan ke distribusi'],
        ].map(([k, v, d]) => (
          <div key={k} className="flow-step" style={{ cursor: 'default' }}>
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
                    <div className="strong">{p.name} <span className="muted small">· {wardById[p.wardId].name} {p.bed} · {mealById[o.meal].label}</span></div>
                    <div className="small ink2">{formById[old.formId].name} → <b>{formById[o.formId].name}</b>{old.dietId !== o.dietId && <> · {dietById[old.dietId].short} → <b>{dietById[o.dietId].short}</b></>} · menunggu verifikasi dietisien. Porsi lama ({old.id}) tetap dihitung satu kali.</div>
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
                    <div className="strong">{p.name} <span className="muted small">· {wardById[p.wardId].name} {p.bed} · {mealById[o.meal].label}</span></div>
                    <div className="small ink2">Versi {o.version} disetujui: {dietById[o.dietId].name}, {formById[o.formId].name}. Siapkan ulang; label lama tidak berlaku.</div>
                  </div>
                  <ProdStatus status={o.production} />
                  <button className="btn sm" disabled={!canProduce} onClick={() => runOnlineAction(() => ack(o.id), () => toast.success('Perubahan ditinjau dapur'))}>Tandai ditinjau</button>
                  <button className="btn sm ghost" onClick={() => openOrder(o.id)}>Buka</button>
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
          <Segmented value={groupBy} onChange={(v) => { setGroupBy(v); setOpen({}); }} label="Kelompokkan" options={[{ value: 'diet', label: 'Diet & bentuk' }, { value: 'menu', label: 'Menu' }, { value: 'ward', label: 'Bangsal' }, { value: 'meal', label: 'Waktu makan' }]} />
        </div>
        {!canProduce && <div className="xs muted" style={{ padding: '8px 16px 0' }}>{CAN_REASON.produce}</div>}
        {groups.length === 0 ? (
          <EmptyState icon={ChefHat} title="Belum ada porsi aktif">Porsi muncul di sini setelah pesanan diet disetujui. Buka halaman Pesanan Diet untuk memverifikasi pesanan yang menunggu.</EmptyState>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th style={{ width: 28 }} />
                  <th>Kelompok</th>
                  <th className="r">Disetujui</th>
                  <th className="r">Belum</th>
                  <th className="r">Disiapkan</th>
                  <th className="r">Siap kirim</th>
                  <th>Tindakan</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => {
                  const belum = g.orders.filter((o) => o.production === 'belum');
                  const prep = g.orders.filter((o) => o.production === 'disiapkan');
                  const isOpen = open[g.key];
                  const rev = g.orders.filter((o) => o.kitchenReview).length;
                  return (
                    <Fragment key={g.key}>
                      <tr className="clickable" onClick={() => setOpen({ ...open, [g.key]: !isOpen })} aria-expanded={!!isOpen}>
                        <td>{isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</td>
                        <td>
                          <div className="cell-name">{g.label}</div>
                          <div className="cell-sub">{g.sub}{rev ? <span style={{ color: 'var(--red)' }}> · {rev} perubahan perlu ditinjau</span> : null}</div>
                        </td>
                        <td className="r strong">{g.orders.length}</td>
                        <td className="r">{belum.length}</td>
                        <td className="r">{prep.length}</td>
                        <td className="r">{count(g.orders, 'siap')}</td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="row gap4">
                            <button className="btn sm" disabled={!canProduce || !belum.length} onClick={() => move(belum, 'disiapkan', 'mulai disiapkan')}>
                              <Play size={13} /> Siapkan {belum.length || ''}
                            </button>
                            <button className="btn sm" disabled={!canProduce || !prep.length} onClick={() => move(prep, 'siap', 'siap dikirim')}>
                              <PackageCheck size={13} /> Siap {prep.length || ''}
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isOpen &&
                        g.orders.map((o) => {
                          const p = pm[o.patientId];
                          return (
                            <tr key={o.id} style={{ background: '#fcfbf8' }}>
                              <td />
                              <td>
                                <button className="btn ghost sm" style={{ padding: 0, minHeight: 0, fontWeight: 600 }} onClick={() => openOrder(o.id)}>{p.name}</button>
                                <div className="cell-sub">{o.id} · {wardById[p.wardId].name} {p.bed} · {mealById[o.meal].label} · {dietById[o.dietId].short}/{formById[o.formId].name}{o.substitution ? ' · ada pengganti' : ''}</div>
                              </td>
                              <td colSpan={4}><ProdStatus status={o.production} /></td>
                              <td>
                                <div className="row gap4">
                                  {o.production === 'belum' && <button className="btn sm ghost" disabled={!canProduce} onClick={() => move([o], 'disiapkan', 'mulai disiapkan')}>Siapkan</button>}
                                  {o.production === 'disiapkan' && <button className="btn sm ghost" disabled={!canProduce} onClick={() => move([o], 'siap', 'siap dikirim')}>Tandai siap</button>}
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
          <b>Dasar perhitungan:</b> hanya pesanan berstatus disetujui. Draf, menunggu verifikasi, dibatalkan, versi yang sudah digantikan, dan porsi pada waktu puasa tidak dihitung. Perubahan pesanan menghasilkan satu porsi aktif: versi lama sampai perubahan disetujui, lalu versi baru.
        </div>
      </section>

      <section className="card">
        <div className="card-h">
          <h3>Kebutuhan bahan berdasarkan resep</h3>
          <span className="spacer" />
          <span className="xs muted">{active.length} porsi aktif</span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="tbl compact">
            <thead>
              <tr>
                <th>Bahan</th>
                <th className="r">Total kebutuhan</th>
                <th className="r">Belum diproduksi</th>
                <th className="r">Stok tersedia</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {needsAll.map((n) => {
                const meta = stockMetaById[n.itemId];
                const st = data.stock.find((s) => s.id === n.itemId);
                const left = needsLeft[n.itemId]?.qty || 0;
                return (
                  <tr key={n.itemId}>
                    <td><div className="strong small">{meta.name}</div><div className="cell-sub">{meta.cat} · {n.portions} porsi</div></td>
                    <td className="r">{n.ok ? fmtQty(n.qty, n.unit) : '—'}</td>
                    <td className="r">{n.ok ? fmtQty(left, n.unit) : '—'}</td>
                    <td className="r">{fmtQty(st.qty, st.unit)}</td>
                    <td>
                      {!n.ok ? (
                        <Pill tone="gray" icon={Info} title={`Resep dalam ${n.recipeUnit}, stok dalam ${n.unit}`}>Satuan resep ({n.recipeUnit}) ≠ stok ({n.unit}), tidak dihitung</Pill>
                      ) : st.qty < left ? (
                        <Pill tone="red">Kurang {fmtQty(left - st.qty, n.unit)}</Pill>
                      ) : st.qty - left < st.min ? (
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
        <div className="def" style={{ margin: '0 16px 14px' }}>
          <b>Catatan:</b> kebutuhan dihitung dari resep standar per porsi dan dikonversi ke satuan stok (g→kg, ml→L). Bahan yang satuannya tidak dapat dikonversi ditampilkan tanpa angka. Stok berkurang otomatis saat porsi mulai disiapkan.
        </div>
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
          <span className="spacer" />
          <span className="xs muted">Hari siklus untuk {fmtDate(filters.date)}: Hari {baseIdx + 1}</span>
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
              <div className="strong small">Hari {i + 1}{i === baseIdx ? ' · terpilih' : ''}</div>
              <div className="xs muted">{fmtDay(dateFor(i))}, {fmtDate(dateFor(i)).replace(/ \d{4}$/, '')}</div>
              <div className="xs ink2 truncate mt4" title={DISHES[c[meal][0]].name}>{DISHES[c[meal][0]].name}</div>
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: 16 }} className="menu-grid">
        <section className="card">
          <div className="card-h wrap">
            <h3>Baki makan · Hari {day + 1}</h3>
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
          <div className="card-h"><h3>Komponen & alergen</h3></div>
          <table className="tbl compact">
            <thead><tr><th>Komponen</th><th>Hidangan</th><th className="r">Energi*</th><th className="r">Protein*</th></tr></thead>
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
                          {DISHES[d].allergens.map((a) => <span key={a} className="flag allergy" style={{ minHeight: 20, fontSize: 11.5 }}>{allergenById[a].name}</span>)}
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
          <div className="card-b">
            <div className="def" style={{ marginTop: 0 }}>
              <b>*Estimasi:</b> nilai gizi merupakan perkiraan dari resep standar per porsi, bukan hasil analisis laboratorium.
            </div>
            <div className="section-title mt12">Alergen pada menu ini</div>
            <div className="chips mt8">
              {allergens.length ? allergens.map((a) => <span key={a} className="flag allergy">{allergenById[a].name}</span>) : <span className="small muted">Tidak ada alergen terdaftar</span>}
            </div>
            <div className="section-title mt16">Bahan per porsi</div>
            <ul className="small ink2" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
              {Object.values(comps).filter(Boolean).flatMap((d) => DISHES[d].recipe.map(([it, q, u]) => <li key={d + it}>{stockMetaById[it].name}: {q} {u} <span className="muted">({DISHES[d].name})</span></li>))}
            </ul>
            <div className="section-title mt16">Penyesuaian per jenis diet</div>
            <ul className="small ink2" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
              {DIETS.map((d) => <li key={d.id}><b>{d.short}</b> — {d.note}</li>)}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
