import { place } from "../../../core/client/story.ts";
import { Campaign } from "../campaign.ts";
import { REASONS, type Fight, type Force } from "../fight.ts";
import type { Mine, Seen } from "../schema.ts";
import { planetName } from "../spec.ts";

// What a planet asks of you, in words and numbers. All of it comes from the rules, and nothing is decided here.

/** Only your own orders and discoveries are available before the bell. Of everybody else you see where their fleets are now. */
export function withOrders(seen: Seen, side: number, mine: Mine): Campaign {
  const { war, choices } = seen, { orders, plan, foe, charm, secrets } = mine;
  const sides = seen.stage === "choose" ? war.sides.map((s, i) => i === side ? { ...s, orders: orders.length ? orders : [...s.fleets], plan, foe, charm } : s.orders.length ? s : { ...s, orders: [...s.fleets] }) : war.sides;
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
  : o.place < 1 ? "Too strong now. Bring more fleets" : o.place >= o.crowd ? "Even last place takes it" : o.place === 1 ? "Only 1st takes it" : `${place(o.place)} or better takes it`;
/** Everything a number is made of: "3 planet, 2 guards". */
export const made = (f: Force): string => f.parts.filter((p) => p.n).map(({ why, n }) => (n < 0 ? `${REASONS[why][1]} ${n}` : `${n} ${REASONS[why][n === 1 ? 0 : 1]}`)).join(", ");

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
  const does = to < 0 ? [] : [`${own ? c.cradled(to) ? "Stay on" : "Defend" : planets[to].owner >= 0 ? "Attack" : "Go to"} ${planetName(to)}${n ? ` with ${n}` : ""}.`], posts = c.owned(side).filter((i) => i !== to && at(i));
  if (posts.length > 2) does.push(`${posts.reduce((k, i) => k + at(i), 0)} guard ${posts.length} planets.`); else for (const i of posts) does.push(`${at(i)} ${at(i) === 1 ? "guards" : "guard"} ${planetName(i)}.`);
  const bare = [...danger.keys()].filter((i) => i !== to && !at(i));
  return { does: does.join(" "), warns: !bare.length ? "" : bare.length > 2 ? `${bare.length} planets have no guards` : `${list(bare.map(planetName))} ${bare.length === 1 ? "has" : "have"} no guards` };
}

/** How a fight ended, for the map and for the window of the planet. Null when nobody was in the way. */
export function score(f: Fight, name: (side: number) => string): { left: string; a: number; b: number; right: string; why: string } | null {
  const [first, second] = f.raids, held = f.from >= 0 || !!f.guest;
  if (!first || (!held && !second)) return null;
  const low = (s: string) => (s === "You" ? "you" : s), right = held ? (f.from >= 0 ? name(f.from) : "defenders") : name(second.side), other = held ? f.defence : second.power;
  const end = f.tie === "owner" ? "A tie, so the owner keeps it." : f.tie === "small" ? "A tie, so the smaller empire gets it." : "";
  return { left: name(first.side), a: first.power.n, b: other.n, right: low(right), why: [`${name(first.side)}: ${made(first.power) || "nothing"}.`, `${right[0].toUpperCase()}${right.slice(1)}: ${made(other) || "nothing"}.`, end].filter(Boolean).join(" ") };
}
