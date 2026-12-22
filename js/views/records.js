// Bestenliste aller Spieler und Kopf-an-Kopf-Vergleich
import { avatar, who } from '../store.js';
import { go } from '../router.js';
import { pageHead, ICON_CHEVRON } from '../ui.js';
import { esc, fmtNum, fmtDate, fmtDateTime } from '../util.js';
import { aggregate, duels, leaderboard, MIN_AVG_START } from '../stats.js';
import { isBot } from '../match.js';
import { configLabel } from '../x01.js';
import { statsTable } from './game.js';

const NAMES = { finish: 'Höchstes Finish', avg: 'Bester Spiel-Ø', turn: 'Höchste Aufnahme', t180: 'Meiste 180er in einem Spiel', leg: 'Bestes Leg', mpr: 'Cricket: bester MPR' };
const value = (kind, v) => (kind === 'avg' || kind === 'mpr' ? fmtNum(v) : kind === 'leg' ? `${v} Darts` : v);

export const recordText = (r, start) =>
  `${NAMES[r.kind]}${r.kind === 'leg' ? ` (${start})` : ''} <b>${value(r.kind, r.v)}</b> <span class="muted">(bisher ${value(r.kind, r.old)})</span>`;

export function recordsView(root) {
  const cats = leaderboard();
  root.innerHTML = `
    ${pageHead('Rekorde', { backHref: '#/players' })}
    ${cats.length ? cats.map((c) => `<h3 class="group">${NAMES[c.kind]}${c.start ? ` (${c.start})` : ''}${c.kind === 'avg' ? ` <span class="muted">ab ${MIN_AVG_START}</span>` : ''}</h3>
      <section class="card list">${c.top.map((x) => `<a class="list-item row-item" href="#/match/${x.m.id}">
        <span>${['🥇', '🥈', '🥉'][c.top.findIndex((y) => y.v === x.v)]}</span>${avatar(x.p)}
        <span class="grow"><b>${esc(x.p.name)}</b><span class="muted small">${esc(fmtDate(x.m.finished))}</span></span>
        <span class="rec-val">${value(c.kind, x.v)}</span>${ICON_CHEVRON}</a>`).join('')}</section>`).join('')
    : '<p class="empty">Noch keine Rekorde. Spielt zuerst ein Spiel zu Ende.</p>'}
  `;
}

export function h2hView(root, a, b) {
  if (isBot(a)) [a, b] = [b, a]; // Zurück führt zum Profil des echten Spielers
  const list = duels(a, b);
  if (!list.length) { go('#/players', true); return; }
  const last = list[list.length - 1];
  const mp = [a, b].map((id) => last.players.find((p) => p.id === id));
  const st = [a, b].map((id) => aggregate(list, id));
  root.innerHTML = `
    ${pageHead('Kopf an Kopf', { backHref: `#/player/${a}` })}
    <section class="card">
      <div class="score-board">${mp.map((p, i) => `<div class="sb-p ${st[i].wins > st[1 - i].wins ? 'win' : ''}">${avatar(p)}<span>${esc(who(p).name)}</span><b>${st[i].wins}</b></div>`).join('<span class="sb-sep">:</span>')}</div>
      <p class="muted small center">${list.length} ${list.length === 1 ? 'Spiel' : 'Spiele'} · Legs ${st[0].legsWon} : ${st[1].legsWon}</p>
    </section>
    <h3 class="group">Statistik <span class="muted">nur direkte Duelle</span></h3>
    <section class="card">${statsTable(mp, st, st[0].legStart)}</section>
    <h3 class="group">Spiele</h3>
    <section class="card list">${[...list].reverse().map((m) => {
      const r = m.result;
      const sc = m.config.sets > 1 ? r.sets : r.legs;
      const i = m.players.findIndex((p) => p.id === a);
      return `<a class="list-item row-item" href="#/match/${m.id}">
        <span class="grow"><b>${esc(who(m.players[r.winner]).name)} gewinnt</b>
        <span class="muted small">${esc(fmtDateTime(m.finished))} · ${esc(configLabel(m.config))}</span></span>
        <span class="rec-val">${sc[i]} : ${sc[1 - i]}</span>${ICON_CHEVRON}</a>`;
    }).join('')}</section>
  `;
}
