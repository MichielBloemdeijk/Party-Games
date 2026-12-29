/** What somebody did in a whole match. */
export interface Deeds { /** Seconds at the wheel, in this turn, and the longest turn. */ drove: number; stint: number; best: number; /** Pressed STOP, and how many people that threw out. */ stops: number; thrown: number; holds: number; falls: number; splats: number; shoves: number; whiffs: number; drops: number; slips: number; /** People that hit the side because of you. */ swung: number; /** People that a suitcase of yours hit. */ cases: number }

/** One silly title for everybody, and nobody shares it. The most remarkable ones go first. */
const TITLES: readonly [title: string, much: number, of: (d: Deeds) => number][] = [
  ["Pressed STOP!", 5, (d) => d.stops], ["Ejector seat", 9, (d) => d.thrown], ["Bus driver", 26, (d) => d.drove], ["Windscreen fly", 9, (d) => d.falls], ["Pole dancer", 6, (d) => d.holds],
  ["Wall art", 7, (d) => d.splats], ["Pushy", 6, (d) => d.shoves], ["Shoves thin air", 6, (d) => d.whiffs], ["Sweaty hands", 3, (d) => d.slips], ["No driving licence", 12, (d) => d.swung], ["Glued to the seat", 8, (d) => d.best], ["Falling star", 9, (d) => d.drops], ["Lost property", 5, (d) => d.cases],
];
const REST = ["Just a passenger", "Forgot the ticket", "Missed their stop", "Wrong bus", "Fell asleep", "Looked out the window", "Asked the driver", "Lost a shoe", "Has a day ticket", "Sat backwards", "Left an umbrella", "Only one stop"];
export function titles(all: { id: string; did: Deeds }[]): [string, string][] {
  const out: [string, string][] = [], free = new Set(all.map((p) => p.id));
  const scored = TITLES.flatMap(([title, much, of]) => { const top = Math.max(...all.map((p) => of(p.did))); return all.filter((p) => of(p.did) === top && top > 0).map((p) => ({ id: p.id, title, v: top / much })); }).sort((a, b) => b.v - a.v);
  const used = new Set<string>();
  for (const s of scored) if (free.has(s.id) && !used.has(s.title)) { free.delete(s.id); used.add(s.title); out.push([s.id, s.title]); }
  // Not the best at anything? Then what they themselves did most.
  for (const p of all) if (free.has(p.id)) { const best = TITLES.filter(([t]) => !used.has(t)).map(([t, much, of]) => ({ t, v: of(p.did) / much })).sort((a, b) => b.v - a.v)[0], t = best && best.v > 0.4 ? best.t : REST.find((r) => !used.has(r)) ?? REST[0]; used.add(t); free.delete(p.id); out.push([p.id, t]); }
  return out;
}
