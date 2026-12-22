// X01-Spiellogik. Ein Match speichert nur die geworfenen Darts in Reihenfolge;
// der Spielstand wird daraus jedes Mal neu berechnet ("replay"). Dadurch ist
// Rückgängig trivial (letzten Dart entfernen) und der Stand immer konsistent.
//
// Dart: { n: 0–20 oder 25, m: 0 (daneben), 1 (Single), 2 (Double), 3 (Triple) }

import { VARIANTS } from './cricket.js';

export const IN_MODES = { single: 'Single In', double: 'Double In', master: 'Master In' };
export const OUT_MODES = { double: 'Double Out', single: 'Single Out', master: 'Master Out' };

export const dartValue = (d) => d.n * d.m;

export function dartLabel(d) {
  if (!d || !d.m) return '0';
  if (d.n === 25) return d.m === 2 ? 'Bull' : '25';
  return (d.m === 3 ? 'T' : d.m === 2 ? 'D' : '') + d.n;
}

// Erfüllt der Dart die Bedingung für Double/Master In bzw. Out?
export function dartFits(d, mode) {
  if (!d.m) return false;
  if (mode === 'double') return d.m === 2;
  if (mode === 'master') return d.m >= 2;
  return true;
}

// Rest, bei dem man mit einem Dart auschecken könnte (für die Doppelquote)
const ONE_DART = {};
for (const mode of Object.keys(OUT_MODES)) {
  const s = new Set();
  for (let n = 1; n <= 20; n++) for (let m = 1; m <= 3; m++) if (dartFits({ n, m }, mode)) s.add(n * m);
  for (let m = 1; m <= 2; m++) if (dartFits({ n: 25, m }, mode)) s.add(25 * m);
  ONE_DART[mode] = s;
}
export const isOneDartFinish = (rest, outMode) => ONE_DART[outMode].has(rest);

// Rest, mit dem man nicht mehr fertig werden kann
const deadRest = (rest, outMode) => rest < 0 || (rest === 1 && outMode !== 'single');

export function formatLabel(c) {
  const legs = `${c.legs} ${c.legs === 1 ? 'Leg' : 'Legs'}`;
  const sets = c.sets > 1 ? `First to ${c.sets} Sets (je ${legs})` : `First to ${legs}`;
  return sets;
}

export function configLabel(c) {
  if (c.game === 'cricket') return `Cricket · ${VARIANTS[c.variant]}`;
  const parts = [String(c.start)];
  if (c.inMode !== 'single') parts.push(IN_MODES[c.inMode]);
  parts.push(OUT_MODES[c.outMode]);
  return parts.join(' · ');
}

/**
 * Berechnet den kompletten Spielstand aus match.darts.
 * match: { config: { start, inMode, outMode, legs, sets }, players: [{id,name}], darts: [], firstStarter? }
 */
export function replay(match) {
  const c = match.config;
  const n = match.players.length;
  const first = match.firstStarter || 0;
  const setsWon = Array(n).fill(0);
  let legsWon = Array(n).fill(0); // im aktuellen Set
  const legs = [];
  let setNo = 0;
  let leg = null;
  let turn = null;
  let winner = null;

  const startLeg = () => {
    // Anwurf wechselt mit jedem Leg; bei Sets wechselt zusätzlich der Anwurf pro Set
    const legInSet = legsWon.reduce((a, b) => a + b, 0);
    const starter = c.sets > 1 ? (first + setNo + legInSet) % n : (first + legs.length) % n;
    leg = {
      set: setNo,
      starter,
      rest: Array(n).fill(c.start),
      opened: Array(n).fill(c.inMode === 'single'),
      turns: [],
      winner: null,
    };
    legs.push(leg);
    newTurn(starter);
  };

  const newTurn = (p) => {
    turn = { p, darts: [], before: leg.rest[p], rest: leg.rest[p], opened: leg.opened[p], points: 0, bust: false, checkout: false, attempts: 0 };
    leg.turns.push(turn);
  };

  startLeg();

  for (const d of match.darts) {
    if (winner != null) break;
    const p = turn.p;
    const dart = { n: d.n, m: d.m };
    // Doppelversuch: Rest war mit genau diesem Dart auscheckbar
    if (turn.opened && isOneDartFinish(turn.rest, c.outMode)) {
      dart.att = true;
      dart.rest = turn.rest;
      turn.attempts++;
    }
    let counts = turn.opened;
    if (!counts && dartFits(dart, c.inMode)) {
      turn.opened = true;
      counts = true;
    }
    turn.darts.push(dart);
    if (counts) {
      const after = turn.rest - dartValue(dart);
      if (deadRest(after, c.outMode) || (after === 0 && !dartFits(dart, c.outMode))) {
        turn.bust = true;
      } else {
        turn.rest = after;
        if (after === 0) turn.checkout = true;
      }
    } else {
      dart.dead = true; // zählt nicht (noch nicht eröffnet)
    }

    if (turn.bust || turn.checkout || turn.darts.length === 3) {
      // Aufnahme abschließen
      if (turn.bust) {
        turn.rest = turn.before;
        turn.points = 0;
      } else {
        turn.points = turn.before - turn.rest;
        leg.rest[p] = turn.rest;
        leg.opened[p] = turn.opened;
      }
      turn.done = true;
      if (turn.checkout) {
        leg.winner = p;
        legsWon[p]++;
        if (legsWon[p] >= c.legs) {
          if (c.sets > 1) {
            setsWon[p]++;
            if (setsWon[p] >= c.sets) winner = p;
            else { setNo++; legsWon = Array(n).fill(0); }
          } else {
            winner = p;
          }
        }
        if (winner == null) startLeg();
      } else {
        newTurn((p + 1) % n);
      }
    }
  }

  return {
    legs,
    leg,
    turn,
    setsWon,
    legsWon,
    winner,
    // Live-Rest inkl. laufender Aufnahme
    rest: leg.rest.map((r, i) => (i === turn.p && winner == null ? turn.rest : r)),
    dartsLeft: 3 - turn.darts.length,
  };
}

// Statistik eines Spielers über alle Legs eines (wiedergegebenen) Matches
export function playerStats(state, p) {
  const s = {
    darts: 0, points: 0, f9Darts: 0, f9Points: 0,
    attempts: 0, checkouts: 0, highFinish: 0, bestLeg: null,
    t100: 0, t140: 0, t180: 0, highTurn: 0, legsWon: 0, legsPlayed: 0,
  };
  for (const leg of state.legs) {
    let k = 0;
    let legDarts = 0;
    let played = false;
    for (const t of leg.turns) {
      if (t.p !== p || !t.darts.length) continue;
      played = true;
      s.darts += t.darts.length;
      legDarts += t.darts.length;
      const pts = t.done ? t.points : t.before - t.rest;
      s.points += pts;
      if (k < 3) { s.f9Darts += t.darts.length; s.f9Points += pts; }
      k++;
      s.attempts += t.attempts;
      if (!t.done) continue;
      if (t.points > s.highTurn) s.highTurn = t.points;
      if (t.points === 180) s.t180++;
      else if (t.points >= 140) s.t140++;
      else if (t.points >= 100) s.t100++;
      if (t.checkout) {
        s.checkouts++;
        if (t.before > s.highFinish) s.highFinish = t.before;
      }
    }
    if (played && leg.winner != null) s.legsPlayed++;
    if (leg.winner === p) {
      s.legsWon++;
      if (s.bestLeg == null || legDarts < s.bestLeg) s.bestLeg = legDarts;
    }
  }
  s.avg = s.darts ? (s.points / s.darts) * 3 : null;
  s.f9 = s.f9Darts ? (s.f9Points / s.f9Darts) * 3 : null;
  return s;
}

// Darts und Punkte eines Spielers im laufenden Leg
export function legInfo(leg, p) {
  let darts = 0;
  let points = 0;
  let last = null;
  for (const t of leg.turns) {
    if (t.p !== p) continue;
    darts += t.darts.length;
    points += t.done ? t.points : t.before - t.rest;
    if (t.done) last = t;
  }
  return { darts, avg: darts ? (points / darts) * 3 : null, last };
}
