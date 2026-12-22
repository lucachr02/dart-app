// Verlauf: beendete Spiele und Detailansicht eines Spiels
import { D, save, who, avatar, sortedMatches, newMatch, player, tournament, updateTournamentStatus } from '../store.js';
import { canClearResult, matchLabel } from '../tournament.js';
import { go } from '../router.js';
import { actionSheet, confirmDlg, pageHead, sheet, toast, ICON_DOTS, ICON_CHEVRON } from '../ui.js';
import { esc, fmtNum, fmtDateTime } from '../util.js';
import { isCricket, replayMatch, undoDart } from '../match.js';
import { cricketTable } from './cricket.js';
import { dartLabel, configLabel, formatLabel } from '../x01.js';
import { statsTable } from './game.js';
import { newRecords } from '../stats.js';
import { recordText } from './records.js';

const avgText = (m, i) => (isCricket(m) ? `MPR ${fmtNum(m.result.stats[i].mpr)}` : `Ø ${fmtNum(m.result.stats[i].avg)}`);

// "3 : 1" bzw. bei Sets "2 : 1 Sets"
function scoreLine(m) {
  const r = m.result;
  const vals = m.config.sets > 1 ? r.sets : r.legs;
  return vals.join(' : ') + (m.config.sets > 1 ? ' Sets' : '');
}

export function historyView(root) {
  const list = sortedMatches();
  root.innerHTML = `
    <header><p class="kicker muted">${list.length} ${list.length === 1 ? 'Spiel' : 'Spiele'}</p><h1 class="title">Verlauf</h1></header>
    ${list.length ? `<section class="card list">${list.map((m) => {
      const r = m.result;
      const solo = m.players.length === 1;
      return `<a class="list-item match-item" href="#/match/${m.id}">
        <span class="match-top"><span class="muted small">${esc(fmtDateTime(m.finished))}</span><span class="muted small">${esc(configLabel(m.config))}</span></span>
        ${m.tournament && tournament(m.tournament.id) ? `<span class="small t-tag">🏆 ${esc(tournament(m.tournament.id).name)}</span>` : ''}
        <span class="match-players">${m.players.map((p, i) => `<span class="mp ${r.winner === i && !solo ? 'win' : ''}">${avatar(p, 'xs')}${esc(who(p).name)}
          <small>${avgText(m, i)}</small></span>`).join('')}</span>
        ${solo ? '' : `<span class="match-score">${esc(scoreLine(m))}</span>`}
      </a>`;
    }).join('')}</section>` : `<section class="card empty-state">
      <div class="big-emoji">🎯</div><b>Noch keine Spiele</b>
      <p class="muted small">Beendete Spiele erscheinen hier mit allen Statistiken.</p>
      <a class="btn primary" href="#/">Spiel starten</a></section>`}
  `;
}

export function matchView(root, id, won) {
  const m = D.matches.find((x) => x.id === id);
  if (!m) { go('#/history', true); return; }
  const st = replayMatch(m);
  const r = m.result;
  const solo = m.players.length === 1;
  const recs = newRecords(m);
  const winnerName = r.winner != null ? who(m.players[r.winner]).name : '';
  const t = m.tournament && tournament(m.tournament.id);
  const tm = t && t.matches.find((x) => x.id === m.tournament.mid);

  root.innerHTML = `
    ${pageHead(won ? 'Spiel beendet' : 'Spiel', { backHref: won ? '#/' : '#/history', right: `<button class="icon-btn" data-act="menu" aria-label="Menü">${ICON_DOTS}</button>` })}
    ${won ? `<section class="card winner-card">
      <div class="big-emoji">🏆</div>
      <h2>${solo ? 'Geschafft!' : `${esc(winnerName)} gewinnt!`}</h2>
      ${solo ? `<p class="muted">${r.stats[0].darts} Darts · ${avgText(m, 0)}</p>` : ''}
    </section>` : ''}
    ${t ? `<a class="card t-link row-item" href="#/tournament/${t.id}"><span class="grow"><b>🏆 ${esc(t.name)}</b>
      <span class="muted small">${tm ? esc(matchLabel(t, tm)) : ''}</span></span>${ICON_CHEVRON}</a>` : ''}
    <section class="card">
      <div class="muted small">${esc(fmtDateTime(m.finished))} · ${esc(configLabel(m.config))} · ${esc(formatLabel(m.config))}</div>
      <div class="score-board">${m.players.map((p, i) => `
        <div class="sb-p ${r.winner === i && !solo ? 'win' : ''}">${avatar(p)}<span>${esc(who(p).name)}</span>
          <b>${m.config.sets > 1 ? r.sets[i] : r.legs[i]}</b></div>`).join('<span class="sb-sep">:</span>')}</div>
    </section>
    ${won && t ? `<a class="btn primary block" href="#/tournament/${t.id}">Zurück zum Turnier</a>` : ''}
    ${won && !t ? `<div class="row gap">
      <button class="btn primary grow" data-act="rematch">Revanche</button>
      <a class="btn secondary grow" href="#/">Startseite</a></div>` : ''}

    ${recs.length ? `<section class="card rec-card"><b>⭐ Neue persönliche Rekorde</b>
      ${recs.map((x) => `<p class="small"><b>${esc(who(m.players[x.i]).name)}</b>: ${recordText(x, m.config.start)}</p>`).join('')}</section>` : ''}

    <h3 class="group">Statistik</h3>
    <section class="card">${isCricket(m) ? cricketTable(m.players, r.stats) : statsTable(m.players, r.stats)}</section>
    ${m.players.length === 2 && !isCricket(m) ? `<a class="card row-item t-link" href="#/h2h/${m.players[0].id}/${m.players[1].id}"><span class="grow"><b>Kopf-an-Kopf-Bilanz</b></span>${ICON_CHEVRON}</a>` : ''}

    <h3 class="group">Legs</h3>
    <section class="card list">${st.legs.filter((l) => l.winner != null).map((l, i) => {
      const ct = l.turns[l.turns.length - 1];
      const darts = l.turns.filter((t) => t.p === l.winner).reduce((a, t) => a + t.darts.length, 0);
      return `<button class="list-item row-item" data-leg="${st.legs.indexOf(l)}">
        <span class="grow"><b>${m.config.sets > 1 ? `Set ${l.set + 1} · ` : ''}Leg ${i + 1}: ${esc(who(m.players[l.winner]).name)}</b>
        <span class="muted small">${darts} Darts${isCricket(m) ? (m.config.variant === 'none' ? '' : ` · Punkte ${l.score.join(' : ')}`) : ` · Finish ${ct.before} (${ct.darts.map(dartLabel).join(' ')})`}</span></span>${ICON_CHEVRON}</button>`;
    }).join('')}</section>
    ${won ? '<button class="btn ghost block" data-act="undo">Letzten Dart zurücknehmen</button>' : ''}
  `;

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act],[data-leg]');
    if (!b) return;
    if (b.dataset.leg) return showLeg(m, st.legs[Number(b.dataset.leg)]);
    const act = b.dataset.act;
    if (act === 'rematch') {
      const ids = m.players.map((p) => p.id).filter((pid) => player(pid));
      if (ids.length !== m.players.length) { toast('Ein Spieler wurde gelöscht'); return; }
      const nm = newMatch(m.config, ids);
      nm.firstStarter = ((m.firstStarter || 0) + 1) % ids.length; // Anwurf wechselt
      D.active = nm;
      save();
      go('#/game');
    } else if (act === 'undo') {
      if (D.active && !(await confirmDlg('Es läuft bereits ein anderes Spiel. Dieses wird dabei verworfen.', { ok: 'Trotzdem', danger: true }))) return;
      if (tm && tm.result?.matchId === m.id) {
        if (!canClearResult(t, tm.id)) { toast('Geht nicht mehr: Folgespiele im Turnier sind schon gespielt'); return; }
        tm.result = null;
        updateTournamentStatus(t);
      }
      D.matches = D.matches.filter((x) => x !== m);
      delete m.finished;
      delete m.result;
      undoDart(m);
      D.active = m;
      save();
      go('#/game', true);
    } else if (act === 'menu') {
      const v = await actionSheet('Spiel', [{ label: 'Spiel löschen', value: 'del', danger: true, sub: t ? 'Das Turnierergebnis bleibt bestehen' : '' }]);
      if (v === 'del' && (await confirmDlg('Dieses Spiel samt Statistik löschen?', { ok: 'Löschen', danger: true }))) {
        D.matches = D.matches.filter((x) => x !== m);
        // Turnierergebnis bleibt erhalten, nur ohne Spielbericht
        if (tm && tm.result?.matchId === m.id) { delete tm.result.matchId; delete tm.result.pd; tm.result.manual = true; }
        save();
        go('#/history', true);
      }
    }
  });
}

// Aufnahme für Aufnahme eines Legs
function showLeg(m, leg) {
  const ck = isCricket(m);
  sheet({
    title: 'Leg-Verlauf',
    className: 'tall',
    html: `<div class="leg-table">
      <div class="lt-row head"><span></span><span>Darts</span><span>${ck ? 'Marks' : 'Punkte'}</span><span>${ck ? 'Punkte' : 'Rest'}</span></div>
      ${leg.turns.map((t) => `<div class="lt-row ${t.checkout || (ck && t === leg.turns[leg.turns.length - 1]) ? 'fin' : ''}">
        <span>${avatar(m.players[t.p], 'xs')}</span>
        <span class="lt-darts">${t.darts.map((d) => `<span class="${d.dead || (ck && !d.marks) ? 'dead' : ''}">${dartLabel(d)}</span>`).join('')}</span>
        <span>${ck ? t.marks : t.bust ? '<span class="bust">Bust</span>' : t.points}</span>
        <b>${ck ? (t.points ? `+${t.points}` : '') : t.checkout ? '✔' : t.rest}</b></div>`).join('')}
    </div>`,
  });
}
