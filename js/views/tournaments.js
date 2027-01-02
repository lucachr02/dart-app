// Turnierliste und Turnier-Detail (Spiele, Tabellen, Turnierbaum, Statistik)
import { D, save, tournament, startTournamentMatch, updateTournamentStatus, avatar, who } from '../store.js';
import { go, rerender } from '../router.js';
import { actionSheet, confirmDlg, pageHead, sheet, toast, ICON_CHEVRON, ICON_DOTS, ICON_PLUS, ICON_TOP, ICON_UP } from '../ui.js';
import { esc, fmtNum, fmtPct, fmtDate } from '../util.js';
import {
  MODES, resolve, standings, formatFor, matchLabel, orderedMatches, placements, isBye, canClearResult,
  canStartKo, cutStandings, startKo, canResumeLeague, resumeLeague,
} from '../tournament.js';
import { editFormat, fmtSummary, seg, stepper } from './format.js';

const MEDAL = { 1: '🥇', 2: '🥈', 3: '🥉' };

export function tournamentsView(root) {
  const list = [...D.tournaments].sort((a, b) => b.created.localeCompare(a.created));
  root.innerHTML = `
    <header class="row"><div class="grow"><p class="kicker muted">${list.length} ${list.length === 1 ? 'Turnier' : 'Turniere'}</p><h1 class="title">Turniere</h1></div>
      <a class="btn secondary sm" href="#/tournament-new">${ICON_PLUS} Neu</a></header>
    ${list.length ? `<section class="card list">${list.map((t) => {
      const R = resolve(t);
      const all = [...R.values()].filter((r) => r.state !== 'walk' && r.state !== 'skip');
      const done = all.filter((r) => r.state === 'done').length;
      const champ = t.finished && placements(t, R).find((p) => p.place === 1);
      return `<a class="list-item row-item" href="#/tournament/${t.id}">
        <span class="t-icon">${t.finished ? '🏆' : '🎯'}</span>
        <span class="grow"><b>${esc(t.name)}</b>
        <span class="muted small">${esc(MODES[t.settings.mode])} · ${t.players.length} Spieler · ${fmtDate(t.created)}</span>
        <span class="small">${champ ? `Sieger: <b>${esc(champ.ids.map((id) => pname(t, id)).join(', '))}</b>` : `${done} von ${all.length} Spielen`}</span>
        ${t.finished ? '' : `<span class="progress"><span style="width:${all.length ? (done / all.length) * 100 : 0}%"></span></span>`}</span>${ICON_CHEVRON}</a>`;
    }).join('')}</section>` : `<section class="card empty-state">
      <div class="big-emoji">🏆</div><b>Noch keine Turniere</b>
      <p class="muted small">Liga, K.-o.-System oder Gruppenphase mit K.-o. – alles frei einstellbar.</p>
      <a class="btn primary" href="#/tournament-new">Turnier erstellen</a></section>`}
  `;
}

function tp(t, id) {
  return t.players.find((p) => p.id === id) || { id, name: '?' };
}
function pname(t, id) {
  return isBye(id) ? 'Freilos' : who(tp(t, id)).name;
}

// Platzhalter-Text für noch unbekannte Spieler
function srcText(t, src) {
  const byId = (id) => t.matches.find((m) => m.id === id);
  if (src.winnerOf) return `Sieger ${matchLabel(t, byId(src.winnerOf))}`;
  if (src.loserOf) return `Verlierer ${matchLabel(t, byId(src.loserOf))}`;
  if (src.rank) return `${src.rank[1] + 1}. ${t.groups[src.rank[0]].name}`;
  return 'offen';
}

function scoreOf(m, side) {
  const r = m.result;
  if (!r) return '';
  const i = side === 'a' ? 0 : 1;
  return r.sets ? r.sets[i] : r.legs[i];
}

export function tournamentView(root, id, tab) {
  const t = tournament(id);
  if (!t) { go('#/tournaments', true); return; }
  const s = t.settings;
  const hasGroups = t.groups.length > 0;
  const hasKo = t.matches.some((m) => m.stage !== 'group');
  const tabs = [['games', 'Spiele'], ...(hasGroups ? [['table', 'Tabelle']] : []), ...(hasKo ? [['bracket', 'Baum']] : []), ['stats', 'Statistik']];
  if (!tabs.some(([k]) => k === tab)) tab = 'games';
  const R = resolve(t);
  const place = placements(t, R);

  const playerLine = (m, side, r) => {
    const pid = r[side];
    const known = pid !== undefined;
    const win = r.state === 'done' && r.winnerSide === side;
    return `<div class="tm-p ${win ? 'win' : ''} ${known ? '' : 'tbd'}">
      ${known && !isBye(pid) ? avatar(tp(t, pid), 'xs') : '<span class="avatar xs ghost"></span>'}
      <span class="grow">${known ? esc(pname(t, pid)) : esc(srcText(t, m[side]))}</span>
      <b>${scoreOf(m, side)}</b></div>`;
  };

  const matchCard = (m) => {
    const r = R.get(m.id);
    const isActive = D.active?.tournament?.mid === m.id;
    return `<div class="tm ${r.state}">
      <div class="tm-head"><span>${esc(matchLabel(t, m))}</span>
        ${r.state === 'done' || r.state === 'ready' ? `<button class="icon-btn sm" data-mmenu="${m.id}" aria-label="Optionen">${ICON_DOTS}</button>` : ''}</div>
      ${playerLine(m, 'a', r)}${playerLine(m, 'b', r)}
      ${r.state === 'ready' ? `<div class="tm-foot"><span class="muted small">${esc(fmtSummary(formatFor(t, m)))}</span>
        <button class="btn primary sm" data-play="${m.id}">${isActive ? 'Fortsetzen' : 'Spielen'}</button></div>` : ''}
      ${r.state === 'done' && m.result.matchId ? `<a class="tm-link small" href="#/match/${m.result.matchId}">Spielbericht ›</a>` : ''}
      ${r.state === 'done' && !m.result.matchId ? '<span class="muted small">Ergebnis manuell eingetragen</span>' : ''}
    </div>`;
  };

  let body = '';
  if (tab === 'games') {
    const ms = orderedMatches(t);
    const ready = ms.filter((m) => R.get(m.id).state === 'ready');
    const wait = ms.filter((m) => R.get(m.id).state === 'wait');
    const done = ms.filter((m) => R.get(m.id).state === 'done').reverse();
    const leagueOpen = ms.some((m) => m.stage === 'group' && !m.result);
    body = `
      ${t.cut ? `<p class="muted small center">Liga vorzeitig beendet.${canResumeLeague(t) ? ' <button class="btn link sm" data-act="resume">Liga fortsetzen</button>' : ''}</p>` : ''}
      ${canStartKo(t) ? `<button class="btn secondary block" data-act="startko">${leagueOpen ? 'Liga beenden und K.-o. starten' : 'K.-o.-Phase anhängen'}</button>` : ''}
      ${ready.length ? `<div class="group-row"><h3 class="group">Als Nächstes <span class="muted">${ready.length}</span></h3>
        ${ready.length > 1 ? '<button class="btn link sm" data-act="order">Reihenfolge ändern</button>' : ''}</div><div class="tm-list">${ready.map(matchCard).join('')}</div>` : ''}
      ${wait.length ? `<h3 class="group">Später <span class="muted">${wait.length}</span></h3><div class="tm-list">${wait.map(matchCard).join('')}</div>` : ''}
      ${done.length ? `<h3 class="group">Gespielt <span class="muted">${done.length}</span></h3><div class="tm-list">${done.map(matchCard).join('')}</div>` : ''}`;
  } else if (tab === 'table') {
    const adv = s.mode === 'league' ? s.playoffs : s.advance;
    const useSets = s.formats.group.sets > 1;
    body = t.groups.map((g, gi) => {
      const rows = standings(t, gi);
      return `<h3 class="group">${esc(g.name)}</h3><section class="card table-card">
        <div class="gt-row head"><span>#</span><span>Spieler</span><span>Sp</span><span>S</span><span>N</span><span>${useSets ? 'Sets' : 'Legs'}</span><span>Pkt</span></div>
        ${rows.map((x, i) => `<div class="gt-row ${i < adv ? 'adv' : ''}"><span>${i + 1}</span>
          <span class="gt-name">${avatar(tp(t, x.id), 'xs')}<span>${esc(pname(t, x.id))}</span></span>
          <span>${x.played}</span><span>${x.won}</span><span>${x.lost}</span>
          <span>${useSets ? `${x.setsFor}:${x.setsAgainst}` : `${x.legsFor}:${x.legsAgainst}`}</span><b>${x.pts}</b></div>`).join('')}
      </section>`;
    }).join('') + `<p class="muted small">${adv ? 'Grün markiert: kommt weiter. ' : ''}Bei Punktgleichheit: ${s.tiebreak.length ? s.tiebreak.map((k) => ({ diff: 'Differenz', h2h: 'direkter Vergleich', won: 'gewonnene Legs', avg: 'Average' })[k]).join(' → ') : 'Setzliste'}.</p>`;
  } else if (tab === 'bracket') {
    const col = (stage) => {
      const rounds = [...new Set(t.matches.filter((m) => m.stage === stage).map((m) => m.round))].sort((a, b) => a - b);
      return rounds.map((rd) => {
        const ms = t.matches.filter((m) => m.stage === stage && m.round === rd).sort((a, b) => a.idx - b.idx);
        const title = stage === 'wb' ? matchLabel(t, ms[0]).replace(/ \d+$/, '').replace(' (Gewinner)', '') : `Runde ${rd + 1}`;
        return `<div class="br-col"><div class="br-title">${esc(title)}</div><div class="br-matches">${ms.map((m) => {
          const r = R.get(m.id);
          if (r.state === 'walk') return `<div class="br-m walk"><span class="muted small">Freilos: ${r.winner && !isBye(r.winner) ? esc(pname(t, r.winner)) : '–'}</span></div>`;
          return `<div class="br-m ${r.state}">${['a', 'b'].map((side) => {
            const pid = r[side];
            const win = r.state === 'done' && r.winnerSide === side;
            return `<div class="br-p ${win ? 'win' : ''}"><span>${pid !== undefined ? esc(pname(t, pid)) : '<span class="muted">…</span>'}</span><b>${scoreOf(m, side)}</b></div>`;
          }).join('')}</div>`;
        }).join('')}</div></div>`;
      }).join('');
    };
    const extra = t.matches.filter((m) => m.stage === 'gf' || m.stage === 'third').filter((m) => R.get(m.id).state !== 'skip');
    body = `
      <h3 class="group">${s.double ? 'Gewinnerrunde' : 'Turnierbaum'}</h3>
      <div class="bracket">${col('wb')}</div>
      ${s.double ? `<h3 class="group">Verliererrunde</h3><div class="bracket">${col('lb')}</div>` : ''}
      ${extra.length ? `<h3 class="group">Finalspiele</h3><div class="tm-list">${extra.map(matchCard).join('')}</div>` : ''}`;
  } else {
    // Statistik aus allen gespielten Turnierspielen
    const agg = new Map(t.players.map((p) => [p.id, { id: p.id, games: 0, wins: 0, darts: 0, points: 0, t180: 0, hf: 0, best: null, att: 0, co: 0 }]));
    for (const m of t.matches) {
      if (!m.result) continue;
      const r = R.get(m.id);
      for (const [side, i] of [['a', 0], ['b', 1]]) {
        const x = agg.get(r[side]);
        if (!x) continue;
        x.games++;
        if (m.result.winner === side) x.wins++;
        const full = m.result.matchId && D.matches.find((mm) => mm.id === m.result.matchId);
        if (!full) continue;
        const st = full.result.stats[i];
        x.darts += st.darts; x.points += st.points; x.t180 += st.t180; x.att += st.attempts; x.co += st.checkouts;
        x.hf = Math.max(x.hf, st.highFinish);
        if (st.bestLeg && (x.best == null || st.bestLeg < x.best)) x.best = st.bestLeg;
      }
    }
    const rows = [...agg.values()].map((x) => ({ ...x, avg: x.darts ? (x.points / x.darts) * 3 : null }))
      .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));
    body = `<section class="card table-card">
      <div class="ts-row head"><span>Spieler</span><span>Ø</span><span>S/Sp</span><span>180</span><span>HF</span><span>CO</span></div>
      ${rows.map((x) => `<div class="ts-row"><span class="gt-name">${avatar(tp(t, x.id), 'xs')}<span>${esc(pname(t, x.id))}</span></span>
        <b>${fmtNum(x.avg)}</b><span>${x.wins}/${x.games}</span><span>${x.t180}</span><span>${x.hf || '–'}</span><span>${fmtPct(x.co, x.att)}</span></div>`).join('')}
    </section>
    <p class="muted small">Ø = 3-Dart-Average, S/Sp = Siege/Spiele, HF = höchstes Finish, CO = Checkout-Quote. Manuell eingetragene Ergebnisse zählen nur bei Siegen und Spielen.</p>`;
  }

  root.innerHTML = `
    ${pageHead(t.name, { backHref: '#/tournaments', right: `<button class="icon-btn" data-act="menu" aria-label="Menü">${ICON_DOTS}</button>` })}
    <p class="muted small center">${esc(MODES[s.mode])} · ${t.players.length} Spieler${s.double ? ' · Doppel-K.-o.' : ''}</p>
    ${place.length ? `<section class="card winner-card"><div class="big-emoji">🏆</div>
      <h2>${esc(place[0].ids.map((x) => pname(t, x)).join(', '))} gewinnt!</h2>
      <div class="podium">${place.slice(0, 4).map((p) => `<div><span>${MEDAL[p.place] || `${p.place}.`}</span>${esc(p.ids.map((x) => pname(t, x)).join(' & '))}</div>`).join('')}</div>
    </section>` : ''}
    <div class="seg">${tabs.map(([k, l]) => `<a href="#/tournament/${t.id}/${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</div>
    ${body}
  `;

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.play) {
      const mid = b.dataset.play;
      if (D.active?.tournament?.mid === mid) { go('#/game'); return; }
      if (D.active && !(await confirmDlg('Es läuft noch ein anderes Spiel. Dieses abbrechen und das Turnierspiel starten?', { ok: 'Turnierspiel starten', danger: true }))) return;
      startTournamentMatch(t, mid);
      go('#/game');
    } else if (b.dataset.mmenu) {
      const m = t.matches.find((x) => x.id === b.dataset.mmenu);
      const opts = m.result
        ? [{ label: 'Ergebnis ändern', value: 'edit' }, { label: 'Ergebnis löschen', value: 'clear', danger: true }]
        : [{ label: 'Ergebnis eintragen', value: 'edit', sub: 'Wenn das Spiel woanders gezählt wurde' }];
      const v = await actionSheet(matchLabel(t, m), opts);
      if (!v) return;
      if (m.result && !canClearResult(t, m.id)) {
        toast('Geht nicht mehr: Folgespiele sind schon gespielt');
        return;
      }
      if (v === 'clear') {
        if (!(await confirmDlg('Ergebnis löschen? Der Spielbericht bleibt im Verlauf.', { ok: 'Löschen', danger: true }))) return;
        m.result = null;
        updateTournamentStatus(t);
        save();
        rerender();
      } else if (v === 'edit') {
        enterResult(t, m, R.get(m.id));
      }
    } else if (b.dataset.act === 'startko' || b.dataset.act === 'resume') {
      if (D.active?.tournament?.id === t.id) { toast('Erst das laufende Turnierspiel beenden oder abbrechen'); return; }
      if (b.dataset.act === 'startko') { leagueToKo(t); return; }
      if (!(await confirmDlg('Liga fortsetzen? Die offenen Ligaspiele kommen zurück, die K.-o.-Phase wird wieder entfernt.', { ok: 'Liga fortsetzen' }))) return;
      resumeLeague(t);
      updateTournamentStatus(t);
      save();
      rerender();
    } else if (b.dataset.act === 'order') {
      editOrder(t, R);
    } else if (b.dataset.act === 'menu') {
      const v = await actionSheet(t.name, [
        { label: 'Umbenennen', value: 'rename' },
        { label: 'Turnier löschen', value: 'del', danger: true, sub: 'Gespielte Spiele bleiben im Verlauf' },
      ]);
      if (v === 'rename') {
        const name = prompt('Name des Turniers', t.name);
        if (name && name.trim()) { t.name = name.trim(); save(); rerender(); }
      } else if (v === 'del' && (await confirmDlg(`Turnier „${t.name}“ löschen?`, { ok: 'Löschen', danger: true }))) {
        D.tournaments = D.tournaments.filter((x) => x !== t);
        if (D.active?.tournament?.id === t.id) delete D.active.tournament;
        save();
        go('#/tournaments', true);
      }
    }
  });
}

// Liga beenden: Teilnehmerzahl und Format der K.-o.-Phase wählen
function leagueToKo(t) {
  const s = t.settings;
  const rows = cutStandings(t);
  const open = t.matches.filter((m) => m.stage === 'group' && !m.result).length;
  const sizes = [2, 4, 8].filter((x) => x <= t.players.length);
  let size = sizes.includes(s.playoffs) ? s.playoffs : sizes.includes(4) && t.players.length > 4 ? 4 : 2;
  let fmt = { ...(s.playoffs ? s.formats.ko : s.formats.group) };
  let third = s.third;
  const uneven = new Set(rows.map((x) => x.played)).size > 1;
  sheet({
    title: open ? 'Liga beenden' : 'K.-o.-Phase',
    className: 'tall',
    onMount: (body, close) => {
      const draw = () => {
        body.innerHTML = `
          ${open ? `<p class="muted small">${open === 1 ? '1 offenes Ligaspiel entfällt' : `${open} offene Ligaspiele entfallen`}. Gesetzt wird nach der aktuellen Tabelle.</p>` : ''}
          ${uneven ? '<p class="form-error">Noch nicht alle haben gleich viele Spiele. Fairer ist es, den Spieltag erst zu Ende zu spielen.</p>' : ''}
          <div class="setup">
            <div class="setup-row"><span>Wer kommt weiter?</span>${seg('size', size, sizes.map((x) => [x, `Top ${x}`]))}</div>
            ${size >= 4 && !(s.playoffs && s.double) ? `<div class="set-line-row"><span>Spiel um Platz 3</span><label class="switch"><input type="checkbox" data-third ${third ? 'checked' : ''}><span></span></label></div>` : ''}
          </div>
          <button class="list-item row-item" data-kofmt><span class="grow"><b>Format der K.-o.-Spiele</b><span class="muted small">${esc(fmtSummary(fmt))}</span></span>${ICON_CHEVRON}</button>
          <div class="pick-list">${rows.map((x, i) => `<div class="pick-row ${i < size ? '' : 'ko-out'}"><span class="pick-no">${i + 1}</span>${avatar(tp(t, x.id), 'xs')}
            <span class="grow">${esc(pname(t, x.id))}</span><span class="muted small">${x.played} ${x.played === 1 ? 'Spiel' : 'Spiele'} · ${x.pts} Pkt</span></div>`).join('')}</div>
          <button class="btn primary block" data-go>K.-o.-Phase starten</button>`;
      };
      draw();
      body.addEventListener('change', (e) => { if (e.target.matches('[data-third]')) third = e.target.checked; });
      body.addEventListener('click', async (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.size) { size = Number(b.dataset.size); draw(); } else if (b.hasAttribute('data-kofmt')) {
          const r = await editFormat('Format K.-o.-Spiele', fmt);
          if (r?.fmt) { fmt = r.fmt; draw(); }
        } else if (b.hasAttribute('data-go')) {
          startKo(t, size, { fmt, third });
          updateTournamentStatus(t);
          save();
          close();
          rerender();
          toast('K.-o.-Phase gestartet');
        }
      });
    },
  });
}

// Reihenfolge der offenen Spiele ändern
function editOrder(t, R) {
  const open = () => orderedMatches(t).filter((m) => R.get(m.id).state === 'ready');
  sheet({
    title: 'Reihenfolge der Spiele',
    className: 'tall',
    onClose: () => rerender(),
    onMount: (body) => {
      const draw = () => {
        const ms = open();
        body.innerHTML = `
          <div class="pick-list">${ms.map((m, i) => `<div class="pick-row">
            <span class="pick-no">${i + 1}</span>
            <span class="grow ord-name"><b>${esc(pname(t, R.get(m.id).a))} – ${esc(pname(t, R.get(m.id).b))}</b><span class="muted small">${esc(matchLabel(t, m))}</span></span>
            <button class="icon-btn" data-to="0" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="ganz nach oben">${ICON_TOP}</button>
            <button class="icon-btn" data-to="${i - 1}" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="nach oben">${ICON_UP}</button>
            <button class="icon-btn flip" data-to="${i + 1}" data-i="${i}" ${i === ms.length - 1 ? 'disabled' : ''} aria-label="nach unten">${ICON_UP}</button></div>`).join('')}</div>
          ${t.order ? '<button class="btn ghost block" data-reset>Ursprüngliche Reihenfolge</button>' : ''}`;
      };
      draw();
      body.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b || b.disabled) return;
        if (b.hasAttribute('data-reset')) delete t.order;
        else {
          const ids = open().map((m) => m.id);
          const [id] = ids.splice(Number(b.dataset.i), 1);
          ids.splice(Number(b.dataset.to), 0, id);
          t.order = ids;
        }
        save();
        draw();
      });
    },
  });
}

// Ergebnis von Hand eintragen
function enterResult(t, m, r) {
  const f = formatFor(t, m);
  const target = f.sets > 1 ? f.sets : f.legs;
  const unit = f.sets > 1 ? 'Sets' : 'Legs';
  const sc = m.result ? [scoreOf(m, 'a'), scoreOf(m, 'b')] : [0, 0];
  sheet({
    title: 'Ergebnis eintragen',
    onMount: (body, close) => {
      const draw = () => {
        const ok = (sc[0] === target) !== (sc[1] === target);
        body.innerHTML = `
          <p class="muted small">${esc(matchLabel(t, m))} · First to ${target} ${unit}</p>
          ${['a', 'b'].map((side, i) => `<div class="set-line-row"><span class="gt-name">${avatar(tp(t, r[side]), 'xs')}<b>${esc(pname(t, r[side]))}</b></span>
            ${stepper(String(i), sc[i], 0, target, 'sc')}</div>`).join('')}
          <button class="btn primary block" data-save ${ok ? '' : 'disabled'}>Speichern</button>
          ${ok ? '' : `<p class="muted small center">Genau ein Spieler muss ${target} ${unit} haben.</p>`}`;
      };
      draw();
      body.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b || b.disabled) return;
        if (b.dataset.sc != null) {
          const i = Number(b.dataset.sc);
          sc[i] = Math.min(target, Math.max(0, sc[i] + Number(b.dataset.d)));
          draw();
        } else if (b.hasAttribute('data-save')) {
          const winner = sc[0] === target ? 'a' : 'b';
          m.result = f.sets > 1
            ? { winner, legs: [0, 0], sets: [...sc], manual: true }
            : { winner, legs: [...sc], sets: null, manual: true };
          updateTournamentStatus(t);
          save();
          close();
          rerender();
        }
      });
    },
  });
}
