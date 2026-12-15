// Spielformat (X01-Einstellungen) als Sheet bearbeiten
import { sheet } from '../ui.js';
import { esc } from '../util.js';
import { IN_MODES, OUT_MODES, configLabel, formatLabel } from '../x01.js';

const STARTS = [101, 301, 501, 701];

export const fmtSummary = (f) => `${configLabel(f)} · ${formatLabel(f)}`;

export function seg(attr, value, opts, cls = 'full') {
  return `<div class="seg ${cls}">${opts.map(([v, l]) => `<button type="button" data-${attr}="${v}" class="${String(v) === String(value) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
}

export function stepper(name, value, min, max, attr = 'step') {
  return `<div class="stepper">
    <button type="button" data-${attr}="${name}" data-d="-1" ${value <= min ? 'disabled' : ''} aria-label="weniger">−</button>
    <b>${value}</b>
    <button type="button" data-${attr}="${name}" data-d="1" ${value >= max ? 'disabled' : ''} aria-label="mehr">+</button></div>`;
}

/**
 * Öffnet den Format-Editor.
 * opts.fallback: Format, das "Standard" bedeutet (für Runden-Ausnahmen); dann
 * liefert das Promise null = Standard verwenden.
 * Ergebnis: { fmt } | { useDefault: true } | undefined (abgebrochen)
 */
export function editFormat(title, fmt, opts = {}) {
  const f = { ...(fmt || opts.fallback) };
  let useDefault = !!opts.fallback && !fmt;
  return new Promise((resolve) => {
    let result;
    sheet({
      title,
      onClose: () => resolve(result),
      onMount: (body, close) => {
        const draw = () => {
          const custom = !STARTS.includes(f.start);
          body.innerHTML = `
            ${opts.fallback ? `<div class="set-line-row"><span>Eigenes Format</span>
              <label class="switch"><input type="checkbox" data-own ${useDefault ? '' : 'checked'}><span></span></label></div>
              ${useDefault ? `<p class="muted small">Es gilt das Standardformat: ${esc(fmtSummary(opts.fallback))}</p>` : ''}` : ''}
            <div class="setup ${useDefault ? 'off' : ''}">
              <div class="setup-row"><span>Punkte</span>
                <div class="seg full">${STARTS.map((s) => `<button type="button" data-start="${s}" class="${s === f.start ? 'on' : ''}">${s}</button>`).join('')}
                <button type="button" data-start="custom" class="${custom ? 'on' : ''}">${custom ? f.start : 'Eigene'}</button></div></div>
              <div class="setup-row"><span>Check-in</span>${seg('in', f.inMode, Object.entries(IN_MODES).map(([k, v]) => [k, v.replace(' In', '')]))}</div>
              <div class="setup-row"><span>Check-out</span>${seg('out', f.outMode, Object.entries(OUT_MODES).map(([k, v]) => [k, v.replace(' Out', '')]))}</div>
              <div class="set-line-row"><span>Legs${f.sets > 1 ? ' pro Set' : ''} <span class="muted small">(First to)</span></span>${stepper('legs', f.legs, 1, 21)}</div>
              <div class="set-line-row"><span>Sets <span class="muted small">${f.sets > 1 ? '(First to)' : '(1 = ohne Sets)'}</span></span>${stepper('sets', f.sets, 1, 13)}</div>
              <p class="muted small">${esc(formatLabel(f))}</p>
            </div>
            <button class="btn primary block" data-ok>Übernehmen</button>`;
        };
        draw();
        body.addEventListener('change', (e) => {
          if (e.target.matches('[data-own]')) { useDefault = !e.target.checked; draw(); }
        });
        body.addEventListener('click', (e) => {
          const b = e.target.closest('button');
          if (!b) return;
          if (b.hasAttribute('data-ok')) {
            result = useDefault ? { useDefault: true } : { fmt: { ...f } };
            close();
            return;
          }
          if (useDefault) return;
          if (b.dataset.start) {
            if (b.dataset.start === 'custom') {
              const v = Math.round(Number(prompt('Startpunktzahl (2–9999)', f.start)));
              if (v >= 2 && v <= 9999) f.start = v;
            } else f.start = Number(b.dataset.start);
          } else if (b.dataset.in) f.inMode = b.dataset.in;
          else if (b.dataset.out) f.outMode = b.dataset.out;
          else if (b.dataset.step) f[b.dataset.step] = Math.max(1, f[b.dataset.step] + Number(b.dataset.d));
          else return;
          draw();
        });
      },
    });
  });
}
