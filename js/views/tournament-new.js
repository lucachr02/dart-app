// Neues Turnier: Modus, Spieler, alle Optionen und Spielformate je Runde
import { D, save, player, avatar, tourDraft } from '../store.js';
import { aggregate, matchesOf } from '../stats.js';
import { go } from '../router.js';
import { pageHead, toast, ICON_X, ICON_UP, ICON_PLUS, ICON_CHEVRON } from '../ui.js';
import { esc } from '../util.js';
import {
  MODES, TIEBREAKERS, ROUND_NAMES, defaultSettings, validate, koRoundKeys, koSize, groupSizes, createTournament,
} from '../tournament.js';
import { askNewPlayer } from './home.js';
import { editFormat, fmtSummary, seg, stepper } from './format.js';

const MAX = 64;

const MODE_INFO = {
  league: 'Alle spielen in einer Tabelle, jeder gegen jeden oder mit fester Anzahl Spiele. Optional entscheiden danach Playoffs.',
  ko: 'Wer verliert, scheidet aus. Mit Doppel-K.-o. erst nach der zweiten Niederlage.',
  groups: 'Erst Gruppen mit jeder gegen jeden, die Besten spielen danach im K.-o.-System.',
};

const roundsLabel = (r) => (r === 1 ? 'Hinrunde' : r === 2 ? 'Hin- und Rückrunde' : `${r} Durchgänge`);

function sw(name, on) {
  return `<label class="switch"><input type="checkbox" data-sw="${name}" ${on ? 'checked' : ''}><span></span></label>`;
}

// Anzahl Spiele (ohne Freilose), als Vorschau
function countMatches(s, n) {
  if (validate(s, n)) return null;
  const rr = (k) => (k * (k - 1)) / 2 * s.rounds;
  let c = 0;
  if (s.mode !== 'ko') {
    const sizes = s.mode === 'league' ? [n] : groupSizes(n, s.groups);
    c += s.mode === 'league' && s.games ? (n * s.games) / 2 : sizes.reduce((a, k) => a + rr(k), 0);
  }
  const k = koSize(s, n);
  if (k >= 2) {
    c += k - 1;
    if (s.double && k >= 3) c += k - 1; // grob: Verliererrunde + Finale
    else if (s.third && k >= 4) c += 1;
  }
  return c;
}

export function tournamentNewView(root) {
  const dr = tourDraft();
  const s = dr.settings;
  // Ältere Entwürfe ergänzen
  dr.settings = { ...defaultSettings(), ...s, formats: { ...defaultSettings().formats, ...s.formats } };
  const S = dr.settings;
  dr.playerIds = dr.playerIds.filter((id) => player(id));

  const draw = () => {
    const n = dr.playerIds.length;
    const sel = dr.playerIds.map(player);
    const avail = D.players.filter((p) => !dr.playerIds.includes(p.id));
    const err = validate(S, n);
    const ko = koSize(S, n);
    const hasKo = S.mode === 'ko' || (S.mode === 'league' ? S.playoffs > 0 : true);
    const hasGroups = S.mode !== 'ko';
    const keys = hasKo ? koRoundKeys(Math.max(ko, 2), S) : [];
    const cnt = countMatches(S, n);
    const tbList = S.tiebreak.concat(Object.keys(TIEBREAKERS).filter((k) => !S.tiebreak.includes(k)));

    root.innerHTML = `
      ${pageHead('Neues Turnier', { backHref: '#/tournaments' })}

      <section class="card">
        <input class="input title-input" data-name maxlength="40" placeholder="Name, z. B. Vereinsmeisterschaft" value="${esc(dr.name)}">
      </section>

      <h3 class="group">Modus</h3>
      <section class="card">
        ${seg('mode', S.mode, [['league', 'Liga'], ['ko', 'K.-o.'], ['groups', 'Gruppen + K.-o.']])}
        <p class="muted small">${MODE_INFO[S.mode]}</p>
      </section>

      <h3 class="group">Spieler <span class="muted">${n}/${MAX}${S.seeding !== 'random' && S.mode !== 'league' ? ' · Reihenfolge = Setzliste' : ''}</span></h3>
      <section class="card">
        ${sel.length ? `<div class="pick-list">${sel.map((p, i) => `
          <div class="pick-row"><span class="pick-no">${i + 1}</span>${avatar(p)}<span class="grow">${esc(p.name)}</span>
            <button class="icon-btn" data-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="nach oben">${ICON_UP}</button>
            <button class="icon-btn" data-remove="${p.id}" aria-label="entfernen">${ICON_X}</button></div>`).join('')}</div>` : '<p class="muted small">Tippe unten auf Spieler, um sie hinzuzufügen.</p>'}
        <div class="chips wrap">
          ${avail.map((p) => `<button class="chip player-chip" data-add="${p.id}">${avatar(p, 'xs')}${esc(p.name)}</button>`).join('')}
          ${avail.length > 1 ? '<button class="chip" data-act="all">Alle hinzufügen</button>' : ''}
          <button class="chip add-chip" data-act="new">${ICON_PLUS} Neuer Spieler</button>
        </div>
      </section>

      ${hasGroups ? `
      <h3 class="group">${S.mode === 'league' ? 'Liga' : 'Gruppenphase'}</h3>
      <section class="card setup">
        ${S.mode === 'groups' ? `
          <div class="set-line-row"><span>Anzahl Gruppen</span>${stepper('groups', S.groups, 1, 16)}</div>
          ${n >= 2 ? `<p class="muted small">Gruppengrößen: ${groupSizes(n, S.groups).join(', ')}</p>` : ''}
          <div class="set-line-row"><span>Weiter pro Gruppe</span>${stepper('advance', S.advance, 1, 8)}</div>` : ''}
        ${S.mode === 'league' ? `<div class="setup-row"><span>Spielplan</span>
          ${seg('plan', S.games ? 'fixed' : 'all', [['all', 'Jeder gegen jeden'], ['fixed', 'Feste Anzahl Spiele']])}</div>` : ''}
        ${S.mode === 'league' && S.games ? `<div class="set-line-row"><span>Spiele pro Spieler</span>${stepper('games', S.games, 1, Math.max(1, n - 1))}</div>
          <p class="muted small">Die Gegner werden ausgelost, niemand trifft zweimal auf denselben.</p>`
        : `<div class="set-line-row"><span>Durchgänge <span class="muted small">(${roundsLabel(S.rounds)})</span></span>${stepper('rounds', S.rounds, 1, 4)}</div>`}
        <div class="set-line-row"><span>Punkte für Sieg</span>${stepper('winPts', S.winPts, 1, 5)}</div>
        <div class="set-line-row"><span>Punkte für Niederlage</span>${stepper('lossPts', S.lossPts, 0, S.winPts - 1)}</div>
        ${S.mode === 'league' ? `<div class="setup-row"><span>Playoffs danach</span>
          ${seg('playoffs', S.playoffs, [[0, 'Keine'], [2, 'Top 2'], [4, 'Top 4'], [8, 'Top 8']])}</div>` : ''}
        <div class="setup-row"><span>Bei Punktgleichheit <span class="muted small">(Reihenfolge, Häkchen = aktiv)</span></span>
          <div class="tb-list">${tbList.map((k) => {
            const on = S.tiebreak.includes(k);
            const i = S.tiebreak.indexOf(k);
            return `<div class="tb-row ${on ? '' : 'off'}">
              <label class="check-row grow"><input type="checkbox" data-tb="${k}" ${on ? 'checked' : ''}>${on ? `${i + 1}. ` : ''}${TIEBREAKERS[k]}</label>
              ${on ? `<button class="icon-btn" data-tbup="${k}" ${i === 0 ? 'disabled' : ''} aria-label="nach oben">${ICON_UP}</button>` : ''}</div>`;
          }).join('')}</div></div>
      </section>` : ''}

      ${hasKo ? `
      <h3 class="group">K.-o.-Phase${ko >= 2 ? ` <span class="muted">${ko} Teilnehmer</span>` : ''}</h3>
      <section class="card setup">
        ${S.mode === 'groups' ? `<div class="setup-row"><span>Paarungen</span>${seg('koPairing', S.koPairing, [['cross', 'Über Kreuz (A1–B2)'], ['random', 'Ausgelost']])}</div>` : ''}
        <div class="set-line-row"><span>Doppel-K.-o. <span class="muted small">(Verliererrunde)</span></span>${sw('double', S.double)}</div>
        ${S.double ? `<div class="set-line-row"><span>Finale mit Entscheidungsspiel <span class="muted small">(wenn der Sieger der Verliererrunde gewinnt)</span></span>${sw('gfReset', S.gfReset)}</div>`
        : `<div class="set-line-row"><span>Spiel um Platz 3</span>${sw('third', S.third)}</div>`}
        ${ko >= 2 && ko & (ko - 1) ? '<p class="muted small">Die Teilnehmerzahl ist keine Zweierpotenz: Die Besten der Setzliste bekommen in der ersten Runde ein Freilos.</p>' : ''}
      </section>` : ''}

      ${S.mode !== 'league' ? `
      <h3 class="group">Setzliste</h3>
      <section class="card setup">
        ${seg('seeding', S.seeding, [['random', 'Ausgelost'], ['order', 'Reihenfolge'], ['avg', 'Nach Average']])}
        <p class="muted small">${S.seeding === 'random' ? 'Gruppen bzw. Turnierbaum werden zufällig ausgelost.'
          : S.seeding === 'order' ? 'Die Reihenfolge oben ist die Setzliste: Gesetzte Spieler treffen erst spät aufeinander.'
            : 'Gesetzt wird nach dem bisherigen 3-Dart-Average der Spieler.'}${S.mode === 'groups' && S.seeding !== 'random' ? ' Verteilung auf die Gruppen in Schlangenlinie.' : ''}</p>
      </section>` : ''}

      <h3 class="group">Spielformat</h3>
      <section class="card list">
        ${hasGroups ? `<button class="list-item row-item" data-fmt="group"><span class="grow"><b>${S.mode === 'league' ? 'Ligaspiele' : 'Gruppenspiele'}</b>
          <span class="muted small">${esc(fmtSummary(S.formats.group))}</span></span>${ICON_CHEVRON}</button>` : ''}
        ${hasKo ? `<button class="list-item row-item" data-fmt="ko"><span class="grow"><b>K.-o.-Spiele (Standard)</b>
          <span class="muted small">${esc(fmtSummary(S.formats.ko))}</span></span>${ICON_CHEVRON}</button>
          ${keys.map((k) => `<button class="list-item row-item sub" data-fmt="r:${k}"><span class="grow"><b>${ROUND_NAMES[k] || k}</b>
            <span class="muted small">${S.formats.rounds[k] ? esc(fmtSummary(S.formats.rounds[k])) : 'wie Standard'}</span></span>${ICON_CHEVRON}</button>`).join('')}` : ''}
      </section>
      <section class="card settings">
        <div class="set-line-row"><span>Anwurf</span>${seg('starter', S.starter, [['first', 'Erstgenannter'], ['random', 'Zufällig']], 'small')}</div>
      </section>

      ${err ? `<p class="form-error">${esc(err)}</p>` : `<p class="muted small center">${cnt} Spiele${S.mode !== 'ko' && hasKo ? ' inkl. K.-o.-Phase' : ''}</p>`}
      <button class="btn primary block big-btn" data-act="create" ${err ? 'disabled' : ''}>Turnier starten</button>
    `;
  };

  draw();

  root.addEventListener('input', (e) => {
    if (e.target.matches('[data-name]')) { dr.name = e.target.value; save(); }
  });

  root.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.sw) S[t.dataset.sw] = t.checked;
    else if (t.dataset.tb) {
      const k = t.dataset.tb;
      S.tiebreak = t.checked ? [...S.tiebreak, k] : S.tiebreak.filter((x) => x !== k);
    } else return;
    save();
    draw();
  });

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.mode) {
      S.mode = d.mode;
      if (S.mode === 'league' && S.playoffs > dr.playerIds.length) S.playoffs = 0;
    } else if (d.plan) {
      const n = dr.playerIds.length;
      if (d.plan === 'all') S.games = 0;
      else if (!S.games) S.games = n % 2 ? (n > 4 ? 4 : 2) : n > 3 || !n ? 3 : 1;
    } else if (d.playoffs != null) S.playoffs = Number(d.playoffs);
    else if (d.kopairing) S.koPairing = d.kopairing;
    else if (d.seeding) S.seeding = d.seeding;
    else if (d.starter) S.starter = d.starter;
    else if (d.step) {
      const k = d.step;
      S[k] = Math.max(0, S[k] + Number(d.d));
      if (S.lossPts >= S.winPts) S.lossPts = S.winPts - 1;
    } else if (d.tbup) {
      const i = S.tiebreak.indexOf(d.tbup);
      [S.tiebreak[i - 1], S.tiebreak[i]] = [S.tiebreak[i], S.tiebreak[i - 1]];
    } else if (d.add) {
      if (dr.playerIds.length >= MAX) return toast(`Maximal ${MAX} Spieler`);
      dr.playerIds.push(d.add);
    } else if (d.remove) dr.playerIds = dr.playerIds.filter((id) => id !== d.remove);
    else if (d.up) {
      const i = Number(d.up);
      [dr.playerIds[i - 1], dr.playerIds[i]] = [dr.playerIds[i], dr.playerIds[i - 1]];
    } else if (d.act === 'all') {
      for (const p of D.players) if (!dr.playerIds.includes(p.id) && dr.playerIds.length < MAX) dr.playerIds.push(p.id);
    } else if (d.act === 'new') {
      const p = await askNewPlayer();
      if (p && dr.playerIds.length < MAX) dr.playerIds.push(p.id);
    } else if (d.fmt) {
      const f = S.formats;
      if (d.fmt === 'group' || d.fmt === 'ko') {
        const r = await editFormat(d.fmt === 'group' ? 'Format Gruppenspiele' : 'Format K.-o.-Spiele', f[d.fmt]);
        if (r?.fmt) f[d.fmt] = r.fmt;
      } else {
        const k = d.fmt.slice(2);
        const r = await editFormat(`Format ${ROUND_NAMES[k] || k}`, f.rounds[k], { fallback: f.ko });
        if (r?.useDefault) delete f.rounds[k];
        else if (r?.fmt) f.rounds[k] = r.fmt;
      }
    } else if (d.act === 'create') {
      let entrants = dr.playerIds.map(player);
      if (S.seeding === 'avg') entrants = [...entrants].sort((a, b) => (aggregate(matchesOf(b.id), b.id).avg || 0) - (aggregate(matchesOf(a.id), a.id).avg || 0));
      // Nur Runden-Ausnahmen behalten, die es gibt
      const keys = koRoundKeys(Math.max(koSize(S, entrants.length), 2), S);
      for (const k of Object.keys(S.formats.rounds)) if (!keys.includes(k)) delete S.formats.rounds[k];
      const name = dr.name.trim() || `Turnier ${new Date().toLocaleDateString('de-DE')}`;
      const t = createTournament(name, S, entrants);
      D.tournaments.push(t);
      dr.name = '';
      save();
      go(`#/tournament/${t.id}`, true);
      return;
    } else return;
    save();
    draw();
  });
}
