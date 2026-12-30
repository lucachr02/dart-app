// Einstellungen, Backup, Info
import { D, save, flush, replaceData, isValidBackup, defaultData, previewMerge, applyMerge } from '../store.js';
import { rerender } from '../router.js';
import { actionSheet, confirmDlg, toast, shareFile } from '../ui.js';
import { applyTheme } from '../theme.js';
import { esc } from '../util.js';
import { VOICES, call, loadVoice } from '../caller.js';

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

async function merge(data) {
  const p = previewMerge(data);
  const parts = [
    p.matches.length && count(p.matches.length, 'Spiel', 'Spiele'),
    p.trainings.length && count(p.trainings.length, 'Training', 'Trainings'),
    p.tournaments.length && count(p.tournaments.length, 'Turnier', 'Turniere'),
    p.updated.length && count(p.updated.length, 'neuerer Turnierstand', 'neuere Turnierstände'),
    p.players.length && `${count(p.players.length, 'neuer Spieler', 'neue Spieler')} (${p.players.map((x) => x.name).join(', ')})`,
  ].filter(Boolean);
  if (!parts.length) { toast('Alles schon vorhanden ✅'); return; }
  const hint = p.players.length ? ' Heißt jemand davon hier nur anders? Dann abbrechen und die Namen vorher auf beiden Geräten gleich schreiben.' : '';
  if (!(await confirmDlg(`Dazu kommen: ${parts.join(', ')}.${hint}`, { ok: 'Zusammenführen' }))) return;
  await applyMerge(p);
  toast('Zusammengeführt ✅');
  rerender();
}

export function settingsView(root) {
  const s = D.settings;
  const seg = (name, value, opts) => `<div class="seg small">${opts
    .map(([v, l]) => `<button data-set="${name}" data-v="${v}" class="${v === value ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;

  root.innerHTML = `
    <header><h1 class="title">Mehr</h1></header>

    <h3 class="group">Darstellung</h3>
    <section class="card settings">
      <div class="set-line-row"><span>Design</span>${seg('theme', s.theme, [['system', 'Auto'], ['light', 'Hell'], ['dark', 'Dunkel']])}</div>
    </section>

    <h3 class="group">Caller</h3>
    <section class="card settings">
      <div class="chips wrap">${[['off', 'Aus'], ...Object.entries(VOICES).map(([k, v]) => [k, v.name])].map(([k, l]) => `<button class="chip ${s.caller === k ? 'on' : ''}" data-voice="${k}">${l}</button>`).join('')}</div>
      ${VOICES[s.caller] ? `<p class="small">${VOICES[s.caller].info}</p>` : ''}
      <p class="muted small">Tippe auf eine Stimme, um sie zu hören. Angesagt werden bei X01 jede Aufnahme und der Rest, sobald er checkbar ist, bei X01 und Cricket außerdem gewonnene Legs, Sets und Spiele. Jede Stimme wird einmal geladen (rund 5 MB) und geht danach auch offline. Auf dem iPhone muss der Ton an sein (Stummschalter aus).</p>
    </section>

    <h3 class="group">Daten</h3>
    <section class="card settings">
      <p class="muted small">Alle Daten bleiben auf diesem Gerät. Sichere sie ab und zu als Datei,
        z. B. in iCloud Drive (Teilen → „In Dateien sichern“).</p>
      <p class="muted small">Zwei Geräte abgleichen: hier exportieren, Datei aufs andere Gerät schicken, dort importieren und „Zusammenführen“ wählen. Danach dasselbe in die andere Richtung.</p>
      <button class="btn secondary block" data-act="backup">Backup exportieren</button>
      <button class="btn secondary block" data-act="restore">Backup importieren</button>
      <input type="file" accept="application/json,.json" hidden data-file>
      <button class="btn ghost block danger-text" data-act="wipe">Alle Daten löschen</button>
    </section>

    <h3 class="group">Info</h3>
    <section class="card settings">
      <p class="small muted">${D.players.length} Spieler · ${D.matches.length} Spiele · ${D.trainings.length} Trainings gespeichert</p>
      <p class="small muted">Installieren: In Safari auf „Teilen“ und dann „Zum Home-Bildschirm“ tippen.</p>
    </section>
  `;

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.set) {
      s[b.dataset.set] = b.dataset.v;
      applyTheme();
      save();
      rerender();
      return;
    }
    if (b.dataset.voice) {
      s.caller = b.dataset.voice;
      save();
      rerender();
      if (s.caller === 'off') return;
      call(['points', 180]);
      loadVoice().catch(() => toast('Stimme konnte nicht geladen werden. Bist du online?'));
      return;
    }
    const act = b.dataset.act;
    const stamp = new Date().toISOString().slice(0, 10);
    if (act === 'backup') {
      await flush();
      await shareFile(`darts-backup-${stamp}.json`, JSON.stringify(D), 'application/json');
    } else if (act === 'restore') {
      root.querySelector('[data-file]').click();
    } else if (act === 'wipe') {
      if (!(await confirmDlg('Wirklich ALLE Spieler und Spiele löschen? Das kann nicht rückgängig gemacht werden.', { ok: 'Alles löschen', danger: true }))) return;
      if (!(await confirmDlg('Letzte Chance: Hast du ein Backup? Wirklich löschen?', { ok: 'Ja, löschen', danger: true }))) return;
      await replaceData(defaultData());
      applyTheme();
      toast('Alle Daten gelöscht');
      rerender();
    }
  });

  root.addEventListener('change', async (e) => {
    const f = e.target.closest('[data-file]');
    if (!f || !f.files[0]) return;
    try {
      const data = JSON.parse(await f.files[0].text());
      if (!isValidBackup(data)) throw new Error('invalid');
      const choice = await actionSheet('Backup importieren', [
        { label: 'Zusammenführen', value: 'merge', sub: 'Fehlende Spiele kommen dazu, deine bleiben erhalten' },
        { label: 'Alles ersetzen', value: 'replace', danger: true, sub: 'Deine aktuellen Daten werden überschrieben' },
      ]);
      if (choice === 'merge') return void (await merge(data));
      if (choice !== 'replace') return;
      const ok = await confirmDlg(`Backup mit ${data.players.length} Spielern und ${data.matches.length} Spielen laden? Deine aktuellen Daten werden ersetzt.`, { ok: 'Wiederherstellen', danger: true });
      if (!ok) return;
      await replaceData(data);
      applyTheme();
      toast('Backup wiederhergestellt ✅');
      rerender();
    } catch {
      toast('Diese Datei ist kein gültiges Backup');
    } finally {
      f.value = '';
    }
  });
}
