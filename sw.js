// Service Worker: macht die App offline nutzbar.
// Bei jeder neuen Version VERSION erhöhen, damit iPhones das Update laden.
const VERSION = 'darts-v1.8.0';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/chart.js',
  './js/checkout.js',
  './js/stats.js',
  './js/bot.js',
  './js/caller.js',
  './js/cricket.js',
  './js/habits.js',
  './js/match.js',
  './js/merge.js',
  './js/play.js',
  './js/training.js',
  './js/views/cricket.js',
  './js/views/training.js',
  './js/views/records.js',
  './js/db.js',
  './js/router.js',
  './js/store.js',
  './js/theme.js',
  './js/ui.js',
  './js/util.js',
  './js/x01.js',
  './js/views/game.js',
  './js/views/history.js',
  './js/views/home.js',
  './js/views/players.js',
  './js/views/settings.js',
  './js/views/format.js',
  './js/views/tournament-new.js',
  './js/views/tournaments.js',
  './js/tournament.js',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('darts-v') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Erst Netz (damit Updates sofort ankommen). Bei schlechtem Empfang (z. B. im
// Keller) nach 2,5 s bzw. ohne Netz sofort die gespeicherte Version.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.url.includes('/audio/')) return; // Stimmen verwaltet js/caller.js selbst
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true }) ||
      (req.mode === 'navigate' ? await caches.match('./index.html') : undefined);
    // 'no-cache': am Browser-Cache vorbei beim Server nachfragen (GitHub Pages cacht sonst 10 min)
    const network = (req.mode === 'navigate' ? fetch(req.url, { cache: 'no-cache' }) : fetch(req, { cache: 'no-cache' })).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy));
      }
      return res;
    });
    if (!cached) return network;
    const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), 2500));
    return Promise.race([network.catch(() => cached), timeout]);
  })());
});
