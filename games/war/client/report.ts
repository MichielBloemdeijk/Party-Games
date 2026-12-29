import { el } from "../../../core/client/dom.ts";
import { gameIcon, gameName } from "../../../core/client/long.ts";
import type { News } from "../campaign.ts";
import { GUESTS, HONOURS, MOTIONS, PLANS, RANKS, WONDERS, fleetName } from "../deck.ts";
import { planetName } from "../spec.ts";
import { aimCard, aimsOf, nth, star } from "./aim.ts";
import { art, chips, dot, goods, tile } from "./cards.ts";
import { icon } from "./icons.ts";
import type { Context } from "./hud.ts";

const badge = (name: Parameters<typeof icon>[0]) => el("i", { className: "art badge" }, icon(name));
/** How much people want to hear about it. */
const WEIGHT: Record<News["k"], number> = { title: 6, wonder: 9, comet: 8, bounty: 8, stood: 8, beat: 7, council: 9, domino: 6, culture: 7, friends: 6, plan: 5, dare: 5, found: 3, robbed: 4, rank: 3, work: 4, gain: 0, sunk: 0, lesson: 0 };

/** Everything that the last turn brought: first what it did for you, then what everybody talks about. */
export function report(x: Context): Node[] {
  const { seen, war, side, me, name, colors } = x, last = seen.last;
  if (!last) return [];
  const news = war.news.filter((n) => n.k !== "gain"), mine: [number, Node][] = [], others: [number, Node][] = [], possessive = (i: number) => (i === side ? "your" : `${name(i)}’s`);
  const worth = war.phase === "choose" || !last.gains ? x.c.worth() : x.c.worth(Math.max(1, war.chapter - 1)), stars = (n: number) => star(`+${Math.round(n * worth)}`), S = war.rules.star;
  const mark = (i: number) => dot(colors[i] ?? "#8892aa"), row = (i: number, ...text: (Node | string)[]) => el("p", { className: "news" }, mark(i), el("span", {}, ...text));
  const verb = (i: number, one: string, more: string) => `${name(i)} ${i === side || war.sides[i].people.length > 1 ? more : one}`;
  const kind = (i: number) => war.planets[i].kind, view = (i: number) => (war.planets[i].great && x.c.done(i) ? war.planets[i].great! : kind(i));
  // What you went for has a card of its own.
  const aims = side >= 0 ? aimsOf(seen, side, me) : [], told = new Set(aims.map((a) => a.planet));
  for (const f of last.falls) {
    if (told.has(f.planet) && (f.to === side || f.from === side)) continue;
    const what = planetName(f.planet), beaten = news.some((n) => n.k === "beat" && n.planet === f.planet);
    if (f.to === side) { if (!beaten) mine.push([9, tile(view(f.planet), [f.from < 0 ? `${what} is yours` : `You took ${what}`], f.from < 0 ? ["It was free"] : ["From ", mark(f.from), ` ${name(f.from)}`], "good")]); }
    else if (f.from === side && side >= 0) mine.push([10, tile(view(f.planet), [`You lost ${what}`], ["To ", mark(f.to), ` ${name(f.to)}`], "ouch")]);
    else if (!told.has(f.planet)) others.push([f.from < 0 ? 4 : 6, row(f.to, `${verb(f.to, f.from < 0 ? "gets" : "takes", f.from < 0 ? "get" : "take")} ${what}${f.from < 0 ? "" : ` from ${name(f.from)}`}`)]);
  }
  for (const i of last.held) {
    const o = war.planets[i].owner;
    if (told.has(i)) continue;
    if (o === side) mine.push([8, tile("fort", [`${planetName(i)} held`], ["Nobody gets past you"], "good")]); else if (o >= 0) others.push([5, row(o, `${verb(o, "keeps", "keep")} ${planetName(i)}`)]);
  }
  for (const n of news) {
    // The card about this planet already has the stars.
    if (n.k === "stood") { if (n.side === side && !told.has(n.planet)) mine.push([WEIGHT.stood, tile("fort", [`You held ${planetName(n.planet)}`], [star(`+${n.n}`)], "good")]); continue; }
    if (n.k === "lesson" || (n.k === "work" && n.side === side && told.has(n.planet))) continue;
    if (n.k === "sunk") { if (n.side === side && !told.has(n.planet)) for (const f of n.names) mine.push([8, tile(badge("fleet"), [`${fleetName(f)} did not come back`], [`Lost at ${planetName(n.planet)}`], "ouch")]); continue; }
    const w = WEIGHT[n.k], own = "side" in n && n.side === side && side >= 0, to = own ? mine : others;
    if (n.k === "council") {
      const m = MOTIONS[n.motion];
      mine.push([w, tile("council", [`The council says ${n.yes ? "yes" : "no"}`], [`${n.yes ? m.yes : m.no}`, ...(n.side >= 0 ? [": ", mark(n.side), ` ${name(n.side)}`] : [])])]);
    } else if (n.k === "title") {
      if (n.to === side || n.from === side) mine.push([w, tile(badge(n.title), [n.to === side ? `You are now ${HONOURS[n.title].name}` : `${name(n.to)} took ${HONOURS[n.title].name}`], n.to === side ? [HONOURS[n.title].about] : ["It was yours"], n.to === side ? "good" : "ouch")]);
      else others.push([w, row(n.to, `${verb(n.to, "is", "are")} now ${HONOURS[n.title].name}`)]);
    } else if (n.k === "plan") {
      const P = PLANS[n.plan].name;
      if (own) mine.push([w, tile(n.plan, [n.plan === "dayoff" ? (n.ok ? "A perfect day off" : "A day off") : n.plan === "study" ? (n.ok ? "Better than you usually do!" : "A few notes") : n.ok ? `${P}: it worked` : `${P}: not today`], n.plan === "boast" || n.plan === "dayoff" ? goods({ energy: Math.abs(n.n), minerals: Math.abs(n.n), science: Math.abs(n.n) }, n.n < 0 ? "-" : "+") : n.plan === "study" ? chips({ science: n.n }, "+") : n.plan === "allin" ? (n.ok ? [stars(n.n)] : ["No star this time"]) : n.plan === "feud" ? [n.ok ? `You took ${n.n} from ` : `You gave ${n.n} to `, mark(n.foe), ` ${name(n.foe)}`] : [], n.ok || n.n > 0 ? "good" : "ouch")]);
      else if (n.plan === "feud" && n.foe === side && side >= 0) mine.push([w, tile("feud", [`${name(n.side)} had a grudge`], [n.ok ? `And took ${n.n} from you` : `And paid you ${n.n}`], n.ok ? "ouch" : "good")]);
      else if (n.plan === "allin" && n.ok) others.push([w, row(n.side, `${verb(n.side, "goes", "go")} all in and ${n.side === side ? "get" : "gets"} a star`)]);
    } else if (n.k === "dare") { if (own) mine.push([w, tile("show", [n.ok ? "The crowd loves you" : "Not your best show"], n.ok ? [stars(1)] : ["No star this time"], n.ok ? "good" : "ouch")]); }
    else if (n.k === "found") { const g = war.planets[n.planet].guest; if (own) mine.push([w, tile(g || kind(n.planet), [`You found ${planetName(n.planet)}`], [...(g ? [`${GUESTS[g].name} live here `] : []), ...chips({ [kind(n.planet)]: war.rules.loot.look }, "+")])]); }
    else if (n.k === "robbed") { if (own) mine.push([w, tile("pirates", ["Pirates!"], [`From ${planetName(n.planet)} `, ...chips({ [kind(n.planet)]: 1 }, "-")], "ouch")]); }
    else if (n.k === "rank") { if (own) mine.push([w, tile(badge("fleet"), [fleetName(n.name)], [`Now ${RANKS[n.rank].toLowerCase()} `, ...Array.from({ length: n.rank }, () => icon("star"))], "good")]); }
    else if (n.k === "work") { if (own) mine.push([w, tile("mine", [`A good day on ${planetName(n.planet)}`], chips({ [kind(n.planet)]: n.n }, "+"), "good")]); }
    else {
      const p = planetName(n.planet);
      const [picture, title, extra, line]: [string, string, Node[], string] = n.k === "wonder" ? [n.what, `${verb(n.side, "finishes", "finish")} ${WONDERS[n.what].name}`, [el("span", {}, WONDERS[n.what].about)], `${verb(n.side, "finishes", "finish")} ${WONDERS[n.what].name}`]
        : n.k === "beat" ? [n.guest, n.guest === "natives" ? `The natives of ${p} give up` : n.guest === "pirates" ? `No more pirates on ${p}` : `You beat the monster of ${p}`, [...(n.guest === "monster" ? [stars(S.monster)] : []), ...(n.guest === "natives" ? [] : goods(Object.fromEntries(["energy", "minerals", "science"].map((k) => [k, n.guest === "monster" ? war.rules.loot.monster : war.rules.loot.pirates]))))], `${verb(n.side, "beats", "beat")} the ${n.guest} of ${p}`]
          : n.k === "friends" ? ["natives", `${p} joins you`, [el("span", {}, "They brought cake")], `The natives of ${p} join ${name(n.side)}`]
            : n.k === "bounty" ? ["champion", "You hit the leader", [stars(S.bounty)], `${verb(n.side, "hits", "hit")} the leader on ${p}`]
              : n.k === "comet" ? ["comet", `The comet of ${p} is yours`, [stars(S.comet)], `${verb(n.side, "catches", "catch")} the comet on ${p}`]
                : n.k === "domino" ? ["domino", `${p} falls over too`, [], `${p} falls over to ${name(n.side)}`]
                  : ["culture", `${p} likes ${possessive(n.side)} music`, [el("span", {}, "It joins you")], `${p} likes ${possessive(n.side)} music, and joins`];
      if (own || n.k === "wonder") mine.push([w, tile(picture === "champion" ? badge("champion") : picture, [title], extra, own ? "good" : "")]); else if (n.k !== "bounty") to.push([w, row(n.side, line)]);
      if (n.k === "culture" && n.from === side && side >= 0) mine.push([10, tile("culture", [`${p} left you`], [`It likes ${possessive(n.side)} music more`], "ouch")]);
    }
  }
  const sorted = (list: [number, Node][]) => [...list].sort((a, b) => b[0] - a[0]).map(([, n]) => n), places = [...last.places].sort((a, b) => a.place - b.place), my = places.find((p) => p.id === me), gain = war.news.find((n) => n.k === "gain" && n.side === side);
  const table = el("div", { className: "podium-row" }, ...places.slice(0, 12).map((p) => { const s = x.c.sideOf(p.id), e = el("i", { className: p.id === me ? "me" : "" }, String(p.place)); e.style.setProperty("--who", colors[s]); e.dataset.tip = `${p.id === me ? "You" : seen.people[p.id]?.name}|${nth(p.place)}`; return e; }));
  return [
    ...aims.slice(0, 2).map((a) => aimCard(a, seen, art(war.planets[a.planet].great && x.c.done(a.planet) ? war.planets[a.planet].great! : a.how === "lost" && war.planets[a.planet].guest ? war.planets[a.planet].guest! : kind(a.planet)), name)),
    el("div", { className: "result-head" }, el("i", { className: `rosette${my && my.place === 1 ? " gold" : my && my.place <= Math.ceil(places.length / 3) ? " silver" : ""}` }, my ? String(my.place) : icon("star")), el("div", {}, el("small", {}, gameIcon(last.game), last.dice ? "Luck decided" : gameName(last.game)), el("b", {}, my ? `${nth(my.place)} of ${places.length}` : "This happened")), table),
    ...(gain && gain.k === "gain" ? [el("div", { className: "gain" }, el("span", {}, "You got"), ...goods(gain.goods))] : []),
    ...sorted(mine).slice(0, 6),
    ...(others.length ? [el("h3", {}, "Around the galaxy"), el("div", { className: "others" }, ...sorted(others).slice(0, 7))] : []),
  ];
}
