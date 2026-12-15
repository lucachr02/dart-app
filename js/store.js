// Zentraler App-Zustand: Spieler, laufendes Spiel, beendete Spiele
import * as db from './db.js';
import { uid } from './util.js';
import { replay, playerStats } from './x01.js';
import { defaultSettings, isFinished, resolve, formatFor } from './tournament.js';

export const SCHEMA_VERSION = 1;

// Farben für Spieler-Avatare
export const COLORS = ['#e5484d', '#1f9d55', '#3b82f6', '#f59e0b', '#a855f7', '#06b6d4', '#ec4899', '#84cc16'];

export function defaultData() {
  return {
    version: SCHEMA_VERSION,
    settings: {
      theme: 'system',
      // Zuletzt gewählte Spieleinstellungen
      last: { start: 501, inMode: 'single', outMode: 'double', legs: 3, sets: 1, playerIds: [] },
      // Entwurf für das nächste Turnier
      tour: null,
    },
    players: [],
    matches: [],
    tournaments: [],
    active: null,
  };
}

export let D = null;

function migrate(d) {
  const def = defaultData();
  d.settings = { ...def.settings, ...(d.settings || {}) };
  d.settings.last = { ...def.settings.last, ...(d.settings.last || {}) };
  for (const k of ['players', 'matches', 'tournaments']) if (!Array.isArray(d[k])) d[k] = [];
  if (d.active === undefined) d.active = null;
  d.version = SCHEMA_VERSION;
  return d;
}

export async function load() {
  const d = await db.get('data');
  D = migrate(d || defaultData());
  // Laufendes Spiel wird zusätzlich sofort in localStorage gesichert,
  // falls die App direkt nach einem Wurf geschlossen wird.
  try {
    const la = JSON.parse(localStorage.getItem('da:active') || 'null');
    if (la && la.t > (D.savedAt || 0)) D.active = la.a;
  } catch { /* egal */ }
  try { navigator.storage?.persist?.(); } catch { /* egal */ }
}

let saveTimer = null;
export function save() {
  try { localStorage.setItem('da:active', JSON.stringify({ a: D.active, t: Date.now() })); } catch { /* voll */ }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 300);
}
export function flush() {
  clearTimeout(saveTimer);
  saveTimer = null;
  D.savedAt = Date.now();
  return db.set('data', D);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flush();
});
window.addEventListener('pagehide', flush);

export function replaceData(d) {
  D = migrate(d);
  return flush();
}

export function isValidBackup(d) {
  return d && typeof d === 'object' && Array.isArray(d.players) && Array.isArray(d.matches) && d.settings;
}

// ---------- Spieler ----------
export function player(id) {
  return D.players.find((p) => p.id === id);
}

export function addPlayer(name) {
  const used = new Set(D.players.map((p) => p.color));
  const color = COLORS.find((c) => !used.has(c)) || COLORS[D.players.length % COLORS.length];
  const p = { id: uid(), name: name.trim(), color, created: new Date().toISOString() };
  D.players.push(p);
  save();
  return p;
}

// Name/Farbe für Anzeige (auch für gelöschte Spieler aus alten Spielen)
export function who(mp) {
  const p = mp.id && player(mp.id);
  return { name: p ? p.name : mp.name, color: p ? p.color : mp.color || '#8b93a3' };
}

export function initials(name) {
  const parts = String(name).trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?';
}

export function avatar(mp, size = '') {
  const w = who(mp);
  return `<span class="avatar ${size}" style="--c:${w.color}">${initials(w.name).replace(/[<>&"]/g, '')}</span>`;
}

// ---------- Spiele ----------
export function newMatch(config, playerIds, fallback = []) {
  const players = playerIds.map((id) => {
    const p = player(id) || fallback.find((x) => x.id === id);
    return { id, name: p.name, color: p.color };
  });
  return {
    id: uid(),
    created: new Date().toISOString(),
    config: { ...config },
    players,
    darts: [],
    firstStarter: 0,
  };
}

// Kurzfassung des Ergebnisses für Verlauf und Spielerstatistik
export function summarize(match) {
  const st = replay(match);
  return {
    winner: st.winner,
    sets: st.setsWon,
    legs: match.players.map((_, i) => st.legs.filter((l) => l.winner === i).length),
    stats: match.players.map((_, i) => playerStats(st, i)),
  };
}

export function finishActive() {
  const m = D.active;
  m.finished = new Date().toISOString();
  m.result = summarize(m);
  D.matches.push(m);
  D.active = null;
  if (m.tournament) recordTournamentResult(m);
  save();
  return m;
}

// ---------- Turniere ----------
export function tournament(id) {
  return D.tournaments.find((t) => t.id === id);
}

export function tourDraft() {
  if (!D.settings.tour) {
    const l = D.settings.last;
    D.settings.tour = { name: '', playerIds: [], settings: defaultSettings({ start: l.start, inMode: l.inMode, outMode: l.outMode, legs: 2, sets: 1 }) };
  }
  return D.settings.tour;
}

// Ergebnis eines gespielten Matches ins Turnier übernehmen
function recordTournamentResult(m) {
  const t = tournament(m.tournament.id);
  const tm = t && t.matches.find((x) => x.id === m.tournament.mid);
  if (!tm || tm.result) return;
  const r = m.result;
  tm.result = {
    winner: r.winner === 0 ? 'a' : 'b',
    legs: r.legs,
    sets: m.config.sets > 1 ? r.sets : null,
    pd: r.stats.map((s) => [s.points, s.darts]),
    matchId: m.id,
  };
  updateTournamentStatus(t);
}

export function updateTournamentStatus(t) {
  if (isFinished(t)) t.finished = t.finished || new Date().toISOString();
  else delete t.finished;
}

// Turnierspiel starten (players[0] ist Seite a)
export function startTournamentMatch(t, mid) {
  const R = resolve(t);
  const r = R.get(mid);
  const tm = r.m;
  const nm = newMatch(formatFor(t, tm), [r.a, r.b], t.players);
  if (t.settings.starter === 'random') nm.firstStarter = Math.random() < 0.5 ? 0 : 1;
  nm.tournament = { id: t.id, mid };
  D.active = nm;
  save();
}

export function sortedMatches() {
  return [...D.matches].sort((a, b) => (b.finished || b.created).localeCompare(a.finished || a.created));
}

// Karriere-Statistik eines Spielers über alle beendeten Spiele
export function careerStats(id) {
  const s = {
    matches: 0, wins: 0, darts: 0, points: 0, f9Darts: 0, f9Points: 0, attempts: 0, checkouts: 0,
    highFinish: 0, bestLeg: null, t100: 0, t140: 0, t180: 0, legsWon: 0, legsPlayed: 0, bestAvg: null, highTurn: 0,
  };
  for (const m of D.matches) {
    const i = m.players.findIndex((p) => p.id === id);
    if (i < 0 || !m.result) continue;
    const x = m.result.stats[i];
    s.matches++;
    if (m.result.winner === i && m.players.length > 1) s.wins++;
    for (const k of ['darts', 'points', 'f9Darts', 'f9Points', 'attempts', 'checkouts', 't100', 't140', 't180', 'legsWon', 'legsPlayed']) s[k] += x[k];
    s.highFinish = Math.max(s.highFinish, x.highFinish);
    s.highTurn = Math.max(s.highTurn, x.highTurn);
    if (x.bestLeg != null && (s.bestLeg == null || x.bestLeg < s.bestLeg)) s.bestLeg = x.bestLeg;
    if (x.avg != null && (s.bestAvg == null || x.avg > s.bestAvg)) s.bestAvg = x.avg;
  }
  s.multi = D.matches.filter((m) => m.result && m.players.length > 1 && m.players.some((p) => p.id === id)).length;
  s.avg = s.darts ? (s.points / s.darts) * 3 : null;
  s.f9 = s.f9Darts ? (s.f9Points / s.f9Darts) * 3 : null;
  return s;
}
