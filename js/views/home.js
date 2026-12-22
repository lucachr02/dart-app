// Startseite: neues Spiel einrichten bzw. laufendes fortsetzen
import { D, save, player, addPlayer, avatar, newMatch, newTraining, who, tournament } from '../store.js';
import { isBot, botLevel } from '../match.js';
import { LEVELS } from '../bot.js';
import { VARIANTS, VARIANT_INFO } from '../cricket.js';
import { TRAININGS, defaultOpts } from '../training.js';
import { go } from '../router.js';
import { confirmDlg, toast, sheet, ICON_X, ICON_UP, ICON_PLUS, ICON_CHEVRON } from '../ui.js';
import { esc, shuffle } from '../util.js';
import { IN_MODES, OUT_MODES, configLabel, formatLabel } from '../x01.js';

const STARTS = [101, 301, 501, 701];
const MAX_PLAYERS = 8;

function seg(name, value, opts) {
  return `<div class="seg full">${opts.map(([v, l]) => `<button data-seg="${name}" data-v="${v}" class="${String(v) === String(value) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
}

function stepper(name, value, min, max) {
  return `<div class="stepper">
    <button data-step="${name}" data-d="-1" ${value <= min ? 'disabled' : ''} aria-label="weniger">−</button>
    <b>${value}</b>
    <button data-step="${name}" data-d="1" ${value >= max ? 'disabled' : ''} aria-label="mehr">+</button></div>`;
}

// Fragt einen Namen ab und legt den Spieler an
export function askNewPlayer() {
  return new Promise((resolve) => {
    sheet({
      title: 'Neuer Spieler',
      html: `<form class="form" data-form>
        <input class="input" name="name" maxlength="24" placeholder="Name" autocomplete="off" required>
        <button class="btn primary block">Anlegen</button></form>`,
      onClose: (v) => resolve(v || null),
      onMount: (body, close) => {
        const f = body.querySelector('[data-form]');
        setTimeout(() => f.name.focus(), 260);
        f.addEventListener('submit', (e) => {
          e.preventDefault();
          const name = f.name.value.trim();
          if (!name) return;
          if (D.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
            toast('Diesen Namen gibt es schon');
            return;
          }
          close(addPlayer(name));
        });
      },
    });
  });
}

export function homeView(root) {
  const c = D.settings.last;
  // Gelöschte Spieler aus der Auswahl entfernen
  c.playerIds = c.playerIds.filter((id) => player(id));

  // Training: ein Spieler, eigenes Spiel und eigene Einstellungen
  const tr = c.train;
  const trOpts = () => (tr.opts[tr.game] = { ...defaultOpts(tr.game), ...tr.opts[tr.game] });
  const trainSetup = () => {
    const def = TRAININGS[tr.game];
    if (!player(tr.playerId)) tr.playerId = D.players.length === 1 ? D.players[0].id : null;
    const o = trOpts();
    return `<section class="card setup">
        <div class="tr-pick">${Object.entries(TRAININGS).map(([k, t]) => `<button data-tr="${k}" class="${k === tr.game ? 'on' : ''}">${esc(t.name)}</button>`).join('')}</div>
        <p class="muted small">${esc(def.info)}</p>
        ${Object.entries(def.opts).map(([k, x]) => `<div class="setup-row"><span>${x.label}</span><div class="seg full">${x.values.map(([v, l], i) => `<button data-opt="${k}" data-i="${i}" class="${v === o[k] ? 'on' : ''}">${l}</button>`).join('')}</div></div>`).join('')}
      </section>
      <h3 class="group">Spieler</h3>
      <section class="card"><div class="chips wrap">
        ${D.players.map((p) => `<button class="chip player-chip ${p.id === tr.playerId ? 'on' : ''}" data-trp="${p.id}">${avatar(p, 'xs')}${esc(p.name)}</button>`).join('')}
        <button class="chip add-chip" data-act="new">${ICON_PLUS} Neuer Spieler</button></div></section>
      <button class="btn primary block big-btn" data-act="train" ${tr.playerId ? '' : 'disabled'}>Training starten</button>`;
  };

  const draw = () => {
    const a = D.active;
    const sel = c.playerIds.map((id) => player(id));
    const avail = D.players.filter((p) => !c.playerIds.includes(p.id));
    const custom = !STARTS.includes(c.start);
    root.innerHTML = `
      <header><p class="kicker muted">Dartzähler</p><h1 class="title">Spielen</h1></header>

      ${a ? `<a class="banner" href="#/game">
        <span class="col"><b>Laufendes Spiel fortsetzen</b>
        <span class="small">${a.tournament && tournament(a.tournament.id) ? `🏆 ${esc(tournament(a.tournament.id).name)} · ` : ''}${esc(a.players.map((p) => who(p).name).join(' vs. '))} · ${esc(configLabel(a.config))}</span></span>
        ${ICON_CHEVRON}</a>` : ''}
      ${D.train ? `<a class="banner" href="#/train"><span class="col"><b>Training fortsetzen</b>
        <span class="small">${esc(TRAININGS[D.train.game].name)}</span></span>${ICON_CHEVRON}</a>` : ''}

      <div class="seg full mode-seg">${[['x01', 'X01'], ['cricket', 'Cricket'], ['train', 'Training']].map(([v, l]) => `<button data-seg="game" data-v="${v}" class="${c.game === v ? 'on' : ''}">${l}</button>`).join('')}</div>

      ${c.game === 'train' ? trainSetup() : `
      ${c.game === 'cricket' ? `<section class="card setup">
        <div class="setup-row"><span>Variante</span>${seg('variant', c.variant, Object.entries(VARIANTS))}</div>
        <p class="muted small">${VARIANT_INFO[c.variant]}</p>
        <div class="set-line-row"><span>Legs <span class="muted small">(First to)</span></span>${stepper('legs', c.legs, 1, 21)}</div>
      </section>` : `
      <section class="card setup">
        <div class="setup-row"><span>Punkte</span>
          <div class="seg full">${STARTS.map((s) => `<button data-start="${s}" class="${s === c.start ? 'on' : ''}">${s}</button>`).join('')}
          <button data-start="custom" class="${custom ? 'on' : ''}">${custom ? c.start : 'Eigene'}</button></div></div>
        <div class="setup-row"><span>Check-in</span>${seg('inMode', c.inMode, Object.entries(IN_MODES).map(([k, v]) => [k, v.replace(' In', '')]))}</div>
        <div class="setup-row"><span>Check-out</span>${seg('outMode', c.outMode, Object.entries(OUT_MODES).map(([k, v]) => [k, v.replace(' Out', '')]))}</div>
        <div class="set-line-row"><span>Legs${c.sets > 1 ? ' pro Set' : ''} <span class="muted small">(First to)</span></span>${stepper('legs', c.legs, 1, 21)}</div>
        <div class="set-line-row"><span>Sets <span class="muted small">${c.sets > 1 ? '(First to)' : '(1 = ohne Sets)'}</span></span>${stepper('sets', c.sets, 1, 13)}</div>
        <p class="muted small">${esc(formatLabel(c))}${c.sets === 1 && c.legs > 1 ? ` · bei 2 Spielern „Best of ${c.legs * 2 - 1}“` : ''}</p>
      </section>`}

      <h3 class="group">Spieler <span class="muted">${sel.length}/${MAX_PLAYERS} · Reihenfolge = Anwurf</span></h3>
      <section class="card">
        ${sel.length ? `<div class="pick-list">${sel.map((p, i) => `
          <div class="pick-row">
            <span class="pick-no">${i + 1}</span>${avatar(p)}
            <span class="grow">${esc(p.name)}</span>
            ${isBot(p.id) ? `<button class="icon-btn lvl" data-bot="-1" ${botLevel(p.id) <= LEVELS[0] ? 'disabled' : ''} aria-label="schwächer">−</button><button class="icon-btn lvl" data-bot="1" ${botLevel(p.id) >= LEVELS[LEVELS.length - 1] ? 'disabled' : ''} aria-label="stärker">+</button>` : ''}
            <button class="icon-btn" data-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="nach oben">${ICON_UP}</button>
            <button class="icon-btn" data-remove="${p.id}" aria-label="entfernen">${ICON_X}</button>
          </div>`).join('')}</div>` : '<p class="muted small">Tippe unten auf einen Spieler, um ihn hinzuzufügen.</p>'}
        ${sel.length > 1 ? '<button class="btn link" data-act="shuffle">🎲 Zufällige Reihenfolge</button>' : ''}
        <div class="chips wrap">
          ${avail.map((p) => `<button class="chip player-chip" data-add="${p.id}">${avatar(p, 'xs')}${esc(p.name)}</button>`).join('')}
          ${sel.some((p) => isBot(p.id)) ? '' : '<button class="chip" data-act="bot">🤖 Computer</button>'}
          <button class="chip add-chip" data-act="new">${ICON_PLUS} Neuer Spieler</button>
        </div>
      </section>

      <button class="btn primary block big-btn" data-act="start" ${sel.some((p) => !isBot(p.id)) ? '' : 'disabled'}>Spiel starten</button>`}
    `;
  };

  draw();

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.start) {
      if (b.dataset.start === 'custom') {
        const v = await askNumber('Eigene Startpunktzahl', c.start, 2, 9999);
        if (v) c.start = v;
      } else c.start = Number(b.dataset.start);
    } else if (b.dataset.seg) {
      c[b.dataset.seg] = b.dataset.v;
    } else if (b.dataset.step) {
      const k = b.dataset.step;
      c[k] = Math.max(1, c[k] + Number(b.dataset.d));
    } else if (b.dataset.add) {
      if (c.playerIds.length >= MAX_PLAYERS) { toast(`Maximal ${MAX_PLAYERS} Spieler`); return; }
      c.playerIds.push(b.dataset.add);
    } else if (b.dataset.remove) {
      c.playerIds = c.playerIds.filter((id) => id !== b.dataset.remove);
    } else if (b.dataset.up) {
      const i = Number(b.dataset.up);
      [c.playerIds[i - 1], c.playerIds[i]] = [c.playerIds[i], c.playerIds[i - 1]];
    } else if (b.dataset.act === 'shuffle') {
      c.playerIds = shuffle(c.playerIds);
    } else if (b.dataset.tr) tr.game = b.dataset.tr;
    else if (b.dataset.trp) tr.playerId = b.dataset.trp;
    else if (b.dataset.opt) trOpts()[b.dataset.opt] = TRAININGS[tr.game].opts[b.dataset.opt].values[Number(b.dataset.i)][0];
    else if (b.dataset.act === 'train') {
      if (D.train && !(await confirmDlg('Es läuft noch ein Training. Dieses verwerfen und ein neues starten?', { ok: 'Neues Training', danger: true }))) return;
      newTraining(tr.game, trOpts(), tr.playerId);
      go('#/train');
      return;
    } else if (b.dataset.act === 'bot') {
      if (c.playerIds.length >= MAX_PLAYERS) { toast(`Maximal ${MAX_PLAYERS} Spieler`); return; }
      c.playerIds.push('bot:50');
    } else if (b.dataset.bot) {
      const i = c.playerIds.findIndex(isBot);
      c.playerIds[i] = `bot:${LEVELS[LEVELS.indexOf(botLevel(c.playerIds[i])) + Number(b.dataset.bot)]}`;
    } else if (b.dataset.act === 'new') {
      const p = await askNewPlayer();
      if (p && c.game === 'train') tr.playerId = p.id;
      else if (p && c.playerIds.length < MAX_PLAYERS) c.playerIds.push(p.id);
    } else if (b.dataset.act === 'start') {
      if (D.active && !(await confirmDlg('Es läuft noch ein Spiel. Dieses Spiel abbrechen und ein neues starten?', { ok: 'Neues Spiel', danger: true }))) return;
      D.active = newMatch(c.game === 'cricket' ? { game: 'cricket', variant: c.variant, legs: c.legs, sets: 1 } : { start: c.start, inMode: c.inMode, outMode: c.outMode, legs: c.legs, sets: c.sets }, c.playerIds);
      save();
      go('#/game');
      return;
    } else return;
    save();
    draw();
  });
}

export function askNumber(title, value, min, max) {
  return new Promise((resolve) => {
    sheet({
      title,
      html: `<form class="form" data-form>
        <input class="input big num" name="v" type="number" inputmode="numeric" min="${min}" max="${max}" value="${value}">
        <button class="btn primary block">Übernehmen</button></form>`,
      onClose: (v) => resolve(v || null),
      onMount: (body, close) => {
        const f = body.querySelector('[data-form]');
        setTimeout(() => { f.v.focus(); f.v.select(); }, 260);
        f.addEventListener('submit', (e) => {
          e.preventDefault();
          const v = Math.round(Number(f.v.value));
          if (!(v >= min && v <= max)) { toast(`Bitte eine Zahl von ${min} bis ${max}`); return; }
          close(v);
        });
      },
    });
  });
}

