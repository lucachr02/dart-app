// Gemeinsame Funktionen für alle Spielarten (X01, Cricket)
import * as x01 from './x01.js';
import * as cricket from './cricket.js';

export const isCricket = (m) => m.config.game === 'cricket';
const engine = (m) => (isCricket(m) ? cricket : x01);

export const replayMatch = (m) => engine(m).replay(m);
export const statsOf = (m, state, p) => engine(m).playerStats(state, p);

// Spieler-Indizes in Wurfreihenfolge, beginnend mit dem Anwerfer des Legs
export const throwOrder = (players, starter) => players.map((_, i) => (starter + i) % players.length);

// Computergegner haben die ID "bot:<Average>"
export const isBot = (id) => String(id).startsWith('bot:');
export const botLevel = (id) => Number(String(id).slice(4));

// Nimmt den letzten Dart zurück; Würfe des Computers gleich mit, sonst würfe er sofort neu
export function undoDart(m) {
  let st;
  do {
    m.darts.pop();
    st = replayMatch(m);
  } while (m.darts.length && isBot(m.players[st.turn.p].id));
  return st;
}
