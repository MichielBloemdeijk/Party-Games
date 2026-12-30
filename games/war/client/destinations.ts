import { Campaign } from "../campaign.ts";
import type { Force } from "../fight.ts";
import type { Mine, Seen } from "../schema.ts";
import { planetName } from "../spec.ts";
import { nth, partWords } from "./aim.ts";

// What a planet asks of you, in words and numbers. All of it comes from the rules, and nothing is decided here.

/** Only your own orders and discoveries are available before the bell. Of everybody else you see where their fleets are now. */
export function withOrders(seen: Seen, side: number, mine: Mine): Campaign {
  const { war, choices } = seen, { orders, plan, foe, charm, secrets } = mine;
  const sides = seen.stage === "choose" ? war.sides.map((s, i) => i === side ? { ...s, orders: s.fleets.map((at, k) => orders[k] ?? at), plan, foe, charm } : s.orders.length ? s : { ...s, orders: [...s.fleets] }) : war.sides;
  const planets = secrets ? war.planets.map((p, i) => i in secrets ? { ...p, guest: secrets[i], hidden: false } : p) : war.planets;
  return new Campaign(() => 0, { ...war, sides, planets, choices });
}

/** What stands between a side and a planet. */
export interface Outlook {
  kind: "own" | "enemy" | "guest" | "free" | "unknown"; power: Force; defence: Force;
  /** The worst place in the game that still takes it, when nobody there does better. 0 when no place is enough. */ place: number; crowd: number;
}
export function outlook(c: Campaign, side: number, i: number): Outlook {
  const p = c.state.planets[i], crowd = c.crowd(), power = c.power(side, i), defence = c.defence(i);
  const kind = p.owner === side ? "own" : p.owner >= 0 ? "enemy" : p.hidden ? "unknown" : p.guest ? "guest" : "free";
  let beaten = 0;
  while (beaten < crowd && c.power(side, i, beaten).n <= defence.n) beaten++;
  return { kind, power, defence, place: crowd - beaten, crowd };
}
/** The plain target below the two numbers. */
export const takes = (o: Outlook): string => o.kind === "free" ? "The highest Power gets it"
  : o.place < 1 ? "Too strong now. Bring more fleets" : o.place >= o.crowd ? "Even last place takes it" : o.place === 1 ? "Only 1st takes it" : `${nth(o.place)} or better takes it`;
/** Everything a number is made of: "planet 3, 2 guards". */
export const made = (f: Force, guest = ""): string => f.parts.filter((p) => p.n).map((p) => partWords(p, guest)).join(", ");

/** One line for lists. The number of people playing is part of the rules now. */
export function target(c: Campaign, side: number, i: number, _count?: number): string {
  const p = c.state.planets[i];
  if (c.state.sides[side].plan === "dayoff") return "Day off";
  if (p.owner === side) return c.cradled(i) ? "Safe" : `Defence ${c.defence(i).n}`;
  if (p.hidden) return "Unexplored";
  if (p.owner >= 0 && c.state.mood === "peace") return "Peace";
  const o = outlook(c, side, i);
  return o.kind === "free" ? "Highest Power" : `+${o.power.n} against ${o.defence.n}`;
}

/** Your planets that somebody else can reach, and who. Only what everybody can see, so it never gives away a choice. */
export function dangers(c: Campaign, side: number): Map<number, number[]> {
  const out = new Map<number, number[]>(), s = c.state;
  if (side < 0 || s.mood === "peace") return out;
  const own = c.owned(side).filter((i) => !c.cradled(i));
  if (own.length) s.sides.forEach((x, k) => { if (k === side || x.away) return; const near = c.reach(k); for (const i of own) if (near.includes(i)) out.set(i, [...(out.get(i) ?? []), k]); });
  return out;
}

const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
/** Your whole turn in one line, and which planets nobody looks after. */
export function summary(c: Campaign, side: number, to: number, danger: Map<number, number[]>): { does: string; warns: string } {
  const { planets, sides } = c.state, at = (i: number) => sides[side].orders.filter((o) => o === i).length, own = to >= 0 && planets[to].owner === side, n = to < 0 ? 0 : at(to);
  const rest = sides[side].plan === "dayoff";
  const does = rest ? [c.state.rules.economy ? "Day Off. Only your guards defend." : "Day Off. You sit out each fight."] : to < 0 ? [] : [`${own ? c.cradled(to) ? "Stay on" : "Defend" : planets[to].owner >= 0 ? "Attack" : "Go to"} ${planetName(to)}${n ? ` with ${n} ${n === 1 ? "fleet" : "fleets"}` : ""}.`], posts = c.owned(side).filter((i) => (rest || i !== to) && at(i));
  if (posts.length > 2) does.push(`Guards on ${posts.length} planets.`); else if (posts.length) does.push(`Guards: ${posts.map((i) => `${planetName(i)} ${at(i)}`).join(", ")}.`);
  const bare = [...danger.keys()].filter((i) => (rest || i !== to) && !at(i));
  return { does: does.join(" "), warns: !bare.length ? "" : bare.length > 2 ? `${bare.length} planets have no guards` : `${list(bare.map(planetName))} ${bare.length === 1 ? "has" : "have"} no guards` };
}
