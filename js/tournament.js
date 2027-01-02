// Turnierlogik: Liga, K.-o. (einfach/doppelt) und Gruppenphase mit K.-o.
// Ein Turnier speichert nur seine Spiele mit "Quellen" (fester Spieler, Sieger/
// Verlierer eines anderen Spiels, Platz X einer Gruppe) und die Ergebnisse.
// Wer in welchem Spiel steht, wird daraus jedes Mal berechnet (resolve).
import { uid, shuffle } from './util.js';

export const MODES = {
  league: 'Liga',
  ko: 'K.-o.-System',
  groups: 'Gruppen + K.-o.',
};

export const TIEBREAKERS = {
  diff: 'Leg-Differenz',
  h2h: 'Direkter Vergleich',
  won: 'Mehr gewonnene Legs',
  avg: 'Höherer Average',
};

export const ROUND_NAMES = {
  R128: '1/64-Finale', R64: '1/32-Finale', R32: 'Sechzehntelfinale', R16: 'Achtelfinale',
  QF: 'Viertelfinale', SF: 'Halbfinale', F: 'Finale',
  third: 'Spiel um Platz 3', lb: 'Verliererrunde', gf: 'Großes Finale',
};

const BYE = '__bye';
export const isBye = (p) => p === BYE;

export const GROUP_NAMES = 'ABCDEFGHIJKLMNOP';

const DEFAULT_FMT = { start: 501, inMode: 'single', outMode: 'double', legs: 2, sets: 1 };

export function defaultSettings(fmt = DEFAULT_FMT) {
  const f = { ...DEFAULT_FMT, ...fmt };
  return {
    mode: 'groups',
    // Gruppenphase / Liga
    groups: 2,
    rounds: 1, // 1 = Hinrunde, 2 = Hin- und Rückrunde, ...
    games: 0, // Liga: 0 = jeder gegen jeden, sonst feste Anzahl Spiele pro Spieler
    winPts: 2,
    lossPts: 0,
    tiebreak: ['diff', 'h2h', 'won', 'avg'],
    advance: 2, // pro Gruppe weiter
    playoffs: 0, // Liga: 0 = keine, sonst Anzahl
    // K.-o.
    seeding: 'random', // random | order | avg (auch für die Gruppeneinteilung)
    koPairing: 'cross', // cross | random (nach Gruppenphase)
    third: true,
    double: false,
    gfReset: true,
    // Spiele
    starter: 'first', // first | random
    formats: { group: { ...f }, ko: { ...f }, rounds: {} },
  };
}

// Schlüssel einer K.-o.-Runde nach Anzahl Spiele in der Runde
function roundKey(matchesInRound) {
  return { 1: 'F', 2: 'SF', 4: 'QF', 8: 'R16', 16: 'R32', 32: 'R64', 64: 'R128' }[matchesInRound] || `R${matchesInRound * 2}`;
}

export function nextPow2(n) {
  let s = 1;
  while (s < n) s *= 2;
  return Math.max(2, s);
}

// Setzpositionen im Turnierbaum: 1 gegen letzten, 2 trifft 1 erst im Finale ...
function seedOrder(size) {
  let o = [1];
  while (o.length < size) {
    const m = o.length * 2 + 1;
    o = o.flatMap((x) => [x, m - x]);
  }
  return o;
}

// Welche K.-o.-Runden entstehen bei n Teilnehmern? (für die Format-Einstellungen)
export function koRoundKeys(n, s) {
  if (n < 2) return [];
  const size = nextPow2(n);
  const keys = [];
  for (let c = size / 2; c >= 1; c /= 2) keys.push(roundKey(c));
  if (s.double && size >= 4) keys.push('lb', 'gf');
  else if (s.third && size >= 4) keys.push('third');
  return keys;
}

// Anzahl Teilnehmer der K.-o.-Phase
export function koSize(s, nPlayers) {
  if (s.mode === 'ko') return nPlayers;
  if (s.mode === 'league') return s.playoffs;
  return s.groups * s.advance;
}

// Gruppen gleichmäßig aufteilen
export function groupSizes(n, g) {
  return Array.from({ length: g }, (_, i) => Math.floor(n / g) + (i < n % g ? 1 : 0));
}

// Prüft die Einstellungen, liefert Fehlermeldung oder null
export function validate(s, n) {
  if (n < 2) return 'Mindestens 2 Spieler auswählen';
  if (s.mode === 'league' && s.games) {
    if (s.games > n - 1) return `Bei ${n} Spielern sind höchstens ${n - 1} Spiele pro Spieler möglich, sonst gibt es Paarungen doppelt`;
    if (n % 2 && s.games % 2) return `Bei ${n} Spielern gehen ${s.games} Spiele pro Spieler nicht für alle auf. Nimm eine gerade Anzahl oder einen Spieler mehr bzw. weniger.`;
  }
  if (s.mode === 'league' && s.playoffs && (s.playoffs > n || s.playoffs < 2)) return 'Zu wenige Spieler für diese Playoffs';
  if (s.mode === 'groups') {
    if (s.groups < 1) return 'Mindestens eine Gruppe';
    const min = Math.min(...groupSizes(n, s.groups));
    if (min < 2) return `Für ${s.groups} Gruppen braucht es mindestens ${s.groups * 2} Spieler`;
    if (s.advance > min) return `Höchstens ${min} pro Gruppe können weiterkommen`;
    if (s.groups * s.advance < 2) return 'Es müssen mindestens 2 Spieler weiterkommen';
  }
  if (s.mode === 'ko' && s.double && n < 3) return 'Doppel-K.-o. braucht mindestens 3 Spieler';
  return null;
}

// Jeder gegen jeden (Kreis-Methode), "rounds" Durchgänge mit wechselndem Anwurf
function roundRobin(ids, rounds) {
  const list = [...ids];
  if (list.length % 2) list.push(null);
  const n = list.length;
  const out = [];
  for (let leg = 0; leg < rounds; leg++) {
    let arr = [...list];
    for (let r = 0; r < n - 1; r++) {
      for (let i = 0; i < n / 2; i++) {
        let a = arr[i];
        let b = arr[n - 1 - i];
        if (a == null || b == null) continue;
        if ((i === 0 && r % 2 === 1) !== (leg % 2 === 1)) [a, b] = [b, a];
        out.push({ round: leg * (n - 1) + r, a, b });
      }
      arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
    }
  }
  return out;
}

// Jeder hat genau k Spiele gegen k verschiedene, ausgeloste Gegner.
// Geht nur auf, wenn n * k gerade ist (siehe validate).
export function limitedRounds(ids, k) {
  const list = shuffle(ids);
  const n = list.length;
  let games = [];
  if (n % 2 === 0) {
    // k Spieltage der Kreis-Methode: an jedem spielt jeder genau einmal
    games = roundRobin(list, 1).filter((x) => x.round < k);
  } else {
    // Im Kreis spielt jeder gegen die k/2 Nächsten auf beiden Seiten; dann auf möglichst wenige Spieltage verteilen
    const pairs = [];
    for (let d = 1; d <= k / 2; d++) for (let i = 0; i < n; i++) pairs.push([list[i], list[(i + d) % n]]);
    let best = Infinity;
    for (let attempt = 0; attempt < 40 && best > k + 1; attempt++) {
      const days = [];
      const plan = shuffle(pairs).map(([a, b]) => {
        let r = days.findIndex((day) => !day.has(a) && !day.has(b));
        if (r < 0) r = days.push(new Set()) - 1;
        days[r].add(a).add(b);
        return { round: r, a, b };
      });
      if (days.length < best) { best = days.length; games = plan; }
    }
    games.sort((x, y) => x.round - y.round);
  }
  // Erstgenannter hat Anwurf: möglichst gleich oft
  const first = new Map(list.map((id) => [id, 0]));
  return games.map(({ round, a, b }) => {
    if (first.get(a) > first.get(b)) [a, b] = [b, a];
    first.set(a, first.get(a) + 1);
    return { round, a, b };
  });
}

/**
 * Erstellt ein Turnier.
 * entrants: [{id, name, color}] in Setzreihenfolge (Platz 1 = stärkster)
 */
export function createTournament(name, settings, entrants) {
  const s = JSON.parse(JSON.stringify(settings));
  const t = {
    id: uid(),
    name,
    created: new Date().toISOString(),
    settings: s,
    players: entrants.map((p) => ({ id: p.id, name: p.name, color: p.color })),
    groups: [],
    matches: [],
  };
  const ids = entrants.map((p) => p.id);
  const add = (m) => {
    const x = { id: uid(), result: null, ...m };
    t.matches.push(x);
    return x.id;
  };

  let koSources = null;

  if (s.mode === 'ko') {
    const order = s.seeding === 'random' ? shuffle(ids) : ids;
    koSources = order.map((p) => ({ p }));
  } else {
    const g = s.mode === 'league' ? 1 : s.groups;
    const groups = Array.from({ length: g }, () => []);
    if (s.seeding !== 'random') {
      // Schlangenlinie: 1→A, 2→B, 3→B, 4→A ...
      ids.forEach((id, i) => {
        const row = Math.floor(i / g);
        const col = i % g;
        groups[row % 2 ? g - 1 - col : col].push(id);
      });
    } else {
      shuffle(ids).forEach((id, i) => groups[i % g].push(id));
    }
    t.groups = groups.map((playerIds, i) => ({ name: g > 1 ? `Gruppe ${GROUP_NAMES[i]}` : 'Tabelle', playerIds }));
    groups.forEach((gids, gi) => {
      const plan = s.mode === 'league' && s.games ? limitedRounds(gids, s.games) : roundRobin(gids, s.rounds);
      for (const x of plan) add({ stage: 'group', group: gi, round: x.round, a: { p: x.a }, b: { p: x.b } });
    });
    const adv = s.mode === 'league' ? s.playoffs : s.advance;
    if (adv > 0 && g * adv >= 2) {
      // Setzliste: alle Gruppensieger, dann alle Zweiten ... → Erste treffen auf Zweite anderer Gruppen
      koSources = [];
      for (let r = 0; r < adv; r++) for (let gi = 0; gi < g; gi++) koSources.push({ rank: [gi, r] });
      if (s.koPairing === 'random') koSources = shuffle(koSources);
    }
  }

  if (koSources) buildBracket(t, koSources, add);
  return t;
}

// ---------- Liga vorzeitig beenden ----------

const koPlayed = (t) => t.matches.some((m) => m.stage !== 'group' && m.result);

// Kann die Liga jetzt in eine K.-o.-Phase übergehen? (auch nachträglich nach einer Liga ohne Playoffs)
export function canStartKo(t) {
  if (t.settings.mode !== 'league' || t.cut || koPlayed(t)) return false;
  const league = t.matches.filter((m) => m.stage === 'group');
  return league.some((m) => m.result) && (league.some((m) => !m.result) || league.length === t.matches.length);
}

// Tabelle, wie sie bei einem Abbruch jetzt gelten würde
export const cutStandings = (t) => standings({ ...t, cut: true }, 0);

// Offene Ligaspiele entfallen, die besten "size" spielen K.-o. weiter. opts: { fmt, third }
export function startKo(t, size, opts) {
  const s = t.settings;
  const hadKo = s.playoffs > 0;
  const gone = (m) => m.stage !== 'group' || !m.result;
  t.cut = { matches: t.matches.filter(gone), settings: JSON.parse(JSON.stringify(s)) };
  t.matches = t.matches.filter((m) => !gone(m));
  s.playoffs = size;
  s.formats.ko = { ...opts.fmt };
  s.third = opts.third;
  // Ohne geplante Playoffs waren diese Optionen nie sichtbar
  if (!hadKo) { s.double = false; s.formats.rounds = {}; }
  const sources = Array.from({ length: size }, (_, r) => ({ rank: [0, r] }));
  buildBracket(t, sources, (m) => {
    const x = { id: uid(), result: null, ...m };
    t.matches.push(x);
    return x.id;
  });
}

// Rückgängig, solange kein K.-o.-Spiel gespielt ist
export const canResumeLeague = (t) => !!t.cut && !koPlayed(t);

export function resumeLeague(t) {
  t.matches = [...t.matches.filter((m) => m.stage === 'group'), ...t.cut.matches];
  t.settings = t.cut.settings;
  delete t.cut;
}

function buildBracket(t, sources, add) {
  const s = t.settings;
  const size = nextPow2(sources.length);
  const k = Math.log2(size);
  const slots = seedOrder(size).map((seed) => sources[seed - 1] || { bye: true });
  const W = [];
  for (let r = 0; r < k; r++) {
    const cnt = size / 2 ** (r + 1);
    const key = roundKey(cnt);
    W.push([]);
    for (let i = 0; i < cnt; i++) {
      const a = r === 0 ? slots[2 * i] : { winnerOf: W[r - 1][2 * i] };
      const b = r === 0 ? slots[2 * i + 1] : { winnerOf: W[r - 1][2 * i + 1] };
      W[r].push(add({ stage: 'wb', round: r, idx: i, key, a, b }));
    }
  }
  if (s.double && size >= 4) {
    let prev = [];
    let lr = 0;
    for (let i = 0; i < W[0].length / 2; i++) {
      prev.push(add({ stage: 'lb', round: lr, idx: i, key: 'lb', a: { loserOf: W[0][2 * i] }, b: { loserOf: W[0][2 * i + 1] } }));
    }
    for (let r = 1; r < k; r++) {
      lr++;
      const losers = r % 2 ? [...W[r]].reverse() : W[r];
      const drop = prev.map((w, i) => add({ stage: 'lb', round: lr, idx: i, key: 'lb', a: { winnerOf: w }, b: { loserOf: losers[i] } }));
      prev = drop;
      if (r < k - 1) {
        lr++;
        const next = [];
        for (let i = 0; i < drop.length / 2; i++) next.push(add({ stage: 'lb', round: lr, idx: i, key: 'lb', a: { winnerOf: drop[2 * i] }, b: { winnerOf: drop[2 * i + 1] } }));
        prev = next;
      }
    }
    const wf = W[k - 1][0];
    const lf = prev[0];
    const gf = add({ stage: 'gf', round: 0, idx: 0, key: 'gf', a: { winnerOf: wf }, b: { winnerOf: lf } });
    if (s.gfReset) add({ stage: 'gf', round: 1, idx: 0, key: 'gf', a: { winnerOf: wf }, b: { winnerOf: lf }, cond: gf });
  } else if (s.third && size >= 4) {
    const sf = W[k - 2];
    add({ stage: 'third', round: 0, idx: 0, key: 'third', a: { loserOf: sf[0] }, b: { loserOf: sf[1] } });
  }
}

// ---------- Auswertung ----------

const STAGE_ORDER = { group: 0, wb: 1, lb: 1, third: 2, gf: 3 };

// Berechnet für jedes Spiel die Spieler und den Zustand
// state: wait (Gegner offen) | ready (spielbar) | done | walk (Freilos) | skip (entfällt)
export function resolve(t) {
  const byId = new Map(t.matches.map((m) => [m.id, m]));
  const res = new Map();
  let groupDone = null;
  let tables = null;

  const groupsComplete = () => {
    if (groupDone == null) groupDone = t.matches.filter((m) => m.stage === 'group').every((m) => m.result);
    return groupDone;
  };

  const val = (src) => {
    if (!src || src.bye) return BYE;
    if (src.p) return src.p;
    if (src.winnerOf || src.loserOf) {
      const r = get(src.winnerOf || src.loserOf);
      if (r.state !== 'done' && r.state !== 'walk') return undefined;
      return src.winnerOf ? r.winner : r.loser;
    }
    if (src.rank) {
      if (!groupsComplete()) return undefined;
      if (!tables) tables = t.groups.map((_, gi) => standings(t, gi));
      return tables[src.rank[0]][src.rank[1]]?.id ?? BYE;
    }
    return BYE;
  };

  function get(id) {
    if (res.has(id)) return res.get(id);
    const m = byId.get(id);
    const r = { m, a: val(m.a), b: val(m.b), state: 'wait', winner: null, loser: null };
    res.set(id, r);
    if (m.cond) {
      const c = get(m.cond);
      if (c.state !== 'done' && c.state !== 'walk') { r.state = 'wait'; return r; }
      // Entscheidungsspiel nur, wenn der Sieger der Verliererrunde das erste Finale gewinnt
      if (c.winnerSide !== 'b') { r.state = 'skip'; return r; }
    }
    if (r.a === BYE || r.b === BYE) {
      if (r.a === BYE && r.b === BYE) {
        Object.assign(r, { state: 'walk', winner: BYE, loser: BYE });
      } else if (r.a === BYE && r.b !== undefined) {
        Object.assign(r, { state: 'walk', winner: r.b, loser: BYE, winnerSide: 'b' });
      } else if (r.b === BYE && r.a !== undefined) {
        Object.assign(r, { state: 'walk', winner: r.a, loser: BYE, winnerSide: 'a' });
      }
      return r;
    }
    if (r.a === undefined || r.b === undefined) return r;
    if (m.result) {
      r.state = 'done';
      r.winnerSide = m.result.winner;
      r.winner = m.result.winner === 'a' ? r.a : r.b;
      r.loser = m.result.winner === 'a' ? r.b : r.a;
    } else r.state = 'ready';
    return r;
  }

  for (const m of t.matches) get(m.id);
  return res;
}

// Tabelle einer Gruppe, sortiert nach Punkten und den gewählten Tiebreakern
export function standings(t, gi) {
  const s = t.settings;
  const rows = new Map(t.groups[gi].playerIds.map((id, seed) => [id, {
    id, seed, played: 0, won: 0, lost: 0, legsFor: 0, legsAgainst: 0, setsFor: 0, setsAgainst: 0, pts: 0, points: 0, darts: 0,
  }]));
  const games = t.matches.filter((m) => m.stage === 'group' && m.group === gi && m.result);
  const useSets = s.formats.group.sets > 1;
  for (const m of games) {
    const r = m.result;
    const A = rows.get(m.a.p);
    const B = rows.get(m.b.p);
    for (const [X, me, other] of [[A, 0, 1], [B, 1, 0]]) {
      X.played++;
      const win = (r.winner === 'a') === (me === 0);
      if (win) { X.won++; X.pts += s.winPts; } else { X.lost++; X.pts += s.lossPts; }
      X.legsFor += r.legs[me];
      X.legsAgainst += r.legs[other];
      if (r.sets) { X.setsFor += r.sets[me]; X.setsAgainst += r.sets[other]; }
      if (r.pd) { X.points += r.pd[me][0]; X.darts += r.pd[me][1]; }
    }
  }
  for (const x of rows.values()) {
    x.diff = useSets ? (x.setsFor - x.setsAgainst) * 1000 + (x.legsFor - x.legsAgainst) : x.legsFor - x.legsAgainst;
    x.avg = x.darts ? (x.points / x.darts) * 3 : 0;
  }

  // Direkter Vergleich: Punkte nur aus Spielen innerhalb der punktgleichen Gruppe
  const h2h = (list) => {
    const ids = new Set(list.map((x) => x.id));
    const p = new Map(list.map((x) => [x.id, 0]));
    let met = 0;
    for (const m of games) {
      if (!ids.has(m.a.p) || !ids.has(m.b.p)) continue;
      met++;
      const w = m.result.winner === 'a' ? m.a.p : m.b.p;
      p.set(w, p.get(w) + 1);
    }
    // Bei fester Spielanzahl oder verkürzter Liga nur fair, wenn alle Punktgleichen gegeneinander gespielt haben
    if (s.mode === 'league' && (s.games || t.cut) && met < (list.length * (list.length - 1)) / 2) return () => 0;
    return (x) => p.get(x.id);
  };
  const keyFn = { diff: () => (x) => x.diff, won: () => (x) => x.legsFor, avg: () => (x) => x.avg, h2h };

  const rank = (list, tbs) => {
    if (list.length < 2) return list;
    if (!tbs.length) return [...list].sort((a, b) => a.seed - b.seed);
    const f = keyFn[tbs[0]](list);
    const buckets = new Map();
    for (const x of list) {
      const k = f(x);
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(x);
    }
    return [...buckets.keys()].sort((a, b) => b - a).flatMap((k) => rank(buckets.get(k), tbs.slice(1)));
  };
  return rankByPoints([...rows.values()], (l) => rank(l, s.tiebreak));
}

function rankByPoints(list, tie) {
  const buckets = new Map();
  for (const x of list) {
    if (!buckets.has(x.pts)) buckets.set(x.pts, []);
    buckets.get(x.pts).push(x);
  }
  return [...buckets.keys()].sort((a, b) => b - a).flatMap((k) => tie(buckets.get(k)));
}

// Format (X01-Einstellungen) für ein Spiel
export function formatFor(t, m) {
  const f = t.settings.formats;
  if (m.stage === 'group') return f.group;
  return f.rounds[m.key] || f.ko;
}

// Lesbarer Name eines Spiels
export function matchLabel(t, m) {
  const s = t.settings;
  if (m.stage === 'group') {
    return `${t.groups.length > 1 ? `${t.groups[m.group].name} · ` : ''}Spieltag ${m.round + 1}`;
  }
  if (m.stage === 'wb') {
    const name = ROUND_NAMES[m.key] || m.key;
    const cnt = t.matches.filter((x) => x.stage === 'wb' && x.round === m.round).length;
    return (s.double ? `${name} (Gewinner)` : name) + (cnt > 1 ? ` ${m.idx + 1}` : '');
  }
  if (m.stage === 'lb') return `Verliererrunde ${m.round + 1}${t.matches.filter((x) => x.stage === 'lb' && x.round === m.round).length > 1 ? ` · Spiel ${m.idx + 1}` : ''}`;
  if (m.stage === 'gf') return m.round ? 'Großes Finale – Entscheidung' : 'Großes Finale';
  return ROUND_NAMES.third;
}

// Spiele sortiert in sinnvoller Reihenfolge; von Hand sortierte (t.order) zuerst
export function orderedMatches(t) {
  const pos = new Map((t.order || []).map((id, i) => [id, i]));
  const at = (m) => pos.get(m.id) ?? pos.size;
  return [...t.matches].sort((x, y) => at(x) - at(y) ||
    STAGE_ORDER[x.stage] - STAGE_ORDER[y.stage] || x.round - y.round ||
    (x.stage === 'lb') - (y.stage === 'lb') || (x.group ?? 0) - (y.group ?? 0) || (x.idx ?? 0) - (y.idx ?? 0));
}

export function isFinished(t, R = resolve(t)) {
  return [...R.values()].every((r) => r.state === 'done' || r.state === 'walk' || r.state === 'skip');
}

// Platzierungen: [{ place, ids: [] }]
export function placements(t, R = resolve(t)) {
  if (!isFinished(t, R)) return [];
  const real = (id) => id && !isBye(id);
  const last = (stage) => t.matches.filter((m) => m.stage === stage).map((m) => R.get(m.id)).filter((r) => r.state === 'done' || r.state === 'walk');
  const wb = t.matches.filter((m) => m.stage === 'wb');
  if (!wb.length) {
    // Reine Liga
    return standings(t, 0).map((x, i) => ({ place: i + 1, ids: [x.id] }));
  }
  const out = [];
  const gf = last('gf');
  const finalR = gf.length ? gf[gf.length - 1] : R.get(wb.find((m) => m.key === 'F').id);
  if (real(finalR.winner)) out.push({ place: 1, ids: [finalR.winner] });
  if (real(finalR.loser)) out.push({ place: 2, ids: [finalR.loser] });
  if (t.settings.double) {
    const lb = t.matches.filter((m) => m.stage === 'lb');
    const lf = lb.length && R.get(lb[lb.length - 1].id);
    if (lf && real(lf.loser)) out.push({ place: 3, ids: [lf.loser] });
  } else {
    const third = last('third')[0];
    if (third) {
      if (real(third.winner)) out.push({ place: 3, ids: [third.winner] });
      if (real(third.loser)) out.push({ place: 4, ids: [third.loser] });
    } else {
      const sf = wb.filter((m) => m.key === 'SF').map((m) => R.get(m.id).loser).filter(real);
      if (sf.length) out.push({ place: 3, ids: sf });
    }
  }
  return out;
}

// Darf ein Ergebnis zurückgenommen werden? (nur wenn Folgespiele noch nicht gespielt sind)
export function canClearResult(t, mid) {
  const R = resolve(t);
  const before = new Map([...R].map(([id, r]) => [id, `${r.a}|${r.b}|${r.state}`]));
  const m = t.matches.find((x) => x.id === mid);
  const saved = m.result;
  m.result = null;
  const R2 = resolve(t);
  m.result = saved;
  for (const x of t.matches) {
    if (x.id === mid || !x.result) continue;
    const r2 = R2.get(x.id);
    if (before.get(x.id) !== `${r2.a}|${r2.b}|${r2.state}` || r2.state !== 'done') return false;
  }
  return true;
}
