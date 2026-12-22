// Auswertungen über alle beendeten Spiele: Verlauf, Doppel, Rekorde, Direktvergleich
import { D, sortedMatches } from './store.js';
import { replay } from './x01.js';
import { isBot, isCricket } from './match.js';

// Kurze Spiele (z. B. 101) verzerren den Average und zählen nicht für den Ø-Rekord
export const MIN_AVG_START = 301;

const idx = (m, id) => m.players.findIndex((p) => p.id === id);
const finished = () => sortedMatches().filter((m) => m.result).reverse();
const chrono = () => finished().filter((m) => !isCricket(m)); // nur X01

// Spiele eines Spielers, älteste zuerst; start = nur diese Startpunktzahl
export function matchesOf(id, start = null) {
  return chrono().filter((m) => idx(m, id) >= 0 && (!start || m.config.start === start));
}

export function startsOf(id) {
  return [...new Set(matchesOf(id).map((m) => m.config.start))].sort((a, b) => a - b);
}

// Häufigste Startpunktzahl
export function mainStart(list) {
  const c = new Map();
  for (const m of list) c.set(m.config.start, (c.get(m.config.start) || 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? null;
}

// Summiert die Statistik eines Spielers über eine Liste von Spielen
export function aggregate(list, id) {
  const s = {
    matches: 0, multi: 0, wins: 0, darts: 0, points: 0, f9Darts: 0, f9Points: 0, attempts: 0, checkouts: 0,
    highFinish: 0, highTurn: 0, bestLeg: null, t100: 0, t140: 0, t180: 0, legsWon: 0, legsPlayed: 0,
  };
  // Bestes Leg ist nur bei gleicher Startpunktzahl vergleichbar
  s.legStart = mainStart(list);
  for (const m of list) {
    const i = idx(m, id);
    const x = m.result.stats[i];
    s.matches++;
    if (m.players.length > 1) {
      s.multi++;
      if (m.result.winner === i) s.wins++;
    }
    for (const k of ['darts', 'points', 'f9Darts', 'f9Points', 'attempts', 'checkouts', 't100', 't140', 't180', 'legsWon', 'legsPlayed']) s[k] += x[k];
    s.highFinish = Math.max(s.highFinish, x.highFinish);
    s.highTurn = Math.max(s.highTurn, x.highTurn);
    if (m.config.start === s.legStart && x.bestLeg != null && (s.bestLeg == null || x.bestLeg < s.bestLeg)) s.bestLeg = x.bestLeg;
  }
  s.avg = s.darts ? (s.points / s.darts) * 3 : null;
  s.f9 = s.f9Darts ? (s.f9Points / s.f9Darts) * 3 : null;
  return s;
}

// ---------- Verlauf ----------
const METRIC = {
  avg: (x) => [x.points * 3, x.darts],
  f9: (x) => [x.f9Points * 3, x.f9Darts],
  co: (x) => [x.checkouts * 100, x.attempts],
};

function bucketKey(iso, group) {
  const d = new Date(iso);
  if (group === 'month') return +new Date(d.getFullYear(), d.getMonth(), 1);
  return +new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)); // Montag
}

// [{ t: Zeitpunkt, y: Wert, n: Anzahl Spiele }], group: match | week | month
export function trend(list, id, metric, group) {
  const buckets = new Map();
  list.forEach((m, i) => {
    const [a, b] = METRIC[metric](m.result.stats[idx(m, id)]);
    if (!b) return;
    const key = group === 'match' ? i : bucketKey(m.finished, group);
    const x = buckets.get(key) || { t: group === 'match' ? +new Date(m.finished) : key, a: 0, b: 0, n: 0 };
    x.a += a; x.b += b; x.n++;
    buckets.set(key, x);
  });
  return [...buckets.values()].map((x) => ({ t: x.t, y: x.a / x.b, n: x.n }));
}

// ---------- Doppel ----------
const cache = new WeakMap();

// Versuche und Treffer je Doppel für jeden Spieler eines Spiels (nur Double Out)
function matchDoubles(m) {
  const c = cache.get(m);
  if (c && c.finished === m.finished) return c.data;
  const data = m.players.map(() => ({}));
  if (m.config.outMode === 'double') {
    for (const leg of replay(m).legs) {
      for (const t of leg.turns) {
        t.darts.forEach((d, k) => {
          if (!d.att) return;
          // Bei Rest 50 stellen viele erst: nur Würfe aufs Bull bzw. der letzte Dart zählen
          if (d.rest === 50 && d.n !== 25 && k < 2) return;
          const n = d.rest === 50 ? 25 : d.rest / 2;
          const x = (data[t.p][n] ??= { att: 0, hit: 0 });
          x.att++;
          if (t.checkout && k === t.darts.length - 1) x.hit++;
        });
      }
    }
  }
  cache.set(m, { finished: m.finished, data });
  return data;
}

// [{ n, att, hit, pct }], meistgespielte zuerst
export function doubles(list, id) {
  const sum = {};
  for (const m of list) {
    for (const [n, x] of Object.entries(matchDoubles(m)[idx(m, id)])) {
      const s = (sum[n] ??= { n: Number(n), att: 0, hit: 0 });
      s.att += x.att;
      s.hit += x.hit;
    }
  }
  return Object.values(sum).map((x) => ({ ...x, pct: (x.hit / x.att) * 100 })).sort((a, b) => b.att - a.att || b.pct - a.pct);
}

// ---------- Rekorde ----------
// { finish, turn, avg, t180: {v, m} | null, legs: { [start]: {v, m} } }
export function bests(list, id, anyStart = false) {
  const r = { finish: null, turn: null, avg: null, t180: null, legs: {} };
  const up = (k, v, m) => { if (v && (!r[k] || v > r[k].v)) r[k] = { v, m }; };
  for (const m of list) {
    const x = m.result.stats[idx(m, id)];
    up('finish', x.highFinish, m);
    up('turn', x.highTurn, m);
    up('t180', x.t180, m);
    if (anyStart || m.config.start >= MIN_AVG_START) up('avg', x.avg, m);
    const s = m.config.start;
    if (x.bestLeg != null && (!r.legs[s] || x.bestLeg < r.legs[s].v)) r.legs[s] = { v: x.bestLeg, m };
  }
  return r;
}

// Persönliche Rekorde, die in diesem Spiel gebrochen wurden: [{ i, kind, v, old }]
export function newRecords(match) {
  const out = [];
  if (isCricket(match)) return out;
  const all = chrono();
  const before = all.slice(0, all.indexOf(match));
  match.players.forEach((p, i) => {
    if (isBot(p.id)) return;
    const prev = before.filter((m) => idx(m, p.id) >= 0);
    if (!prev.length) return;
    const b = bests(prev, p.id);
    const x = match.result.stats[i];
    const s = match.config.start;
    if (b.finish && x.highFinish > b.finish.v) out.push({ i, kind: 'finish', v: x.highFinish, old: b.finish.v });
    if (b.legs[s] && x.bestLeg != null && x.bestLeg < b.legs[s].v) out.push({ i, kind: 'leg', v: x.bestLeg, old: b.legs[s].v });
    if (b.turn && x.highTurn > b.turn.v) out.push({ i, kind: 'turn', v: x.highTurn, old: b.turn.v });
    if (b.avg && s >= MIN_AVG_START && x.avg > b.avg.v) out.push({ i, kind: 'avg', v: x.avg, old: b.avg.v });
  });
  return out;
}

// Bestenliste über alle Spieler: pro Kategorie die besten drei
export function leaderboard() {
  const rows = D.players.map((p) => ({ p, b: bests(matchesOf(p.id), p.id) }));
  const top = (get, dir = -1) => rows.map(({ p, b }) => ({ p, ...get(b) })).filter((x) => x.v != null)
    .sort((a, b) => dir * (a.v - b.v) || a.m.finished.localeCompare(b.m.finished)).slice(0, 3);
  const starts = [...new Set(rows.flatMap(({ b }) => Object.keys(b.legs).map(Number)))].sort((a, b) => b - a);
  return [
    { kind: 'finish', top: top((b) => b.finish) },
    { kind: 'avg', top: top((b) => b.avg) },
    { kind: 'turn', top: top((b) => b.turn) },
    { kind: 't180', top: top((b) => b.t180) },
    { kind: 'mpr', top: D.players.map((p) => ({ p, ...cricketStats(p.id).best })).filter((x) => x.v != null).sort((a, b) => b.v - a.v).slice(0, 3) },
    ...starts.map((s) => ({ kind: 'leg', start: s, top: top((b) => b.legs[s], 1) })),
  ].filter((c) => c.top.length);
}

// ---------- Cricket ----------
export function cricketStats(id) {
  const s = { matches: 0, multi: 0, wins: 0, darts: 0, marks: 0, bestRound: 0, m5: 0, m9: 0, legsWon: 0, legsPlayed: 0, best: null };
  for (const m of finished()) {
    const i = idx(m, id);
    if (i < 0 || !isCricket(m)) continue;
    const x = m.result.stats[i];
    s.matches++;
    if (m.players.length > 1) { s.multi++; if (m.result.winner === i) s.wins++; }
    for (const k of ['darts', 'marks', 'm5', 'm9', 'legsWon', 'legsPlayed']) s[k] += x[k];
    s.bestRound = Math.max(s.bestRound, x.bestRound);
    if (x.mpr && (!s.best || x.mpr > s.best.v)) s.best = { v: x.mpr, m };
  }
  s.mpr = s.darts ? (s.marks / s.darts) * 3 : null;
  return s;
}

// ---------- Direktvergleich (nur Spiele zu zweit) ----------
export function duels(a, b) {
  return matchesOf(a).filter((m) => m.players.length === 2 && idx(m, b) >= 0);
}

// Bilanz gegen jeden Gegner: [{ mp, games, wins }], häufigste zuerst
export function opponents(id) {
  const r = new Map();
  for (const m of matchesOf(id)) {
    if (m.players.length !== 2) continue;
    const i = idx(m, id);
    const mp = m.players[1 - i];
    const x = r.get(mp.id) || { games: 0, wins: 0 };
    x.mp = mp;
    x.games++;
    if (m.result.winner === i) x.wins++;
    r.set(mp.id, x);
  }
  return [...r.values()].sort((x, y) => y.games - x.games);
}
