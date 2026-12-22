// Wurfgewohnheiten eines Spielers, damit die Checkout-Wege zu ihm passen:
// Welche Zahl bespielt er beim Punkten (20, 19, 18, 17) und welche Doppel trifft er gut?
import { matchesOf } from './stats.js';
import { replay } from './x01.js';
import { isBot } from './match.js';

const MATCHES = 30; // nur die letzten Spiele, damit sich Umgewöhnung auswirkt
export const MIN_DARTS = 45; // so viele Treffer auf 17–20, bevor sich etwas ändert
export const MIN_DOUBLE = 5; // so viele Versuche auf ein Doppel, bevor es zählt
const NUMS = [20, 19, 18, 17];

// Zählt Treffer in der Punktephase (Rest über 170) und Doppelversuche in den Legs
function count(legs, p, doubleOut, into) {
  for (const leg of legs) {
    for (const t of leg.turns) {
      if (t.p !== p) continue;
      let rest = t.before;
      t.darts.forEach((d, k) => {
        if (!d.dead && rest > 170 && NUMS.includes(d.n) && d.m) into.nums[d.n] = (into.nums[d.n] || 0) + 1;
        if (!d.dead) rest -= d.n * d.m;
        // Bei Rest 50 zählt nur ein klarer Versuch aufs Bull (wie in stats.js)
        if (!doubleOut || !d.att || (d.rest === 50 && d.n !== 25 && k < 2)) return;
        const n = d.rest === 50 ? 25 : d.rest / 2;
        const x = (into.dbl[n] ??= { att: 0, hit: 0 });
        x.att++;
        if (t.checkout && k === t.darts.length - 1) x.hit++;
      });
    }
  }
}

const cache = new WeakMap(); // beendete Spiele ändern sich nicht mehr
function ofMatch(m) {
  const c = cache.get(m);
  if (c && c.finished === m.finished) return c.data;
  const legs = replay(m).legs;
  const data = m.players.map((_, p) => {
    const x = { nums: {}, dbl: {} };
    count(legs, p, m.config.outMode === 'double', x);
    return x;
  });
  cache.set(m, { finished: m.finished, data });
  return data;
}

// Ergebnis: { darts, main, share, dbl, bonus, double }. bonus (für die Hauptzahl) und
// double (Zu-/Abschlag je Doppel, kleiner = lieber) nutzt checkout.js.
// main, dbl und double sind null, solange zu wenig Daten da sind.
// live: { match, legs } nimmt die fertigen Legs des laufenden Spiels dazu.
export function habitsOf(id, live = null) {
  if (!id || isBot(id)) return null;
  const sum = { nums: {}, dbl: {} };
  for (const m of matchesOf(id).slice(-MATCHES)) {
    const x = ofMatch(m)[m.players.findIndex((p) => p.id === id)];
    for (const n in x.nums) sum.nums[n] = (sum.nums[n] || 0) + x.nums[n];
    for (const n in x.dbl) {
      const s = (sum.dbl[n] ??= { att: 0, hit: 0 });
      s.att += x.dbl[n].att;
      s.hit += x.dbl[n].hit;
    }
  }
  if (live) count(live.legs.filter((l) => l.winner != null), live.match.players.findIndex((p) => p.id === id), live.match.config.outMode === 'double', sum);

  const darts = Object.values(sum.nums).reduce((a, b) => a + b, 0);
  const share = (n) => (sum.nums[n] || 0) / darts;
  const h = { darts, main: null, share: 0, dbl: null, bonus: 0, double: null };
  if (darts >= MIN_DARTS) {
    for (const n of NUMS) if (share(n) > h.share) { h.share = share(n); h.main = n; }
    // Die normalen Wege laufen schon über die 20; andere Zahlen brauchen mehr Gewicht
    h.bonus = h.main === 20 ? 0.1 : Math.min(0.5, h.share * 0.7);
  }
  const tried = Object.entries(sum.dbl).filter(([, x]) => x.att >= MIN_DOUBLE);
  if (tried.length) {
    // Vergleich mit der eigenen Quote; wenige Versuche zählen entsprechend weniger
    const all = Object.values(sum.dbl).reduce((a, x) => ({ att: a.att + x.att, hit: a.hit + x.hit }), { att: 0, hit: 0 });
    const avg = all.hit / all.att;
    h.double = {};
    let top = 0;
    for (const [n, x] of tried) {
      const diff = (x.hit + 8 * avg) / (x.att + 8) - avg;
      h.double[n] = Math.max(-0.3, Math.min(0.3, -diff * 3));
      if (diff > top + 0.02) { top = diff; h.dbl = Number(n); }
    }
  }
  return h;
}
