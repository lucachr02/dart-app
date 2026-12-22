// Caller: sagt Punkte, Restwerte und Siege über die Sprachausgabe des Geräts an
import { D } from './store.js';

const TEXT = {
  en: {
    lang: 'en-GB', none: 'No score', leg: (n) => `Game shot, and the leg, ${n}`, match: (n) => `Game shot, and the match, ${n}`,
    rest: (n, r) => `${n}, you require ${r}`, test: '180',
  },
  de: {
    lang: 'de-DE', none: 'Keine Punkte', leg: (n) => `Leg für ${n}`, match: (n) => `Spiel und Sieg für ${n}`,
    rest: (n, r) => `${n}, Rest ${r}`, test: '180',
  },
};

// parts: Liste aus ['points', 60] | ['none'] | ['rest', Name, 40] | ['leg', Name] | ['match', Name]
export function call(...parts) {
  const T = TEXT[D.settings.caller];
  if (!T || !window.speechSynthesis) return;
  const text = parts.map(([k, ...a]) => (k === 'points' ? String(a[0]) : typeof T[k] === 'function' ? T[k](...a) : T[k])).join('. ');
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = T.lang;
    speechSynthesis.speak(u);
  } catch { /* Sprachausgabe nicht verfügbar */ }
}
