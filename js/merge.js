// Führt den Datenstand eines anderen Geräts mit dem eigenen zusammen.
// Spiele, Turniere und Trainings werden über ihre ID erkannt, nichts wird doppelt.
// Spieler gelten als dieselben, wenn ID oder Name gleich sind.
const norm = (s) => String(s).trim().toLowerCase();

// Ersetzt Spieler-IDs überall in einer Struktur (auch in Turnieren)
function remap(x, ids) {
  if (typeof x === 'string') return ids.get(x) ?? x;
  if (Array.isArray(x)) return x.map((v) => remap(v, ids));
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [ids.get(k) ?? k, remap(v, ids)]));
  return x;
}

const played = (t) => (t.matches || []).filter((m) => m.result).length;

// Liefert, was dazukäme, ohne etwas zu ändern: { players, matches, trainings, tournaments, updated }
export function planMerge(mine, other) {
  const ids = new Map();
  const taken = new Set();
  for (const p of other.players) if (mine.players.some((x) => x.id === p.id)) { ids.set(p.id, p.id); taken.add(p.id); }
  const players = [];
  for (const p of other.players) {
    if (ids.has(p.id)) continue;
    const same = mine.players.find((x) => !taken.has(x.id) && norm(x.name) === norm(p.name));
    if (same) { ids.set(p.id, same.id); taken.add(same.id); } else players.push(p);
  }
  // Ein gerade laufendes (z. B. wieder geöffnetes) Spiel nicht zusätzlich als beendetes übernehmen
  const fresh = (key, running) => {
    const have = new Set([...mine[key].map((x) => x.id), running?.id]);
    return other[key].filter((x) => !have.has(x.id)).map((x) => remap(x, ids));
  };
  // Gleiches Turnier auf beiden Geräten: der weiter gespielte Stand gilt
  const updated = other.tournaments.filter((t) => {
    const m = mine.tournaments.find((x) => x.id === t.id);
    return m && played(t) > played(m);
  }).map((t) => remap(t, ids));
  return { players, matches: fresh('matches', mine.active), trainings: fresh('trainings', mine.train), tournaments: fresh('tournaments'), updated };
}
