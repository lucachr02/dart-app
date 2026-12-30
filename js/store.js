// Zentraler App-Zustand: Spieler, laufendes Spiel, beendete Spiele
import * as db from './db.js';
import { uid } from './util.js';
import { replayMatch, statsOf, isBot, botLevel } from './match.js';
import { planMerge } from './merge.js';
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
      last: { start: 501, inMode: 'single', outMode: 'double', legs: 3, sets: 1, playerIds: [], game: 'x01', variant: 'standard', train: { game: 'clock', playerId: null, opts: {} } },
      caller: 'off', // off oder Stimme aus caller.js
      // Entwurf für das nächste Turnier
      tour: null,
    },
    players: [],
    matches: [],
    tournaments: [],
    trainings: [],
    train: null, // laufendes Training
    active: null,
  };
}

export let D = null;

function migrate(d) {
  const def = defaultData();
  d.settings = { ...def.settings, ...(d.settings || {}) };
  d.settings.last = { ...def.settings.last, ...(d.settings.last || {}) };
  for (const k of ['players', 'matches', 'tournaments', 'trainings']) if (!Array.isArray(d[k])) d[k] = [];
  if (d.active === undefined) d.active = null;
  if (d.train === undefined) d.train = null;
  if (['en', 'de'].includes(d.settings.caller)) d.settings.caller = 'arthur'; // frühere Gerätestimmen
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

// Vorschau, was ein Backup beim Zusammenführen dazubringt
export const previewMerge = (d) => planMerge(D, migrate(d));

export function applyMerge(plan) {
  const newer = new Map(plan.updated.map((t) => [t.id, t]));
  D.players = [...D.players, ...plan.players];
  D.matches = [...D.matches, ...plan.matches];
  D.trainings = [...D.trainings, ...plan.trainings];
  D.tournaments = [...D.tournaments.map((t) => newer.get(t.id) || t), ...plan.tournaments];
  save();
  return flush();
}

export function isValidBackup(d) {
  return d && typeof d === 'object' && Array.isArray(d.players) && Array.isArray(d.matches) && d.settings;
}

// ---------- Spieler ----------
export function player(id) {
  if (isBot(id)) return { id, name: `Computer Ø${botLevel(id)}`, color: '#6b7280' };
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
  return `<span class="avatar ${size}" style="--c:${w.color}">${isBot(mp.id) ? '🤖' : initials(w.name).replace(/[<>&"]/g, '')}</span>`;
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
  const st = replayMatch(match);
  return {
    winner: st.winner,
    sets: st.setsWon,
    legs: match.players.map((_, i) => st.legs.filter((l) => l.winner === i).length),
    stats: match.players.map((_, i) => statsOf(match, st, i)),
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

// ---------- Training ----------
export function newTraining(game, opts, playerId) {
  D.train = { id: uid(), game, opts: { ...opts }, playerId, created: new Date().toISOString(), darts: [] };
  save();
}

export function finishTraining(result) {
  const t = D.train;
  t.finished = new Date().toISOString();
  t.result = result;
  D.trainings.push(t);
  D.train = null;
  save();
  return t;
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
