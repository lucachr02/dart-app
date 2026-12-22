// Computergegner: zielt auf ein Feld, der Wurf streut zufällig um den Zielpunkt.
import { suggestCheckout } from './checkout.js';
import { NUMBERS } from './cricket.js';

const RING = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

export const LEVELS = [20, 30, 40, 50, 60, 70, 80, 90, 100];
// Streuung in mm je Stärke, durch Simulation von 501 Double Out ermittelt
export const SIGMA = { 20: 43.5, 30: 28.5, 40: 20.7, 50: 16.4, 60: 13.4, 70: 11.2, 80: 9.3, 90: 7.7, 100: 6.5 };

function gauss() {
  return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
}

// Feld an Position x/y (mm, Mitte = Bull, y nach oben)
export function fieldAt(x, y) {
  const r = Math.hypot(x, y);
  if (r <= 6.35) return { n: 25, m: 2 };
  if (r <= 15.9) return { n: 25, m: 1 };
  if (r > 170) return { n: 0, m: 0 };
  const n = RING[Math.round(((Math.atan2(x, y) / (2 * Math.PI)) * 20 + 20)) % 20];
  return { n, m: r >= 162 ? 2 : r >= 99 && r <= 107 ? 3 : 1 };
}

export function throwAt({ n, m }, sigma) {
  let r = m === 3 ? 103 : m === 2 ? 166 : 134;
  if (n === 25) r = m === 2 ? 0 : 11;
  const a = n === 25 ? 0 : (RING.indexOf(n) / 20) * 2 * Math.PI;
  return fieldAt(r * Math.sin(a) + gauss() * sigma, r * Math.cos(a) + gauss() * sigma);
}

const parse = (l) => (l === 'Bull' ? { n: 25, m: 2 } : l === '25' ? { n: 25, m: 1 }
  : { n: Number(l.replace(/\D/g, '')), m: l[0] === 'T' ? 3 : l[0] === 'D' ? 2 : 1 });

function aimX01(st, c) {
  const t = st.turn;
  if (!t.opened) return { n: 20, m: 2 };
  const way = suggestCheckout(t.rest, st.dartsLeft, c.outMode) || suggestCheckout(t.rest, 3, c.outMode);
  return way ? parse(way[0]) : { n: 20, m: 3 };
}

function aimCricket(st, c) {
  const { leg, turn } = st;
  const p = turn.p;
  const mine = leg.marks[p];
  const others = leg.score.filter((_, i) => i !== p);
  const behind = c.variant === 'standard' ? leg.score[p] < Math.max(...others)
    : c.variant === 'cut' ? leg.score[p] > Math.min(...others) : false;
  const next = NUMBERS.find((x) => mine[x] < 3);
  const scoring = NUMBERS.find((x) => mine[x] >= 3 && leg.marks.some((k, i) => i !== p && k[x] < 3));
  const n = (behind && scoring) || next || scoring || 20;
  return { n, m: n === 25 ? 2 : 3 };
}

export function botDart(st, config, level) {
  const aim = config.game === 'cricket' ? aimCricket(st, config) : aimX01(st, config);
  return throwAt(aim, SIGMA[level]);
}
