// Einstieg: Daten laden, Routen registrieren, Service Worker
import { D, load } from './store.js';
import { isCricket } from './match.js';
import { route, render } from './router.js';
import { applyTheme } from './theme.js';
import { homeView } from './views/home.js';
import { gameView } from './views/game.js';
import { cricketView } from './views/cricket.js';
import { trainView, trainingView } from './views/training.js';
import { historyView, matchView } from './views/history.js';
import { playersView, playerView } from './views/players.js';
import { recordsView, h2hView } from './views/records.js';
import { settingsView } from './views/settings.js';
import { tournamentsView, tournamentView } from './views/tournaments.js';
import { tournamentNewView } from './views/tournament-new.js';

route(/^#?\/?$/, homeView, 'home');
route(/^#\/game$/, (root) => (D.active && isCricket(D.active) ? cricketView(root) : gameView(root)), 'home');
route(/^#\/train$/, trainView, 'home');
route(/^#\/training\/([^/]+)(?:\/(done))?$/, trainingView, 'home');
route(/^#\/history$/, historyView, 'history');
route(/^#\/match\/([^/]+)(?:\/(won))?$/, matchView, 'history');
route(/^#\/players$/, playersView, 'players');
route(/^#\/player\/([^/]+)$/, playerView, 'players');
route(/^#\/records$/, recordsView, 'players');
route(/^#\/h2h\/([^/]+)\/([^/]+)$/, h2hView, 'players');
route(/^#\/more$/, settingsView, 'more');
route(/^#\/tournaments$/, tournamentsView, 'tournaments');
route(/^#\/tournament-new$/, tournamentNewView, 'tournaments');
route(/^#\/tournament\/([^/]+)(?:\/([a-z]+))?$/, tournamentView, 'tournaments');

async function start() {
  await load();
  applyTheme();
  render();
  document.body.classList.add('ready');
  if (sessionStorage.getItem('da:updated')) {
    sessionStorage.removeItem('da:updated');
    import('./ui.js').then(({ toast }) => toast('App wurde aktualisiert ✨'));
  }
}

start().catch((e) => {
  console.error(e);
  document.getElementById('main').innerHTML = `<p class="empty">Fehler beim Laden: ${String(e.message || e)}</p>`;
});

if ('serviceWorker' in navigator && window.isSecureContext) {
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  // Neue Version aktiv -> einmal neu laden (Daten bleiben erhalten)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    sessionStorage.setItem('da:updated', '1');
    location.reload();
  });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
    // iOS lädt eine App aus dem Hintergrund nicht neu – beim Zurückkehren nach Updates schauen
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch((e) => console.warn('SW', e));
}
