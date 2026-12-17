// Isi awal basis data instalasi gizi (identitas pasien fiktif).
import { MEALS, STAFF, STOCK_ITEMS, ROLES, DISHES } from './master.js';
import { todayStr, addDays, ts, addMinutes, dayDiff } from '../lib/date.js';
import { conflictSlots, alternativesFor, ingredientNeeds, isActivePortion, isPuasaFor, allergyDescription } from '../lib/logic.js';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const R = ROLES.reduce((m, r) => ((m[r.id] = r.user), m), {});

// [nama, jk, umur(th), bangsal, bed, diet, bentuk, alergi(status, items), hari dirawat, skrining]
const PATIENTS = [
  ['Sri Wahyuningsih', 'P', 62, 'anggrek', 'A-01', 'DM', 'biasa', ['tidak_ada'], 5, 'berisiko'],
  ['Bambang Hartono', 'L', 58, 'anggrek', 'A-02', 'RG', 'lunak', ['ada', ['udang']], 4, 'berisiko'],
  ['Yohana Lestiani', 'P', 45, 'anggrek', 'A-03', 'TETP', 'biasa', ['tidak_ada'], 3, 'tidak'],
  ['Ahmad Fauzi', 'L', 71, 'anggrek', 'A-04', 'DM', 'saring', ['belum_dikaji'], 2, 'berisiko-baru'],
  ['Nyoman Sudarta', 'L', 54, 'anggrek', 'A-05', 'RG', 'biasa', ['tidak_ada'], 6, 'berisiko'],
  ['Lukas Situmorang', 'L', 39, 'anggrek', 'A-06', 'DB', 'biasa', ['belum_dikaji'], 0, 'belum'],
  ['Dewi Anggraini', 'P', 33, 'bougenville', 'B-01', 'DB', 'biasa', ['ada', ['telur']], 2, 'tidak'],
  ['Rudi Hermawan', 'L', 47, 'bougenville', 'B-02', 'DB', 'biasa', ['tidak_ada'], 1, 'tidak'],
  ['Fransiska Wulandari', 'P', 56, 'bougenville', 'B-03', 'TETP', 'lunak', ['tidak_ada'], 3, 'berisiko'],
  ['Hendro Saputro', 'L', 64, 'bougenville', 'B-04', 'DM', 'lunak', ['ada', ['kacang']], 4, 'berisiko'],
  ['Maria Goretti Simanjuntak', 'P', 50, 'bougenville', 'B-05', 'RL', 'biasa', ['tidak_ada'], 2, 'tidak'],
  ['Yusuf Maulana', 'L', 28, 'bougenville', 'B-06', 'DB', 'biasa', ['tidak_ada'], 1, 'tidak'],
  ['Alya Putri Ramadhani', 'P', 6, 'cempaka', 'C-01', 'TETP', 'lunak', ['ada', ['susu']], 3, 'berisiko'],
  ['Rafi Pratama', 'L', 9, 'cempaka', 'C-02', 'DB', 'biasa', ['tidak_ada'], 2, 'tidak'],
  ['Keisha Nabila', 'P', 4, 'cempaka', 'C-03', 'DB', 'lunak', ['belum_dikaji'], 1, 'belum'],
  ['Dimas Aditya', 'L', 11, 'cempaka', 'C-04', 'TETP', 'biasa', ['ada', ['ikan']], 5, 'berisiko'],
  ['Naura Salsabila', 'P', 2, 'cempaka', 'C-05', 'DB', 'saring', ['tidak_ada'], 3, 'tidak'],
  ['Gilang Saputra', 'L', 7, 'cempaka', 'C-06', 'DB', 'biasa', ['tidak_ada'], 2, 'tidak'],
  ['Ratna Dewi Kusuma', 'P', 31, 'dahlia', 'D-01', 'TETP', 'biasa', ['tidak_ada'], 2, 'berisiko'],
  ['Siti Khodijah', 'P', 27, 'dahlia', 'D-02', 'DB', 'biasa', ['ada', ['udang']], 3, 'tidak'],
  ['Indah Permatasari', 'P', 35, 'dahlia', 'D-03', 'RG', 'biasa', ['tidak_ada'], 4, 'berisiko'],
  ['Melati Kurniasih', 'P', 24, 'dahlia', 'D-04', 'DB', 'biasa', ['tidak_ada'], 2, 'tidak'],
  ['Agustina Wijayanti', 'P', 42, 'dahlia', 'D-05', 'DM', 'biasa', ['tidak_ada'], 3, 'berisiko'],
  ['Fitri Handayani', 'P', 29, 'dahlia', 'D-06', 'TETP', 'lunak', ['tidak_ada'], 2, 'berisiko'],
];

const DIAG = {
  DM: 'Asupan karbohidrat tidak konsisten berkaitan dengan pola makan sebelum dirawat, ditandai riwayat konsumsi minuman manis setiap hari.',
  RG: 'Asupan natrium berlebih berkaitan dengan kebiasaan makanan olahan, ditandai riwayat konsumsi makanan asin dan tekanan darah tinggi.',
  TETP: 'Asupan oral tidak adekuat berkaitan dengan penurunan nafsu makan, ditandai asupan sekitar setengah dari porsi yang disajikan.',
  DB: 'Belum ditemukan masalah gizi yang memerlukan intervensi khusus.',
  RL: 'Asupan lemak berlebih berkaitan dengan kebiasaan makanan bersantan, ditandai riwayat makan gorengan setiap hari.',
};
const TARGET = { DM: [1700, 60], RG: [1800, 60], TETP: [2100, 80], DB: [1900, 60], RL: [1800, 60] };
const ANAK_TARGET = { TETP: [1500, 45], DB: [1300, 35] };

export function createSeed(today = todayStr()) {
  const rand = rng(20261207);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const ri = (a, b) => a + Math.floor(rand() * (b - a + 1));
  let seq = 1000;
  const id = (p) => `${p}-${++seq}`;

  const data = {
    seedDate: today,
    cycleAnchor: { date: today, day: 2 },
    patients: [],
    orders: [],
    stock: [],
    stockLog: [],
    activity: [],
    seq: 0,
  };

  // ---------- Pasien ----------
  PATIENTS.forEach((row, i) => {
    const [name, sex, ageY, wardId, bed, dietId, formId, allergy, daysIn, skr] = row;
    const birth = addDays(today, -(ageY * 365 + ri(20, 330)));
    const stay = daysIn <= 1 ? daysIn : daysIn + 4; // lama rawat
    const admitDate = addDays(today, -stay);
    const child = wardId === 'cempaka';
    const pid = `P${String(i + 1).padStart(3, '0')}`;
    const rm = `${String(10 + ((i * 7) % 89)).padStart(2, '0')}-${String(ri(10, 99))}-${String(ri(10, 99))}-${String(ri(10, 99))}`;
    const asuhan = { skrining: {}, asesmen: {}, diagnosis: {}, intervensi: {}, monev: [] };
    const petugas = i % 3 === 0 ? STAFF.dietisien2 : R.dietisien;
    if (skr !== 'belum') {
      asuhan.skrining = {
        hasil: skr === 'tidak' ? 'tidak' : 'berisiko',
        tanggal: admitDate,
        petugas,
        instrumen: child ? 'Formulir skrining gizi anak (kebijakan RS)' : 'Formulir skrining gizi dewasa (kebijakan RS)',
        catatan: skr === 'tidak' ? 'Skrining ulang terjadwal sesuai kebijakan unit.' : 'Dirujuk ke dietisien untuk asesmen lanjutan.',
      };
    }
    if (skr === 'berisiko') {
      const bb = child ? ri(14, 32) : ri(48, 78);
      const tb = child ? ri(100, 145) : ri(150, 172);
      asuhan.asesmen = {
        tanggal: addDays(admitDate, daysIn > 1 ? 1 : 0),
        petugas,
        bb,
        tb,
        bbHistory: [
          { date: addDays(admitDate, -60), bb: bb + ri(1, 4), sumber: 'Keterangan keluarga' },
          { date: admitDate, bb, sumber: 'Penimbangan saat masuk' },
        ],
        riwayatAsupan: child
          ? 'Makan 2–3 kali sehari, porsi sering tidak habis. Suka nasi dan ayam, kurang suka sayur.'
          : 'Makan 3 kali sehari. Dua minggu terakhir nafsu makan menurun, porsi habis sekitar setengah.',
        catatanKlinis: child ? 'Demam hari ke-3, mual berkurang.' : 'Lemas, mual ringan pagi hari.',
        biokimia: '',
      };
      asuhan.diagnosis = { teks: DIAG[dietId], tanggal: asuhan.asesmen.tanggal, petugas };
      const t = (child ? ANAK_TARGET[dietId] : null) || TARGET[dietId];
      asuhan.intervensi = {
        tanggal: asuhan.asesmen.tanggal,
        petugas,
        energi: t[0],
        protein: t[1],
        rencana: `${dietId === 'DB' ? 'Diet biasa' : `Diet ${dietId}`} bentuk ${formId}, 3 kali makan utama. Edukasi pasien dan keluarga tentang pilihan makanan di rumah.`,
      };
      if (daysIn >= 3) {
        asuhan.monev.push({
          tanggal: addDays(today, -1),
          petugas,
          evaluasi: 'Asupan membaik, rata-rata ¾ porsi. Tidak ada keluhan mual.',
          tindakLanjut: 'Lanjutkan diet, evaluasi ulang 2 hari.',
        });
      }
    } else if (skr === 'berisiko-baru') {
      asuhan.skrining.hasil = 'berisiko';
    }
    data.patients.push({
      id: pid,
      rm,
      name,
      sex,
      birth,
      wardId,
      bed,
      admitDate,
      dietId,
      formId,
      pj: petugas,
      allergy: {
        status: allergy[0],
        items: allergy[1] || [],
        other: '',
        note: allergy[0] === 'ada' ? 'Dikonfirmasi dengan pasien/keluarga saat admisi.' : '',
        by: allergy[0] === 'belum_dikaji' ? null : petugas,
        at: allergy[0] === 'belum_dikaji' ? null : ts(admitDate, '10:15'),
      },
      puasa: null,
      asuhan,
      updatedAt: ts(today, `0${ri(6, 9)}:${String(ri(0, 59)).padStart(2, '0')}`),
    });
  });

  const P = (name) => data.patients.find((p) => p.name === name);

  // Puasa
  P('Rudi Hermawan').puasa = { mulai: ts(today, '00:00'), selesai: ts(today, '13:30'), alasan: 'Persiapan operasi herniotomi', by: 'Ns. Andika Pratama', at: ts(addDays(today, -1), '20:10') };
  P('Gilang Saputra').puasa = { mulai: ts(today, '08:00'), selesai: ts(today, '12:30'), alasan: 'Persiapan pemeriksaan USG abdomen', by: 'Ns. Lilis Suryani', at: ts(today, '06:05') };

  // ---------- Pesanan ----------
  const pmap = Object.fromEntries(data.patients.map((p) => [p.id, p]));
  const mkOrder = (p, date, meal, extra = {}) => {
    const o = {
      id: `ORD-${date.replace(/-/g, '').slice(2)}-${String(++data.seq).padStart(4, '0')}`,
      patientId: p.id,
      date,
      meal,
      dietId: p.dietId,
      formId: p.formId,
      allergyNote: p.allergy.status === 'ada' ? 'Hindari sesuai daftar alergi pasien.' : '',
      serviceNote: '',
      status: 'disetujui',
      version: 1,
      replacesId: null,
      replacedById: null,
      changeReason: '',
      revisionNote: '',
      cancelReason: '',
      createdAt: ts(addDays(date, -1), `1${ri(4, 6)}:${String(ri(0, 59)).padStart(2, '0')}`),
      createdBy: 'Ns. Putri Ayu',
      approvedAt: ts(addDays(date, -1), `1${ri(7, 9)}:${String(ri(0, 59)).padStart(2, '0')}`),
      approvedBy: p.pj,
      production: 'belum',
      prodAt: null,
      kitchenReview: false,
      substitution: null,
      dist: 'menunggu',
      holdReason: '',
      sentAt: null,
      courier: null,
      receivedAt: null,
      receivedBy: null,
      labelPrintedAt: null,
      labelValid: true,
      intake: null,
      history: [],
      ...extra,
    };
    o.history.push({ ts: o.createdAt, by: o.createdBy, text: 'Pesanan dibuat dari ruangan' });
    if (o.status !== 'draf' && o.status !== 'menunggu') o.history.push({ ts: o.approvedAt, by: o.approvedBy, text: 'Pesanan diverifikasi dan disetujui' });
    // penggantian otomatis untuk konflik alergi yang sudah diselesaikan
    return o;
  };
  const resolveConflicts = (o, at) => {
    const p = pmap[o.patientId];
    const slots = conflictSlots(data, o, p);
    if (!slots.length) return;
    const sub = {};
    slots.forEach(({ slot }) => {
      const alt = alternativesFor(slot, p.allergy.items);
      sub[slot] = alt.length ? alt[0].id : 'none';
    });
    o.substitution = { slots: sub, by: p.pj, at };
    o.history.push({ ts: at, by: p.pj, text: 'Komponen menu diganti karena alergi pasien' });
  };
  const deliver = (o, sentAt, recvAt, courier) => {
    o.production = 'siap';
    o.prodAt = addMinutes(sentAt, -25);
    o.dist = 'diterima';
    o.sentAt = sentAt;
    o.courier = courier;
    o.receivedAt = recvAt;
    o.receivedBy = pick(STAFF.perawat);
    o.labelPrintedAt = addMinutes(sentAt, -15);
    o.history.push({ ts: o.prodAt, by: R.dapur, text: 'Makanan siap dikirim' });
    o.history.push({ ts: sentAt, by: courier, text: 'Pengiriman dimulai' });
    o.history.push({ ts: recvAt, by: courier, text: `Diterima di ruangan oleh ${o.receivedBy}` });
  };
  const visualIntake = (o, by, at) => {
    const lv = [100, 100, 75, 75, 50, 25];
    const items = {};
    ['pokok', 'lauk', 'sayur', 'buah', 'tambahan'].forEach((k) => (items[k] = pick(lv)));
    return { method: 'visual', items, grams: null, note: '', by, at };
  };

  // Riwayat 6 hari ke belakang
  for (let d = -6; d <= -1; d++) {
    const date = addDays(today, d);
    for (const p of data.patients) {
      if (dayDiff(p.admitDate, date) < 0) continue;
      for (const meal of MEALS) {
        const o = mkOrder(p, date, meal.id);
        resolveConflicts(o, o.approvedAt);
        const sentAt = addMinutes(ts(date, meal.kirim), ri(-5, 8));
        const late = rand() < 0.09;
        const recvAt = addMinutes(sentAt, late ? ri(35, 52) : ri(8, 24));
        deliver(o, sentAt, recvAt, pick([R.distribusi, STAFF.pramusaji2, STAFF.pramusaji3]));
        const r = rand();
        if (r < 0.84) o.intake = visualIntake(o, pick([R.distribusi, STAFF.pramusaji2]), addMinutes(recvAt, 55));
        else if (r < 0.94) {
          o.intake = {
            method: 'timbang',
            items: null,
            grams: { pokok: ri(0, 80), lauk: ri(0, 40), sayur: ri(0, 50), buah: ri(0, 60), tambahan: ri(0, 30) },
            note: 'Sisa ditimbang dengan timbangan digital dapur.',
            by: STAFF.pramusaji3,
            at: addMinutes(recvAt, 60),
          };
          o.intake.history = undefined;
        }
        if (o.intake) o.history.push({ ts: o.intake.at, by: o.intake.by, text: 'Asupan dicatat' });
        data.orders.push(o);
      }
    }
  }

  // ---------- Hari ini ----------
  const today0 = data.patients.filter((p) => p.name !== 'Lukas Situmorang');
  let intakeLeft = 0;
  today0.forEach((p, idx) => {
    // Pagi
    const op = mkOrder(p, today, 'pagi');
    resolveConflicts(op, op.approvedAt);
    if (p.name === 'Rudi Hermawan') {
      op.history.push({ ts: ts(today, '06:10'), by: R.distribusi, text: 'Pengiriman ditahan otomatis: pasien puasa' });
    } else if (p.name === 'Nyoman Sudarta') {
      op.production = 'siap';
      op.prodAt = ts(today, '06:12');
      op.dist = 'ditahan';
      op.holdReason = 'Pasien sedang hemodialisis, kirim setelah kembali ke ruangan';
      op.labelPrintedAt = ts(today, '06:18');
      op.history.push({ ts: ts(today, '06:12'), by: R.dapur, text: 'Makanan siap dikirim' });
      op.history.push({ ts: ts(today, '06:34'), by: R.distribusi, text: `Pengiriman ditahan: ${op.holdReason}` });
    } else {
      const sent = ts(today, `06:${String(ri(26, 38)).padStart(2, '0')}`);
      deliver(op, sent, addMinutes(sent, ri(9, 22)), pick([R.distribusi, STAFF.pramusaji2]));
      if (intakeLeft < 7 && idx % 3 === 1) intakeLeft++;
      else {
        op.intake = visualIntake(op, R.distribusi, addMinutes(op.receivedAt, 70));
        op.history.push({ ts: op.intake.at, by: op.intake.by, text: 'Asupan dicatat' });
      }
    }
    data.orders.push(op);

    // Siang
    const os = mkOrder(p, today, 'siang', { approvedAt: ts(today, '08:' + String(ri(10, 40)).padStart(2, '0')), createdAt: ts(today, '07:' + String(ri(20, 55)).padStart(2, '0')) });
    os.history = [{ ts: os.createdAt, by: 'Ns. Putri Ayu', text: 'Pesanan dibuat dari ruangan' }, { ts: os.approvedAt, by: p.pj, text: 'Pesanan diverifikasi dan disetujui' }];
    const ward = p.wardId;
    if (p.name !== 'Dewi Anggraini') resolveConflicts(os, os.approvedAt);
    if (['Yohana Lestiani', 'Yusuf Maulana', 'Melati Kurniasih'].includes(p.name)) {
      os.status = 'menunggu';
      os.approvedAt = null;
      os.approvedBy = null;
      os.history = [{ ts: os.createdAt, by: 'Ns. Rahmat Hidayat', text: 'Pesanan diajukan untuk verifikasi' }];
      os.createdBy = 'Ns. Rahmat Hidayat';
      if (p.name === 'Yusuf Maulana') os.serviceNote = 'Pasien minta nasi dipisah dari kuah.';
    } else if (p.name === 'Agustina Wijayanti') {
      os.status = 'revisi';
      os.revisionNote = 'Mohon konfirmasi bentuk makanan dengan DPJP; catatan ruangan menyebut kesulitan mengunyah.';
      os.approvedAt = null;
      os.approvedBy = null;
      os.history = [
        { ts: os.createdAt, by: 'Ns. Lilis Suryani', text: 'Pesanan diajukan untuk verifikasi' },
        { ts: ts(today, '08:42'), by: R.dietisien, text: `Dikembalikan untuk revisi: ${os.revisionNote}` },
      ];
    } else if (p.name === 'Maria Goretti Simanjuntak') {
      os.status = 'draf';
      os.approvedAt = null;
      os.approvedBy = null;
      os.createdBy = R.dietisien;
      os.history = [{ ts: ts(today, '08:55'), by: R.dietisien, text: 'Draf pesanan disimpan' }];
    } else if (isPuasaFor(p, today, 'siang')) {
      // produksi tidak dimulai karena pasien puasa
    } else if (ward === 'cempaka') {
      os.production = 'siap';
      os.prodAt = ts(today, '10:48');
      os.labelPrintedAt = ts(today, '10:55');
      os.history.push({ ts: os.prodAt, by: R.dapur, text: 'Makanan siap dikirim' });
      if (p.name === 'Rafi Pratama' || p.name === 'Dimas Aditya') {
        os.dist = 'dalam_pengiriman';
        os.sentAt = ts(today, '11:24');
        os.courier = R.distribusi;
        os.history.push({ ts: os.sentAt, by: R.distribusi, text: 'Pengiriman dimulai' });
      }
    } else if (ward === 'anggrek' || ward === 'bougenville') {
      os.production = 'disiapkan';
      os.prodAt = ts(today, '10:05');
      os.history.push({ ts: os.prodAt, by: R.dapur, text: 'Mulai disiapkan dapur' });
    }
    data.orders.push(os);

    // Malam
    const om = mkOrder(p, today, 'malam', { approvedAt: ts(today, '09:' + String(ri(10, 50)).padStart(2, '0')), createdAt: ts(today, '08:' + String(ri(0, 50)).padStart(2, '0')) });
    om.history = [{ ts: om.createdAt, by: 'Ns. Putri Ayu', text: 'Pesanan dibuat dari ruangan' }, { ts: om.approvedAt, by: p.pj, text: 'Pesanan diverifikasi dan disetujui' }];
    if (p.name !== 'Dimas Aditya') resolveConflicts(om, om.approvedAt);
    if (['Ratna Dewi Kusuma', 'Fitri Handayani', 'Keisha Nabila'].includes(p.name)) {
      om.status = 'menunggu';
      om.approvedAt = null;
      om.approvedBy = null;
      om.history = [{ ts: om.createdAt, by: 'Ns. Putri Ayu', text: 'Pesanan diajukan untuk verifikasi' }];
    }
    data.orders.push(om);
  });

  // Perubahan diet setelah produksi dimulai: Hendro Saputro, siang, Lunak → Saring
  {
    const p = P('Hendro Saputro');
    const old = data.orders.find((o) => o.patientId === p.id && o.date === today && o.meal === 'siang');
    const nv = mkOrder(p, today, 'siang', {
      formId: 'saring',
      status: 'menunggu',
      version: 2,
      replacesId: old.id,
      changeReason: 'Pasien kesulitan menelan setelah tindakan pagi ini (laporan perawat ruangan).',
      createdAt: ts(today, '10:22'),
      createdBy: 'Ns. Andika Pratama',
      approvedAt: null,
      approvedBy: null,
    });
    nv.history = [{ ts: nv.createdAt, by: nv.createdBy, text: `Perubahan pesanan diajukan (v2): bentuk Lunak → Saring. Alasan: ${nv.changeReason}` }];
    old.replacedById = nv.id;
    old.history.push({ ts: nv.createdAt, by: nv.createdBy, text: `Perubahan diajukan sebagai ${nv.id}; produksi sudah dimulai` });
    data.orders.push(nv);
  }

  // Urutkan pesanan
  data.orders.sort((a, b) => (a.date + a.meal).localeCompare(b.date + b.meal));

  // ---------- Stok ----------
  const stockNow = {
    beras: 96.5, formula: 6.2, ayam: 14.2, kakap: 7.8, sapi: 4.1, telur: 64, udang: 3.6, tahu: 9.5, tempe: 7.2, kacang: 3.1,
    bayam: 5.4, wortel: 4.2, buncis: 5.1, labu: 6.8, kacangpanjang: 4.4, pisang: 58, pepaya: 11.5, semangka: 9.2, jeruk: 72,
    susu: 14, terigu: 12.5, minyak: 17, kecap: 9,
  };
  const exp = {
    beras: 120, formula: 210, ayam: 4, kakap: 4, sapi: 5, telur: 12, udang: 1, tahu: 4, tempe: 4, kacang: 90, bayam: 2, wortel: 6,
    buncis: 5, labu: 7, kacangpanjang: 5, pisang: 5, pepaya: 6, semangka: 6, jeruk: 10, susu: 2, terigu: 150, minyak: 300, kecap: 240,
  };
  data.stock = STOCK_ITEMS.map((s, i) => ({
    ...s,
    qty: stockNow[s.id],
    batch: `${s.id.slice(0, 3).toUpperCase()}-${today.slice(2, 4)}${String(i + 11)}${ri(10, 99)}`,
    exp: addDays(today, exp[s.id]),
  }));

  // Pemakaian produksi per hari (dari resep) + penerimaan bahan
  let logSeq = 0;
  for (let d = -6; d <= 0; d++) {
    const date = addDays(today, d);
    const dayOrders = data.orders.filter((o) => o.date === date && isActivePortion(o, pmap[o.patientId]) && o.production !== 'belum');
    for (const meal of MEALS) {
      const mo = dayOrders.filter((o) => o.meal === meal.id);
      if (!mo.length) continue;
      const needs = ingredientNeeds(data, mo);
      const at = d === 0 && meal.id === 'siang' ? ts(date, '10:05') : addMinutes(ts(date, meal.kirim), -75);
      needs.filter((n) => n.ok).forEach((n) => {
        data.stockLog.push({ id: `LOG-${++logSeq}`, ts: at, itemId: n.itemId, type: 'keluar', qty: Math.round(n.qty * 1000) / 1000, note: `Pemakaian produksi ${meal.label.toLowerCase()} (${n.portions} porsi)`, by: d === 0 ? R.dapur : STAFF.dapur2, batch: '' });
      });
    }
    if (d % 2 === 0 || d === -5) {
      ['ayam', 'kakap', 'bayam', 'wortel', 'tahu', 'tempe', 'pepaya', 'pisang', 'telur', 'susu'].forEach((it) => {
        const meta = STOCK_ITEMS.find((s) => s.id === it);
        const q = meta.unit === 'butir' || meta.unit === 'buah' ? ri(30, 60) : meta.unit === 'L' ? ri(3, 6) : ri(2, 5);
        data.stockLog.push({ id: `LOG-${++logSeq}`, ts: ts(date, '05:45'), itemId: it, type: 'masuk', qty: q, note: 'Penerimaan rekanan bahan basah', by: STAFF.dapur2, batch: `${it.slice(0, 3).toUpperCase()}-${date.slice(5).replace('-', '')}` });
      });
    }
  }
  data.stockLog.sort((a, b) => a.ts.localeCompare(b.ts));
  // Pastikan saldo historis tidak pernah negatif (saldo awal periode ≥ 0)
  data.stock.forEach((s) => {
    let bal = s.qty;
    let minBal = bal;
    [...data.stockLog].reverse().filter((l) => l.itemId === s.id).forEach((l) => {
      bal += l.type === 'masuk' ? -l.qty : l.qty;
      minBal = Math.min(minBal, bal);
    });
    if (minBal < 0) s.qty = Math.round((s.qty - minBal) * 100) / 100 + (['telur', 'wortel', 'sapi'].includes(s.id) ? 0 : s.min);
  });
  data.stock = data.stock.map((s) => {
    const { batch, exp, ...item } = s;
    return {
      ...item,
      batches: [{
        id: `LOT-OPEN-${s.id}`,
        itemId: s.id,
        batch,
        exp,
        qty: s.qty,
        receivedAt: ts(today, '05:00'),
      }],
    };
  });

  // ---------- Riwayat aktivitas ----------
  const act = (tsv, by, role, text, extra = {}) => data.activity.push({ id: id('ACT'), ts: tsv, by, role, text, ...extra });
  const h = P('Hendro Saputro');
  act(ts(addDays(today, -2), '09:20'), R.dietisien, 'Dietisien', 'Diet diubah: Diet Biasa → Diet Diabetes (bentuk Lunak)', { patientId: h.id, kind: 'diet' });
  act(ts(addDays(today, -1), '20:10'), 'Ns. Andika Pratama', 'Perawat ruangan', 'Status puasa ditetapkan: 00:00–13:30 (Persiapan operasi herniotomi)', { patientId: P('Rudi Hermawan').id, kind: 'puasa' });
  act(ts(today, '06:05'), 'Ns. Lilis Suryani', 'Perawat ruangan', 'Status puasa ditetapkan: 08:00–12:30 (Persiapan pemeriksaan USG abdomen)', { patientId: P('Gilang Saputra').id, kind: 'puasa' });
  act(ts(today, '06:34'), R.distribusi, 'Petugas Distribusi', 'Pengiriman pagi ditahan: pasien sedang hemodialisis', { patientId: P('Nyoman Sudarta').id, kind: 'distribusi' });
  act(ts(today, '07:40'), 'Admisi', 'Admisi', 'Pasien baru masuk Bangsal Anggrek A-06', { patientId: P('Lukas Situmorang').id, kind: 'catatan' });
  act(ts(today, '08:42'), R.dietisien, 'Dietisien', 'Pesanan siang dikembalikan untuk revisi', { patientId: P('Agustina Wijayanti').id, kind: 'pesanan' });
  act(ts(today, '10:22'), 'Ns. Andika Pratama', 'Perawat ruangan', 'Perubahan pesanan siang diajukan: Lunak → Saring', { patientId: h.id, kind: 'diet' });
  data.patients.forEach((p) => {
    if (p.asuhan.asesmen?.tanggal) act(ts(p.asuhan.asesmen.tanggal, '11:00'), p.pj, 'Dietisien', 'Asesmen gizi dicatat', { patientId: p.id, kind: 'catatan' });
    if (p.allergy.status === 'ada') act(p.allergy.at, p.pj, 'Dietisien', `Alergi dicatat: ${allergyDescription(p.allergy)}`, { patientId: p.id, kind: 'alergi' });
  });
  data.activity.sort((a, b) => b.ts.localeCompare(a.ts));
  data.idSeq = seq;
  return data;
}

export const DISH_NAMES = Object.fromEntries(Object.entries(DISHES).map(([k, v]) => [k, v.name]));
