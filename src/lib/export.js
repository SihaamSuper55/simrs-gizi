// Ekspor berkas: memakai layanan unduhan halaman bila tersedia, jika tidak memakai unduhan peramban.
let downloadsP = null;
function getDownloads() {
  if (downloadsP) return downloadsP;
  const c = typeof window !== 'undefined' ? window.claude : null;
  downloadsP = c && typeof c.use === 'function' ? Promise.resolve(c.use('downloads')).catch(() => null) : Promise.resolve(null);
  return downloadsP;
}
if (typeof window !== 'undefined') setTimeout(() => getDownloads(), 0);

export async function saveFile(filename, text, mime = 'text/csv;charset=utf-8') {
  const dl = await getDownloads();
  if (dl && typeof dl.save === 'function') {
    await dl.save({ filename, data: text });
    return 'saved';
  }
  const blob = new Blob([mime.startsWith('text/csv') ? '﻿' + text : text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}

const esc = (v) => {
  if (v == null) return '';
  const s = String(v);
  return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** rows: array objek; cols: [[header, key|fn]] */
export function toCsv(rows, cols) {
  const head = cols.map(([h]) => esc(h)).join(',');
  const body = rows.map((r) => cols.map(([, k]) => esc(typeof k === 'function' ? k(r) : r[k])).join(','));
  return [head, ...body].join('\r\n');
}
