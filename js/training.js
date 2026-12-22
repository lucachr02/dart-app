// Trainingsspiele für einen Spieler. Gespeichert werden nur die Darts;
// replay() liefert Ziel, Stand und Ergebnis.
import { replay as replayX01 } from './x01.js';

export const TRAININGS = {
  clock: {
    name: 'Around the Clock',
    info: 'Triff der Reihe nach 1 bis 20 und dann das Bull. Je weniger Darts, desto besser.',
    opts: {
      ring: { label: 'Als Treffer zählt', values: [['any', 'Jedes Feld'], ['double', 'Double'], ['triple', 'Triple']], def: 'any' },
    },
    unit: 'Darts', lower: true,
  },
  bobs: {
    name: "Bob's 27",
    info: 'Doppeltraining: Du startest mit 27 Punkten und wirfst je 3 Darts auf D1 bis D20 und Bull. Jeder Treffer bringt den Wert des Doppels, ganz ohne Treffer wird er einmal abgezogen. Bei 0 oder weniger ist Schluss.',
    opts: {}, unit: 'Punkte', lower: false,
  },
  co121: {
    name: '121 Checkout',
    info: 'Checke 121 mit höchstens 9 Darts (Double Out). Geschafft: Das Ziel steigt um 1. Nicht geschafft: Es sinkt um 1, aber nie unter 121. Es zählt dein höchstes Finish.',
    opts: { rounds: { label: 'Versuche', values: [[5, '5'], [10, '10'], [20, '20']], def: 10 } },
    unit: '', lower: false,
  },
};

export const defaultOpts = (game) => Object.fromEntries(Object.entries(TRAININGS[game].opts).map(([k, o]) => [k, o.def]));

// Nur Ergebnisse mit gleichen Einstellungen sind vergleichbar
export const variantKey = (t) => `${t.game}|${Object.values(t.opts).join('|')}`;

export function optsLabel(game, opts) {
  return Object.entries(TRAININGS[game].opts).map(([k, o]) => {
    const v = o.values.find(([x]) => x === opts[k])?.[1];
    return k === 'rounds' ? `${v} Versuche` : v;
  }).join(' · ');
}

const TARGETS = [...Array.from({ length: 20 }, (_, i) => i + 1), 25];

export function replayTraining(t) {
  return { clock, bobs, co121 }[t.game](t);
}

// Darts bei clock/bobs: { h: 1 | 0 }
function clock({ darts, opts }) {
  const hits = darts.filter((d) => d.h).length;
  const done = hits >= TARGETS.length;
  const n = TARGETS[Math.min(hits, TARGETS.length - 1)];
  const pre = n === 25 ? '' : { any: '', double: 'D', triple: 'T' }[opts.ring];
  return {
    done, input: 'hit',
    target: n === 25 ? 'Bull' : pre + n,
    sub: `Ziel ${Math.min(hits + 1, 21)} von 21`,
    progress: hits / TARGETS.length,
    thrown: darts.slice(darts.length - (darts.length % 3)).map((d) => (d.h ? '✓' : '✗')),
    tiles: [['Darts', darts.length], ['Getroffen', hits], ['Quote', darts.length ? `${Math.round((hits / darts.length) * 100)} %` : '–']],
    result: { score: darts.length, complete: done },
  };
}

function bobs({ darts }) {
  let score = 27;
  let hits = 0;
  let round = 0;
  let done = false;
  for (; (round + 1) * 3 <= darts.length && !done; round++) {
    const h = darts.slice(round * 3, round * 3 + 3).filter((d) => d.h).length;
    const v = TARGETS[round] * 2;
    hits += h;
    score += h ? h * v : -v;
    if (score <= 0 || round === TARGETS.length - 1) done = true;
  }
  const n = TARGETS[Math.min(round, TARGETS.length - 1)];
  const cur = done ? [] : darts.slice(round * 3);
  return {
    done, input: 'hit',
    target: n === 25 ? 'Bull' : `D${n}`,
    sub: `Runde ${Math.min(round + 1, 21)} von 21 · ±${n * 2}`,
    progress: round / TARGETS.length,
    thrown: cur.map((d) => (d.h ? '✓' : '✗')),
    tiles: [['Punkte', score], ['Treffer', hits + cur.filter((d) => d.h).length], ['Darts', darts.length]],
    result: { score, complete: score > 0 && round === TARGETS.length, round },
  };
}

function co121({ darts, opts }) {
  let target = 121;
  let best = 0;
  let ok = 0;
  let k = 0; // Versuch
  let i = 0;
  let st = null;
  let visits = 0;
  // Jeder Versuch ist ein Mini-Leg mit höchstens drei Aufnahmen
  while (k < opts.rounds) {
    const part = [];
    st = null;
    visits = 0;
    let end = null;
    while (i < darts.length && end == null) {
      part.push(darts[i++]);
      st = replayX01({ config: { start: target, inMode: 'single', outMode: 'double', legs: 1, sets: 1 }, players: [{}], darts: part });
      if (st.winner != null) end = true;
      else {
        visits = st.leg.turns.filter((t) => t.done).length;
        if (visits >= 3) end = false;
      }
    }
    if (end == null) break;
    if (end) { best = Math.max(best, target); ok++; target++; } else target = Math.max(121, target - 1);
    k++;
    st = null;
    visits = 0;
  }
  const done = k >= opts.rounds;
  return {
    done, input: 'dart',
    target: st ? st.turn.rest : target,
    rest: st ? st.turn.rest : target,
    dartsLeft: st ? st.dartsLeft : 3,
    sub: `Versuch ${Math.min(k + 1, opts.rounds)} von ${opts.rounds} · Ziel ${target} · Aufnahme ${visits + 1} von 3`,
    progress: k / opts.rounds,
    thrown: st ? st.turn.darts : [],
    tiles: [['Geschafft', `${ok}/${k}`], ['Höchstes', best || '–'], ['Darts', darts.length]],
    result: { score: best, complete: done, ok },
  };
}
