// Spielerprofile und ihre Gesamtstatistik
import { D, save, player, avatar, careerStats, sortedMatches, COLORS, who } from '../store.js';
import { go, rerender } from '../router.js';
import { actionSheet, confirmDlg, pageHead, sheet, toast, ICON_CHEVRON, ICON_DOTS, ICON_PLUS } from '../ui.js';
import { esc, fmtNum, fmtPct, fmtDateTime } from '../util.js';
import { askNewPlayer } from './home.js';

export function playersView(root) {
  const list = [...D.players].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  root.innerHTML = `
    <header class="row"><div class="grow"><p class="kicker muted">${list.length} Spieler</p><h1 class="title">Spieler</h1></div>
      <button class="btn secondary sm" data-act="new">${ICON_PLUS} Neu</button></header>
    ${list.length ? `<section class="card list">${list.map((p) => {
      const s = careerStats(p.id);
      return `<a class="list-item row-item" href="#/player/${p.id}">${avatar(p)}
        <span class="grow"><b>${esc(p.name)}</b>
        <span class="muted small">${s.matches} ${s.matches === 1 ? 'Spiel' : 'Spiele'} · Ø ${fmtNum(s.avg)}${s.multi ? ` · ${s.wins} Siege` : ''}</span></span>${ICON_CHEVRON}</a>`;
    }).join('')}</section>` : `<section class="card empty-state">
      <div class="big-emoji">👥</div><b>Noch keine Spieler</b>
      <p class="muted small">Lege Profile an, damit die App Statistiken für jeden Spieler sammelt.</p>
      <button class="btn primary" data-act="new">Spieler anlegen</button></section>`}
  `;
  root.addEventListener('click', async (e) => {
    if (e.target.closest('[data-act=new]') && (await askNewPlayer())) rerender();
  });
}

export function playerView(root, id) {
  const p = player(id);
  if (!p) { go('#/players', true); return; }
  const s = careerStats(id);
  const recent = sortedMatches().filter((m) => m.players.some((x) => x.id === id)).slice(0, 10);

  const tile = (label, val) => `<div><b>${val}</b><span>${label}</span></div>`;
  root.innerHTML = `
    ${pageHead('', { backHref: '#/players', right: `<button class="icon-btn" data-act="menu" aria-label="Menü">${ICON_DOTS}</button>` })}
    <section class="profile">${avatar(p, 'lg')}<h1>${esc(p.name)}</h1>
      <p class="muted small">${s.matches} ${s.matches === 1 ? 'Spiel' : 'Spiele'}${s.multi ? ` · ${s.wins} von ${s.multi} gewonnen (${fmtPct(s.wins, s.multi)})` : ''}</p></section>

    <h3 class="group">Durchschnitt</h3>
    <section class="card stats-grid">
      ${tile('3-Dart-Ø', fmtNum(s.avg))}
      ${tile('First 9 Ø', fmtNum(s.f9))}
      ${tile('Bester Spiel-Ø', fmtNum(s.bestAvg))}
      ${tile('Checkout-Quote', fmtPct(s.checkouts, s.attempts))}
    </section>

    <h3 class="group">Bestwerte</h3>
    <section class="card stats-grid">
      ${tile('Höchstes Finish', s.highFinish || '–')}
      ${tile('Bestes Leg', s.bestLeg ? `${s.bestLeg} Darts` : '–')}
      ${tile('Höchste Aufnahme', s.highTurn || '–')}
      ${tile('Legs gewonnen', `${s.legsWon}/${s.legsPlayed}`)}
    </section>

    <h3 class="group">Aufnahmen</h3>
    <section class="card stats3">
      ${tile('180', s.t180)}${tile('140+', s.t140)}${tile('100+', s.t100)}
    </section>

    ${recent.length ? `<h3 class="group">Letzte Spiele</h3>
    <section class="card list">${recent.map((m) => {
      const i = m.players.findIndex((x) => x.id === id);
      const solo = m.players.length === 1;
      const res = solo ? '🎯' : m.result.winner === i ? '<span class="res win">S</span>' : '<span class="res loss">N</span>';
      const opp = m.players.filter((x) => x.id !== id).map((x) => who(x).name).join(', ');
      return `<a class="list-item row-item" href="#/match/${m.id}">${res}
        <span class="grow"><b>${solo ? 'Solo' : `vs. ${esc(opp)}`}</b>
        <span class="muted small">${esc(fmtDateTime(m.finished))} · Ø ${fmtNum(m.result.stats[i].avg)}</span></span>${ICON_CHEVRON}</a>`;
    }).join('')}</section>` : ''}
  `;

  root.addEventListener('click', async (e) => {
    if (!e.target.closest('[data-act=menu]')) return;
    const v = await actionSheet(p.name, [
      { label: 'Umbenennen', value: 'rename' },
      { label: 'Farbe ändern', value: 'color' },
      { label: 'Spieler löschen', value: 'del', danger: true, sub: 'Gespielte Spiele bleiben im Verlauf' },
    ]);
    if (v === 'rename') {
      sheet({
        title: 'Umbenennen',
        html: `<form class="form" data-form><input class="input" name="name" maxlength="24" value="${esc(p.name)}" autocomplete="off">
          <button class="btn primary block">Speichern</button></form>`,
        onMount: (body, close) => {
          const f = body.querySelector('[data-form]');
          f.addEventListener('submit', (ev) => {
            ev.preventDefault();
            const name = f.name.value.trim();
            if (!name) return;
            if (D.players.some((x) => x !== p && x.name.toLowerCase() === name.toLowerCase())) { toast('Diesen Namen gibt es schon'); return; }
            p.name = name;
            save();
            close();
            rerender();
          });
        },
      });
    } else if (v === 'color') {
      sheet({
        title: 'Farbe',
        html: `<div class="color-pick">${COLORS.map((c) => `<button data-c="${c}" style="--c:${c}" class="${c === p.color ? 'on' : ''}" aria-label="${c}"></button>`).join('')}</div>`,
        onMount: (body, close) => body.addEventListener('click', (ev) => {
          const b = ev.target.closest('[data-c]');
          if (!b) return;
          p.color = b.dataset.c;
          save();
          close();
          rerender();
        }),
      });
    } else if (v === 'del') {
      if (D.active?.players.some((x) => x.id === id)) { toast('Spieler ist im laufenden Spiel'); return; }
      if (!(await confirmDlg(`${p.name} löschen? Gespielte Spiele bleiben im Verlauf erhalten.`, { ok: 'Löschen', danger: true }))) return;
      D.players = D.players.filter((x) => x !== p);
      save();
      go('#/players', true);
    }
  });
}
