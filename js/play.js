// Gemeinsames für alle Spielbildschirme: Bildschirm anlassen, Computerwürfe, Menü
import { D, save } from './store.js';
import { go } from './router.js';
import { actionSheet, confirmDlg } from './ui.js';
import { isBot, botLevel } from './match.js';
import { botDart } from './bot.js';

// Blendet die Tab-Leiste aus und hält den Bildschirm an; liefert die Aufräumfunktion
export function enterGame() {
  document.body.classList.add('in-game');
  let lock = null;
  let left = false;
  const request = async () => {
    try {
      if (document.visibilityState !== 'visible') return;
      lock = await navigator.wakeLock?.request('screen');
      if (left) lock?.release();
    } catch { /* egal */ }
  };
  request();
  document.addEventListener('visibilitychange', request);
  return () => {
    left = true;
    document.body.classList.remove('in-game');
    document.removeEventListener('visibilitychange', request);
    try { lock?.release(); } catch { /* egal */ }
  };
}

// Lässt den Computer mit kleiner Pause werfen, wenn er an der Reihe ist
export function botPlayer(m, throwDart) {
  let timer = null;
  const active = (st) => st.winner == null && isBot(m.players[st.turn.p].id);
  return {
    active,
    next(st) {
      clearTimeout(timer);
      if (!active(st)) return;
      timer = setTimeout(() => {
        const d = botDart(st, m.config, botLevel(m.players[st.turn.p].id));
        throwDart(d.n, d.m);
      }, st.turn.darts.length ? 700 : 1200);
    },
    stop: () => clearTimeout(timer),
  };
}

export async function gameMenu(m, showStats) {
  const v = await actionSheet('Spiel', [
    { label: 'Statistik anzeigen', value: 'stats' },
    { label: 'Spiel abbrechen', value: 'abort', danger: true, sub: m.tournament ? 'Das Turnierspiel bleibt offen' : 'Das Spiel wird nicht gespeichert' },
  ]);
  if (v === 'stats') showStats();
  if (v === 'abort' && (await confirmDlg('Spiel wirklich abbrechen? Es wird nicht gespeichert.', { ok: 'Abbrechen', cancel: 'Weiterspielen', danger: true }))) {
    D.active = null;
    save();
    go(m.tournament ? `#/tournament/${m.tournament.id}` : '#/');
  }
}
