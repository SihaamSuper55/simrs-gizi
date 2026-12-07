// Master data instalasi gizi — RS ITS Kelas B (1)
// Konfigurasi jenis diet, bentuk makanan, jadwal, hidangan, resep, dan bahan.

export const HOSPITAL = {
  name: 'RS ITS Kelas B (1)',
  system: 'SIMRS',
  module: 'Instalasi Gizi',
  address: 'Kampus ITS Sukolilo, Surabaya',
  unit: 'Instalasi Gizi',
};

export const WARDS = [
  { id: 'anggrek', name: 'Anggrek', desc: 'Penyakit Dalam', code: 'A' },
  { id: 'bougenville', name: 'Bougenville', desc: 'Bedah', code: 'B' },
  { id: 'cempaka', name: 'Cempaka', desc: 'Anak', code: 'C' },
  { id: 'dahlia', name: 'Dahlia', desc: 'Kebidanan', code: 'D' },
];

export const MEALS = [
  { id: 'pagi', label: 'Pagi', kirim: '06:30', batas: '07:00' },
  { id: 'siang', label: 'Siang', kirim: '11:30', batas: '12:00' },
  { id: 'malam', label: 'Malam', kirim: '17:00', batas: '17:30' },
];

export const DIETS = [
  { id: 'DB', name: 'Diet Biasa', short: 'Biasa', note: 'Makanan umum tanpa pembatasan khusus.' },
  { id: 'DM', name: 'Diet Diabetes', short: 'DM', note: 'Tanpa gula tambahan; buah dan porsi pokok mengikuti ketentuan dietisien.' },
  { id: 'RG', name: 'Diet Rendah Garam', short: 'RG', note: 'Dimasak tanpa garam tambahan dan tanpa kecap asin.' },
  { id: 'TETP', name: 'Diet Tinggi Energi Tinggi Protein', short: 'TETP', note: 'Lauk tambahan sesuai target yang ditetapkan dietisien.' },
  { id: 'RL', name: 'Diet Rendah Lemak', short: 'RL', note: 'Tanpa santan dan gorengan; diolah dengan rebus, kukus, atau panggang.' },
];

export const FORMS = [
  { id: 'biasa', name: 'Biasa' },
  { id: 'lunak', name: 'Lunak' },
  { id: 'saring', name: 'Saring' },
  { id: 'cair', name: 'Cair' },
];

export const ALLERGENS = [
  { id: 'telur', name: 'Telur' },
  { id: 'susu', name: 'Susu sapi' },
  { id: 'udang', name: 'Udang / krustasea' },
  { id: 'ikan', name: 'Ikan' },
  { id: 'kacang', name: 'Kacang tanah' },
  { id: 'kedelai', name: 'Kedelai' },
  { id: 'gluten', name: 'Gluten (gandum)' },
];

export const ROLES = [
  { id: 'dietisien', label: 'Dietisien', user: 'Rina Kartikasari, S.Gz., RD', initials: 'RK', nip: '19880412 201503 2 004' },
  { id: 'dapur', label: 'Petugas Dapur', user: 'Agus Prasetyo', initials: 'AP', nip: '19850921 201001 1 007' },
  { id: 'distribusi', label: 'Petugas Distribusi', user: 'Dewi Lestari', initials: 'DL', nip: '19930117 201801 2 002' },
  { id: 'kepala', label: 'Kepala Instalasi Gizi', user: 'Hendra Wibowo, S.Gz., M.Kes.', initials: 'HW', nip: '19760305 200212 1 001' },
];

// Bahan / stok. Satuan stok menentukan apakah kebutuhan resep dapat dihitung.
export const STOCK_ITEMS = [
  { id: 'beras', name: 'Beras', cat: 'Makanan pokok', unit: 'kg', min: 40 },
  { id: 'formula', name: 'Formula enteral bubuk', cat: 'Makanan pokok', unit: 'kg', min: 4 },
  { id: 'ayam', name: 'Daging ayam fillet', cat: 'Lauk hewani', unit: 'kg', min: 8 },
  { id: 'kakap', name: 'Ikan kakap fillet', cat: 'Lauk hewani', unit: 'kg', min: 6 },
  { id: 'sapi', name: 'Daging sapi has dalam', cat: 'Lauk hewani', unit: 'kg', min: 5 },
  { id: 'telur', name: 'Telur ayam', cat: 'Lauk hewani', unit: 'butir', min: 90 },
  { id: 'udang', name: 'Udang kupas', cat: 'Lauk hewani', unit: 'kg', min: 3 },
  { id: 'tahu', name: 'Tahu putih', cat: 'Lauk nabati', unit: 'kg', min: 5 },
  { id: 'tempe', name: 'Tempe', cat: 'Lauk nabati', unit: 'kg', min: 5 },
  { id: 'kacang', name: 'Kacang tanah', cat: 'Lauk nabati', unit: 'kg', min: 2 },
  { id: 'bayam', name: 'Bayam', cat: 'Sayuran', unit: 'kg', min: 4 },
  { id: 'wortel', name: 'Wortel', cat: 'Sayuran', unit: 'kg', min: 6 },
  { id: 'buncis', name: 'Buncis', cat: 'Sayuran', unit: 'kg', min: 4 },
  { id: 'labu', name: 'Labu siam', cat: 'Sayuran', unit: 'kg', min: 4 },
  { id: 'kacangpanjang', name: 'Kacang panjang', cat: 'Sayuran', unit: 'kg', min: 3 },
  { id: 'pisang', name: 'Pisang ambon', cat: 'Buah', unit: 'buah', min: 40 },
  { id: 'pepaya', name: 'Pepaya', cat: 'Buah', unit: 'kg', min: 6 },
  { id: 'semangka', name: 'Semangka', cat: 'Buah', unit: 'kg', min: 6 },
  { id: 'jeruk', name: 'Jeruk manis', cat: 'Buah', unit: 'buah', min: 40 },
  { id: 'susu', name: 'Susu UHT plain', cat: 'Minuman', unit: 'L', min: 10 },
  { id: 'terigu', name: 'Tepung terigu', cat: 'Bahan kering', unit: 'kg', min: 5 },
  { id: 'minyak', name: 'Minyak goreng', cat: 'Bahan kering', unit: 'L', min: 8 },
  { id: 'kecap', name: 'Kecap manis', cat: 'Bumbu', unit: 'botol', min: 6 },
];

// Hidangan. est = estimasi gizi per porsi (perkiraan, bukan hasil analisis laboratorium).
export const DISHES = {
  // Makanan pokok per bentuk makanan
  nasi: { name: 'Nasi putih', cat: 'pokok', allergens: [], est: { e: 175, p: 3.2 }, recipe: [['beras', 75, 'g']] },
  nasitim: { name: 'Nasi tim', cat: 'pokok', allergens: [], est: { e: 140, p: 2.6 }, recipe: [['beras', 55, 'g']] },
  bubursaring: { name: 'Bubur saring', cat: 'pokok', allergens: [], est: { e: 110, p: 2.0 }, recipe: [['beras', 40, 'g']] },
  formula: { name: 'Formula enteral', cat: 'pokok', allergens: ['susu'], est: { e: 300, p: 12 }, recipe: [['formula', 70, 'g']] },

  // Lauk utama
  ayamkuning: { name: 'Ayam bumbu kuning', cat: 'lauk', allergens: [], est: { e: 120, p: 14 }, recipe: [['ayam', 60, 'g']] },
  pepeskakap: { name: 'Pepes ikan kakap', cat: 'lauk', allergens: ['ikan'], est: { e: 95, p: 15 }, recipe: [['kakap', 60, 'g']] },
  telurbali: { name: 'Telur bumbu bali', cat: 'lauk', allergens: ['telur'], est: { e: 90, p: 7 }, recipe: [['telur', 1, 'butir'], ['minyak', 5, 'ml']] },
  semurdaging: { name: 'Semur daging', cat: 'lauk', allergens: ['kedelai'], est: { e: 130, p: 12 }, recipe: [['sapi', 50, 'g'], ['kecap', 10, 'ml']] },
  udangtomat: { name: 'Udang saus tomat', cat: 'lauk', allergens: ['udang'], est: { e: 85, p: 11 }, recipe: [['udang', 50, 'g']] },
  ayamsup: { name: 'Ayam rebus kecap', cat: 'lauk', allergens: ['kedelai'], est: { e: 115, p: 14 }, recipe: [['ayam', 60, 'g'], ['kecap', 8, 'ml']] },
  ikanbakar: { name: 'Ikan kakap panggang', cat: 'lauk', allergens: ['ikan'], est: { e: 90, p: 15 }, recipe: [['kakap', 60, 'g']] },
  telurdadar: { name: 'Telur dadar sayur', cat: 'lauk', allergens: ['telur'], est: { e: 95, p: 7 }, recipe: [['telur', 1, 'butir'], ['wortel', 10, 'g'], ['minyak', 5, 'ml']] },
  bolaayam: { name: 'Bola-bola ayam kukus', cat: 'lauk', allergens: ['telur', 'gluten'], est: { e: 110, p: 12 }, recipe: [['ayam', 50, 'g'], ['telur', 0.2, 'butir'], ['terigu', 5, 'g']] },

  // Lauk nabati / tambahan
  tahubacem: { name: 'Tahu bacem', cat: 'tambahan', allergens: ['kedelai'], est: { e: 80, p: 6 }, recipe: [['tahu', 50, 'g'], ['kecap', 5, 'ml']] },
  tempemendoan: { name: 'Tempe mendoan', cat: 'tambahan', allergens: ['kedelai', 'gluten'], est: { e: 110, p: 7 }, recipe: [['tempe', 40, 'g'], ['terigu', 10, 'g'], ['minyak', 8, 'ml']] },
  pepestahu: { name: 'Pepes tahu', cat: 'tambahan', allergens: ['kedelai', 'telur'], est: { e: 75, p: 6 }, recipe: [['tahu', 50, 'g'], ['telur', 0.2, 'butir']] },
  tempebacem: { name: 'Tempe bacem', cat: 'tambahan', allergens: ['kedelai'], est: { e: 95, p: 8 }, recipe: [['tempe', 40, 'g'], ['kecap', 5, 'ml']] },
  susuuht: { name: 'Susu UHT', cat: 'tambahan', allergens: ['susu'], est: { e: 120, p: 6 }, recipe: [['susu', 200, 'ml']] },

  // Sayur
  bayambening: { name: 'Sayur bening bayam', cat: 'sayur', allergens: [], est: { e: 25, p: 1.5 }, recipe: [['bayam', 50, 'g']] },
  supwortel: { name: 'Sup wortel buncis', cat: 'sayur', allergens: [], est: { e: 30, p: 1.2 }, recipe: [['wortel', 30, 'g'], ['buncis', 20, 'g']] },
  labusiam: { name: 'Tumis labu siam', cat: 'sayur', allergens: [], est: { e: 35, p: 0.8 }, recipe: [['labu', 50, 'g'], ['minyak', 3, 'ml']] },
  pecel: { name: 'Pecel sayur', cat: 'sayur', allergens: ['kacang'], est: { e: 90, p: 3.5 }, recipe: [['bayam', 25, 'g'], ['kacangpanjang', 25, 'g'], ['kacang', 15, 'g']] },
  oseng: { name: 'Oseng kacang panjang', cat: 'sayur', allergens: [], est: { e: 35, p: 1.5 }, recipe: [['kacangpanjang', 50, 'g'], ['minyak', 3, 'ml']] },
  capcay: { name: 'Capcay sayur', cat: 'sayur', allergens: [], est: { e: 40, p: 1.8 }, recipe: [['wortel', 20, 'g'], ['buncis', 20, 'g'], ['minyak', 3, 'ml']] },

  // Buah
  pisang: { name: 'Pisang ambon', cat: 'buah', allergens: [], est: { e: 90, p: 1.1 }, recipe: [['pisang', 1, 'buah']] },
  pepaya: { name: 'Pepaya', cat: 'buah', allergens: [], est: { e: 45, p: 0.5 }, recipe: [['pepaya', 100, 'g']] },
  semangka: { name: 'Semangka', cat: 'buah', allergens: [], est: { e: 30, p: 0.6 }, recipe: [['semangka', 100, 'g']] },
  jeruk: { name: 'Jeruk manis', cat: 'buah', allergens: [], est: { e: 45, p: 0.9 }, recipe: [['jeruk', 1, 'buah']] },
};

// Siklus menu 7 hari. Indeks 0 = Hari 1.
export const MENU_CYCLE = [
  { pagi: ['telurdadar', 'tahubacem', 'bayambening', null], siang: ['ayamkuning', 'tempebacem', 'supwortel', 'pepaya'], malam: ['pepeskakap', 'tahubacem', 'labusiam', 'pisang'] },
  { pagi: ['bolaayam', 'susuuht', 'capcay', null], siang: ['semurdaging', 'tahubacem', 'bayambening', 'semangka'], malam: ['ayamsup', 'tempemendoan', 'supwortel', 'jeruk'] },
  { pagi: ['ayamsup', 'tempebacem', 'supwortel', null], siang: ['telurbali', 'tahubacem', 'labusiam', 'pepaya'], malam: ['ikanbakar', 'tempebacem', 'capcay', 'pisang'] },
  { pagi: ['telurdadar', 'susuuht', 'labusiam', null], siang: ['udangtomat', 'tempemendoan', 'oseng', 'semangka'], malam: ['ayamkuning', 'pepestahu', 'bayambening', 'jeruk'] },
  { pagi: ['bolaayam', 'tahubacem', 'bayambening', null], siang: ['pepeskakap', 'tempebacem', 'pecel', 'pisang'], malam: ['semurdaging', 'tahubacem', 'supwortel', 'pepaya'] },
  { pagi: ['ayamkuning', 'susuuht', 'oseng', null], siang: ['ayamsup', 'pepestahu', 'capcay', 'jeruk'], malam: ['telurbali', 'tempebacem', 'labusiam', 'semangka'] },
  { pagi: ['telurdadar', 'tempebacem', 'supwortel', null], siang: ['ikanbakar', 'tahubacem', 'bayambening', 'pepaya'], malam: ['ayamsup', 'tempemendoan', 'oseng', 'pisang'] },
];

export const POKOK_BY_FORM = { biasa: 'nasi', lunak: 'nasitim', saring: 'bubursaring', cair: 'formula' };

// Pilihan lauk pengganti untuk penyelesaian konflik alergi
export const SUBSTITUTE_LAUK = ['ayamkuning', 'ayamsup', 'semurdaging', 'pepeskakap', 'ikanbakar', 'telurbali'];

export const INTAKE_LEVELS = [
  { v: 100, label: 'Habis' },
  { v: 75, label: 'Sisa ¼' },
  { v: 50, label: 'Sisa ½' },
  { v: 25, label: 'Sisa ¾' },
  { v: 0, label: 'Utuh' },
];

export const STAFF = {
  dietisien2: 'Nur Aini, S.Gz.',
  pramusaji2: 'Bayu Setiawan',
  pramusaji3: 'Yuliana Sari',
  dapur2: 'Slamet Riyadi',
  perawat: ['Ns. Putri Ayu', 'Ns. Andika Pratama', 'Ns. Lilis Suryani', 'Ns. Rahmat Hidayat'],
};
