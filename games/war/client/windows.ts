import { el } from "../../../core/client/dom.ts";
import { prizePicture } from "../../../core/client/game-bits.ts";
import { gameIcon, gameName } from "../../../core/client/long.ts";
import { paintOf } from "../worlds.ts";
import { aimOf } from "./aim.ts";
import { outlook, takes, target } from "./destinations.ts";
import { lawCards } from "../../../core/client/law-cards.ts";
import { place } from "../../../core/client/story.ts";
import type { Source } from "../campaign.ts";
import { ABOUT_TECH, BRANCHES, EVENTS, GUESTS, HONOURS, IDEA_IDS, LEADERS, MOTIONS, PLANS, TECHS, TITLE_IDS, WONDERS, fleetName, type Branch, type Choice, type Idea, type Leader, type Plan, type Title, type Wonder } from "../deck.ts";
import { KINDS, type Kind } from "../map.ts";
import { GOALS, LIMITS, MINUTES_PER_TURN, TITLES, TWISTS, planetName, type Goal, type Law, type Twist } from "../spec.ts";
import { art, chips, dot, face, goods, halves, honour, node, outcome, techAbout, terms, tile, tip, traits } from "./cards.ts";
import { amount, icon, type Icon } from "./icons.ts";
import type { Context, PanelId } from "./hud.ts";
import { tone } from "./sounds.ts";
import { picks } from "./commands.ts";

export const TWIST = { regions: "Whole sectors", pacts: "Promises", goals: "Secret goals", boom: "Boom", coalition: "All against one", gold: "Gold planet" } as const satisfies Record<Twist, string>;
export const GOAL = { grow: "Grow", hold: "Hold", hunter: "Hunter", brave: "Brave" } as const satisfies Record<Goal, string>;
const GOAL_ICON = { grow: "planet", hold: "shield", hunter: "crown", brave: "swords" } as const satisfies Record<Goal, Icon>;
const TWIST_ICON = { regions: "map", pacts: "deal", goals: "target", boom: "energy", coalition: "crown", gold: "star" } as const satisfies Record<Twist, Icon>;
export const SOURCES: Record<Source, [Icon, string]> = {
  palace: ["palace", "Palace"],
  planets: ["planet", "Planets"], wonders: ["wonder", "Wonders"], titles: ["champion", "Titles"], monuments: ["star", "Monuments and relics"], masterpieces: ["idea", "Top technologies"], friends: ["heart", "Friends and natives"],
  kept: ["shield", "Planets you kept"], peace: ["deal", "Good neighbour, attacked nobody"], sectors: ["map", "Whole sectors"], rule: ["law", "The rule of this chapter"], rebels: ["fleet", "Rebel songs"],
};
const hours = (min: number) => (min < 55 ? `${Math.round(min / 5) * 5} minutes` : `${Math.round(min / 30) / 2} hours`);
type Kid = Node | string;
/** What the windows remember while you are busy in them. */
export interface Memory { deal: { to: number; give: [Kind, number]; want: [Kind, number] }; wish: number; card: Law | ""; title: string; /** The law has a name that you typed yourself. */ typed: boolean; who: number; site: number; /** The leader you look at, before you decide. */ leader: Leader | "" }
export const memory = (): Memory => ({ deal: { to: -1, give: ["energy", 2], want: ["minerals", 2] }, wish: 0, card: "", title: "", typed: false, who: -1, site: -1, leader: "" });

const b = (label: Kid | Kid[], onclick: () => void, className = "", disabled = false) => el("button", { className, onclick, disabled }, ...(Array.isArray(label) ? label : [label]));
const title = (x: Context, text: string, sub: Kid[] = [], shut = true): HTMLElement => el("header", { className: "window-head" }, el("div", {}, el("h2", {}, text), ...(sub.length ? [el("p", {}, ...sub)] : [])), ...(shut ? [tip(b(icon("close"), () => x.close(), "x"), "Close")] : []));
const meter = (n: number) => { const e = el("i", { className: "xp" }); e.style.setProperty("--done", `${Math.round(n * 100)}%`); return e; };
/** A window with a picture on top. */
const scene = (picture: string, text: string) => el("div", { className: "scene low" }, art(picture), el("h2", {}, text));
/** Whole numbers that add up to the whole sum, so that nobody has to count halves. */
const wholes = (all: number[]): number[] => { let sum = 0; return all.map((n) => { const was = Math.round(sum); sum += n; return Math.round(sum) - was; }); };
const body = (className: string, ...kids: Kid[]) => el("div", { className: `window-body ${className}` }, ...kids);

/** One big picture with a question under it. */
function question(picture: string, name: string, text: Kid[], choices: Node[]): Node[] {
  return [el("div", { className: "scene" }, art(picture), el("h2", {}, name)), body("ask", el("p", {}, ...text), el("div", { className: "choices" }, ...choices))];
}

/** What you have to do for a tactic, and what comes of it. A war without resources pays in stars. */
function bet(q: Plan, x: Context, foe: number): { task: string; good: Node[]; more?: Node[]; bad: Node[] } {
  const P = x.war.rules.plans, all = (n: number) => ({ energy: n, minerals: n, science: n }), n = foe >= 0 && foe === x.c.leader() ? P.feudLeader : P.feud, stars = (n: number) => { const e = amount(`${n < 0 ? "−" : "+"}${halves(Math.abs(n))}`, "star"); e.classList.add("chip", n < 0 ? "minus" : "plus"); return e; }, one = stars(1), task = aimOf(x.c, x.side, q, foe, x.name).long, text = (t: string, className: string) => el("span", { className: `amt chip ${className}` }, t);
  if (!x.war.rules.economy) {
    const B = x.war.rules.bets, take = foe >= 0 && foe === x.c.leader() ? B.feudLeader : B.feud;
    return q === "boast" ? { task, good: [stars(B.boast)], bad: [stars(-B.shame)] } : q === "feud" ? { task, good: [stars(take), el("small", {}, "from them")], bad: [stars(-B.feud), el("small", {}, "to them")] }
      : q === "study" ? { task, good: [stars(B.notes)], bad: [el("small", {}, "Nothing lost")] } : q === "allin" ? { task, good: [stars(B.allin)], bad: [stars(-B.stake)] }
        : { task, good: [stars(B.rest), el("small", {}, "for sure")], more: [stars(B.rest + B.tan), el("small", {}, `in the top ${Math.ceil(x.c.crowd() / 2)}`)], bad: [] };
  }
  return q === "boast" ? { task, good: goods(all(P.boast)), bad: goods(all(P.shame), "-") }
    : q === "feud" ? { task, good: [text(`Take ${n}`, "plus")], bad: [text(`Give ${n}`, "minus")] }
      : q === "study" ? { task, good: chips({ science: P.notes }, "+"), bad: chips({ science: P.scribble }, "+") }
        : q === "allin" ? { task, good: [one], bad: chips({ energy: P.allin }, "-") }
          : { task, good: [...goods(all(P.rest)), el("small", {}, "for sure")], more: [...goods(all(P.rest + P.tan)), el("small", {}, `in the top ${Math.ceil(x.c.crowd() / 2)}`)], bad: [] };
}

type Window = (x: Context, m: Memory) => Node[];
export const WINDOWS: Record<Exclude<PanelId, "">, Window> = {
  destinations(x) {
    const { c, side, war } = x;
    const rows = c.reach(side).map((i) => {
      const p = c.state.planets[i], game = c.big || p.game, o = outlook(c, side, i), fight = o.kind === "enemy" || o.kind === "guest";
      const owner = p.owner === side ? "Yours" : p.owner >= 0 ? x.name(p.owner) : p.hidden ? "Unknown" : p.guest ? GUESTS[p.guest].name : "Free";
      const row = b([
        prizePicture(paintOf(war, i)),
        el("span", {}, el("b", {}, planetName(i)), el("small", {}, x.plan.planet === i ? "Your pick" : owner)),
        el("span", { className: "possible" }, gameIcon(game), gameName(game)),
        el("span", { className: "target" }, ...(war.comet === i ? [icon("comet")] : []), ...(war.rules.economy ? [amount(`+${c.planetYield(i)}`, p.kind)] : []), el("strong", {}, target(c, side, i)), ...(fight ? [el("small", {}, o.place < 1 ? "Too strong now" : takes(o).replace(" takes it", ""))] : [])),
      ], () => { x.close(); x.does.pickFleet(-1); x.does.select(i); tone("select"); }, `destination${x.selected === i ? " on" : ""}`);
      row.style.setProperty("--owner", x.colors[p.owner] ?? "#97a9d8");
      return row;
    });
    return [title(x, "Choose a planet", ["Your Power against its Defence. You get 1 more for everybody you beat, and 1 for every fleet you take along."]),
      body("destinations", ...rows), el("div", { className: "decide" }, b([icon("map"), "Show on map"], () => { x.close(); x.does.select(-1); x.does.focus(side); }))];
  },
  leader(x, m) {
    const who = x.S.leaders.includes(m.leader as Leader) ? m.leader as Leader : "", same = who ? x.war.sides.findIndex((s, i) => i !== x.side && s.leader === who) : -1;
    return [title(x, "Who leads your empire?", ["For the whole war. Everybody has one strong and one weak side."], false), body(`leaders${who ? " picking" : ""}`, ...x.S.leaders.map((l) => el("button", { className: `leader${l === who ? " on" : ""}`, onclick: () => { m.leader = l; tone("card", 0.6); } }, art(l), el("div", {}, el("b", {}, LEADERS[l].name), ...traits(l)))) ),
      el("div", { className: "decide" }, b(who ? `Lead with ${LEADERS[who].name}` : picks("Tap a leader to look closer"), () => { if (!who) return; x.send({ k: "leader", leader: who }); tone("learn"); x.close(); }, "main", !who), ...(same >= 0 ? [el("small", {}, `${x.name(same)} picked this one too. That is fine.`)] : []))];
  },
  plan(x) {
    const { war, S, side } = x, now = x.plan.plan, at = x.plan.planet, eco = war.rules.economy, done = x.seen.go.includes(x.me), foes = x.order.filter((k) => k !== side && !war.sides[k].away), first = x.plan.foe >= 0 ? x.plan.foe : foes.find((k) => war.planets[at]?.owner === k) ?? foes[0] ?? -1, pick = (q: Plan, foe = -1) => { x.send({ k: "plan", plan: q, foe }); tone("card", 0.6); };
    const shut = (q: Plan) => {
      if (q === "allin") {
        if (x.plan.allInBlocked) {
          if (S.people.length > 1) return "One of you must attack a rival or defend a planet at risk.";
          return x.c.cradled(at) ? "Nobody can attack your home this chapter." : "Choose a planet somebody owns.";
        }
        if (eco && S.goods.energy < war.rules.plans.allin) return `You need ${war.rules.plans.allin} energy`;
      }
      return q === "dayoff" && !x.c.owned(side).length ? "You need a planet first" : q === "feud" && !foes.length ? "Nobody else is here" : "";
    };
    return [title(x, "Pick a tactic", ["One extra goal for the next game. Everybody sees it when the bell rings."]), body(`plan-cards${now ? " still" : ""}`, ...(Object.keys(PLANS) as Plan[]).map((q) => { const why = now === q ? "" : shut(q), poor = !!why; return el("button", { ariaDisabled: String(poor), className: `plan-card${now === q ? " on" : ""}${poor ? " poor" : ""}`, onclick: () => { if (poor) return tone("no", 0.4); pick(q, q === "feud" ? first : -1); } }, art(q), (() => { const t = bet(q, x, q === "feud" ? now === "feud" ? x.plan.foe : first : -1); return el("div", {}, el("b", {}, PLANS[q].name), el("span", {}, why || t.task), el("p", {}, icon("check"), ...t.good), ...(t.more ? [el("p", {}, icon("check"), ...t.more)] : []), ...(t.bad.length ? [el("p", { className: "no" }, icon("close"), ...t.bad)] : [])); })()); })),
      el("div", { className: "decide" }, ...(now === "feud" ? [el("div", { className: "foes" }, el("b", {}, "Against"), ...foes.map((k) => b([face(war.sides[k].leader, x.colors[k], war.sides[k].leader ? "" : "bare"), el("span", {}, x.name(k))], () => { if (k !== x.plan.foe) pick("feud", k); }, k === x.plan.foe ? "on" : "")))] : []), ...(now ? [b("No tactic", () => { x.send({ k: "plan", plan: "", foe: -1 }); tone("card", 0.4); })] : []), // Without anything to build this is the last thing of a turn.
        b(eco || done ? now ? "Done" : "Go without a tactic" : now ? "End turn" : "End turn without a tactic", () => { if (!eco && !done) x.send({ k: "go" }); x.close(); }, "main"))];
  },
  event(x) {
    const { S } = x, now = S.event || S.outcome?.event;
    if (!now) return [];
    const e = EVENTS[now], done = S.event ? null : S.outcome!;
    if (done) { const c = e.choices[done.pick] as Choice, all = outcome(c, done.won, done.fleetEnergy); return question(now, c.luck === undefined ? c.say : done.won ? "It worked!" : "It went wrong", all.length ? all : [c.luck !== undefined && !done.won ? "Nothing happened. At least you tried." : "Done. Life goes on."], [b("Go on", () => x.close(), "main")]); }
    return question(now, e.name, [e.text], (e.choices as readonly Choice[]).map((c, i) => b([el("b", {}, c.say), el("span", { className: "terms" }, ...terms(c, x.c.fleetEnergy(x.side, c)))], () => { x.send({ k: "event", n: i }); tone(c.luck === undefined ? "deal" : "gamble"); }, "choice", i < e.choices.length - 1 && !x.c.canPay(x.side, c.pay))));
  },
  vote(x) {
    const { war, S, side } = x;
    if (!war.motion) return [];
    const m = MOTIONS[war.motion], heavy = x.c.behind() === side, seats = el("div", { className: "seats" }, ...war.sides.map((s, i) => { const f = face(s.leader, x.colors[i], s.vote < 0 ? "quiet" : ""); return tip(el("span", {}, f, ...(s.vote < 0 ? [] : [icon(s.vote ? "check" : "close")])), x.name(i), s.vote < 0 ? "Has not voted yet" : s.vote ? "Voted yes" : "Voted no"); }));
    return [el("button", { className: "x", onclick: () => x.close(), ariaLabel: "Close", tip: "Close" }, icon("close")), ...question("council", m.name, [`Everybody votes, and it counts after this turn.${heavy ? " You are last, so your vote counts double." : ""}`], [b([el("b", {}, "Yes"), el("span", {}, m.yes)], () => { x.send({ k: "vote", yes: true }); tone("vote"); x.close(); }, `choice yes-side${S.vote === 1 ? " on" : ""}`), b([el("b", {}, "No"), el("span", {}, m.no)], () => { x.send({ k: "vote", yes: false }); tone("vote"); x.close(); }, `choice no-side${S.vote === 0 ? " on" : ""}`)]), seats];
  },
  ideas(x) {
    const { S, c, side, war } = x, price = c.ideaCost(side), have = S.goods.science, more = c.yields(side).science, wait = Math.ceil((price - have) / Math.max(1, more)), can = have >= price;
    const card = (i: Idea) => { const t = TECHS[i], about = techAbout(i, war.rules.star.masterpiece); return el("button", { className: `tech ${t.branch}${can ? "" : " poor"}`, tip: { name: t.name, stats: `${price} science`, text: about, warning: can ? undefined : `Need ${price - have} more science` }, onclick: () => { if (!can) return tone("no", 0.4); x.send({ k: "learn", idea: i }); tone("learn"); } }, el("div", { className: "frame" }, art(i), el("i", { className: "tag" }, BRANCHES[t.branch]), el("i", { className: "tech-steps" }, ...[1, 2, 3].map((n) => el("u", { className: n <= t.tier ? "on" : "" })))), el("b", {}, t.name), el("span", {}, about), el("em", {}, ...(can ? ["Learn this ", amount(price, "science")] : [`${wait} more ${wait === 1 ? "turn" : "turns"}`]))); };
    const meter = el("div", { className: "meter" }, el("i")); (meter.firstChild as HTMLElement).style.width = `${Math.min(100, have / price * 100)}%`;
    return [title(x, "Technology", [el("span", { className: "progress" }, icon("science"), el("b", {}, `${have} of ${price}`), meter, el("small", {}, `+${more} every turn`)), ...(S.ideas.length ? [] : [el("span", { className: "first" }, "Spend science on a card. You keep its power for the rest of the war.")])]),
      body("ideas", el("div", { className: "techs" }, ...S.cards.map(card)),
        el("p", { className: "note" }, S.cards.length ? "Glowing cards are on offer. In one branch, learn one card to unlock tier 2 and two to unlock tier 3. " : "You know every card. ", `Each tier 3 card earns ${war.rules.star.masterpiece} base stars per chapter.`),
        el("div", { className: "tree" }, ...(Object.keys(BRANCHES) as Branch[]).map((br) => { const known = S.ideas.filter((i) => TECHS[i].branch === br).length; return el("div", { className: `branch ${br}` }, el("b", {}, BRANCHES[br], el("small", {}, String(known))), ...[1, 2, 3].map((n) => el("div", { className: `tier${known >= n - 1 ? " open" : ""}` }, ...IDEA_IDS.filter((i) => TECHS[i].branch === br && TECHS[i].tier === n).map((i) => node(i, S.ideas.includes(i) ? "known" : S.cards.includes(i) ? "card" : known >= n - 1 ? "open" : "shut", war.rules.star.masterpiece))))); })),
        ...(S.cards.length ? [b(["Shuffle cards ", amount(war.rules.cost.shuffle, "science")], () => { x.send({ k: "shuffle" }); tone("card"); }, "", have < war.rules.cost.shuffle)] : []))];
  },
  wonders(x, m) {
    const { c, war, side, S } = x, site = c.site(side), own = c.owned(side).filter((i) => !c.done(i)), at = site >= 0 ? site : own.includes(m.site) ? m.site : own.find((i) => i === x.selected) ?? own[0] ?? -1, price = c.wonderCost(side), rich = KINDS.every((k) => S.goods[k] >= price), parts = war.rules.maxWonder;
    m.site = at;
    const now = site >= 0 ? war.planets[site].great : "";
    const pips = (n: number, color: string) => { const e = el("span", { className: "pips" }, ...Array.from({ length: parts }, (_, i) => el("i", { className: i < n ? "on" : "" }))); e.style.setProperty("--who", color); return e; };
    return [title(x, "Wonders", ["There is only one of each. Three parts, and every part costs ", ...KINDS.map((k) => amount(price, k)), `. A wonder gives ${war.rules.star.wonder} stars every chapter.`]),
      body("wonders", ...c.wonders().map((w: Wonder) => {
        const stands = c.standsAt(w), owner = stands >= 0 ? war.planets[stands].owner : -1, busy = war.planets.map((p, i) => [p, i] as const).filter(([p, i]) => p.great === w && p.wonder > 0 && !c.done(i)), ours = now === w && site >= 0, can = stands < 0 && at >= 0 && rich && (!now || ours);
        return el("button", { className: `wonder${stands >= 0 ? " taken" : ""}${ours ? " ours" : ""}${can ? "" : " poor"}`, disabled: stands >= 0, onclick: () => { if (!can) return tone("no", 0.4); x.send({ k: "raise", planet: at, what: w }); tone("build"); } }, art(w), el("b", {}, WONDERS[w].name), el("span", {}, WONDERS[w].about),
          stands >= 0 ? el("em", {}, face(war.sides[owner]?.leader ?? "", x.colors[owner] ?? "#7d8bc4"), `${x.name(owner)} on ${planetName(stands)}`) : el("em", {}, ...(busy.length ? busy.map(([p]) => pips(p.wonder, x.colors[p.owner] ?? "#7d8bc4")) : [el("small", {}, "Nobody has it")]), ...(can ? [el("strong", {}, ours ? "Next part" : "Start")] : [])));
      }), el("div", { className: "sites" }, ...(own.length ? [el("small", {}, site >= 0 ? "You build on" : "Build on"), ...(site >= 0 ? [site] : own).map((i) => b([icon(war.planets[i].kind), planetName(i)], () => { m.site = i; }, i === at ? "on" : ""))] : [el("small", {}, c.owned(side).length ? "All your planets have a wonder already. Get another one." : "You need a planet first.")])))];
  },
  empire(x, m) {
    const { c, war, side, seen } = x, i = war.sides[m.who] ? m.who : Math.max(0, side), s = war.sides[i], own = i === side, src = c.sources(i), worth = c.worth(), whole = wholes(src.map(([, n]) => n * worth)), head = s.leader ? LEADERS[s.leader].name : "No leader yet";
    const banner = el("div", { className: "banner-row" }, ...war.sides.map((q, k) => tip(b(face(q.leader, x.colors[k]), () => { m.who = k; }, k === i ? "on" : ""), x.name(k)))), top = el("div", { className: "portrait" }, art(s.leader || "unknown"), el("div", {}, el("b", {}, x.name(i)), el("small", {}, head))); top.style.setProperty("--who", x.colors[i]);
    const big = s.palace ?? 0, most = war.rules.maxPalace, price = c.palaceCost(i), bar = el("span", { className: "pips" }, ...Array.from({ length: most }, (_, k) => el("i", { className: k < big ? "on" : "" }))); bar.style.setProperty("--who", x.colors[i]);
    const court = el("div", { className: "court" }, art("palace"), el("div", {}, el("b", {}, own ? "Your palace" : "Palace", bar), el("small", {}, big ? `${big === 1 ? "A star" : `${big} stars`} every chapter. Nobody can take it.` : "Every part gives a star every chapter. Nobody can take it."), ...(own && x.choosing ? [big < most ? b(["Build a part ", ...KINDS.map((k) => amount(price, k))], () => { x.send({ k: "palace" }); tone("build"); }, "", KINDS.some((k) => s.goods[k] < price)) : el("small", {}, "It is finished. What a view!")] : [])));
    return [title(x, own ? "Your empire" : `The empire of ${x.name(i)}`), body("empire", banner, el("div", { className: "columns" }, el("div", {}, top, ...(s.leader ? traits(s.leader) : []), ...(war.rules.economy ? [court] : [])),
      el("div", {}, el("div", { className: "score" }, icon("star"), el("b", {}, String(s.stars)), el("span", {}, `${place(x.order.indexOf(i) + 1)} place`), el("em", {}, `+${whole.reduce((a, n) => a + n, 0)}`, el("small", {}, "at the end of this chapter"))),
        el("div", { className: "sources" }, ...src.map(([k], at) => el("div", {}, icon(SOURCES[k][0]), el("span", {}, SOURCES[k][1]), el("b", {}, `+${whole[at]}`))), ...(src.length ? [] : [el("p", { className: "note" }, "No stars yet. Get a planet, a title or a wonder.")])),
        el("h3", {}, "Titles"), el("div", { className: "titles" }, ...TITLE_IDS.filter((t) => war.rules.tech || !ABOUT_TECH.titles.includes(t)).map((t: Title) => { const o = war.titles[t], best = o >= 0 ? c.score(o, t) : 0; return el("div", { className: `honour-line${o === i ? " on" : ""}` }, honour(t), el("span", {}, el("b", {}, HONOURS[t].name), el("small", {}, HONOURS[t].about)), el("em", {}, ...(o < 0 ? ["free"] : [face(war.sides[o].leader, x.colors[o]), String(best)]), ...(o === i ? [] : [el("small", {}, `${own ? "you" : "they"} ${c.score(i, t)}`)]))); })),
        ...(war.rules.tech ? [el("h3", {}, "Technologies"), el("div", { className: "known" }, ...(s.ideas.length ? s.ideas.map((k) => node(k, "known", war.rules.star.masterpiece)) : [el("small", { className: "note" }, "None yet")]))] : []),
        ...(own || !x.choosing || seen.stage !== "choose" ? [] : [el("div", { className: "two-buttons" }, b([icon("deal"), "Make a deal"], () => { m.deal.to = i; x.open("trade"); }), b([icon("map"), "Show on the map"], () => { x.close(); x.does.focus(i); }))]))))];
  },
  trade(x, m) {
    const { c, war, side, S, seen } = x, eco = war.rules.economy, d = m.deal, set = (q: Partial<typeof d>) => { Object.assign(d, q); tone("select", 0.3); }, dial = (key: "give" | "want") => el("div", { className: "amount" }, ...KINDS.map((k) => b(icon(k), () => set({ [key]: [k, d[key][1]] }), d[key][0] === k ? "on" : "")), b("−", () => set({ [key]: [d[key][0], Math.max(key === "want" ? 0 : 1, d[key][1] - 1)] })), el("b", {}, String(d[key][1])), b("+", () => set({ [key]: [d[key][0], Math.min(30, d[key][1] + 1)] })));
    const gift = d.want[1] < 1, busy = war.pacts.some((q) => q.split("-").some((k) => +k === side || +k === d.to)), price = c.marketCost(side), partners = c.partners(side), route = partners.includes(d.to), n = war.rules.cost.route, waits = seen.offers.some((o) => o.route && o.from === side && o.to === d.to), brings = war.rules.gives.route + Number(c.knows(side, "charm"));
    const seat = (i: number, text: string, goods: HTMLElement) => { const e = el("div", { className: "seat" }, art(war.sides[i].leader || "unknown"), el("div", {}, el("h4", {}, text), goods)); e.style.setProperty("--who", x.colors[i]); return e; };
    return [title(x, eco ? "Make a deal" : "Make a promise", eco ? ["Swap what you have too much of for what you need."] : []), body("deals", el("div", { className: "banner-row named" }, ...war.sides.map((_, k) => k).filter((k) => k !== side).map((k) => b([face(war.sides[k].leader, x.colors[k]), el("span", {}, x.name(k)), ...(partners.includes(k) ? [icon("route")] : [])], () => set({ to: k }), d.to === k ? "on" : ""))),
      ...(eco ? [el("div", { className: "swap" }, seat(side, "You give", dial("give")), el("i", { className: "disc" }, icon("deal")), seat(d.to, gift ? "A present" : `${x.name(d.to)} gives`, dial("want"))), b(gift ? "Give it as a present" : `Offer this to ${x.name(d.to)}`, () => { x.send({ k: "offer", to: d.to, give: d.give, want: gift ? null : d.want }); tone("deal"); }, "wide main", S.goods[d.give[0]] < d.give[1]),
        b([icon("route"), el("span", {}, el("b", {}, route ? `You trade with ${x.name(d.to)}` : waits ? "They think about it" : "Ask for a trade route"), el("small", {}, `Both get ${brings} of everything every turn, and a star every chapter. It stops when one of you attacks the other. Costs both ${n} energy.`))], () => { x.send({ k: "offer", to: d.to, route: true }); tone("deal"); }, "line", route || waits || S.goods.energy < n)] : []),
      ...(c.has("pacts") ? [b([icon("deal"), el("span", {}, el("b", {}, "Promise not to attack each other"), el("small", {}, `Everybody can have one promise. Breaking it costs ${war.rules.star.traitor} stars.`))], () => { x.send({ k: "offer", to: d.to, pact: true }); tone("deal"); }, "line", busy)] : []),
      ...(eco ? [el("h3", {}, "The market is never cheap"), el("div", { className: "market" }, ...KINDS.flatMap((from) => KINDS.filter((to) => to !== from).map((to) => b([amount(price, from), " → ", amount(1, to)], () => { x.send({ k: "trade", from, to, n: 1 }); tone("coin"); }, "", S.goods[from] < price))))] : []))];
  },
  fleets(x) {
    const { S, c, side, war, orders } = x, cost = c.fleetCost(side), full = S.fleets.length >= war.rules.maxFleets, up = c.upkeep(side);
    return [scene("raiders", "Your fleets"), tip(b(icon("close"), () => x.close(), "x"), "Close"), body("fleet-list", el("p", { className: "note" }, "A fleet can go with you for 1 Power, or guard a planet of yours for 1 Defence. When you win, the fleets with you stay there as guards. When you lose, they are gone. A veteran survives that."), ...S.fleets.map((at, k) => { const crew = S.crew[k], rank = crew ? c.rank(crew) : 0, next = war.rules.escort.learn[rank], from = rank ? war.rules.escort.learn[rank - 1] : 0, to = orders[k] ?? at; return b([el("i", { className: `badge r${rank}` }, icon("fleet")), el("span", {}, el("b", {}, crew ? fleetName(crew.name) : `Fleet ${k + 1}`), el("small", {}, ["Rookies", "Veterans", "Heroes", "Legends"][rank], ...(rank ? [" ", ...Array.from({ length: rank }, () => icon("star"))] : []), ...(next && crew ? [meter((crew.xp - from) / (next - from))] : []))), el("em", {}, to === at ? (at < 0 ? "at home" : `on ${planetName(at)}`) : `to ${to < 0 ? "home" : planetName(to)}`)], () => { x.close(); x.does.pickFleet(k); }, "line"); }),
      b(["Buy a fleet ", amount(cost, "minerals")], () => { x.send({ k: "fleet" }); tone("build"); }, "wide main", full || S.goods.minerals < cost), el("p", { className: "note" }, full ? "You have all fleets you can have. " : "", up ? `They need ${up} energy every turn.` : "The first two need no energy."))];
  },
  law(x, m) {
    if (m.card && !x.war.cards.includes(m.card)) m.card = "";
    const { war } = x, input = el("input", { maxLength: 28, placeholder: "The name of your law", value: m.title, ariaLabel: "The name of your law", autocomplete: "off" }); input.oninput = () => { m.title = input.value; m.typed = !!input.value; }; input.onfocus = () => { if (!m.typed) input.select(); };
    return [scene("law", "You write the law"), body("laws", el("p", {}, `${x.writerPlayed ? "You finished last" : "You took over"} on ${planetName(war.writes)}. Pick a law for everybody who plays there.`), lawCards(war.cards, m.card, (l) => { if (!m.typed) m.title = TITLES[Math.floor(Math.random() * TITLES.length)]; m.card = l; tone("choose"); }), ...(m.card ? [el("label", { className: "law-name" }, "Your law is called", input)] : []), b("Sign the law", () => { if (m.card) { x.send({ k: "law", law: m.card, title: m.title }); m.card = ""; m.title = ""; m.typed = false; x.close(); } }, "wide main", !m.card))];
  },
  twist(x) { return [scene("council", "Pick the new rule"), body("laws", el("p", {}, "It counts for everybody. After three rules the oldest one goes."), ...x.war.offer.map((t) => b([icon(TWIST_ICON[t]), el("span", {}, el("b", {}, TWIST[t]), el("small", {}, TWISTS[t]))], () => { x.send({ k: "twist", twist: t }); tone("law"); }, "line")))]; },
  goal(x) { return [scene("secret", "Your secret goal"), body("laws", el("p", {}, `Reach it in this chapter for ${x.war.rules.star.goal} extra stars. Nobody else sees it.`), ...(Object.keys(GOALS) as Goal[]).map((g) => b([icon(GOAL_ICON[g]), el("span", {}, el("b", {}, GOAL[g]), el("small", {}, GOALS[g]))], () => { x.send({ k: "goal", goal: g }); tone("choose"); x.close(); }, "line")))]; },
  length(x, m) {
    const { war, S, seen } = x, w = m.wish, step = (q: number) => b(q < 0 ? "−" : "+", () => { m.wish = Math.min(LIMITS.chapters[1], Math.max(war.chapter, w + q)); }), people = war.sides.filter((s) => !s.away && s.people.some((id) => !seen.people[id].bot)).length, wishes = war.sides.map((s, k) => [k, s.wish] as const).filter(([, q]) => q > 0);
    return [title(x, "How long is this war?", [`Now it has ${war.rules.chapters} ${war.rules.chapters === 1 ? "chapter" : "chapters"}. It changes when more than half of the ${people} sides want the same number.`]), body("length", el("div", { className: "amount big" }, step(-1), el("b", {}, `${w} ${w === 1 ? "chapter" : "chapters"}`), step(1)),
      el("p", { className: "note" }, `That is about ${hours(((w - war.chapter + 1) * war.rules.turns - war.turn + 1) * MINUTES_PER_TURN + war.rules.acts * 5)} from now, with the finale. The war is saved all the time, so it can take days.`), ...wishes.map(([k, q]) => el("div", { className: "row" }, dot(x.colors[k]), el("span", {}, x.name(k)), el("b", {}, `${q}`))), b(S.wish === w ? "You voted for this" : `Vote for ${w}`, () => x.send({ k: "length", chapters: w }), "wide main", S.wish === w || (w === war.rules.chapters && !S.wish)))];
  },
};
export { tile };
