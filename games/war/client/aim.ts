import { duelOf, goalOrder } from "../../../core/shared/round.ts";
import { el } from "../../../core/client/dom.ts";
import { Campaign } from "../campaign.ts";
import { fleetName, type Plan } from "../deck.ts";
import { REASONS, type Fight, type Force, type Raid, type Reason } from "../fight.ts";
import type { Seen } from "../schema.ts";
import { planetName } from "../spec.ts";
import { chips } from "./cards.ts";
import { amount, icon } from "./icons.ts";

/** Stars you just got. */
export const star = (n: number | string = "+1"): Node => { const e = amount(n, "star"); e.classList.add("chip", "plus"); return e; };
export const nth = (n: number): string => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;
/** "2 guards", "1 fleet". */
export const some = (n: number, why: Reason): string => `${n} ${REASONS[why][n === 1 ? 0 : 1]}`;
/** How much of a number comes from one thing. */
export const part = (f: Force, why: Reason): number => f.parts.reduce((n, p) => n + (p.why === why ? p.n : 0), 0);
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
/** Things that you can count have their number in front. All others say what they add. */
const COUNTED: ReadonlySet<Reason> = new Set<Reason>(["beaten", "fleets", "guards"]);
const WHO = { natives: "the natives", pirates: "the pirates", monster: "the monster" } as Record<string, string>;
/** One thing that a number is made of: "2 guards", "technology +1", "pirates 1". */
export const partWords = (p: Force["parts"][number], guest = ""): string => (p.why === "guest" || p.why === "base" ? `${p.why === "base" ? REASONS.base[0] : guest || "natives"} ${p.n}` : COUNTED.has(p.why) && p.n > 0 ? some(p.n, p.why) : `${REASONS[p.why][0].replace(/^your /, "")} ${signed(p.n)}`);
/** Every number on the way to the sum, and which part of it that belongs to. What takes something off comes last. */
export function steps(f: Force): { n: number; part: number }[] {
  const all = f.parts.filter((p) => p.n), out: { n: number; part: number }[] = []; let n = 0;
  for (const p of [...all.filter((p) => p.n > 0), ...all.filter((p) => p.n < 0)]) for (let i = 0; i < Math.abs(p.n); i++) out.push({ n: n += Math.sign(p.n), part: all.indexOf(p) });
  return out;
}
const listed = (words: string[]): string => (words.length > 2 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words.join(" and "));

/** One side of the comparison: who it is, and with how much. `side` is -1 for whoever lives there. */
export interface Plate { side: number; who: string; force: Force }
/** A fight in words. Everything that tells how a fight went reads this, so nothing can say something else. */
export interface FightWords {
  /** "You lost Snooze". */ title: string;
  /** "cas 7 : 1 you", whoever attacks first. Empty when there was nothing to compare. */ sum: string;
  /** What those two numbers are made of. */ parts: string;
  /** The one thing that decided. */ reason: string;
  /** It ended the way this side wanted, and if the fight was about this side at all. */ good: boolean; mine: boolean;
  /** The two numbers, the attacker first. */ plates: Plate[];
}
/** `name` says "You" for the side that reads it. */
export function fightWords(f: Fight, side: number, name: (side: number) => string): FightWords {
  const planet = planetName(f.planet), raid = side < 0 ? undefined : f.raids.find((r) => r.side === side), owns = side >= 0 && f.from === side, best = f.raids[0] as Raid | undefined, won = f.to >= 0 && f.to !== f.from, open = f.from < 0 && !f.guest;
  const lives = f.from >= 0 ? name(f.from) : WHO[f.guest] ?? "nobody", cap = (s: string) => (s === "you" || s.startsWith("the ") ? s[0].toUpperCase() + s.slice(1) : s), low = (s: string) => (s === "You" ? "you" : s), planetSide: Plate = { side: f.from, who: lives, force: f.defence }, plate = (r: Raid): Plate => ({ side: r.side, who: name(r.side), force: r.power });
  // Whoever reads it stands on the plate with their own number. The other plate has whoever decided it.
  const left = raid ?? best, rival = left === best ? f.raids[1] : best;
  // A winning attacker may have had to beat a stronger rival than the planet itself.
  const other = rival && (open || (raid && rival.power.n > f.defence.n)) ? plate(rival) : open ? null : planetSide;
  const plates = left ? [plate(left), ...(other ? [other] : [])] : [];
  const title = raid ? (f.to === side ? (open ? `${planet} is yours!` : `You took ${planet}!`) : `You did not get ${planet}`) : owns ? (won ? `You lost ${planet}` : `You kept ${planet}!`) : won ? `${name(f.to)} ${open ? "got" : "took"} ${planet}` : open ? `Nobody got ${planet}` : `${cap(lives)} kept ${planet}`;
  const [a, b] = plates, sum = a && b ? `${a.who} ${a.force.n} : ${b.force.n} ${low(b.who)}` : "", made = (p: Plate) => `${cap(p.who)}: ${p.force.parts.filter((x) => x.n).map((x) => partWords(x, f.guest)).join(", ") || "0"}.`;
  return { title, sum, parts: plates.map(made).join(" "), reason: decided(), good: raid ? f.to === side : owns ? !won : true, mine: !!raid || owns, plates };

  function decided(): string {
    if (!a) return "";
    const tie: string = f.tie ?? "";
    if (tie && b && a.force.n === b.force.n) return tie === "owner" ? (f.from < 0 ? "Tie. Whoever lives there keeps it." : "Tie. The owner keeps it.") : tie === "small" ? "Tie. The side with fewer planets gets it." : "Tie. Whoever is first in the list gets it.";
    if (!b) return f.to < 0 ? "Nobody could take it." : "Nobody else wanted it.";
    if (a.force.n === b.force.n) return "Just as strong, so nothing changed.";
    if (!won && !open && a.force.n > b.force.n) return "Nobody could take it this time.";
    const [w, l] = a.force.n > b.force.n ? [a, b] : [b, a];
    // An open door is the reason, whatever the attacker brought.
    if (won && l === planetSide && f.from >= 0 && !f.home) {
      const wall = (["guards", "fort"] as const).flatMap((why) => { const n = part(l.force, why); return n > 0 ? [why === "fort" ? "the fort" : some(n, why)] : []; });
      return wall.length ? `Nobody was home. ${cap(listed(wall))} ${wall.length > 1 || !/^(1|the) /.test(wall[0]) ? "were" : "was"} not enough.` : "Nobody was home, and there were no guards.";
    }
    return why(w, l);
  }
  /** What the winner had and the loser had not: first the game, and when that alone says the opposite, whatever turned it around. */
  function why(w: Plate, l: Plate): string {
    const own = (p: Plate) => part(p.force, "beaten") + part(p.force, "base") + part(p.force, "guest"), beat = (p: Plate) => part(p.force, "beaten"), folks = (n: number) => (n > 0 ? `${n} ${n === 1 ? "player" : "players"}` : "nobody");
    if (own(w) > own(l)) return beat(w) ? (l === planetSide && !beat(l) ? `${cap(w.who)} beat ${folks(beat(w))} in the game.` : `${cap(w.who)} beat ${folks(beat(w))}, ${low(l.who)} beat ${beat(l) || "nobody"}.`) : `${cap(l.who)} beat ${beat(l) ? `only ${folks(beat(l))}` : "nobody"} in the game.`;
    const ships = (p: Plate) => part(p.force, "fleets") + part(p.force, "guards"), word = (p: Plate) => (p === planetSide ? "guards" : "fleets") as Reason;
    const all: { n: number; text: string }[] = [{ n: ships(w) - ships(l), text: `${cap(w.who)} had ${ships(l) ? `${some(ships(w), word(w))}, ${low(l.who)} had ${some(ships(l), word(l))}` : some(ships(w), word(w))}.` }];
    const from = (k: Reason) => (k === "big" ? "a big empire" : REASONS[k][0].replace(/^your /, "")), count = (p: Plate) => (p === planetSide ? "Defence" : "Power");
    for (const k of ["fort", "wonder", "tech", "leader", "friend", "big", "rule"] as const) {
      const [x, y] = [part(w.force, k), part(l.force, k)];
      if (x > 0) all.push({ n: x, text: `${cap(w.who)} had ${signed(x)} ${count(w)}: ${from(k)}.` });
      if (y < 0) all.push({ n: -y, text: `${cap(l.who)} had ${signed(y)} ${count(l)}: ${from(k)}.` });
    }
    const top = all.reduce((p, q) => (q.n > p.n ? q : p));
    return top.n > 0 ? top.text : `${cap(w.who)} had more ${count(w)}.`;
  }
}

/** The fights of a side: first the one where this person was, then a planet that was lost, then the rest. */
export function fightsOf(seen: Pick<Seen, "war" | "last">, side: number, me: string): Fight[] {
  const own = seen.last?.choices[me], rank = (f: Fight) => (f.planet === own ? 0 : f.from === side && f.to !== side ? 1 : 2);
  return side < 0 ? [] : (seen.war.fights ?? []).filter((f) => f.from === side || f.raids.some((r) => r.side === side)).sort((a, b) => rank(a) - rank(b));
}
/** The fleets a side lost in a fight, by name. */
export const lostIn = (f: Fight, side: number): string[] => [...(f.from === side ? f.sunk : []), ...(f.raids.find((r) => r.side === side)?.sunk ?? [])].map(fleetName);

/** The first thing you read after a game: how it ended, the two numbers, why, and what it cost. */
export function fightCard(f: Fight, seen: Seen, side: number, picture: Node, name: (side: number) => string, colors: string[]): HTMLElement {
  const w = fightWords(f, side, name), lost = lostIn(f, side), here = seen.war.news.filter((n) => "planet" in n && "side" in n && n.side === side && n.planet === f.planet), stood = here.find((n) => n.k === "stood"), lesson = here.find((n) => n.k === "lesson");
  const plate = (p: Plate) => { const e = el("div", { className: `side${p.side === side ? " me" : ""}` }, el("span", {}, p.who), el("b", {}, String(p.force.n))); e.style.setProperty("--c", colors[p.side] ?? "#8892aa"); return e; };
  return el("section", { className: `fought ${w.good ? "good" : "ouch"}` }, el("div", { className: "pic" }, picture), el("h2", {}, w.title),
    ...(w.plates.length > 1 ? [el("div", { className: "plates", ariaLabel: w.sum }, plate(w.plates[0]), el("em", {}, ":"), plate(w.plates[1]))] : []),
    el("p", { className: "why" }, w.reason), ...(w.plates.length > 1 ? [el("p", { className: "made" }, w.parts)] : []),
    ...(lost.length ? [el("div", { className: "wreck" }, el("i", {}, icon("fleet"), icon("fleet")), el("span", {}, "Lost: ", el("b", {}, listed(lost))))] : []),
    ...(stood?.k === "stood" ? [el("p", { className: "extra" }, star(`+${stood.n}`), "for holding it")] : []),
    ...(lesson?.k === "lesson" ? [el("p", { className: "extra" }, ...chips({ science: lesson.n }, "+"), "for trying")] : []));
}

/** What the game that starts now means for one side at one planet. The numbers are from before the game. */
export interface Duty { planet: number; how: "take" | "defend" | "rest" | "calm"; /** Attackers by side, with their fleets along. */ raids: { side: number; power: Force }[]; defence: Force; /** The people of the owner who are there. */ home: string[] }
/** The war as it stands at the bell, when all choices are open. */
type Bell = Pick<Seen, "war" | "choices">;
const atBell = (seen: Bell): Campaign => new Campaign(() => 0, { ...seen.war, choices: seen.choices });
const present = (c: Campaign, planet: number) => Object.keys(c.state.choices).filter((id) => c.state.choices[id] === planet && c.sideOf(id) >= 0 && c.state.sides[c.sideOf(id)].plan !== "dayoff");
function dutyAt(c: Campaign, planet: number, side: number): Duty {
  const here = present(c, planet), owner = c.state.planets[planet].owner, raids = [...new Set(here.map((id) => c.sideOf(id)).filter((k) => k !== owner))].map((k) => ({ side: k, power: c.power(k, planet) }));
  return { planet, how: owner === side ? (raids.length ? "defend" : "calm") : "take", raids, defence: c.defence(planet), home: here.filter((id) => owner >= 0 && c.sideOf(id) === owner) };
}
/** What somebody does this turn, and then every other planet of theirs that somebody comes for. */
export function dutiesOf(seen: Seen, me: string): Duty[] {
  const c = atBell(seen), side = c.sideOf(me), planet = seen.choices[me]; if (side < 0) return [];
  const rest = c.state.sides[side].plan === "dayoff", own = planet === undefined || !c.state.planets[planet] ? [] : [{ ...dutyAt(c, planet, side), ...(rest && { how: "rest" as const }) }];
  const others = c.state.planets.flatMap((p, i) => (p.owner === side && (i !== planet || rest) ? [dutyAt(c, i, side)] : [])).filter((d) => d.how === "defend").sort((a, b) => b.raids.length - a.raids.length);
  return [...own, ...others];
}
/** What you do there, for the bell: "You attack Waffle. bob defends." */
export function dutyWords(d: Duty, side: number, name: (side: number) => string, people: (id: string) => string, owner: number, guest = ""): { text: string; more: string; danger: boolean } {
  const planet = planetName(d.planet), others = d.raids.filter((r) => r.side !== side), them = listed(others.map((r) => name(r.side))), many = others.length > 1 || / and /.test(them), away = d.home.length === 0;
  if (d.how === "rest") return { text: "Your day off", more: `Nothing to win or lose for you on ${planet}.`, danger: false };
  if (d.how === "calm") return { text: `You stay on ${planet}`, more: "", danger: false };
  if (d.how === "take") {
    const rival = them ? `${them} ${many ? "want" : "wants"} it too.` : "", stands = owner >= 0 ? (away ? `Nobody is home. Defence ${d.defence.n}.` : `${listed(d.home.map(people))} ${d.home.length > 1 ? "defend" : "defends"}.`) : guest ? `${WHO[guest][0].toUpperCase()}${WHO[guest].slice(1)} ${guest === "monster" ? "defends" : "defend"}.` : rival ? "" : "Nobody else wants it.";
    return { text: `You ${owner >= 0 || guest ? "attack" : "go to"} ${planet}`, more: [stands, rival].filter(Boolean).join(" "), danger: false };
  }
  const fleets = others.reduce((n, r) => n + part(r.power, "fleets"), 0), guards = part(d.defence, "guards"), with_ = guards ? `your ${some(guards, "guards")}` : "no guards";
  return { text: `${them} ${many ? "attack" : "attacks"} ${planet}!`, more: !away ? `${fleets ? `${some(fleets, "fleets")} against ${with_}. ` : ""}${d.home.some((id) => people(id) === "You") ? "You defend it." : `${listed(d.home.map(people))} ${d.home.length > 1 ? "defend" : "defends"} it.`}` : fleets ? `${some(fleets, "fleets")} against ${with_}.` : guards ? `Your ${some(guards, "guards")} ${guards === 1 ? "defends" : "defend"} it.` : "Nobody guards it.", danger: true };
}

/** What you have at your planet when the game would end like this, against the strongest number in your way. */
export function standing(seen: Bell & Partial<Pick<Seen, "round">>, me: string, place: (id: string) => number): { mine: number; theirs: number; ahead: boolean } | null {
  const planet = seen.choices[me], goal = seen.round?.stake?.goals?.[me];
  if (!seen.war.planets[planet]) return null;
  const ids = Object.keys(seen.choices), order = ids.map((id) => ({ id, place: place(id) })).filter((p) => Number.isFinite(p.place) && p.place > 0);
  const positions = Object.fromEntries(order.map((p) => [p.id, p.place]));
  if (goal?.ahead) {
    // At the bell the server already put the real bonuses and defence in the goal.
    // The map still hides unexplored inhabitants, so it cannot tell us these numbers.
    const n = ids.length, base = goal.top === undefined ? 0 : n - 1 - goal.top;
    const power = (id: string) => Math.max(0, n - (positions[id] ?? n)) + (goal.ahead?.[id] ?? 0);
    const mine = Math.max(goal.holds ? base : 0, power(me), ...(goal.mates ?? []).map(power));
    const theirs = Math.max(goal.holds ? 0 : base, ...(goal.foes ?? []).map(power));
    return { mine, theirs, ahead: duelOf(goal, me, goalOrder(seen.round?.stake, order)).won };
  }
  // With no round card, only an explored planet has enough public information.
  if (seen.war.planets[planet].hidden) return null;
  const c = atBell(seen), side = c.sideOf(me);
  const fight = c.judge(positions).find((f) => f.planet === planet);
  if (!fight || side < 0 || c.state.sides[side].plan === "dayoff") return null;
  const mine = fight.from === side ? fight.defence.n : fight.raids.find((r) => r.side === side)?.power.n ?? 0;
  const theirs = Math.max(fight.from === side ? 0 : fight.defence.n, ...fight.raids.filter((r) => r.side !== side).map((r) => r.power.n));
  return { mine, theirs, ahead: fight.to === side };
}

/** How a tactic stands when the game would end like this. The same rules as in Campaign.payPlan. `ok` is null as long as nobody can tell. */
export function tacticNow(seen: Bell, me: string, place: (id: string) => number, name: (side: number) => string): { plan: Plan; text: string; ok: boolean | null } | null {
  const c = atBell(seen), side = c.sideOf(me), x = c.state.sides[side], count = c.crowd(); if (!x?.plan) return null;
  const best = (k: number) => Math.min(Infinity, ...(c.state.sides[k]?.people ?? []).map(place)), mine = best(side), known = Number.isFinite(mine);
  const aim = aimOf(c, side, x.plan, x.foe, name);
  if (x.plan === "feud") return { plan: x.plan, text: aim.short, ok: known && Number.isFinite(best(x.foe)) && mine !== best(x.foe) ? mine < best(x.foe) : null };
  if (x.plan === "allin") {
    // Both partners get the same bet. Their own planet outcomes can still differ.
    const positions = Object.fromEntries(Object.keys(seen.choices).map((id) => [id, place(id)]).filter(([, n]) => Number.isFinite(n)));
    const won = known && c.judge(positions).some((f) => f.to === side && f.from >= 0 && (f.from !== side || !!f.home));
    return { plan: x.plan, text: aim.short, ok: known ? won : null };
  }
  return { plan: x.plan, text: aim.short, ok: known ? mine <= aim.place : null };
}
/** What you have to do for a tactic, with the real number: `place` is the last place that is good enough. */
export function aimOf(c: Campaign, side: number, plan: Plan, foe: number, name: (side: number) => string): { long: string; short: string; place: number } {
  const count = c.crowd(), top = (n: number) => (n <= 1 ? "Win the game" : `End in the top ${n}`), small = (n: number) => (n <= 1 ? "come first" : `top ${n}`);
  if (plan === "feud") return { long: foe >= 0 ? `End above ${name(foe)}` : "End above somebody you pick", short: foe >= 0 ? `beat ${name(foe)}` : "", place: 0 };
  if (plan === "allin") return { long: "Take a rival’s planet or hold yours when attacked.", short: c.state.sides[side].people.length > 1 ? "either of you wins a fight" : "win your fight", place: 0 };
  const n = plan === "boast" ? Math.ceil(count / 3) : plan === "study" ? c.usual(side, count) : Math.ceil(count / 2);
  return { long: plan === "dayoff" ? "You don’t fight this turn" : top(n), short: small(n), place: n };
}
