/** Laws that change a round of another game. The writer picks one, and it counts for everybody. game.json of every game says which ones do something there. */
export const LAWS = {
  rink: ["Skating Rink", "Nobody has grip."],
  tiny: ["Kindergarten", "Everybody is tiny."],
  huge: ["Big Day", "Everybody is huge."],
  coffee: ["Too Much Coffee", "Everything goes one and a half times as fast."],
  rubber: ["Rubber People", "Every push throws you twice as far."],
  bob: ["Everybody Is Bob", "Everybody looks like the person who wrote this."],
  loud: ["Loud Leader", "Whoever is winning rings a cowbell."],
  cuffs: ["Handcuffs", "You are chained to somebody, but you play for yourself."],
  silent: ["Silent Movie", "Nobody may talk or laugh. The writer is the judge."],
  wrong: ["Wrong Hands", "Left and right are swapped."],
  swap: ["Trading Places", "Every 20 seconds everybody swaps places."],
  dark: ["Lights Out", "You only see a circle around yourself."],
  statues: ["Musical Statues", "When the music stops, freeze on blue or get flung back. Green means go."],
  cold: ["A Cold Going Around", "One of you is ill. Every sneeze blows people away, and the closest one catches it."],
  snitch: ["Tattletale", "Your own device tells the whole room what you did wrong."],
  pass: ["Pass It On", "When the horn sounds, give your device to the person on your left."],
} as const;
export type Law = keyof typeof LAWS;

/** What a law is called when the writer is a bot, or did not think of a name in time. */
export const TITLES = ["Because I Said So", "The Loser's Revenge", "For Your Own Good", "Paragraph Seven", "Now You Know How It Feels", "No Complaints Please", "Science Demands It", "Mildly Unfair"] as const;

export interface WrittenLaw { law: Law; title: string; by: string }
/** The same, for the round that is played under it: `by` is a player there, and `name` is what they are called. */
export interface SignedLaw extends WrittenLaw { name: string }
/** The laws that do something in each game. A game that is not in here has them all. */
export type Works = Record<string, Law[]>;

/** Another game for a place: one in which its laws do something, that was played least (`times`), and if possible is nowhere else. */
export function nextGame(games: string[], works: Works, laws: WrittenLaw[], now: string, elsewhere: string[], rng: () => number, times: (game: string) => number = () => 0): string {
  const fit = games.filter((g) => laws.every((l) => !works[g] || works[g].includes(l.law))), all = fit.length ? fit : games, count = (g: string) => times(g) * 100 + elsewhere.filter((x) => x === g).length, other = all.filter((g) => g !== now), from = other.length ? other : all;
  const least = Math.min(...from.map(count)), pick = from.filter((g) => count(g) === least);
  return pick[Math.floor(rng() * pick.length)];
}
/** Three laws to choose from that a place does not have yet, and that do something in its game. */
export function dealLaws(works: Works, laws: WrittenLaw[], game: string, rng: () => number): Law[] {
  const deck = (Object.keys(LAWS) as Law[]).filter((l) => !laws.some((x) => x.law === l) && (!works[game] || works[game].includes(l))), cards: Law[] = [];
  while (cards.length < 3 && deck.length) cards.push(deck.splice(Math.floor(rng() * deck.length), 1)[0]);
  return cards;
}
/** Puts a law somewhere. At most two count, so the oldest one makes room. */
export function addLaw(laws: WrittenLaw[], law: Law, title: string, by: string): void {
  laws.push({ law, title: title.replace(/\s+/g, " ").trim().slice(0, 40), by });
  if (laws.length > 2) laws.shift();
}
