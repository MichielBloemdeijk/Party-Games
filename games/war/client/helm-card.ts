import { type Campaign, spare } from "../campaign.ts";
import { canSplit, sizeOf } from "../finale.ts";
import { KINDS, type Building, type Kind } from "../map.ts";
import type { Front, Mine, Order, Seen } from "../schema.ts";
import { planetName } from "../spec.ts";
import { target } from "./destinations.ts";
import { destinations } from "./fleets.ts";
import type { Icon } from "./icons.ts";

/** What you see and can do when you fly close to something. The orders are the same as on the map. */
export interface Act { text: string; icon: Icon; order?: Order; /** Something for the page itself. */ go?: { visit: string } | { carry: number }; cost?: [number, Kind]; /** How many there are. */ n?: number; main?: boolean; off?: boolean; on?: boolean; /** One word, for a round button. */ short?: string }
export interface Card { title: string; owner: string; side: number; game?: string; kind?: string; facts: [Icon, string][]; fleets: [side: number, n: number][]; text: string; acts: Act[] }
export interface Look { seen: Seen; front: Front | null; mine: Mine; me: string; side: number; rules: Campaign; choosing: boolean; canBoard: boolean; /** A planet, or a home below zero. */ at: number; /** Where you took ships from in the last battle, or -1. */ carry: number }

const WORK: Record<Exclude<Building, "">, [string, Icon]> = { mine: ["Mine", "hammer"], fort: ["Fort", "shield"], yard: ["Shipyard", "fleet"], monument: ["Monument", "star"] };
export function cardOf(o: Look): Card | null {
  const { seen, front, side, me, rules: c, at } = o, { war } = seen, count = war.planets.length, home = at < 0, k = -1 - at, eco = war.rules.economy;
  const name = (i: number) => (i === side ? "you" : war.sides[i].people.map((id) => seen.people[id].name).join(" and ")), whose = (i: number) => (i < 0 ? "nobody" : i === side ? "yours" : name(i));
  if (home) {
    const x = war.sides[k]; if (!x) return null;
    const people = x.people.filter((id) => !seen.people[id].bot), acts: Act[] = [];
    if (front) return battle(o, count + k, k === side ? "Your ship" : `The ship of ${name(k)}`, k);
    if (o.canBoard && side >= 0) { if (k === side) acts.push({ text: "Dock at your ship", icon: "ship", go: { visit: "" }, main: true }, { text: "Go to your planet", icon: "home", go: { visit: me } }); else for (const id of people) { const who = people.length > 1 ? ` of ${seen.people[id].name}` : ""; acts.push({ text: `Dock at the ship${who}`, icon: "ship", go: { visit: `ship:${id}` }, main: true }, { text: `Go to the planet${who}`, icon: "home", go: { visit: id } }); } }
    return { title: k === side ? "Your home" : `Home of ${name(k)}`, owner: k === side ? "" : "always safe", side: k, facts: [["star", x.stars === 1 ? "1 star" : `${x.stars} stars`], ["planet", c.owned(k).length === 1 ? "1 planet" : `${c.owned(k).length} planets`]], fleets: fleetsAt(seen, at), text: k === side ? "" : !people.length ? "A bot lives here. It never opens the door." : o.canBoard ? "" : "The door is closed now.", acts };
  }
  const p = c.state.planets[at]; if (!p) return null;
  if (front) return battle(o, at, planetName(at), front.nodes[at]?.owner ?? -1);
  const own = p.owner === side && side >= 0, can = o.choosing && c.reach(side).includes(at), here = o.mine.planet === at, S = war.sides[side], acts: Act[] = [], facts: [Icon, string][] = [];
  if (p.building) facts.push([WORK[p.building][1], `${WORK[p.building][0]} ${p.level}`]);
  if (p.wonder) facts.push(["star", `Wonder ${p.wonder} of ${war.rules.maxWonder}`]);
  if (p.laws.length) facts.push(["law", p.laws.length === 1 ? "1 law" : `${p.laws.length} laws`]);
  let text = "";
  if (o.choosing) {
    const going = S.fleets.filter((from, i) => o.mine.orders[i] === at && from !== at).length, idle = Math.min(c.room(side, at), spare(S.fleets, o.mine.orders, at).length);
    const work = own && c.cradled(at), aim = can ? target(c, side, at, seen.here.length) : "";
    text = p.dark ? "Closed this turn." : !can ? (p.owner >= 0 && war.sides[p.owner].safe ? "The owner is away. It is safe." : c.cradled(at) ? "Safe in the first chapter." : p.shield ? "Just defended, so safe this turn." : "Too far away.")
      : o.mine.plan === "dayoff" ? "Day Off. You can't capture or defend it."
      : work ? "Safe this chapter. Stay to earn more." : own ? `Your Defence here is ${c.defence(at).n}.`
      : p.hidden ? "Unexplored. Watch for defenders." : aim === "Peace" ? "Peace this turn. No attacks." : p.owner < 0 && !p.guest ? "Nobody lives here. The highest Power gets it."
      : `Defence ${c.defence(at).n}. More Power takes it.`;
    if (here) text = `Your pick. ${text}`;
    if (can && !here && !p.dark) acts.push({ text: own ? work ? "Stay and work" : "Defend it" : p.owner >= 0 ? "Attack" : "Go here", icon: "target", order: { k: "choose", planet: at }, main: true });
    if (eco && (can || own) && !p.dark) {
      // Fleets only go along with you, or guard what is yours.
      if (idle && (own || (here && o.mine.plan !== "dayoff"))) acts.push({ text: "Send a fleet", short: "Fleet", n: idle, icon: "fleet", order: { k: "escort", planet: at } });
      const back = S.fleets.findIndex((from, i) => o.mine.orders[i] === at && from !== at);
      if (going) acts.push({ text: "Call one back", short: "Back", n: going, icon: "fleet", order: { k: "fly", fleet: back, to: S.fleets[back] }, on: true });
    }
    if (eco && own) {
      const list = p.building ? [p.building] : (Object.keys(WORK) as Exclude<Building, "">[]);
      if (!p.building || p.level < war.rules.maxLevel) for (const w of list) { const cost = c.buildCost(at, w); acts.push({ short: p.building ? `Level ${p.level + 1}` : w === "yard" ? "Yard" : w === "monument" ? "Statue" : WORK[w][0], text: p.building ? `${WORK[w][0]} ${p.level + 1}` : WORK[w][0], icon: WORK[w][1], order: { k: "build", planet: at, what: w }, cost: [cost, "minerals"], off: S.goods.minerals < cost }); }
      // Which wonder it becomes is for the big window. Here you only go on with one.
      const w = c.wonderCost(side); if (p.great && p.wonder > 0 && !c.done(at) && KINDS.every((q) => S.goods[q] >= w)) acts.push({ short: "Wonder", text: `Wonder, part ${p.wonder + 1}`, icon: "star", order: { k: "raise", planet: at, what: p.great } });
    }
    if (eco && !own && !can && !c.cradled(at) && !p.dark && !p.shield && !(p.owner >= 0 && war.sides[p.owner].safe)) { const cost = c.gateCost(side); acts.push({ short: "Gate", text: "Open a gate", icon: "planet", order: { k: "gate", planet: at }, cost: [cost, "energy"], off: S.goods.energy < cost }); }
  }
  // Your turn is over. One button takes it back.
  if (o.choosing && seen.go.includes(me)) acts.splice(0, acts.length, { text: "Change my mind", icon: "deal", order: { k: "go" } });
  return { title: planetName(at), owner: whose(p.owner), side: p.owner, game: c.big || p.game, kind: eco ? p.kind : "", facts, fleets: fleetsAt(seen, at), text, acts };
}
const fleetsAt = (seen: Seen, at: number): [number, number][] => seen.war.sides.map((x, i) => [i, x.fleets.filter((f) => (f < 0 ? -1 - i : f) === at).length] as [number, number]).filter(([, n]) => n);

/** In the last battle you take ships along from one place and drop them at the next. */
function battle(o: Look, node: number, title: string, owner: number): Card | null {
  const v = o.front!.nodes[node]; if (!v || v.gone) return null;
  const { side, seen } = o, mine = v.armies[side], acts: Act[] = [], live = seen.stage === "finale" && o.front!.pause <= 0, from = o.carry;
  if (live && from >= 0 && from !== node && destinations(o.front!, from, side, 1).has(node)) {
    if (canSplit(o.front!.nodes[from].armies[side])) acts.push({ text: "Send half here", icon: "fleet", order: { k: "send", from, to: node, share: 0.5 }, main: true });
    acts.push({ text: "Send all here", icon: "fleet", order: { k: "send", from, to: node, share: 1 }, main: !acts.length });
  }
  if (live && mine && sizeOf(mine) >= 1 && from !== node) acts.push({ text: "Take them along", icon: "deal", go: { carry: node }, main: !acts.length });
  return { title, owner: owner < 0 ? "nobody" : owner === side ? "yours" : seen.war.sides[owner].people.map((id) => seen.people[id].name).join(" and "), side: owner, facts: v.building && v.building !== "mine" && v.building !== "monument" ? [[WORK[v.building][1], WORK[v.building][0]]] : [], fleets: Object.entries(v.armies).map(([k, a]) => [+k, Math.round(sizeOf(a))] as [number, number]).filter(([, n]) => n),
    text: v.doomed ? "The black hole eats this next!" : from === node ? "Now fly to a planet next to it." : Object.keys(v.armies).length > 1 ? "They fight here right now." : "", acts };
}
