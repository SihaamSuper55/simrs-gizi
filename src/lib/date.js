// Semua tanggal disimpan sebagai string waktu lokal: 'YYYY-MM-DD' dan 'YYYY-MM-DDTHH:mm'.
const pad = (n) => String(n).padStart(2, '0');

export function todayStr(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function nowStr(d = new Date()) {
  return `${todayStr(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function parseDate(s) {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function parseTs(s) {
  const [date, time = '00:00'] = s.split('T');
  const d = parseDate(date);
  const [h, mi] = time.split(':').map(Number);
  d.setHours(h, mi, 0, 0);
  return d;
}
export function addDays(s, n) {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return todayStr(d);
}
export function dayDiff(a, b) {
  return Math.round((parseDate(b) - parseDate(a)) / 86400000);
}
export function ts(date, time) {
  return `${date}T${time}`;
}
export function addMinutes(tsStr, m) {
  const d = parseTs(tsStr);
  d.setMinutes(d.getMinutes() + m);
  return nowStr(d);
}

const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTHS_LONG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export function fmtDate(s, { weekday = false, long = false } = {}) {
  if (!s) return '—';
  const d = parseDate(s);
  const base = `${d.getDate()} ${(long ? MONTHS_LONG : MONTHS)[d.getMonth()]} ${d.getFullYear()}`;
  return weekday ? `${DAYS[d.getDay()]}, ${base}` : base;
}
export function fmtShort(s) {
  const d = parseDate(s);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
export function fmtDay(s) {
  return DAYS[parseDate(s).getDay()];
}
export function fmtTime(s) {
  return s ? s.slice(11, 16) : '—';
}
export function fmtTs(s) {
  if (!s) return '—';
  return `${fmtShort(s.slice(0, 10))}, ${fmtTime(s)}`;
}
export function age(birth, ref) {
  const b = parseDate(birth);
  const r = parseDate(ref);
  let y = r.getFullYear() - b.getFullYear();
  const m = r.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && r.getDate() < b.getDate())) y--;
  if (y < 2) {
    let months = (r.getFullYear() - b.getFullYear()) * 12 + (r.getMonth() - b.getMonth());
    if (r.getDate() < b.getDate()) months--;
    return `${months} bln`;
  }
  return `${y} th`;
}
export function relTime(s, now = nowStr()) {
  const diff = Math.round((parseTs(now) - parseTs(s)) / 60000);
  if (diff < 0) return s.slice(0, 10) === now.slice(0, 10) ? `pukul ${fmtTime(s)}` : fmtTs(s);
  if (diff < 1) return 'baru saja';
  if (diff < 60) return `${diff} mnt lalu`;
  if (diff < 60 * 24 && s.slice(0, 10) === now.slice(0, 10)) return `${Math.floor(diff / 60)} jam lalu`;
  if (diff < 60 * 48) return `kemarin ${fmtTime(s)}`;
  return fmtTs(s);
}
