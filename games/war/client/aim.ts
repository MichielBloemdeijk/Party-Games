import { el } from "../../../core/client/dom.ts";
import { Campaign, type Aim } from "../campaign.ts";
import { fleetName, plusText, type Plan } from "../deck.ts";
import type { Seen } from "../schema.ts";
import { planetName } from "../spec.ts";
import { chips, medals } from "./cards.ts";
import { amount, icon } from "./icons.ts";

/** Stars you just got. */
export const star = (n: number | string = "+1"): Node => { const e = amount(n, "star"); e.classList.add("chip", "plus"); return e; };
export const nth = (n: number): string => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;
/** "3rd or better", or what else it takes. */
export const needed = (need: number, count: number): string => (need < 1 ? "a miracle" : need === 1 ? "1st place" : need >= count ? "any place" : `${nth(need)} or better`);

/** How it went for one side at one planet, in words. `name` says "You" for yourself. */
export function aimWords(a: Aim, count: number, name: (side: number) => string, guest = ""): { title: string; text: string; why?: string; good: boolean; quiet?: true } {
  // In the game itself it can look the other way around, so say what moved people up.
  const w = outcome(a, count, name, guest), [up, down] = w.good ? [a.plus, a.over] : [a.over, a.plus], you = "You", them = a.by >= 0 ? name(a.by) : "They";
  const why = up && up.n > 0 ? `${w.good ? you : them} had ${plusText(up)}.` : down && down.n < 0 ? `${w.good ? them : you} had ${plusText(down)}.` : "";
  return { ...w, ...(why && a.how !== "calm" && { why }) };
}
function outcome(a: Aim, count: number, name: (side: number) => string, guest: string): { title: string; text: string; good: boolean; quiet?: true } {
  const planet = planetName(a.planet), by = a.by < 0 ? (guest ? `The ${guest} there` : "Nobody") : name(a.by), many = a.by >= 0 && / and /.test(by) ? "" : "s", came = a.place > count ? "You were not there" : `You came ${nth(a.place)}`;
  if (a.how === "won") return { title: `${planet} is yours!`, text: a.need >= count ? `${came}, and nobody there did better.` : `You needed ${needed(a.need, count)}. ${came}!`, good: true };
  if (a.how === "held") return { title: `You keep ${planet}!`, text: `${by} came for it${a.place ? ", and has to fly home" : " and could not take it"}.`, good: true };
  if (a.how === "fell") return { title: `You lost ${planet}`, text: a.place ? `${by} did better there. ${came}.` : `${by} took it while nobody was home.`, good: false };
  if (a.how === "calm") return { title: `A quiet day on ${planet}`, text: "Nobody came, so everybody worked.", good: true, quiet: true };
  if (a.need < 1) return { title: "Too strong for now", text: `Bring a fleet next time. ${by} keep${many} ${planet}.`, good: false };
  if (a.place <= a.need) return { title: "Just beaten", text: `${came}, and that was enough. But ${by} did better and take${many} ${planet}.`, good: false };
  return { title: a.place - a.need === 1 ? "So close!" : `${planet} got away`, text: `You needed ${needed(a.need, count)}. ${came}. ${by} ${a.by >= 0 && a.need >= count ? `take${many}` : `keep${many}`} ${planet}.`, good: false };
}

/** Everything about what you went for: first your own planet, then the others of your side. */
export function aimsOf(seen: Seen, side: number, me: string): Aim[] {
  const own = seen.last?.choices[me];
  return (seen.war.aims ?? []).filter((a) => a.side === side).sort((a, b) => Number(b.planet === own) - Number(a.planet === own));
}
/** The fleets a side lost at a planet, by name. */
export const lostAt = (seen: Seen, side: number, planet: number): string[] => seen.war.news.flatMap((n) => (n.k === "sunk" && n.side === side && n.planet === planet ? n.names.map(fleetName) : []));

/** The first thing you read after a game: what you wanted, how close it was, and what it cost. */
export function aimCard(a: Aim, seen: Seen, picture: Node, name: (side: number) => string): HTMLElement {
  const count = seen.last?.places.length ?? 0, p = seen.war.planets[a.planet], w = aimWords(a, count, name, p.guest || ""), lost = lostAt(seen, a.side, a.planet), lesson = seen.war.news.find((n) => n.k === "lesson" && n.side === a.side && n.planet === a.planet), work = seen.war.news.find((n) => n.k === "work" && n.side === a.side && n.planet === a.planet), stood = seen.war.news.find((n) => n.k === "stood" && n.side === a.side && n.planet === a.planet);
  return el("section", { className: `aim ${w.good ? "good" : "ouch"}${w.quiet ? " quiet" : ""}` }, el("div", { className: "aim-view" }, picture), el("div", { className: "aim-words" }, el("h2", {}, w.title), el("p", {}, w.text), ...(w.why ? [el("p", { className: "aim-why" }, w.why)] : [])),
    ...((a.how === "won" || a.how === "lost") && a.need < count ? [medals(count, a.need, a.place)] : []),
    ...lost.map((n) => el("div", { className: "wreck" }, el("i", {}, icon("fleet"), icon("fleet")), el("span", {}, el("b", {}, n), n.endsWith("s") ? " are lost" : " is lost"))),
    ...(stood?.k === "stood" ? [el("div", { className: "aim-extra" }, star(`+${stood.n}`), "for holding it")] : []),
    ...(work?.k === "work" ? [el("div", { className: "aim-extra" }, ...chips({ [p.kind]: work.n }, "+"), "from a day of work")] : []),
    ...(lesson?.k === "lesson" ? [el("div", { className: "aim-extra" }, ...chips({ science: lesson.n }, "+"), "You know the way now. Next time here you count one place better.")] : []));
}

/** What the game that starts now means for one person. */
export interface Goal { planet: number; how: "take" | "defend" | "calm" | "rest"; /** The worst place that can win here, before you look at the others who came. */ need: number; count: number; /** Who else fights for the same planet. */ rivals: string[]; plan: Plan | ""; foes: string[]; /** By id: how many places better somebody counts there. */ ahead: Record<string, number>; needs: Record<string, number>; owner: string[] }
export function goalOf(seen: Seen, me: string): Goal | null {
  const planet = seen.choices[me]; if (planet === undefined || !seen.war.planets[planet]) return null;
  const c = new Campaign(() => 0, { ...seen.war, choices: seen.choices }), s = c.state, side = c.sideOf(me), count = Object.keys(seen.choices).length, own = s.planets[planet].owner === side, plan = s.sides[side].plan, wall = c.walled(planet);
  const here = Object.keys(seen.choices).filter((id) => seen.choices[id] === planet && s.sides[c.sideOf(id)].plan !== "dayoff"), rivals = here.filter((id) => c.sideOf(id) !== side), at = (id: string) => c.sideOf(id);
  return { planet, count, rivals, plan, how: plan === "dayoff" ? "rest" : own ? (rivals.length ? "defend" : "calm") : "take", need: own ? count : c.needs(side, planet, count, wall), foes: plan === "feud" && s.sides[side].foe >= 0 ? s.sides[s.sides[side].foe].people : [],
    ahead: Object.fromEntries(here.map((id) => [id, c.bonus(at(id), planet)])), needs: Object.fromEntries(here.map((id) => [id, s.planets[planet].owner === at(id) ? count : c.needs(at(id), planet, count, wall)])), owner: here.filter((id) => at(id) === s.planets[planet].owner) };
}
/** Whether you have it when the game ends like this. */
export function winning(g: Goal, me: string, place: (id: string) => number): boolean {
  const eff = (id: string) => place(id) - (g.ahead[id] ?? 0), ok = (id: string) => place(id) <= (g.needs[id] ?? g.count);
  if (g.how === "defend") return g.rivals.every((id) => !ok(id) || eff(id) > eff(me));
  if (g.how !== "take") return true;
  return ok(me) && g.rivals.every((id) => (g.owner.includes(id) || ok(id) ? eff(id) > eff(me) : true));
}
/** The task in a few words: "3rd or better", "Stay above Rook". */
export function task(g: Goal, name: (id: string) => string): string {
  const who = g.rivals.length < 3 ? g.rivals.map(name).join(" and ") : `${g.rivals.length} others`;
  return g.how === "rest" ? "Your day off" : g.how === "calm" ? "Play well, earn more" : g.how === "defend" ? `Stay above ${who}` : g.need < 1 ? "Only a miracle" : g.rivals.length ? (g.need >= g.count ? `Beat ${who}` : `${needed(g.need, g.count)}, above ${who}`) : g.need >= g.count ? "It is yours" : needed(g.need, g.count);
}
