// Spielerprofile und ihre Gesamtstatistik
import { D, save, player, avatar, COLORS, who } from '../store.js';
import { aggregate, bests, cricketStats, doubles, matchesOf, opponents, startsOf, trend, MIN_AVG_START } from '../stats.js';
import { lineChart } from '../chart.js';
import { go, rerender } from '../router.js';
import { actionSheet, confirmDlg, pageHead, sheet, toast, ICON_CHEVRON, ICON_DOTS, ICON_PLUS } from '../ui.js';
import { esc, fmtNum, fmtPct, fmtDate, fmtDateTime } from '../util.js';
import { askNewPlayer } from './home.js';
import { seg } from './format.js';
import { habitsOf, MIN_DARTS } from '../habits.js';
import { trainingBests, trainScore } from './training.js';
import { TRAININGS, optsLabel } from '../training.js';

const dblName = (n) => (n === 25 ? 'Bull' : `D${n}`);

export function playersView(root) {
  const list = [...D.players].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  root.innerHTML = `
    <header class="row"><div class="grow"><p class="kicker muted">${list.length} Spieler</p><h1 class="title">Spieler</h1></div>
      <button class="btn secondary sm" data-act="new">${ICON_PLUS} Neu</button></header>
    ${D.matches.length ? `<a class="card row-item t-link" href="#/records"><span class="t-icon">⭐</span><span class="grow"><b>Rekorde</b><span class="muted small">Bestenliste aller Spieler</span></span>${ICON_CHEVRON}</a>` : ''}
    ${list.length ? `<section class="card list">${list.map((p) => {
      const s = aggregate(matchesOf(p.id), p.id);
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

// Gewählte Ansicht bleibt beim Wechsel zwischen Spielern erhalten
const ui = { start: null, metric: 'avg', group: 'match' };
const METRICS = [['avg', '3-Dart-Ø'], ['f9', 'First 9'], ['co', 'Checkout']];

export function playerView(root, id) {
  const p = player(id);
  if (!p) { go('#/players', true); return; }
  const starts = startsOf(id);
  const start = starts.includes(ui.start) ? ui.start : null;
  const list = matchesOf(id, start);
  const s = aggregate(list, id);
  const best = bests(list, id, !!start);
  const dbl = doubles(list, id);
  const opp = opponents(id);
  const ck = cricketStats(id);
  const tr = trainingBests(id);
  const hb = habitsOf(id);
  const recent = [...list].reverse().slice(0, 10);
  const pts = trend(list, id, ui.metric, ui.group);
  const fmtY = (v) => (ui.metric === 'co' ? `${fmtNum(v, 0)} %` : fmtNum(v, 1));

  const tile = (label, val) => `<div><b>${val}</b><span>${label}</span></div>`;
  const rec = (label, r, f = (v) => v) => (r ? `<a class="list-item row-item" href="#/match/${r.m.id}">
    <span class="grow"><b>${label}</b><span class="muted small">${esc(fmtDate(r.m.finished))}</span></span>
    <span class="rec-val">${f(r.v)}</span>${ICON_CHEVRON}</a>` : '');
  // Bestes Doppel erst ab 5 Versuchen küren
  const top = dbl.filter((d) => d.att >= 5 && d.hit).sort((a, b) => b.pct - a.pct)[0];

  root.innerHTML = `
    ${pageHead('', { backHref: '#/players', right: `<button class="icon-btn" data-act="menu" aria-label="Menü">${ICON_DOTS}</button>` })}
    <section class="profile">${avatar(p, 'lg')}<h1>${esc(p.name)}</h1>
      <p class="muted small">${s.matches} X01-${s.matches === 1 ? 'Spiel' : 'Spiele'}${s.multi ? ` · ${s.wins} von ${s.multi} gewonnen (${fmtPct(s.wins, s.multi)})` : ''}</p></section>
    ${starts.length > 1 ? `<div class="stat-filter">${[null, ...starts].map((x) => `<button class="chip ${x === start ? 'on' : ''}" data-start="${x ?? ''}">${x ?? 'Alle'}</button>`).join('')}</div>` : ''}

    <h3 class="group">Durchschnitt</h3>
    <section class="card stats-grid">
      ${tile('3-Dart-Ø', fmtNum(s.avg))}
      ${tile('First 9 Ø', fmtNum(s.f9))}
      ${tile('Checkout-Quote', fmtPct(s.checkouts, s.attempts))}
      ${tile('Legs gewonnen', `${s.legsWon}/${s.legsPlayed}`)}
    </section>

    ${list.length ? `<h3 class="group">Verlauf</h3>
    <section class="card">
      ${seg('metric', ui.metric, METRICS)}
      ${seg('group', ui.group, [['match', 'Pro Spiel'], ['week', 'Wochen'], ['month', 'Monate']])}
      ${pts.length > 1 ? '<div data-chart></div>' : `<p class="empty small">Für den Verlauf braucht es Werte aus mindestens zwei ${{ match: 'Spielen', week: 'Wochen', month: 'Monaten' }[ui.group]}.</p>`}
    </section>` : ''}

    <h3 class="group">Aufnahmen</h3>
    <section class="card stats3">
      ${tile('180', s.t180)}${tile('140+', s.t140)}${tile('100+', s.t100)}
    </section>

    ${list.length ? `<h3 class="group">Rekorde</h3>
    <section class="card list">
      ${rec('Höchstes Finish', best.finish)}
      ${rec('Höchste Aufnahme', best.turn)}
      ${rec(`Bester Spiel-Ø${start ? '' : ` <span class="muted small">(ab ${MIN_AVG_START})</span>`}`, best.avg, (v) => fmtNum(v))}
      ${rec('Meiste 180er in einem Spiel', best.t180)}
      ${Object.keys(best.legs).sort((a, b) => b - a).map((k) => rec(`Bestes Leg (${k})`, best.legs[k], (v) => `${v} Darts`)).join('')}
    </section>` : ''}

    ${dbl.length ? `<h3 class="group">Doppel</h3>
    <section class="card">
      ${top ? `<p class="small">Bestes Doppel: <b>${dblName(top.n)}</b> mit ${fmtNum(top.pct, 0)} %</p>` : ''}
      ${dbl.map((d) => `<div class="dbl-row"><b>${dblName(d.n)}</b>
        <span class="dbl-track"><span class="dbl-bar" style="width:${d.pct}%"></span></span>
        <b>${fmtNum(d.pct, 0)} %</b><span class="muted">${d.hit}/${d.att}</span></div>`).join('')}
      <p class="muted small">Treffer/Versuche, sortiert nach Versuchen. Ein Versuch ist jeder Dart, mit dem du auschecken konntest (nur Double Out). Bei Rest 50 zählen nur Würfe aufs Bull und der letzte Dart.</p>
    </section>` : ''}

    ${list.length ? `<h3 class="group">Checkout-Wege</h3>
    <section class="card">
      <p class="small">${hb.main ? `Hauptzahl: <b>${hb.main}</b> (${fmtNum(hb.share * 100, 0)} % deiner Treffer auf 17–20)` : `Noch die Standard-Wege: ${hb.darts} von ${MIN_DARTS} nötigen Treffern auf 17–20 gesammelt.`}</p>
      ${hb.dbl ? `<p class="small">Bevorzugtes Doppel: <b>${dblName(hb.dbl)}</b></p>` : ''}
      <p class="muted small">Die Vorschläge im Spiel richten sich danach, welche Zahl du beim Punkten triffst und welche Doppel dir liegen. Grundlage sind die letzten 30 X01-Spiele.</p>
    </section>` : ''}

    ${opp.length ? `<h3 class="group">Kopf an Kopf <span class="muted">alle Spiele zu zweit</span></h3>
    <section class="card list">${opp.map((o) => `<a class="list-item row-item" href="#/h2h/${id}/${o.mp.id}">${avatar(o.mp)}
      <span class="grow"><b>${esc(who(o.mp).name)}</b><span class="muted small">${o.games} ${o.games === 1 ? 'Spiel' : 'Spiele'}</span></span>
      <span class="rec-val">${o.wins} : ${o.games - o.wins}</span>${ICON_CHEVRON}</a>`).join('')}</section>` : ''}

    ${ck.matches ? `<h3 class="group">Cricket <span class="muted">${ck.matches} ${ck.matches === 1 ? 'Spiel' : 'Spiele'}</span></h3>
    <section class="card stats-grid">
      ${tile('Marks pro Runde (MPR)', fmtNum(ck.mpr))}
      ${tile('Bester Spiel-MPR', ck.best ? fmtNum(ck.best.v) : '–')}
      ${tile('Siege', ck.multi ? `${ck.wins}/${ck.multi}` : '–')}
      ${tile('Beste Runde', ck.bestRound ? `${ck.bestRound} Marks` : '–')}
    </section>` : ''}

    ${tr.length ? `<h3 class="group">Training <span class="muted">Bestleistungen</span></h3>
    <section class="card list">${tr.map(({ best: b, n }) => `<a class="list-item row-item" href="#/training/${b.id}">
      <span class="grow"><b>${esc(TRAININGS[b.game].name)}</b><span class="muted small">${esc([optsLabel(b.game, b.opts), `${n}× gespielt`].filter(Boolean).join(' · '))}</span></span>
      <span class="rec-val">${trainScore(b)}</span>${ICON_CHEVRON}</a>`).join('')}</section>` : ''}

    ${recent.length ? `<h3 class="group">Letzte Spiele</h3>
    <section class="card list">${recent.map((m) => {
      const i = m.players.findIndex((x) => x.id === id);
      const solo = m.players.length === 1;
      const res = solo ? '🎯' : m.result.winner === i ? '<span class="res win">S</span>' : '<span class="res loss">N</span>';
      const names = m.players.filter((x) => x.id !== id).map((x) => who(x).name).join(', ');
      return `<a class="list-item row-item" href="#/match/${m.id}">${res}
        <span class="grow"><b>${solo ? 'Solo' : `vs. ${esc(names)}`}</b>
        <span class="muted small">${esc(fmtDateTime(m.finished))} · Ø ${fmtNum(m.result.stats[i].avg)}</span></span>${ICON_CHEVRON}</a>`;
    }).join('')}</section>` : ''}
  `;

  const chart = root.querySelector('[data-chart]');
  if (chart) {
    const when = (t) => (ui.group === 'month' ? new Date(t).toLocaleDateString('de-DE', { month: 'short', year: 'numeric' }) : new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric', year: '2-digit' }));
    // Gleichmäßige Abstände: mehrere Spiele am selben Abend lägen sonst übereinander
    lineChart(chart, pts.map((x, i) => ({
      x: i, y: x.y, label: `${ui.group === 'week' ? 'Woche ab ' : ''}${when(x.t)}${ui.group === 'match' ? '' : ` · ${x.n} ${x.n === 1 ? 'Spiel' : 'Spiele'}`}`,
    })), { fmt: fmtY, fmtX: (i) => when(pts[i].t), zero: ui.metric === 'co' });
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-start],[data-metric],[data-group]');
    if (!b) return;
    if (b.dataset.start != null) ui.start = Number(b.dataset.start) || null;
    else if (b.dataset.metric) ui.metric = b.dataset.metric;
    else ui.group = b.dataset.group;
    rerender();
  });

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
      if (D.active?.players.some((x) => x.id === id) || D.train?.playerId === id) { toast('Spieler ist im laufenden Spiel'); return; }
      if (!(await confirmDlg(`${p.name} löschen? Gespielte Spiele bleiben im Verlauf erhalten.`, { ok: 'Löschen', danger: true }))) return;
      D.players = D.players.filter((x) => x !== p);
      save();
      go('#/players', true);
    }
  });
}
