import { DISHES } from '../data/master.js';

function lines(text, max = 16) {
  const words = text.split(' ');
  const out = [];
  let cur = '';
  words.forEach((w) => {
    if ((cur + ' ' + w).trim().length > max && cur) {
      out.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  });
  if (cur) out.push(cur);
  return out.slice(0, 3);
}

// Ilustrasi baki bersekat. Ukuran sekat bukan proporsi klinis.
const CELLS = [
  { key: 'pokok', label: 'Makanan pokok', x: 18, y: 18, w: 236, h: 254, fill: '#F3EBD7', ink: '#6b5a2e' },
  { key: 'lauk', label: 'Lauk', x: 266, y: 18, w: 196, h: 122, fill: '#F2DDD4', ink: '#7c3d2a' },
  { key: 'tambahan', label: 'Tambahan', x: 474, y: 18, w: 128, h: 122, fill: '#ECE4D6', ink: '#5d5240' },
  { key: 'sayur', label: 'Sayur', x: 266, y: 152, w: 196, h: 120, fill: '#DDE8D6', ink: '#2f5a33' },
  { key: 'buah', label: 'Buah', x: 474, y: 152, w: 128, h: 120, fill: '#F4E8C6', ink: '#6c5313' },
];

export default function Tray({ components, highlight = [] }) {
  return (
    <svg className="tray-svg" viewBox="0 0 620 290" role="img" aria-label={`Ilustrasi baki: ${CELLS.map((c) => `${c.label} ${components[c.key] ? DISHES[components[c.key]].name : 'tidak ada'}`).join(', ')}`}>
      <defs>
        <pattern id="empty-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="8" fill="#f7f6f1" />
          <line x1="0" y1="0" x2="0" y2="8" stroke="#e4e2da" strokeWidth="3" />
        </pattern>
      </defs>
      <rect x="4" y="4" width="612" height="282" rx="22" fill="#fff" stroke="#cfd6cd" strokeWidth="2" />
      <rect x="9" y="9" width="602" height="272" rx="18" fill="none" stroke="#eef0ea" strokeWidth="2" />
      {CELLS.map((c) => {
        const dish = components[c.key];
        const hl = highlight.includes(c.key);
        const name = dish ? DISHES[dish].name : 'Tidak ada';
        const ls = lines(name, c.w > 200 ? 22 : 15);
        const cy = c.y + c.h / 2 - (ls.length - 1) * 9 + 6;
        return (
          <g key={c.key}>
            <rect x={c.x} y={c.y} width={c.w} height={c.h} rx="14" fill={dish ? c.fill : 'url(#empty-hatch)'} stroke={hl ? '#b0392a' : 'rgba(0,0,0,0.05)'} strokeWidth={hl ? 2.5 : 1} />
            {dish && <rect x={c.x + 6} y={c.y + 6} width={c.w - 12} height="10" rx="5" fill="#fff" opacity="0.45" />}
            <text x={c.x + 14} y={c.y + 30} fontSize="11.5" fontWeight="600" fill={dish ? c.ink : '#9aa39f'} opacity="0.85">{c.label}</text>
            {ls.map((l, i) => (
              <text key={i} x={c.x + c.w / 2} y={cy + i * 18} textAnchor="middle" fontSize={c.key === 'pokok' ? 16 : 14} fontWeight="600" fill={dish ? '#25322E' : '#9aa39f'}>
                {l}
              </text>
            ))}
            {hl && (
              <text x={c.x + c.w - 12} y={c.y + 30} textAnchor="end" fontSize="11" fontWeight="700" fill="#b0392a">ALERGEN</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
