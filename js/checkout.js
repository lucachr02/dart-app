// Checkout-Vorschläge: kürzester Weg zum Finish mit den verbleibenden Darts.
// Bei gleich vielen Darts gewinnt der Weg mit den "angenehmsten" Feldern
// (T20/T19 zum Stellen, beliebte Doppel wie D20, D16, D18 zum Auschecken).
// Mit den Gewohnheiten eines Spielers (habits.js) verschieben sich diese Vorlieben.
import { dartFits, dartLabel } from './x01.js';

const ALL = [];
for (let n = 1; n <= 20; n++) for (let m = 1; m <= 3; m++) ALL.push({ n, m });
ALL.push({ n: 25, m: 1 }, { n: 25, m: 2 });

// Beliebte Doppel zuerst
const DOUBLE_PREF = [20, 16, 18, 12, 10, 8, 14, 6, 4, 2, 19, 17, 15, 13, 11, 9, 7, 5, 3, 1];

function setupCost(d) {
  if (d.n === 25) return d.m === 2 ? 3 : 2.2;
  if (d.m === 1) return d.n === 20 ? 0.9 : d.n < 5 ? 1.15 : 1;
  if (d.m === 3) return d.n === 20 ? 1.1 : d.n === 19 ? 1.2 : d.n === 18 ? 1.35 : d.n >= 15 ? 1.4 : 1.8;
  return 2.4; // Doppel zum Stellen vermeiden
}

function finishCost(d, outMode) {
  if (outMode === 'single') return setupCost(d) * 0.5;
  if (d.n === 25) return 1.2;
  if (d.m === 2) return DOUBLE_PREF.indexOf(d.n) * 0.08;
  return 1.6 + setupCost(d) * 0.2; // Triple-Finish (Master Out)
}

const caches = new WeakMap(); // je Gewohnheiten ein eigener Zwischenspeicher
const STANDARD = {};

// Liefert z. B. ['T20', 'T20', 'Bull'] oder null
export function suggestCheckout(rest, dartsLeft, outMode, habits = null) {
  if (rest < 2 && outMode !== 'single') return null;
  if (rest < 1 || rest > 180 || dartsLeft < 1) return null;
  const h = habits || STANDARD;
  if (!caches.has(h)) caches.set(h, new Map());
  const cache = caches.get(h);
  const finCost = (d) => finishCost(d, outMode) + ((d.m === 2 && outMode === 'double' && h.double?.[d.n]) || 0);
  // Reihenfolge: hohe Felder zuerst, die Hauptzahl des Spielers aber ganz vorne
  const lead = (d) => (h.main && d.m === 3 && d.n === h.main ? 1 : 0); // Hauptzahl gibt einmal Bonus
  const key = `${rest}|${dartsLeft}|${outMode}`;
  if (cache.has(key)) return cache.get(key);

  const finishers = ALL.filter((d) => dartFits(d, outMode));
  const byValue = new Map();
  for (const d of finishers) {
    const v = d.n * d.m;
    const c = finCost(d);
    if (!byValue.has(v) || byValue.get(v).c > c) byValue.set(v, { d, c });
  }
  const minRest = outMode === 'single' ? 1 : 2;

  let best = null;
  const consider = (setup, fin) => {
    const cost = setup.reduce((a, d) => a + setupCost(d), 0) + fin.c - (setup.some(lead) && (h.main !== 20 || setup.length > 1) ? h.bonus : 0);
    if (!best || cost < best.cost) best = { cost, darts: [...setup].sort((a, b) => lead(b) - lead(a) || b.n * b.m - a.n * a.m || b.m - a.m).concat(fin.d) };
  };

  for (let k = 1; k <= dartsLeft && !best; k++) {
    if (k === 1) {
      const f = byValue.get(rest);
      if (f) consider([], f);
    } else if (k === 2) {
      for (const a of ALL) {
        const r = rest - a.n * a.m;
        if (r < minRest) continue;
        const f = byValue.get(r);
        if (f) consider([a], f);
      }
    } else {
      for (const a of ALL) {
        const r1 = rest - a.n * a.m;
        if (r1 < minRest) continue;
        for (const b of ALL) {
          const r = r1 - b.n * b.m;
          if (r < minRest) continue;
          const f = byValue.get(r);
          if (f) consider([a, b], f);
        }
      }
    }
  }
  const res = best ? best.darts.map(dartLabel) : null;
  cache.set(key, res);
  return res;
}
