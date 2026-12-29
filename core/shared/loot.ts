/** What somebody can open: bags, which everybody gets after a match, and loot boxes, for whoever won. They wait until you open them. */
export interface Pile { bags: number; boxes: number; /** After so many matches there is a box, also without winning. */ next: number }
/** What was in one: stickers (`what` has their numbers), a thing for in your ship, gold paint for a part, a rare part, or nothing because there is nothing left. */
export interface Prize { kind: "stickers" | "thing" | "gold" | "part" | "none"; what: string }
/** What the ship answers to somebody who asks for their pile, opens it, or picks a part out of an open box. */
export interface Opened extends Pile { got: Prize[]; /** The parts to pick from out of the box that is open now. */ offer: string[] }
/** What a page asks: just to look, to open everything, or to take one of the parts from the box that is open. */
export interface LootAsk { open?: boolean; pick?: number }
/** A match that the ship hears about, with only the people, best first. */
export interface Played { k: "played"; game: string; seconds: number; players: { id: string; name: string; won: boolean }[] }

/** Reads the answer of the ship, or null when there is none. */
export const readOpened = (o: unknown): Opened | null => (typeof (o as Opened | null)?.bags === "number" && Array.isArray((o as Opened).got) ? (o as Opened) : null);
/** "2 bags and a loot box" */
export function whatIs({ bags, boxes }: Pick<Pile, "bags" | "boxes">): string {
  const some = (n: number, one: string) => (n ? [n === 1 ? `a ${one}` : `${n} ${one === "loot box" ? "loot boxes" : `${one}s`}`] : []);
  return [...some(boxes, "loot box"), ...some(bags, "bag")].join(" and ");
}

/** What the page that opens them says to the one around it: you are done, or you want to see your prizes. */
export const OPENED = "loot-opened", PRIZES = "loot-prizes";
