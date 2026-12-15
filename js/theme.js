import { D } from './store.js';

export function applyTheme() {
  const t = D.settings.theme;
  document.documentElement.dataset.theme = t;
  const dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0b0d12' : '#f4f5f8');
}

window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => D && applyTheme());
