// Sheets, Dialoge, Toasts
import { esc } from './util.js';

export function toast(msg, ms = 2200) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.append(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 300);
  }, ms);
}

let openSheets = 0;

// Beim Seitenwechsel offene Sheets/Dialoge schließen
export function closeAllSheets() {
  document.querySelectorAll('.sheet-backdrop, .dialog-backdrop').forEach((el) => el.remove());
  openSheets = 0;
  document.body.classList.remove('noscroll');
}

export function sheet({ title = '', html = '', onMount, onClose, className = '' }) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-backdrop';
  wrap.innerHTML = `
    <div class="sheet ${className}" role="dialog" aria-modal="true">
      <div class="sheet-head">
        <h2>${esc(title)}</h2>
        <button class="icon-btn" data-close aria-label="Schließen">${ICON_X}</button>
      </div>
      <div class="sheet-body">${html}</div>
    </div>`;
  document.body.append(wrap);
  openSheets++;
  document.body.classList.add('noscroll');
  let closed = false;
  const close = (val) => {
    if (closed) return;
    closed = true;
    wrap.classList.remove('open');
    openSheets--;
    if (!openSheets) document.body.classList.remove('noscroll');
    setTimeout(() => wrap.remove(), 250);
    onClose && onClose(val);
  };
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap || e.target.closest('[data-close]')) close(null);
  });
  requestAnimationFrame(() => wrap.classList.add('open'));
  const body = wrap.querySelector('.sheet-body');
  onMount && onMount(body, close);
  return { el: body, close };
}

// Auswahl-Liste. options: [{ label, value, danger, sub }]
export function actionSheet(title, options) {
  return new Promise((resolve) => {
    const html = `<div class="list">${options
      .map((o, i) => `<button class="list-item ${o.danger ? 'danger' : ''}" data-i="${i}">
        <span>${esc(o.label)}</span>${o.sub ? `<span class="muted small">${esc(o.sub)}</span>` : ''}</button>`)
      .join('')}</div>`;
    sheet({
      title,
      html,
      onClose: (v) => resolve(v ?? null),
      onMount: (body, close) => {
        body.addEventListener('click', (e) => {
          const b = e.target.closest('[data-i]');
          if (b) close(options[Number(b.dataset.i)].value);
        });
      },
    });
  });
}

export function confirmDlg(msg, { ok = 'OK', cancel = 'Abbrechen', danger = false } = {}) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'dialog-backdrop';
    wrap.innerHTML = `<div class="dialog" role="alertdialog">
      <p>${esc(msg)}</p>
      <div class="dialog-actions">
        <button class="btn ghost" data-v="0">${esc(cancel)}</button>
        <button class="btn ${danger ? 'danger' : 'primary'}" data-v="1">${esc(ok)}</button>
      </div></div>`;
    document.body.append(wrap);
    requestAnimationFrame(() => wrap.classList.add('open'));
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]');
      if (!b && e.target !== wrap) return;
      wrap.classList.remove('open');
      setTimeout(() => wrap.remove(), 200);
      resolve(b ? b.dataset.v === '1' : false);
    });
  });
}

// Datei teilen (iOS: Teilen-Menü → "In Dateien sichern"), sonst Download
export async function shareFile(name, text, mime) {
  const file = new File([text], name, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export const ICON_X = '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
export const ICON_DOTS = '<svg viewBox="0 0 24 24" width="22" height="22"><circle cx="5" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="19" cy="12" r="2" fill="currentColor"/></svg>';
export const ICON_CHECK = '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const ICON_BACK = '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const ICON_CHEVRON = '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// Kopfzeile einer Unterseite
export function pageHead(title, { backHref = null, right = '' } = {}) {
  return `<header class="page-head">
    ${backHref ? `<a class="icon-btn back" href="${backHref}" aria-label="Zurück">${ICON_BACK}</a>` : '<span></span>'}
    <h1>${esc(title)}</h1>
    <div class="head-right">${right}</div>
  </header>`;
}
export const ICON_UNDO = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const ICON_TARGET = '<svg viewBox="0 0 24 24" width="20" height="20"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/></svg>';
export const ICON_PLUS = '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
export const ICON_TOP = '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 5h12M6 16l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const ICON_UP = '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
