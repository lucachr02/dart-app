// Kleine Helfer: IDs, Escaping, Zahlen, Datum

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

// Zahl mit deutschem Komma, feste Nachkommastellen
export function fmtNum(n, dec = 2) {
  if (n == null || Number.isNaN(n) || !Number.isFinite(n)) return '–';
  return n.toFixed(dec).replace('.', ',');
}

export function fmtPct(part, total) {
  if (!total) return '–';
  return `${Math.round((part / total) * 1000) / 10} %`.replace('.', ',');
}

export const pad = (n) => String(n).padStart(2, '0');

export const WD_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const MONTHS_SHORT = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];

// "Mo, 14. Dez. · 19:30"
export function fmtDateTime(iso) {
  const d = new Date(iso);
  return `${WD_SHORT[d.getDay()]}, ${d.getDate()}. ${MONTHS_SHORT[d.getMonth()]} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fmtDate(iso) {
  const d = new Date(iso);
  return `${WD_SHORT[d.getDay()]}, ${d.getDate()}. ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

export const clone = (o) => JSON.parse(JSON.stringify(o));

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function vibrate(ms = 30) {
  try { navigator.vibrate && navigator.vibrate(ms); } catch { /* iOS: nicht unterstützt */ }
}
