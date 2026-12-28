/** What a long game looked like, for the graphs and prizes at the end. The numbers are in the order of `ids` or of the sides. `C` is what that game counts per person. */
export interface Story<C extends string = string> {
  ids: string[]; counts: Record<C, number>[];
  /** Every game with the place of everybody, or 0 for whoever was not there. `turn` is 0 between two acts of the last battle. */
  games: { game: string; chapter: number; turn: number; big: boolean; places: number[] }[];
  /** Stars of every side: at the start, and after every turn. */
  stars: number[][];
  /** Crowns of every side in the last battle, every STEP seconds. `acts` says where each act begins. */
  crowns: number[][]; acts: number[];
  /** What everybody still had when the last battle began. */
  hoard: number[];
}
/** Seconds between two points in the graph of the last battle. */
export const STEP = 10;
export function count<C extends string>(s: Story<C>, id: string, what: C, n = 1): void { const c = s.counts[s.ids.indexOf(id)]; if (c) c[what] += n; }

export interface Sums { games: number; won: number; second: number; last: number; /** On average, or 0 without a game. */ place: number; best: { game: string; place: number } | null }
export function sumsOf(s: Pick<Story, "ids" | "games">, id: string): Sums {
  const i = s.ids.indexOf(id), out: Sums = { games: 0, won: 0, second: 0, last: 0, place: 0, best: null };
  for (const g of s.games) {
    const p = g.places[i];
    if (!p) continue;
    out.games++; out.place += p;
    if (p === 1) out.won++; else if (p === 2) out.second++;
    if (p > 1 && p === Math.max(...g.places)) out.last++;
    if (!out.best || p < out.best.place) out.best = { game: g.game, place: p };
  }
  if (out.games) out.place /= out.games;
  return out;
}

export interface Prize { id: string; icon: string; title: string; text: string }
/** One prize: what is counted, the least that is worth it, and what to say about it. */
export type Award = [icon: string, title: string, value: (id: string) => number, least: number, text: (v: number, id: string) => string];
export const times = (n: number): string => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
export const some = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;

/** The prizes for how somebody did in the games, which are the same everywhere. */
export function gameAwards(s: Pick<Story, "ids" | "games">): Record<"loser" | "second" | "winner" | "wild" | "average", Award> {
  const known = new Map<string, Sums>(), n = (id: string) => { if (!known.has(id)) known.set(id, sumsOf(s, id)); return known.get(id)!; };
  const middle = (id: string) => { const g = s.games.filter((x) => x.places[s.ids.indexOf(id)]); return g.length ? Math.abs(n(id).place - g.reduce((a, x) => a + (Math.max(...x.places) + 1) / 2, 0) / g.length) : 99; };
  return {
    loser: ["🪦", "Professional loser", (id) => n(id).last, 2, (v) => `Finished last ${times(v)}. Somebody had to.`],
    second: ["🥈", "Always almost", (id) => n(id).second, 2, (v) => `Came second ${times(v)}.`],
    winner: ["🏆", "Show-off", (id) => n(id).won, 2, (v) => `Won ${some(v, "game")}. We get it.`],
    wild: ["🎢", "First or last", (id) => Math.min(n(id).won, n(id).last), 1, (_v, id) => `Won ${times(n(id).won)} and finished last ${times(n(id).last)}. Nothing in between counts.`],
    average: ["🧍", "Perfectly average", (id) => 1 - middle(id), 0.4, (_v, id) => `Number ${n(id).place.toFixed(1)} on average. Exactly in the middle.`],
  };
}
/**
 * Prizes for everybody, the funny ones too. Each goes to whoever did it most, and nobody gets more than two.
 * Whoever would have nothing gets one for the game they were best at, so nobody goes home without a prize.
 */
export function handOut(s: Pick<Story, "ids" | "games">, who: string[], awards: Award[], nameOf: (game: string) => string): Prize[] {
  const all = who.filter((id) => s.ids.includes(id)), out: Prize[] = [], has = (id: string) => out.filter((p) => p.id === id).length;
  // First everybody gets one of what they did most, then the best of the rest.
  for (const most of [0, 1]) for (const [icon, title, value, least, text] of awards) {
    if (out.some((p) => p.title === title)) continue;
    const top = Math.max(...all.map(value)), id = all.filter((x) => value(x) === top).sort((a, b) => has(a) - has(b))[0];
    if (id && top >= least && has(id) <= most) out.push({ id, icon, title, text: text(top, id) });
  }
  for (const id of all) if (!has(id)) { const b = sumsOf(s, id).best; out.push({ id, icon: "🎖️", title: b ? "Good at one thing" : "Was also there", text: b ? `Finished ${b.place === 1 ? "first" : `number ${b.place}`} in ${nameOf(b.game)}.` : "Watched very well." }); }
  return out.sort((a, b) => all.indexOf(a.id) - all.indexOf(b.id));
}
