// Cricket: 15–20 und Bull je dreimal treffen ("schließen"). Aufbau wie x01.js:
// gespeichert werden nur die Darts, der Stand wird daraus berechnet.

export const NUMBERS = [20, 19, 18, 17, 16, 15, 25];

export const VARIANTS = {
  standard: 'Standard',
  cut: 'Cut-Throat',
  none: 'Ohne Punkte',
};

export const VARIANT_INFO = {
  standard: 'Treffer auf geschlossene Zahlen bringen dir Punkte, solange ein Gegner sie noch offen hat. Wer alles geschlossen und die meisten Punkte hat, gewinnt.',
  cut: 'Punkte gehen an alle Gegner, die die Zahl noch offen haben. Wer alles geschlossen und die wenigsten Punkte hat, gewinnt.',
  none: 'Es gibt keine Punkte: Wer zuerst alle Zahlen geschlossen hat, gewinnt.',
};

export function replay(match) {
  const c = match.config;
  const n = match.players.length;
  const first = match.firstStarter || 0;
  const legsWon = Array(n).fill(0);
  const legs = [];
  let leg = null;
  let turn = null;
  let winner = null;

  const newTurn = (p) => {
    turn = { p, darts: [], marks: 0, points: 0, done: false };
    leg.turns.push(turn);
  };
  const startLeg = () => {
    const starter = (first + legs.length) % n;
    leg = {
      set: 0,
      starter,
      marks: Array.from({ length: n }, () => Object.fromEntries(NUMBERS.map((x) => [x, 0]))),
      score: Array(n).fill(0),
      turns: [],
      winner: null,
    };
    legs.push(leg);
    newTurn(starter);
  };
  const closedAll = (p) => NUMBERS.every((x) => leg.marks[p][x] >= 3);
  const hasWon = (p) => closedAll(p) && (c.variant === 'none' || leg.score.every((s, i) => i === p ||
    (c.variant === 'cut' ? leg.score[p] <= s : leg.score[p] >= s)));

  startLeg();
  for (const d of match.darts) {
    if (winner != null) break;
    const p = turn.p;
    const dart = { n: d.n, m: d.m, marks: 0 };
    turn.darts.push(dart);
    if (d.m && NUMBERS.includes(d.n)) {
      const mine = leg.marks[p];
      const close = Math.min(d.m, 3 - mine[d.n]);
      mine[d.n] += close;
      dart.marks = close;
      const extra = d.m - close;
      const open = leg.marks.map((x, i) => i).filter((i) => i !== p && leg.marks[i][d.n] < 3);
      if (extra && open.length && c.variant !== 'none') {
        dart.marks += extra;
        turn.points += extra * d.n;
        if (c.variant === 'cut') for (const i of open) leg.score[i] += extra * d.n;
        else leg.score[p] += extra * d.n;
      }
      turn.marks += dart.marks;
    }
    // Beim Cut-Throat kann auch ein anderer Spieler durch diesen Dart gewinnen
    const w = hasWon(p) ? p : leg.score.findIndex((_, i) => hasWon(i));
    if (w >= 0) {
      turn.done = true;
      leg.winner = w;
      legsWon[w]++;
      if (legsWon[w] >= c.legs) winner = w;
      else startLeg();
    } else if (turn.darts.length === 3) {
      turn.done = true;
      newTurn((p + 1) % n);
    }
  }
  return { legs, leg, turn, legsWon, setsWon: Array(n).fill(0), winner, dartsLeft: 3 - turn.darts.length };
}

export function playerStats(state, p) {
  const s = { darts: 0, marks: 0, bestRound: 0, m5: 0, m9: 0, legsWon: 0, legsPlayed: 0, bestLeg: null };
  for (const leg of state.legs) {
    let darts = 0;
    for (const t of leg.turns) {
      if (t.p !== p) continue;
      darts += t.darts.length;
      s.marks += t.marks;
      if (t.marks > s.bestRound) s.bestRound = t.marks;
      if (t.marks === 9) s.m9++;
      if (t.marks >= 5) s.m5++;
    }
    s.darts += darts;
    if (darts && leg.winner != null) s.legsPlayed++;
    if (leg.winner === p) {
      s.legsWon++;
      if (s.bestLeg == null || darts < s.bestLeg) s.bestLeg = darts;
    }
  }
  s.mpr = s.darts ? (s.marks / s.darts) * 3 : null; // Marks per Round
  return s;
}
