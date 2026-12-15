// Minimaler Hash-Router
import { closeAllSheets } from './ui.js';

const routes = [];
let cleanup = null;
let lastHash = null;
let main = null;

export function route(pattern, view, tab) {
  routes.push({ pattern, view, tab });
}

export function go(hash, replace = false) {
  if (replace) {
    history.replaceState(null, '', hash);
    render();
  } else if (location.hash === hash) {
    render();
  } else {
    location.hash = hash;
  }
}

export function rerender() {
  render(true);
}

export function render(keepScroll = false) {
  if (!main) main = document.getElementById('main');
  const hash = location.hash || '#/';
  const same = hash === lastHash;
  const y = window.scrollY;
  if (!same) closeAllSheets();
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  for (const r of routes) {
    const m = hash.match(r.pattern);
    if (!m) continue;
    const root = document.createElement('div');
    root.className = 'view';
    main.replaceChildren(root);
    const res = r.view(root, ...m.slice(1).map((x) => (x ? decodeURIComponent(x) : x)));
    if (typeof res === 'function') cleanup = res;
    document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === r.tab));
    if (keepScroll && same) window.scrollTo(0, y);
    else if (!same) window.scrollTo(0, 0);
    lastHash = hash;
    return;
  }
  go('#/', true);
}

window.addEventListener('hashchange', () => render());
