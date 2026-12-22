// Trainingsspiele: Spielbildschirm und Ergebnis
import { D, save, player, avatar, newTraining, finishTraining } from '../store.js';
import { go } from '../router.js';
import { actionSheet, confirmDlg, pageHead, ICON_BACK, ICON_DOTS, ICON_UNDO, ICON_CHEVRON } from '../ui.js';
import { esc, fmtDateTime, vibrate } from '../util.js';
import { TRAININGS, optsLabel, replayTraining, variantKey } from '../training.js';
import { dartLabel } from '../x01.js';
import { suggestCheckout } from '../checkout.js';
import { habitsOf } from '../habits.js';
import { lineChart } from '../chart.js';
import { enterGame } from '../play.js';

export const trainScore = (t) => (t.game === 'co121' && !t.result.score ? 'kein Checkout' : `${t.result.score} ${TRAININGS[t.game].unit}`.trim());

// Vergleichbare Ergebnisse (gleicher Spieler, gleiche Einstellungen), älteste zuerst
export function sameTrainings(t) {
  return D.trainings.filter((x) => x.playerId === t.playerId && variantKey(x) === variantKey(t))
    .sort((a, b) => a.finished.localeCompare(b.finished));
}

export function bestTraining(list) {
  if (!list.length) return null;
  const dir = TRAININGS[list[0].game].lower ? 1 : -1;
  return [...list].sort((a, b) => dir * (a.result.score - b.result.score) || a.finished.localeCompare(b.finished))[0];
}

export function trainView(root) {
  const t = D.train;
  if (!t) { go('#/', true); return; }
  const leave = enterGame();
  const def = TRAININGS[t.game];
  let mod = 1;
  let st = replayTraining(t);
  const habits = habitsOf(t.playerId);

  root.innerHTML = `
    <div class="game">
      <header class="game-head">
        <a class="icon-btn back" href="#/" aria-label="Zurück">${ICON_BACK}</a>
        <div class="game-title"><b>${esc(def.name)}</b><span>${esc([player(t.playerId)?.name, optsLabel(t.game, t.opts)].filter(Boolean).join(' · '))}</span></div>
        <button class="icon-btn" data-act="menu" aria-label="Menü">${ICON_DOTS}</button>
      </header>
      <div class="tr-main" data-main></div>
      ${st.input === 'hit' ? `<div class="keypad">
        <div class="tr-keys"><button class="kp tr-miss" data-h="0">Daneben</button><button class="kp tr-hit" data-h="1">Treffer</button></div>
        <button class="kp undo" data-act="undo">${ICON_UNDO}<span>Zurück</span></button></div>`
      : `<div class="keypad">
        <div class="kp-row three"><button class="kp mod" data-mod="2">Double</button><button class="kp mod" data-mod="3">Triple</button>
          <button class="kp undo" data-act="undo">${ICON_UNDO}<span>Zurück</span></button></div>
        <div class="kp-grid">${Array.from({ length: 20 }, (_, i) => `<button class="kp num" data-n="${i + 1}">${i + 1}</button>`).join('')}</div>
        <div class="kp-row three"><button class="kp num" data-n="25" data-bull>25</button><button class="kp num" data-n="25" data-m="2">Bull</button>
          <button class="kp miss" data-n="0">Daneben</button></div></div>`}
    </div>`;

  const draw = () => {
    const co = st.input === 'dart' && suggestCheckout(st.rest, st.dartsLeft, 'double', habits);
    root.querySelector('[data-main]').innerHTML = `
      <div class="progress"><span style="width:${st.progress * 100}%"></span></div>
      <p class="muted small">${esc(st.sub)}</p>
      <div class="tr-target">${st.target}</div>
      <div class="slots">${[0, 1, 2].map((k) => {
        const d = st.thrown[k];
        return `<span class="slot ${d === '✓' ? 'hit' : ''} ${k === st.thrown.length ? 'next' : ''}">${d ? (typeof d === 'string' ? d : dartLabel(d)) : ''}</span>`;
      }).join('')}</div>
      ${st.input === 'dart' ? `<div class="turn-hint">${co ? `<span class="co">${co.map((x) => `<b>${x}</b>`).join('')}</span>` : ''}</div>` : ''}
      <div class="stats3 tr-tiles">${st.tiles.map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>`;
    root.querySelectorAll('[data-mod]').forEach((b) => b.classList.toggle('on', Number(b.dataset.mod) === mod));
    const bull = root.querySelector('[data-bull]');
    if (bull) bull.disabled = mod !== 1;
    root.querySelector('.keypad').dataset.mod = mod;
    root.querySelector('[data-act=undo]').disabled = !t.darts.length;
  };

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.act === 'menu') {
      const v = await actionSheet(def.name, [{ label: 'Training abbrechen', value: 'x', danger: true, sub: 'Das Ergebnis wird nicht gespeichert' }]);
      if (v === 'x') { D.train = null; save(); go('#/'); }
      return;
    }
    if (d.mod) {
      mod = mod === Number(d.mod) ? 1 : Number(d.mod);
      draw();
      return;
    }
    if (d.act === 'undo') t.darts.pop();
    else if (d.h != null) t.darts.push({ h: Number(d.h) });
    else if (d.n != null) {
      const n = Number(d.n);
      t.darts.push({ n, m: n === 0 ? 0 : n === 25 ? (d.m ? 2 : 1) : mod });
    } else return;
    mod = 1;
    vibrate(15);
    st = replayTraining(t);
    if (st.done) { go(`#/training/${finishTraining(st.result).id}/done`); return; }
    save();
    draw();
  });

  draw();
  return leave;
}

export function trainingView(root, id, done) {
  const t = D.trainings.find((x) => x.id === id);
  if (!t) { go('#/', true); return; }
  const def = TRAININGS[t.game];
  const p = player(t.playerId);
  const list = sameTrainings(t);
  const best = bestTraining(list);
  const others = bestTraining(list.filter((x) => x.finished < t.finished));
  const better = others && (def.lower ? t.result.score < others.result.score : t.result.score > others.result.score);
  const st = replayTraining(t);
  const head = t.game === 'bobs' && !t.result.complete ? 'Ausgeschieden' : 'Geschafft!';

  root.innerHTML = `
    ${pageHead(def.name, { backHref: done || !p ? '#/' : `#/player/${p.id}`, right: `<button class="icon-btn" data-act="menu" aria-label="Menü">${ICON_DOTS}</button>` })}
    <section class="card winner-card">
      ${done ? `<div class="big-emoji">${better ? '⭐' : '🎯'}</div><p class="muted">${t.game === 'co121' ? 'Höchstes Finish' : head}</p>` : `<p class="muted small">${esc(fmtDateTime(t.finished))}</p>`}
      <h2>${trainScore(t)}</h2>
      <p class="muted small">${esc([p?.name, optsLabel(t.game, t.opts)].filter(Boolean).join(' · '))}</p>
      ${better ? `<p><b>Neue Bestleistung!</b> <span class="muted small">bisher ${trainScore(others)}</span></p>` : ''}
    </section>
    ${done ? `<div class="row gap">${p ? '<button class="btn primary grow" data-act="again">Nochmal</button>' : ''}<a class="btn secondary grow" href="#/">Startseite</a></div>` : ''}
    <section class="card stats3">${st.tiles.map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</section>
    ${list.length > 1 ? `<h3 class="group">Verlauf <span class="muted">${def.unit}${def.lower ? ', weniger ist besser' : ''}</span></h3><section class="card"><div data-chart></div></section>` : ''}
    <h3 class="group">Ergebnisse <span class="muted">gleiche Einstellungen</span></h3>
    <section class="card list">${[...list].reverse().slice(0, 20).map((x) => `<a class="list-item row-item" href="#/training/${x.id}">
      <span class="grow"><b>${trainScore(x)}</b><span class="muted small">${esc(fmtDateTime(x.finished))}</span></span>${x === best ? '⭐' : ''}${ICON_CHEVRON}</a>`).join('')}</section>
    ${done ? '<button class="btn ghost block" data-act="undo">Letzten Dart zurücknehmen</button>' : ''}`;

  const el = root.querySelector('[data-chart]');
  if (el) {
    const day = (i) => new Date(list[i].finished).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric', year: '2-digit' });
    lineChart(el, list.map((x, i) => ({ x: i, y: x.result.score, label: day(i) })), { fmtX: day, integer: true });
  }

  root.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'again' || act === 'undo') {
      if (D.train && !(await confirmDlg('Es läuft noch ein anderes Training. Dieses verwerfen?', { ok: 'Verwerfen', danger: true }))) return;
      if (act === 'again') newTraining(t.game, t.opts, t.playerId);
      else {
        D.trainings = D.trainings.filter((x) => x !== t);
        delete t.finished;
        delete t.result;
        t.darts.pop();
        D.train = t;
        save();
      }
      go('#/train', act === 'undo');
    } else if (act === 'menu') {
      const v = await actionSheet(def.name, [{ label: 'Ergebnis löschen', value: 'del', danger: true }]);
      if (v === 'del' && (await confirmDlg('Dieses Trainingsergebnis löschen?', { ok: 'Löschen', danger: true }))) {
        D.trainings = D.trainings.filter((x) => x !== t);
        save();
        go(p ? `#/player/${p.id}` : '#/', true);
      }
    }
  });
}

// Bestleistungen eines Spielers für sein Profil (je Spiel und Einstellung)
export function trainingBests(playerId) {
  const g = new Map();
  for (const t of D.trainings) {
    if (t.playerId !== playerId) continue;
    const k = variantKey(t);
    if (!g.has(k)) g.set(k, []);
    g.get(k).push(t);
  }
  const order = Object.keys(TRAININGS);
  return [...g.values()].map((l) => ({ best: bestTraining(l), n: l.length }))
    .sort((a, b) => order.indexOf(a.best.game) - order.indexOf(b.best.game));
}
