// Caller: spielt fertige Aufnahmen ab. Pro Stimme gibt es eine Datei in audio/
// (erzeugt mit tools/caller-voices.py): 4 Byte Kopflänge, JSON {id: [Start, Länge]}, MP3s.
import { D } from './store.js';

export const VOICES = {
  arthur: { name: 'Arthur', info: 'Klassisch und ausgewogen' },
  lewis: { name: 'Lewis', info: 'Die tiefste Stimme, eher langsam' },
  daniel: { name: 'Daniel', info: 'Etwas schneller und heller' },
  fred: { name: 'Fred', info: 'Zieht hohe Scores am stärksten in die Länge' },
  emma: { name: 'Emma', info: 'Frauenstimme' },
};

// Eigener Zwischenspeicher, damit App-Updates die Stimmen nicht löschen (siehe sw.js).
// Neue Aufnahmen: Nummer hier erhöhen.
const CACHE = 'darts-audio-1';

const packs = {};
export function loadVoice(v = D.settings.caller) {
  if (!VOICES[v]) return Promise.resolve(null);
  packs[v] ??= fetchPack(v).catch((e) => { delete packs[v]; throw e; });
  return packs[v];
}

async function fetchPack(v) {
  const url = new URL(`../audio/${v}.bin`, import.meta.url).href;
  let cache = null;
  try { cache = await caches.open(CACHE); } catch { /* ohne Zwischenspeicher */ }
  let res = await cache?.match(url);
  if (!res) {
    res = await fetch(url);
    if (!res.ok) throw new Error(`Stimme ${v}: ${res.status}`);
    try {
      await cache?.put(url, res.clone());
      for (const k of await caches.keys()) if (k.startsWith('darts-audio-') && k !== CACHE) caches.delete(k);
    } catch { /* Speicher voll */ }
  }
  const buf = await res.arrayBuffer();
  const n = new DataView(buf).getUint32(0, true);
  return { buf, start: 4 + n, index: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) };
}

// iOS gibt Ton erst nach einer Berührung frei und hält ihn beim Verlassen der App an
let ctx = null;
document.addEventListener('click', () => {
  if (!VOICES[D?.settings.caller] && !document.querySelector('[data-voice]')) return;
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  } catch { /* kein Ton möglich */ }
}, true);

const clipId = ([k, n], index) => {
  if (k === 'points') return `s${n}`;
  if (k === 'rest') return `r${n}`;
  if (k === 'leg') return index[`l${n}`] ? `l${n}` : 'leg';
  if (k === 'set') return index[`t${n}`] ? `t${n}` : 'set';
  return k;
};

let latest = 0;
let playing = [];

// parts: ['points', 60] | ['none'] | ['rest', 40] | ['leg', Nr.] | ['set', Nr.] | ['match'] | ['on']
export async function call(...parts) {
  if (!VOICES[D.settings.caller] || !ctx) return;
  const id = ++latest;
  const asked = Date.now();
  try {
    const pack = await loadVoice();
    const clips = await Promise.all(parts.map((p) => pack.index[clipId(p, pack.index)]).filter(Boolean)
      .map(([pos, len]) => ctx.decodeAudioData(pack.buf.slice(pack.start + pos, pack.start + pos + len))));
    // Überholt, oder das Laden hat so lange gedauert, dass die Ansage nicht mehr passt
    if (id !== latest || Date.now() - asked > 4000 || ctx.state !== 'running') return;
    for (const s of playing) s.stop();
    let at = ctx.currentTime + 0.02;
    playing = clips.map((b) => {
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.connect(ctx.destination);
      s.start(at);
      at += b.duration;
      return s;
    });
  } catch { /* Stimme nicht geladen: ohne Ansage weiterspielen */ }
}
