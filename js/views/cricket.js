// Laufendes Cricket-Spiel: Tafel mit Treffern oben, Eingabe unten
import { D, save, who, avatar, finishActive } from '../store.js';
import { go } from '../router.js';
import { sheet, toast, ICON_BACK, ICON_DOTS, ICON_UNDO } from '../ui.js';
import { esc, fmtNum, vibrate } from '../util.js';
import { NUMBERS, VARIANTS, replay, playerStats } from '../cricket.js';
import { dartLabel, formatLabel } from '../x01.js';
import { throwOrder, undoDart } from '../match.js';
import { enterGame, botPlayer, gameMenu } from '../play.js';
import { call, loadVoice } from '../caller.js';
import { table } from './game.js';

const MARK = [
  '',
  '<path d="M6 18L18 6"/>',
  '<path d="M6 18L18 6M6 6l12 12"/>',
  '<path d="M7.5 16.5l9-9M7.5 7.5l9 9"/><circle cx="12" cy="12" r="10"/>',
];
const markSvg = (k) => `<svg class="ck-mark" viewBox="0 0 24 24" role="img" aria-label="${k} Treffer">${MARK[k]}</svg>`;

export function cricketView(root) {
  const m = D.active;
  const leave = enterGame();
  let mod = 1;
  let st = replay(m);
  const c = m.config;
  const names = m.players.map((p) => who(p).name);

  root.innerHTML = `
    <div class="game">
      <header class="game-head">
        <a class="icon-btn back" href="#/" aria-label="Zurück">${ICON_BACK}</a>
        <div class="game-title" data-title></div>
        <button class="icon-btn" data-act="menu" aria-label="Menü">${ICON_DOTS}</button>
      </header>
      <div class="ck-board" style="--cols:${m.players.length}" data-board></div>
      <div class="turn" data-turn></div>
      <div class="keypad">
        <div class="kp-row three">
          <button class="kp mod" data-mod="2">Double</button>
          <button class="kp mod" data-mod="3">Triple</button>
          <button class="kp undo" data-act="undo">${ICON_UNDO}<span>Zurück</span></button>
        </div>
        <div class="kp-row three">${[20, 19, 18, 17, 16, 15].map((n) => `<button class="kp num" data-n="${n}">${n}</button>`).join('')}</div>
        <div class="kp-row three">
          <button class="kp num" data-n="25" data-bull>25</button>
          <button class="kp num" data-n="25" data-m="2">Bull</button>
          <button class="kp miss" data-n="0">Daneben</button>
        </div>
      </div>
    </div>`;
  const $ = (s) => root.querySelector(s);

  const draw = () => {
    const { leg, turn } = st;
    const round = Math.floor((leg.turns.length - 1) / m.players.length) + 1;
    $('[data-title]').innerHTML = `<b>Cricket · ${VARIANTS[c.variant]}</b><span>Leg ${st.legs.length} · ${esc(formatLabel(c))} · Runde ${round}</span>`;
    const order = throwOrder(m.players, leg.starter); // Anwerfer steht vorne
    $('[data-board]').innerHTML = `
      <div class="ck-row head"><span></span>${order.map((i) => `<div class="ck-p ${i === turn.p ? 'active' : ''}">
        ${avatar(m.players[i], 'xs')}<span class="pc-name">${esc(names[i])}</span>
        ${c.variant === 'none' ? '' : `<b class="ck-score">${leg.score[i]}</b>`}
        ${c.legs > 1 ? `<span class="muted small">${m.players.length > 4 ? 'L' : 'Legs'} ${st.legsWon[i]}</span>` : ''}</div>`).join('')}</div>
      ${NUMBERS.map((n) => `<div class="ck-row ${leg.marks.every((k) => k[n] >= 3) ? 'dead' : ''}"><b>${n === 25 ? 'Bull' : n}</b>
        ${order.map((i) => `<div class="ck-c ${i === turn.p ? 'active' : ''} ${leg.marks[i][n] >= 3 ? 'closed' : ''}">${markSvg(leg.marks[i][n])}</div>`).join('')}</div>`).join('')}`;
    $('[data-turn]').innerHTML = `
      <div class="turn-who">${esc(names[turn.p])}</div>
      <div class="slots">${[0, 1, 2].map((k) => {
        const d = turn.darts[k];
        return `<span class="slot ${d && !d.marks ? 'dead' : ''} ${k === turn.darts.length ? 'next' : ''}">${d ? dartLabel(d) : ''}</span>`;
      }).join('')}</div>
      <div class="turn-sum">${turn.points ? `+${turn.points}` : ''}</div>`;
    root.querySelectorAll('[data-mod]').forEach((b) => b.classList.toggle('on', Number(b.dataset.mod) === mod));
    $('[data-bull]').disabled = mod !== 1;
    $('[data-act=undo]').disabled = !m.darts.length;
    $('.keypad').dataset.mod = mod;
    bot.next(st);
  };

  const throwDart = (n, mul) => {
    const before = st;
    m.darts.push({ n, m: mul });
    st = replay(m);
    mod = 1;
    vibrate(15);
    if (st.winner != null) {
      call(['match']);
      save();
      go(`#/match/${finishActive().id}/won`);
      return;
    }
    const leg = st.legs[before.legs.length - 1];
    const t = leg.turns[before.leg.turns.length - 1];
    if (leg.winner != null) {
      call(['leg', before.legs.length]);
      toast(`🎯 Leg an ${names[leg.winner]}`, 2600);
    } else if (t.done && t.marks === 9) toast('🔥 9 Marks!', 2400);
    else if (t.done && t.marks >= 5) toast(`💪 ${t.marks} Marks!`, 1400);
    save();
    draw();
  };
  const bot = botPlayer(m, throwDart);

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.act === 'undo') {
      st = undoDart(m);
      mod = 1;
      save();
      draw();
    } else if (b.dataset.act === 'menu') {
      gameMenu(m, () => sheet({ title: 'Statistik', html: cricketTable(m.players, m.players.map((_, i) => playerStats(st, i))) }));
    } else if (bot.active(st)) {
      // Der Computer ist dran
    } else if (b.dataset.mod) {
      mod = mod === Number(b.dataset.mod) ? 1 : Number(b.dataset.mod);
      draw();
    } else if (b.dataset.n != null) {
      const n = Number(b.dataset.n);
      throwDart(n, n === 0 ? 0 : n === 25 ? (b.dataset.m ? 2 : 1) : mod);
    }
  });

  draw();
  loadVoice().catch(() => {});
  if (!m.darts.length) call(['on']);
  return () => { bot.stop(); leave(); };
}

export function cricketTable(players, stats) {
  return table(players, stats, [
    ['MPR <small class="muted">Marks/Runde</small>', (s) => fmtNum(s.mpr)],
    ['Marks', (s) => s.marks],
    ['Beste Runde', (s) => (s.bestRound ? `${s.bestRound} Marks` : '–')],
    ['Runden mit 5+', (s) => s.m5],
    ['Runden mit 9', (s) => s.m9],
    ['Bestes Leg', (s) => (s.bestLeg ? `${s.bestLeg} Darts` : '–')],
    ['Darts', (s) => s.darts],
  ]);
}
