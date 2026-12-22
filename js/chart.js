// Kleine SVG-Diagramme (eine Datenreihe) mit Antippen-Tooltip
import { esc } from './util.js';

const NS = 'http://www.w3.org/2000/svg';

function niceTicks(min, max, count = 4, integer = false) {
  if (min === max) { min -= 1; max += 1; }
  const raw = Math.max((max - min) / count, integer ? 1 : 0);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw && (!integer || Number.isInteger(s))) || 10 * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}

function frame(el, height) {
  const width = Math.max(260, Math.round(el.clientWidth || 340));
  el.innerHTML = `<div class="chart" style="height:${height}px"><svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img"></svg><div class="chart-tip" hidden></div></div>`;
  return { width, svg: el.querySelector('svg'), tip: el.querySelector('.chart-tip'), wrap: el.querySelector('.chart') };
}

function showTip(tip, wrap, x, y, html) {
  tip.innerHTML = html;
  tip.hidden = false;
  const w = tip.offsetWidth;
  const left = Math.max(0, Math.min(wrap.clientWidth - w, x - w / 2));
  tip.style.left = `${left}px`;
  tip.style.top = `${Math.max(0, y - tip.offsetHeight - 12)}px`;
}

// points: [{ x: Date|number, y: number, label: string (Tooltip-Kopf) }]
export function lineChart(el, points, { color = 'var(--acc)', fmt = String, fmtX = String, height = 190, zero = false, integer = false } = {}) {
  const { width, svg, tip, wrap } = frame(el, height);
  if (!points.length) return;
  const pad = { l: 40, r: 16, t: 22, b: 26 };
  const xs = points.map((p) => +p.x);
  const ys = points.map((p) => p.y);
  let x0 = Math.min(...xs);
  let x1 = Math.max(...xs);
  if (x0 === x1) { x0 -= 864e5; x1 += 864e5; }
  const spread = Math.max(...ys) - Math.min(...ys);
  const ticks = niceTicks(zero ? 0 : Math.min(...ys) - spread * 0.1, Math.max(...ys) + spread * 0.1 || 1, 3, integer);
  const y0 = ticks[0];
  const y1 = ticks[ticks.length - 1];
  const X = (v) => pad.l + ((v - x0) / (x1 - x0)) * (width - pad.l - pad.r);
  const Y = (v) => pad.t + (1 - (v - y0) / (y1 - y0 || 1)) * (height - pad.t - pad.b);

  let g = '';
  for (const t of ticks) {
    g += `<line class="grid" x1="${pad.l}" x2="${width - pad.r}" y1="${Y(t)}" y2="${Y(t)}"/>`;
    g += `<text class="axis" x="${pad.l - 6}" y="${Y(t) + 4}" text-anchor="end">${esc(fmt(t, true))}</text>`;
  }
  g += `<text class="axis" x="${pad.l}" y="${height - 6}">${esc(fmtX(points[0].x))}</text>`;
  if (points.length > 1) g += `<text class="axis" x="${width - pad.r}" y="${height - 6}" text-anchor="end">${esc(fmtX(points[points.length - 1].x))}</text>`;
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(+p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
  g += `<path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  const showAll = points.length <= 24;
  points.forEach((p, i) => {
    if (showAll || i === points.length - 1) g += `<circle class="mk" cx="${X(+p.x)}" cy="${Y(p.y)}" r="4" fill="${color}"/>`;
  });
  // Direktes Label am letzten Punkt
  const last = points[points.length - 1];
  g += `<text class="val" x="${Math.min(X(+last.x), width - pad.r)}" y="${Y(last.y) - 10}" text-anchor="end">${esc(fmt(last.y))}</text>`;
  g += `<line class="cross" y1="${pad.t}" y2="${height - pad.b}" visibility="hidden"/><circle class="hl" r="6" fill="${color}" visibility="hidden"/>`;
  g += `<rect class="hit" x="0" y="0" width="${width}" height="${height}" fill="transparent"/>`;
  svg.innerHTML = g;

  const cross = svg.querySelector('.cross');
  const hl = svg.querySelector('.hl');
  const pick = (ev) => {
    const r = svg.getBoundingClientRect();
    const mx = ev.clientX - r.left;
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(X(+p.x) - mx) < Math.abs(X(+points[best].x) - mx)) best = i; });
    const p = points[best];
    const cx = X(+p.x);
    const cy = Y(p.y);
    cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.setAttribute('visibility', 'visible');
    hl.setAttribute('cx', cx); hl.setAttribute('cy', cy); hl.setAttribute('visibility', 'visible');
    showTip(tip, wrap, cx, cy, `<span>${esc(p.label || fmtX(p.x))}</span><b>${esc(fmt(p.y))}</b>`);
  };
  svg.addEventListener('pointerdown', pick);
  svg.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'mouse') pick(e); });
}
