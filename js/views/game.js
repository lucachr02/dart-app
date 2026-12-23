// Laufendes X01-Spiel: Scoreboard oben, Dart-für-Dart-Eingabe unten
import { D, save, who, avatar, finishActive, tournament } from '../store.js';
import { matchLabel } from '../tournament.js';
import { bests, matchesOf } from '../stats.js';
import { isBot, throwOrder, undoDart } from '../match.js';
import { enterGame, botPlayer, gameMenu } from '../play.js';
import { call, loadVoice } from '../caller.js';
import { go } from '../router.js';
import { sheet, toast, ICON_BACK, ICON_DOTS, ICON_UNDO } from '../ui.js';
import { esc, fmtNum, fmtPct, vibrate } from '../util.js';
import { replay, legInfo, playerStats, dartLabel, configLabel, formatLabel } from '../x01.js';
import { suggestCheckout } from '../checkout.js';
import { habitsOf } from '../habits.js';

export function gameView(root) {
  const m = D.active;
  if (!m) { go('#/', true); return; }
  const leave = enterGame();
  let mod = 1; // 1 Single, 2 Double, 3 Triple
  let st = replay(m);
  // Bisherige Bestwerte, um neue Rekorde sofort zu melden
  const prevBest = m.players.map((p) => bests(matchesOf(p.id), p.id));

  // Gewohnheiten je Spieler; pro Leg neu, damit Wege nicht mitten im Leg umspringen
  let habits = {};
  let habitsLegs = 0;
  const habitsFor = (p) => {
    if (habitsLegs !== st.legs.length) { habits = {}; habitsLegs = st.legs.length; }
    if (!(p in habits)) habits[p] = habitsOf(m.players[p].id, { match: m, legs: st.legs });
    return habits[p];
  };

  root.innerHTML = `
    <div class="game">
      <header class="game-head">
        <a class="icon-btn back" href="${m.tournament ? `#/tournament/${m.tournament.id}` : '#/'}" aria-label="Zurück">${ICON_BACK}</a>
        <div class="game-title" data-title></div>
        <button class="icon-btn" data-act="menu" aria-label="Menü">${ICON_DOTS}</button>
      </header>
      <div class="board n${Math.min(m.players.length, 5)}" data-board></div>
      <div class="turn" data-turn></div>
      <div class="keypad">
        <div class="kp-row three">
          <button class="kp mod" data-mod="2">Double</button>
          <button class="kp mod" data-mod="3">Triple</button>
          <button class="kp undo" data-act="undo">${ICON_UNDO}<span>Zurück</span></button>
        </div>
        <div class="kp-grid">
          ${Array.from({ length: 20 }, (_, i) => `<button class="kp num" data-n="${i + 1}">${i + 1}</button>`).join('')}
        </div>
        <div class="kp-row three">
          <button class="kp num" data-n="25" data-bull>25</button>
          <button class="kp num" data-n="25" data-m="2">Bull</button>
          <button class="kp miss" data-n="0">Daneben</button>
        </div>
      </div>
    </div>`;

  const $ = (s) => root.querySelector(s);

  const draw = () => {
    const c = m.config;
    const leg = st.leg;
    const legNo = st.legsWon.reduce((a, b) => a + b, 0) + 1;
    const tour = m.tournament && tournament(m.tournament.id);
    const tm = tour && tour.matches.find((x) => x.id === m.tournament.mid);
    $('[data-title]').innerHTML = `<b>${tm ? `🏆 ${esc(matchLabel(tour, tm))}` : esc(configLabel(c))}</b>
      <span>${c.sets > 1 ? `Set ${leg.set + 1} · ` : ''}Leg ${legNo} · ${esc(tm ? `${c.start} · ${formatLabel(c)}` : formatLabel(c))}</span>`;

    // Wer das Leg beginnt, steht vorne; danach in Wurfreihenfolge
    $('[data-board]').innerHTML = throwOrder(m.players, leg.starter).map((i) => {
      const mp = m.players[i];
      const info = legInfo(leg, i);
      const active = i === st.turn.p;
      const last = info.last;
      return `<div class="pc ${active ? 'active' : ''}">
        <div class="pc-top">${avatar(mp, 'xs')}<span class="pc-name">${esc(who(mp).name)}</span>
          ${leg.starter === i ? '<span class="pc-throw" title="Anwurf">●</span>' : ''}</div>
        <div class="pc-rest">${st.rest[i]}</div>
        <div class="pc-score">${c.sets > 1 ? `<span>Sets <b>${st.setsWon[i]}</b></span>` : ''}<span>Legs <b>${st.legsWon[i]}</b></span></div>
        <div class="pc-meta">Ø ${fmtNum(info.avg)} · ${info.darts} Darts</div>
        <div class="pc-last">${last ? (last.bust ? '<span class="bust">Bust</span>' : `Letzte: <b>${last.points}</b>`) : '&nbsp;'}</div>
      </div>`;
    }).join('');

    // Aktuelle Aufnahme + Checkout-Weg
    const t = st.turn;
    const slots = [0, 1, 2].map((k) => {
      const d = t.darts[k];
      return `<span class="slot ${d ? (d.dead ? 'dead' : 'filled') : ''} ${k === t.darts.length ? 'next' : ''}">${d ? dartLabel(d) : ''}</span>`;
    }).join('');
    let hint = '';
    if (!t.opened) hint = `<span class="muted">${c.inMode === 'double' ? 'Double' : 'Double oder Triple'} zum Eröffnen</span>`;
    else {
      const co = suggestCheckout(t.rest, st.dartsLeft, c.outMode, habitsFor(t.p));
      if (co) hint = `<span class="co">${co.map((x) => `<b>${x}</b>`).join('')}</span>`;
      else if (t.rest <= 170 && suggestCheckout(t.rest, 3, c.outMode)) hint = '<span class="muted">Kein Finish mit den restlichen Darts</span>';
    }
    $('[data-turn]').innerHTML = `
      <div class="turn-who">${esc(who(m.players[t.p]).name)}</div>
      <div class="slots">${slots}</div>
      <div class="turn-sum">${t.before - t.rest}</div>
      <div class="turn-hint">${hint}</div>`;

    root.querySelectorAll('[data-mod]').forEach((b) => b.classList.toggle('on', Number(b.dataset.mod) === mod));
    root.querySelector('[data-bull]').disabled = mod !== 1; // Double 25 = Bull-Taste
    root.querySelector('[data-act=undo]').disabled = !m.darts.length;
    root.querySelector('.keypad').dataset.mod = mod;
    bot.next(st);
  };

  // Hat der Leg-Gewinner sein höchstes Finish oder bestes Leg verbessert?
  const legRecords = (before, leg, finish) => {
    const p = leg.winner;
    const now = playerStats(before, p); // Bestwerte aus früheren Legs dieses Spiels
    const b = prevBest[p];
    const out = [];
    if (isBot(m.players[p].id)) return out;
    if (b.finish && finish > Math.max(b.finish.v, now.highFinish)) out.push(`höchstes Finish ${finish}`);
    const old = b.legs[m.config.start];
    const darts = legInfo(leg, p).darts;
    if (old && darts < Math.min(old.v, now.bestLeg ?? Infinity)) out.push(`bestes Leg ${darts} Darts`);
    return out;
  };

  const throwDart = (n, mul) => {
    const before = st;
    m.darts.push({ n, m: mul });
    st = replay(m);
    mod = 1;
    vibrate(15);
    // Ereignisse melden
    const legsBefore = before.legs.length;
    const lastLeg = st.legs[legsBefore - 1];
    const t = lastLeg.turns[before.leg.turns.length - 1]; // Aufnahme, in die geworfen wurde
    if (st.winner != null) {
      call(['match']);
      save();
      const fin = finishActive();
      go(`#/match/${fin.id}/won`);
      return;
    }
    if (st.legs.length > legsBefore) {
      const w = who(m.players[lastLeg.winner]).name;
      const ct = lastLeg.turns[lastLeg.turns.length - 1];
      const setWon = lastLeg.set !== st.leg.set;
      call(setWon ? ['set', lastLeg.set + 1] : ['leg', before.legsWon.reduce((a, b) => a + b, 0) + 1]);
      const rec = legRecords(before, lastLeg, ct.before);
      toast(`🎯 Leg an ${w} – ${ct.before} gecheckt${rec.length ? ` · ⭐ Rekord: ${rec.join(', ')}` : ''}`, rec.length ? 4000 : 2600);
    } else if (t.done) {
      const rest = st.turn.rest;
      call(t.points ? ['points', t.points] : ['none'],
        ...(st.turn.opened && suggestCheckout(rest, 3, m.config.outMode) ? [['rest', rest]] : []));
      if (t.bust) toast('Bust – überworfen!', 1400);
      else if (t.points === 180) toast('🔥 ONE HUNDRED AND EIGHTY!', 2400);
      else if (t.points >= 140) toast(`💪 ${t.points}!`, 1400);
    }
    save();
    draw();
  };

  const bot = botPlayer(m, throwDart);

  const undo = () => {
    if (!m.darts.length) return;
    st = undoDart(m);
    mod = 1;
    save();
    draw();
  };

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (bot.active(st) && !b.dataset.act) return; // der Computer ist dran
    if (b.dataset.mod) {
      const v = Number(b.dataset.mod);
      mod = mod === v ? 1 : v;
      draw();
    } else if (b.dataset.n != null) {
      const n = Number(b.dataset.n);
      if (n === 0) throwDart(0, 0);
      else if (n === 25) throwDart(25, b.dataset.m ? 2 : 1);
      else throwDart(n, mod);
    } else if (b.dataset.act === 'undo') {
      undo();
    } else if (b.dataset.act === 'menu') {
      gameMenu(m, () => showLiveStats(m, st));
    }
  });

  draw();
  loadVoice().catch(() => {});
  if (!m.darts.length) call(['on']);

  return () => { bot.stop(); leave(); };
}

// Tabelle mit Kennzahlen aller Spieler (auch für den Verlauf genutzt)
export function statsTable(players, stats, legStart = null) {
  return table(players, stats, [
    ['3-Dart-Ø', (s) => fmtNum(s.avg)],
    ['First 9 Ø', (s) => fmtNum(s.f9)],
    ['Checkout-Quote', (s) => `${fmtPct(s.checkouts, s.attempts)}<small>${s.checkouts}/${s.attempts}</small>`],
    ['Höchstes Finish', (s) => s.highFinish || '–'],
    [`Bestes Leg${legStart ? ` (${legStart})` : ''}`, (s) => (s.bestLeg ? `${s.bestLeg} Darts` : '–')],
    ['Höchste Aufnahme', (s) => s.highTurn || '–'],
    ['180', (s) => s.t180],
    ['140+', (s) => s.t140],
    ['100+', (s) => s.t100],
    ['Darts', (s) => s.darts],
  ]);
}

// rows: [[Bezeichnung, (Statistik) => Wert]], eine Spalte pro Spieler
export function table(players, stats, rows) {
  return `<div class="st-table" style="--cols:${players.length}">
    <div class="st-row head"><span></span>${players.map((p) => `<span>${avatar(p, 'xs')}<span class="st-name">${esc(who(p).name)}</span></span>`).join('')}</div>
    ${rows.map(([label, f]) => `<div class="st-row"><span>${label}</span>${stats.map((s) => `<b>${f(s)}</b>`).join('')}</div>`).join('')}
  </div>`;
}

function showLiveStats(m, st) {
  sheet({
    title: 'Statistik',
    html: statsTable(m.players, m.players.map((_, i) => playerStats(st, i))),
  });
}
