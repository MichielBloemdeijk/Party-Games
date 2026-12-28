import { el, setText } from "../../../core/client/dom.ts";
import { lawCards } from "../../../core/client/law-cards.ts";
import { gameIcon, gameName } from "../../../core/client/long.ts";
import { place } from "../../../core/client/story.ts";
import { WHY } from "../../../core/shared/ship.ts";
import { Campaign } from "../campaign.ts";
import { UNIT_IDS, sizeOf } from "../finale.ts";
import { KINDS, type Building, type Kind } from "../map.ts";
import { FIND_ICONS, amount, eachKind, icon, type Icon } from "./icons.ts";
import type { Front, Mine, Order, Seen } from "../schema.ts";
import { BUILDINGS, FOUND, GOALS, IDEAS, LAWS, LIMITS, MINUTES_PER_TURN, TITLES, TWISTS, planetName, type Goal, type Idea, type Law, type Twist } from "../spec.ts";
import type { Risk, Warning } from "./black-hole.ts";
import { roster, unitKey } from "./fleets.ts";
import { tone } from "./sounds.ts";
import { canWaitAboard, finishedTurn, planetResult, readyCount } from "./recap.ts";

export { gameIcon, gameName };
const BUILT = { mine: "Mine", fort: "Fort", yard: "Shipyard", monument: "Monument" } as const;
const IDEA = { scouts: "Scouts", guards: "Guards", raiders: "Raiders", rebels: "Rebels", admirals: "Admirals", settlers: "Settlers" } as const satisfies Record<Idea, string>;
const TWIST = { regions: "Whole regions", pacts: "Promises", goals: "Secret goals", boom: "Boom", coalition: "All against one", gold: "Gold planet" } as const satisfies Record<Twist, string>;
const GOAL = { grow: "Grow", hold: "Hold", hunter: "Hunter", brave: "Brave" } as const satisfies Record<Goal, string>;

const BUILD_ICONS = { mine: "hammer", fort: "shield", yard: "fleet", monument: "star" } as const satisfies Record<keyof typeof BUILT, Icon>;
const WHAT = { mine: "Gives two more every turn", fort: "Hard to take when you are away", yard: "Cheaper fleets", monument: "One more star every chapter" } as const satisfies Record<keyof typeof BUILT, string>;
const dot = (color: string) => { const i = el("i", { className: "dot" }); i.style.background = color; return i; };
const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
const signed = (n: number) => n < 0 ? String(n) : `+${n}`;
const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const hours = (min: number) => (min < 55 ? `${Math.round(min / 5) * 5} minutes` : `${Math.round(min / 30) / 2} hours`);

export type PanelId = "" | "ideas" | "trade" | "length" | "law" | "twist" | "goal";
export interface Now { seen: Seen; front: Front | null; mine: Mine; me: string; side: number; clock: number; colors: string[]; selected: number; host: boolean; share: number; watch: boolean; /** The fleet you are sending somewhere, or -1. */ fleet: number; /** Only the last battle, without a war. */ battle: boolean }
export interface Does { send(o: Order): void; select(i: number): void; findFleet(risk: Risk): void; share(n: number): void; whole(): void; menu(): void; help(): void; focus(side: number): void; /** Picks a fleet to send, or none with -1. */ pickFleet(i: number): void; /** To your ship, on top of the map. */ board(at?: string): void; winners(): void }

/** Everything on top of the map. Each part is only built again when something it shows has changed. */
export class WarHud {
  panel: PanelId = "";
  /** The map still shows what the round changed: no window opens before that is done. */
  hold = false;
  private parts: Record<string, { box: HTMLElement; key: string }> = {};
  private does: Does;
  /** What you are putting together for somebody else. */
  private deal = { to: -1, give: ["energy", 1] as [Kind, number], want: ["minerals", 1] as [Kind, number] };
  private wish = 0;
  private card: Law | "" = "";
  private title = "";
  /** The law has a name that you typed yourself. */
  private typed = false;
  private shownFor = "";
  /** Steps of this turn that you do not want to be reminded of. */
  private skipped = new Set<string>();
  private skippedIn = "";
  private fleets = el("div", { className: "roster" });
  private fleetsKey = "";

  constructor(does: Does) {
    this.does = does;
    for (const id of ["bar", "top", "sides", "tasks", "card", "dock", "turn", "panel"]) this.parts[id] = { box: document.getElementById(id)!, key: "" };
  }
  private part(id: string, key: unknown, build: () => (Node | string)[]): void {
    const p = this.parts[id], k = JSON.stringify(key);
    if (p.key === k) return;
    p.key = k;
    const kids = build();
    p.box.replaceChildren(...kids); p.box.hidden = !kids.length;
  }
  open(p: PanelId): void { this.panel = this.panel === p ? "" : p; if (p === "length") this.wish = 0; }

  private readonly countdown = el("b");
  private readonly atRisk = el("span");
  private readonly find = el("button", { className: "find" }, "Find");

  update(n: Now, danger: Warning | null): void {
    document.body.style.setProperty("--low", `${Math.max(this.parts.dock.box.offsetHeight, this.parts.turn.box.offsetHeight)}px`);
    const { seen, front, me, side } = n, { war, stage } = seen, c = new Campaign(() => 0, { ...war, choices: seen.choices });
    const name = (i: number) => (i === side ? "You" : list(war.sides[i].people.map((id) => seen.people[id].name))), of = (id: string) => (id === me ? "you" : seen.people[id]?.name ?? "somebody");
    const b = (label: string | Node | (string | Node)[], onclick: () => void, className = "", disabled = false) => el("button", { className, onclick, disabled }, ...(Array.isArray(label) ? label : [label]));
    /** One person does something, two do. */
    const many = (i: number) => i === side || war.sides[i].people.length > 1, verb = (i: number, one: string, more: string) => `${name(i)} ${many(i) ? more : one}`;
    const S = war.sides[side], eco = war.rules.economy, choosing = stage === "choose" && side >= 0, host = war.host;
    const ended = (id: string) => seen.chosen.includes(id) && (!eco || seen.go.includes(id)), waiting = seen.here.filter((id) => !seen.people[id].bot && !ended(id));
    const visit = !n.watch && side >= 0 && seen.homes && canWaitAboard(seen, me, n.clock);
    const picked = visit && choosing && n.mine.planet >= 0 && waiting.length > 0;
    const late = visit && stage === "play";
    const ready = seen.go.includes(me);
    const writerPlayed = seen.last?.places.some((p) => p.id === war.writer);
    const go = b([ready ? "Ready " : "Go on ", el("small", {}, `${readyCount(seen)} of ${seen.are}`)], () => this.does.send({ k: "go" }), `wide main${ready ? " on" : ""}`, ready);
    const settled = stage === "chapter" || stage === "result";
    const turn = settled ? finishedTurn(seen) : war;

    // ---- what is going on
    const soon = stage === "choose" && n.clock >= 0, act = front?.act ?? 0, doomed = front ? front.nodes.filter((v) => v.doomed && !v.gone).length : 0;
    const [title, sub] = ((): [string, string] => {
      switch (stage) {
        case "choose": return soon ? [`${n.clock}`, n.mine.planet >= 0 || side < 0 ? "The bell is about to ring" : "Quick, tap a planet!"]
          : side < 0 || n.watch ? ["Everybody picks a planet", waiting.length ? `Waiting for ${list(waiting.map(of))}` : ""]
          : n.mine.planet < 0 ? ["Your turn", c.big ? `A big one: ${gameName(c.big)}. Where do you go?` : "Where do you go?"] : [`You go to ${planetName(n.mine.planet)}`, waiting.length > 1 ? `${waiting.length} still choosing` : waiting.length ? `Waiting for ${of(waiting[0])}` : "Everybody is ready"];
        case "bell": return front ? [`Act ${act} is over`, `Next: ${gameName(seen.round?.game ?? "")}`] : [`Everybody plays ${gameName(seen.round?.game ?? "")}`, c.big ? "The last turn of a chapter is a big one" : `because ${planetName(host)} is the busiest planet`];
        case "play": return [gameName(seen.round?.game ?? ""), n.watch || side < 0 ? "Everybody is playing now" : seen.round?.invited?.includes(me) ? "Loading the game…" : late ? "You play next. We’ll bring you back." : "You’re in the war. You play after this game."];
        case "result": {
          const outcome = planetResult(seen, me, side, name), places = seen.last?.places ?? [], rank = places.find((p) => p.id === me);
          const game = seen.last?.dice ? "Luck decided" : gameName(seen.last?.game ?? "");
          return [outcome || game, rank ? `${place(rank.place)} of ${places.length}${outcome ? " · " + game : ""}` : "This is what changed"];
        }
        case "chapter": {
          const stars = seen.last?.gains?.[side], next = war.phase === "finale" ? "Last battle" : `Chapter ${war.chapter}`;
          return [`Chapter ${turn.chapter} complete`, `${stars === undefined ? "" : `${signed(stars)} stars · `}${next} in ${time(n.clock)}`];
        }
        case "twist": return war.chooser === side ? ["You pick a new rule", "because you are in last place"] : [`${verb(war.chooser, "picks", "pick")} a new rule`, "Whoever is last may choose"];
        case "wait": return ["The war waits", `${seen.are} ${seen.are === 1 ? "person is" : "people are"} here, and it takes ${seen.need}`];
        case "over": return [n.battle ? "The battle is over" : "The war is over", ""];
        case "finale": return front!.pause > 0 ? [`Act ${act} of ${front!.acts}`, "Get ready"] : [`Act ${act} of ${front!.acts}  ·  ${time(n.clock)}`, doomed ? `The black hole will eat the ${doomed} red planets` : "The last act. Crowns count the most now"];
      }
    })();
    const small = front || stage === "over" || stage === "chapter" ? "" : `Chapter ${turn.chapter} of ${war.rules.chapters}, turn ${turn.turn} of ${war.rules.turns}${!settled && c.big ? `  ·  Big game: ${gameName(c.big)}` : ""}`;
    const selectedRisk = danger?.fleets.find((f) => f.at === n.selected);
    const risk = selectedRisk ?? danger?.fleets[0];
    const route = !selectedRisk ? "" : !selectedRisk.exits.length ? "No direct exit from here." :
      n.share === 1 ? "Tap EXIT to send all." : selectedRisk.canSplit ? "Tap EXIT to send half." : "Pick Send all, then EXIT.";
    const top = this.parts.top.box;
    top.classList.toggle("collapse", !!danger);
    top.classList.toggle("urgent", !!risk);
    if (danger) {
      // Keep Find under the finger when the clock or a fleet count changes.
      this.part("top", ["collapse"], () => [el("div", {}, this.countdown, this.atRisk), this.find]);
      setText(this.countdown, `Black hole · ${time(n.clock)}`);
      setText(this.atRisk, risk ? `${risk.ships} ${risk.ships === 1 ? "ship" : "ships"} on ${planetName(risk.at)}` : `${danger.planets} red ${danger.planets === 1 ? "planet" : "planets"} will vanish`);
      this.find.hidden = !risk;
      this.find.onclick = risk ? () => this.does.findFleet(risk) : null;
    } else this.part("top", [title, sub, small, soon, side >= 0 && !front], () => [
      el("b", { className: soon ? "count" : "" }, title), el("span", {}, sub), ...(small && side >= 0 && !front && !n.watch ? [(() => { const e = b([icon("clock"), small], () => this.open("length"), "length"); e.setAttribute("aria-label", "Length"); e.title = "How long the war takes"; return e; })()] : small ? [el("small", {}, small)] : []),
    ]);
    document.title = soon && !seen.chosen.includes(me) && side >= 0 ? `(${n.clock}) The bell!` : n.battle ? "Last Battle" : "War";

    // ---- who is who
    const order = war.sides.map((_, i) => i).sort((x, y) => front ? front.crowns[y] - front.crowns[x] : war.sides[y].stars - war.sides[x].stars || c.owned(y).length - c.owned(x).length || x - y);
    const rows = order.map((i) => { const s = war.sides[i], people = s.people.filter((id) => !seen.people[id].bot); return { i, name: i === side && s.people.length > 1 ? `You and ${list(s.people.filter((id) => id !== me).map((id) => seen.people[id].name))}` : name(i), color: n.colors[i], stars: front ? Math.floor(front.crowns[i]) : s.stars, planets: front ? front.nodes.filter((v) => v.owner === i && !v.home && !v.gone).length : c.owned(i).length, away: s.away || (people.length > 0 && !people.some((id) => seen.here.includes(id))), done: stage === "choose" && s.people.every((id) => ended(id) || !seen.here.includes(id)), pact: side >= 0 && i !== side && c.allied(i, side) }; });
    const yours = side >= 0 && !front && stage !== "over" && !n.watch ? c.owned(side) : [], orders = S && choosing ? n.mine.orders : [], where = (at: number) => (at < 0 ? "home" : planetName(at));
    this.part("sides", [rows, side, !!front, yours.map((i) => [i, war.planets[i]]), n.selected, S?.fleets, orders, n.fleet, choosing], () => [
      el("h4", {}, front ? "Crowns" : "Empires", icon(front ? "crown" : "star")),
      ...rows.map((r) => el("button", { className: `empire${r.i === side ? " me" : ""}${r.away ? " away" : ""}`, title: r.pact ? "You promised not to attack each other" : "", onclick: () => this.does.focus(r.i) }, dot(r.color), el("span", {}, r.name), el("em", {}, ...(r.pact ? [icon("deal")] : []), ...(r.away ? ["away"] : r.done ? [icon("check")] : [])), el("u", {}, String(r.planets), icon("planet")), el("b", {}, String(r.stars)))),
      ...(yours.length ? [el("h4", { className: "more" }, `Your planets`, el("small", {}, String(yours.length))), ...yours.map((i) => { const p = war.planets[i]; return b([...(eco ? [icon(p.kind)] : [gameIcon(p.game)]), el("span", {}, planetName(i)), el("em", {}, ...(p.building ? [`${BUILT[p.building]} ${p.level}`] : []), ...(p.find ? [icon(FIND_ICONS[p.find])] : []))], () => this.does.select(i), `more own${n.selected === i ? " on" : ""}`); })] : []),
      ...(S && yours && eco && !front && !n.watch && stage !== "over" ? [el("h4", { className: "more" }, "Your fleets", el("small", {}, `${S.fleets.length}/${war.rules.maxFleets}`)), ...S.fleets.map((at, k) => { const to = orders[k] ?? at; return b([icon("fleet"), el("span", {}, `Fleet ${k + 1}`), el("em", {}, to === at ? where(at) : `to ${where(to)}`)], () => this.does.pickFleet(n.fleet === k ? -1 : k), `more own${n.fleet === k ? " on" : ""}${to !== at ? " going" : ""}`, !choosing); })] : []),
    ]);

    // ---- things to do, only when there are any
    const writer = side >= 0 && war.writer === me && war.cards.length > 0 && !front && !["wait", "play", "bell", "over"].includes(stage), chooser = stage === "twist" && war.chooser === side && !n.watch, goal = choosing && c.has("goals") && war.turn === 1 && !n.mine.goal;
    const offers = choosing ? seen.offers.filter((o) => o.to === side || o.from === side) : [], what = (w: [Kind, number] | null): Node | string => (w ? amount(w[1], w[0]) : "nothing");
    // The first time these come up by themselves.
    const must: PanelId = this.hold ? "" : chooser ? "twist" : writer ? "law" : goal ? "goal" : "", mustKey = must + (must === "law" ? `${war.writes}-${war.cards.join()}` : `${war.chapter}`);
    if (must && mustKey !== this.shownFor) { this.shownFor = mustKey; this.panel = must; this.card = ""; this.title = ""; this.typed = false; }
    if ((this.panel === "law" && !writer) || (this.panel === "twist" && !chooser) || (this.panel === "goal" && !goal) || ((this.panel === "ideas" || this.panel === "trade") && !choosing) || (this.panel === "length" && (side < 0 || !!front))) this.panel = "";
    this.part("tasks", [must, war.writes, offers, side, n.watch], () => n.watch ? [] : [
      ...(must ? [b(must === "law" ? [icon("law"), `Write a law for ${planetName(war.writes)}`] : must === "twist" ? [icon("law"), "Pick the new rule"] : [icon("target"), "Pick a secret goal"], () => this.open(must), "task")] : []),
      ...offers.map((o) => {
        const to = o.to === side, text: (Node | string)[] = o.pact ? [to ? `${verb(o.from, "promises", "promise")} not to attack you, if you promise too` : `You asked ${name(o.to)} for a promise`] : [to ? `${verb(o.from, "gives", "give")} you ` : `You offer ${name(o.to)} `, what(o.give), " for ", what(o.want)];
        return el("div", { className: "task" }, el("span", {}, ...text), ...(to ? [b("Yes", () => this.does.send({ k: "answer", id: o.id, yes: true }), "yes")] : []), b(to ? "No" : "Take back", () => this.does.send({ k: "answer", id: o.id, yes: false })));
      }),
    ]);

    // ---- the card: the planet you tapped, or what just happened
    const i = n.selected, p = war.planets[i];
    // A hit changes the numbers, but must not replace a button under a finger.
    const node = front?.nodes[i];
    if (node && !node.gone && !n.watch && front.pause <= 0) {
      const key = JSON.stringify([node.armies, side, seen.people, n.colors]);
      if (key !== this.fleetsKey) {
        this.fleetsKey = key;
        this.fleets.replaceChildren(...roster(node.armies, side, name, n.colors));
      }
    }
    this.part("card", [stage, i, route, side, n.mine, n.watch, n.share, front ? [front.act, front.pause > 0, front.winner, front.pause > 0 ? 0 : calm(front.nodes[i], side)] : [p, S, war.pacts, war.twists], seen.last, seen.go, seen.are, seen.need, seen.waited, seen.round, war.sides.map((s) => s.stars), seen.here, war.emperor, war.standing, seen.ship, seen.homes, n.host], () => {
      const laws = (at: { law: Law; title: string; by: string }[]) => at.map((l) => el("div", { className: "law" }, el("b", {}, l.title || LAWS[l.law][0]), ` ${LAWS[l.law][1]}`, ...(l.by ? [el("small", {}, `by ${of(l.by)}`)] : [])));
      const who = (id: string) => el("span", { className: "who" }, dot(n.colors[c.sideOf(id)]), el("span", {}, id === me ? "You" : seen.people[id]?.name ?? "?"));
      const rest = stage === "chapter" || stage === "wait", house = rest ? war.sides[i - war.planets.length] : undefined;
      if (house) {
        // Only people have a planet in the ship. Bots just stay on the map.
        const owners = house.people.filter((id) => !seen.people[id].bot), k = i - war.planets.length;
        return [el("h2", {}, k === side ? "Your home" : `The home of ${name(k)}`, el("small", {}, "always safe")),
          el("p", {}, !owners.length ? "A bot lives here, and it never lets anybody in." : !seen.homes ? "The ship is not running, so you can't go there now." : "Laws, planets and prizes from every war end up here."),
          ...(seen.homes && side >= 0 && !n.watch ? owners.map((id) => b(id === me ? "Go to your planet" : `Visit ${of(id)}`, () => this.does.board(id), "wide main")) : []), b("Back", () => this.does.select(-1), "wide")];
      }
      // Only the standings scroll. Keep the next step in reach even with twelve names.
      const recap = (details: Node[]) => {
        if (side < 0 || n.watch) return details;
        const actions: Node[] = [];
        // A saved gift can outlive the ship server. Wait for a live reply about homes.
        if ((rest || late) && seen.homes) {
          actions.push(b(["Your ship", ...(stage === "chapter" && seen.ship ? [el("small", {}, "Bags and crates")] : [])], () => this.does.board(), "main ship"));
          actions.push(b("My planet", () => this.does.board(me), "planet"));
          if (stage === "chapter") go.classList.remove("main");
        }
        if (stage !== "wait" && !late) actions.push(go);
        return actions.length ? [el("div", { className: "recap" }, ...details), el("div", { className: "next" }, ...actions)] : details;
      };
      const tour = seen.homes && side >= 0 && !n.watch ? [el("p", { className: "note" }, "Tap a friend’s home to visit them.")] : [];
      if (stage === "bell" || stage === "play") {
        const r = seen.round; if (!r) return [];
        const at = new Map<number, string[]>(); for (const [id, k] of Object.entries(seen.choices)) at.set(k, [...(at.get(k) ?? []), id]);
        const details = [el("h2", {}, gameIcon(r.game), gameName(r.game)), ...(r.laws.length ? laws(front ? [] : war.planets[host].laws) : []), ...(front ? [el("p", {}, "The best third gets crowns and 8 extra darts. Without planets, the top half lands again with new units.")]
          : [...at].sort((x, y) => y[1].length - x[1].length).map(([k, ids]) => el("div", { className: "row" }, el("b", {}, planetName(k)), ...ids.map(who))))];
        return late ? recap(details) : details;
      }
      if (stage === "result") {
        const l = seen.last!; return recap([el("div", { className: "places" }, ...l.places.slice(0, 16).sort((x, y) => x.place - y.place).map((x) => el("div", { className: x.id === me ? "me" : "" }, el("b", {}, place(x.place)), who(x.id)))),
          ...l.falls.map((f) => el("p", { className: "news" }, dot(n.colors[f.to]), `${name(f.to)} ${f.from < 0 ? "found" : "took"} ${planetName(f.planet)}${f.from < 0 ? "" : ` from ${f.from === side ? "you" : name(f.from)}`}`)), ...l.held.map((k) => el("p", { className: "news" }, dot(n.colors[war.planets[k].owner] ?? "#8892aa"), `${planetName(k)} was defended`)),
          ...(war.writer && war.writer !== me ? [el("p", { className: "note" }, writerPlayed ? `${of(war.writer)} finished last on ${planetName(war.writes)} and may write a law there.` : `${of(war.writer)} may write a law on ${planetName(war.writes)}.`)] : [])]);
      }
      if (stage === "chapter") {
        const gains = seen.last?.gains, gift = war.phase === "finale" ? null : seen.ship?.gifts[side];
        return recap([...order.map((k, at) => el("div", { className: "row" }, el("b", {}, place(at + 1)), dot(n.colors[k]), el("span", {}, name(k)), el("em", {}, gains ? signed(gains[k]) : ""), el("b", {}, String(war.sides[k].stars), icon("star")))),
          el("p", { className: "note" }, war.phase === "finale" ? `${verb(war.emperor, "has", "have")} the most stars and will rule the galaxy. The other winner is whoever wins the battle that starts now. All planets, forts and fleets come along.` : "Later planets are worth more stars, so nothing is decided yet."),
          ...(gift ? [el("p", { className: "news" }, icon("ship"), ` ${gift.by === me ? "Your ship" : `The ship of ${of(gift.by)}`} brought `, amount(gift.n, gift.kind), `, because ${WHY[gift.kind]}.`)] : []),
          ...tour]);
      }
      if (stage === "twist") return war.offer.map((t) => el("div", { className: "law" }, el("b", {}, TWIST[t]), ` ${TWISTS[t]}`));
      if (stage === "wait") { const miss = Object.keys(seen.people).filter((id) => !seen.people[id].bot && !seen.here.includes(id)); return recap([el("p", {}, `Still needed: ${seen.need - seen.are} of ${list(miss.map(of))}.`), el("p", { className: "note" }, `Whoever is missing opens this page, or taps the yellow strip in another game. ${seen.waited < 20 && !war.small ? `After ${20 - seen.waited} more minutes half of the people is enough. ` : ""}Everything is saved, so you can also close this and go on tomorrow.`), ...tour]); }
      if (stage === "over") { const { emperor: e, standing: w } = war, won = (k: number, text: string) => el("div", { className: "won" }, dot(n.colors[k]), el("b", {}, name(k)), el("span", {}, text)); return [...(n.battle ? [won(w, "won the battle")] : e === w ? [won(e, "won everything")] : [won(e, `${many(e) ? "rule" : "rules"} the galaxy, with the most stars`), won(w, "won the last battle")]), b("Show winners", () => this.does.winners(), "wide main")]; }
      if (front) {
        if (front.pause > 0) return front.act === 1 ? [el("p", {}, el("b", {}, "The map comes alive. "), "Your planets build ships by themselves."), el("p", {}, "Tap a planet of yours, then one next to it, to send ships there."), el("p", {}, "Every planet gives crowns all the time, more in every act. The most crowns wins."), ...(side >= 0 && !n.watch ? [go] : [])]
          : [el("p", {}, n.battle && !seen.last ? "The black hole ate the edge of the map. Your ship moved on." : seen.last?.gains ? `Crowns from the game: ${order.filter((k) => seen.last!.gains![k] > 0).map((k) => `${name(k)} +${seen.last!.gains![k]}`).join(", ") || "none"}.` : ""), el("p", {}, `Planets now give ${front.act} times as many crowns.`), ...(side >= 0 && !n.watch ? [go] : [])];
        const v = front.nodes[i];
        if (n.watch || !v || v.gone) return [
          el("div", { className: "ships legend" }, ...UNIT_IDS.map((u) => el("div", {}, ...unitKey(u)))),
          el("p", { className: "note" }, "The icon shows the most common ship. Dots mark rivals.", n.watch ? "" : " Tap a planet to see all fleets."),
        ];
        const mine = v.armies[side], own = side >= 0 && v.owner === side;
        return [el("h2", {}, v.home ? (own ? "Your ship" : `The ship of ${name(v.owner)}`) : planetName(i), ...(v.home ? [] : [el("small", {}, v.owner < 0 ? "nobody" : own ? "yours" : name(v.owner))])),
          ...(route ? [el("div", { className: "route" }, route)] :
            v.doomed ? [el("div", { className: "bad" }, "The black hole eats this planet next.")] : []),
          ...(v.building === "fort" ? [el("div", {}, "The fort boosts defenders.")] : v.building === "yard" ? [el("div", {}, "The shipyard builds faster.")] : []),
          this.fleets,
          ...(mine && sizeOf(mine) >= 1 ? [el("div", { className: "pick send" }, ...[0.5, 1].map((x) => b(x === 1 ? "Send all" : "Send half", () => this.does.share(x), n.share === x ? "on" : "")))] : []),
          ...(own ? [el("h3", {}, "Build"), el("div", { className: "ships pick" }, ...UNIT_IDS.map((u) => b(unitKey(u), () => {
            this.does.send({ k: "make", planet: i, unit: u });
            tone(u, 0.35);
          }, v.make === u ? "on" : "")))] : [])];
      }
      if (!p) return stage === "choose" && side >= 0 && war.chapter === 1 && war.turn === 1 && !n.watch ? [el("p", {}, "Everybody picks a planet at the same time, in secret. The busiest planet decides which game you all play."), el("p", {}, "Finish high in that game, and the planet you went to is yours.")]
        : stage === "choose" && !n.watch && (war.twists.length || n.mine.goal) ? [el("h2", {}, "The rules now"), ...war.twists.map((t) => el("div", { className: "law" }, el("b", {}, TWIST[t]), ` ${t === "gold" && war.gold >= 0 ? `${planetName(war.gold)} is worth ${war.rules.star.gold} extra stars this chapter.` : t === "boom" && war.boom ? `Planets with ${war.boom} give twice as much.` : TWISTS[t]}`)), ...(n.mine.goal ? [el("p", {}, icon("target"), el("b", {}, " Your goal: "), GOALS[n.mine.goal])] : [])] : [];
      const own = p.owner === side && side >= 0, can = choosing && c.reach(side).includes(i), here = n.mine.planet === i, foe = p.owner >= 0 ? name(p.owner) : "", R = war.rules, gives = eco ? R.gives.planet + (p.building === "mine" ? p.level * R.gives.mine : 0) : 0;
      const taken = !own && p.owner >= 0, pact = taken && side >= 0 && c.allied(side, p.owner), guard = war.sides.map((x, k) => [k, x.fleets.filter((at) => at === i).length] as const).filter(([, x]) => x);
      const text = p.dark ? "Closed this turn, because everybody just fought here." : own ? (here ? "You stay here to defend it. You have to finish above everybody who attacks." : "Go here to defend it, or leave a fleet as a guard.") : !can && choosing ? (taken && war.sides[p.owner].safe ? `${verb(p.owner, "is", "are")} away, so nobody can attack this.` : p.shield ? "Defended last turn, so nobody can attack it now." : "Too far away. You can go to planets next to yours.")
        : !taken ? "Nobody lives here. The best of everybody who goes here gets it. When nobody goes, a fleet alone is enough." : `If ${verb(p.owner, "stays", "stay")} to defend, you must finish above them and in the top half. Otherwise the best attacker gets it${p.building === "fort" || guard.some(([k]) => k === p.owner) ? ", but only from the top half because it is guarded" : ""}.`;
      const fact = (i: Icon, ...what: (Node | string)[]) => el("div", { className: "fact" }, icon(i), el("span", {}, ...what));
      const head = el("header", {}, el("h2", {}, planetName(i)), el("small", {}, own ? "Yours" : foe || "Free")); head.style.setProperty("--owner", p.owner >= 0 ? n.colors[p.owner] : "#7d8bc4");
      const out: Node[] = [head, el("p", { className: "game" }, gameIcon(c.big || p.game), el("span", {}, el("small", {}, "Battle here"), el("b", {}, gameName(c.big || p.game)))), ...laws(p.laws),
        ...(eco ? [fact(p.kind, `${gives} ${p.kind} every turn`)] : []), ...(p.find ? [fact(FIND_ICONS[p.find], el("b", {}, FOUND[p.find][0]), ` ${FOUND[p.find][1]}`)] : []),
        ...(p.building ? [fact("hammer", el("b", {}, `${BUILT[p.building]}, level ${p.level}`))] : []), ...(p.wonder ? [fact("star", el("b", {}, `Wonder, ${p.wonder} of ${R.maxWonder} parts`))] : []),
        ...guard.map(([k, x]) => fact("fleet", dot(n.colors[k]), ` ${x} ${x === 1 ? "fleet" : "fleets"} of ${name(k) === "You" ? "yours" : name(k)}`))];
      if (side >= 0 || p.dark) out.push(el("p", { className: "note" }, text));
      if (pact) out.push(el("p", { className: "bad" }, `You promised not to attack ${foe}. Breaking that costs ${R.star.traitor} stars.`));
      if (!choosing) return out;
      if (can && !here) out.push(b(own ? "Defend it" : taken ? "Attack" : "Go here", () => this.does.send({ k: "choose", planet: i }), "wide main"));
      if (can && here) out.push(el("div", { className: "chosen" }, icon("check"), "You go here"));
      if (can && eco && S.fleets.length) {
        const send = n.mine.orders.map((to, k) => (to === i ? k : -1)).filter((k) => k >= 0), idle = S.fleets.some((at, k) => (n.mine.orders[k] ?? at) === at && at !== i), back = send.findLast((k) => S.fleets[k] !== i) ?? send.at(-1);
        out.push(el("div", { className: "stepper" }, icon("fleet"), el("span", {}, own ? "Fleets on guard" : "Fleets that go", el("small", {}, here || !own ? "You count as better in the game" : "Hard to take while you are away")), b("−", () => { if (back !== undefined) this.does.send({ k: "fly", fleet: back, to: S.fleets[back] === i ? -1 : S.fleets[back] }); }, "", !send.length), el("b", {}, String(send.length)), b("+", () => this.does.send({ k: "escort", planet: i }), "", !idle)));
      }
      if (!own && !can && eco && !p.dark && !(taken && war.sides[p.owner].safe)) out.push(b(["Open a gate to it ", amount(c.gateCost(side), "energy")], () => this.does.send({ k: "gate", planet: i }), "wide", S.goods.energy < c.gateCost(side)));
      if (own && eco) {
        out.push(el("h3", {}, "Build"), el("div", { className: "build" }, ...(Object.keys(BUILDINGS) as Exclude<Building, "">[]).map((w) => { const full = p.building === w && p.level >= R.maxLevel, cost = c.buildCost(i, w); return b([icon(BUILD_ICONS[w]), el("b", {}, p.building === w ? `${BUILT[w]} ${Math.min(R.maxLevel, p.level + 1)}` : BUILT[w]), full ? el("small", {}, "done") : amount(cost, "minerals"), el("span", {}, WHAT[w])], () => this.does.send({ k: "build", planet: i, what: w }), p.building === w ? "on" : "", full || S.goods.minerals < cost); })), ...(p.building ? [el("p", { className: "note" }, "Something else replaces what stands here.")] : []));
        const w = R.cost.wonder; if (KINDS.every((k) => S.goods[k] >= w / 2) || p.wonder) out.push(b([`Wonder, part ${p.wonder + 1} `, el("small", {}, `${w} of each, ${R.star.wonder} stars every chapter`)], () => this.does.send({ k: "raise", planet: i }), "wide", p.wonder >= R.maxWonder || KINDS.some((k) => S.goods[k] < w)));
      }
      return out;
    });

    // ---- the bar on top: what you have, and what comes in
    const y = side >= 0 && eco && !front && stage !== "over" ? c.yields(side) : null, cost = side >= 0 ? c.fleetCost(side) : 0, crown = front ? "crown" : "star", mineRow = rows.find((r) => r.i === side);
    this.part("bar", [y, S?.goods, S?.fleets.length, side, !!front, n.watch, mineRow?.stars, order.indexOf(side), stage === "over"], () => n.watch || stage === "over" ? [] : [
      ...(mineRow ? [el("div", { className: "crest" }, (() => { const i = el("i"); i.style.background = n.colors[side]; return i; })(), el("b", {}, String(mineRow.stars), icon(crown)), el("small", {}, place(order.indexOf(side) + 1)))] : []),
      ...(y ? [el("div", { className: "goods" }, ...eachKind((k) => { const plus = y[k] - (k === "energy" ? c.upkeep(side) : 0); return el("span", { className: `good ${k}`, title: `${k}: ${plus} more every turn, and you can keep ${war.rules.gives.store}` }, icon(k), el("b", {}, String(S.goods[k])), el("small", { className: plus < 0 ? "bad" : "" }, signed(plus))); }), el("span", { className: "good fleet", title: "Fleets" }, icon("fleet"), el("b", {}, String(S.fleets.length)), el("small", {}, `/${war.rules.maxFleets}`)))] : []),
      el("div", { className: "tools" }, b(icon("map"), () => this.does.whole(), "tool map"), b(icon("help"), () => this.does.help(), "tool"), b(icon("menu"), () => this.does.menu(), "tool")),
    ]);
    for (const [q, label] of [[".map", "Whole map"], [".tool:has(.help)", "How to play"], [".tool:has(.menu)", "Menu"]] as const) { const e = this.parts.bar.box.querySelector(q); if (e && !e.getAttribute("aria-label")) { e.setAttribute("aria-label", label); (e as HTMLElement).title = label; } }

    // ---- what you can do in your turn, and what is next
    const learn = !!y && S.goods.science >= c.ideaCost(side) && S.ideas.length < war.rules.maxIdeas;
    this.part("dock", [choosing, eco, cost, S?.goods.minerals, S?.fleets.length, learn, this.panel, c.has("pacts")], () => n.watch || !choosing ? [] : [
      ...(eco ? [b([icon("fleet"), el("span", {}, el("span", { className: "long" }, "New "), "Fleet"), amount(cost, "minerals")], () => this.does.send({ k: "fleet" }), "", S.goods.minerals < cost || S.fleets.length >= war.rules.maxFleets), b([icon("idea"), el("span", {}, "Ideas"), amount(c.ideaCost(side), "science")], () => this.open("ideas"), learn ? "hot" : ""), b([icon("deal"), el("span", {}, "Trade")], () => this.open("trade"))] : c.has("pacts") ? [b([icon("deal"), el("span", {}, "Promises")], () => this.open("trade"))] : []),
    ]);
    const now = `${war.chapter}-${war.turn}`;
    if (now !== this.skippedIn) { this.skippedIn = now; this.skipped.clear(); }
    const bare = eco && choosing ? c.owned(side).find((i) => !war.planets[i].building && S.goods.minerals >= c.buildCost(i, "mine")) : undefined, idle = eco && choosing ? S.fleets.findIndex((at, k) => at < 0 && (n.mine.orders[k] ?? at) === at) : -1;
    type Step = { id: string; icon: Icon; text: string; sub: string; go: () => void; must?: boolean };
    const steps: Step[] = !choosing || n.watch ? [] : ([
      n.mine.planet < 0 && { id: "go", icon: "target", text: "Choose a planet", sub: "Tap one with a white ring", go: () => this.does.focus(side), must: true },
      goal && { id: "goal", icon: "target", text: "Pick a secret goal", sub: "For extra stars", go: () => this.open("goal") },
      writer && { id: "law", icon: "law", text: "Write your law", sub: `For ${planetName(war.writes)}`, go: () => this.open("law") },
      idle >= 0 && { id: `fleet${idle}`, icon: "fleet", text: "Send your fleet", sub: n.fleet === idle ? "Tap where it goes" : `Fleet ${idle + 1} waits at home`, go: () => this.does.pickFleet(idle) },
      learn && { id: "idea", icon: "idea", text: "Learn an idea", sub: `You have ${S.goods.science} science`, go: () => this.open("ideas") },
      bare !== undefined && { id: `build${bare}`, icon: "hammer", text: "Build something", sub: `${planetName(bare)} is still empty`, go: () => this.does.select(bare) },
    ] as (Step | false)[]).filter((x): x is Step => !!x && !this.skipped.has(x.id));
    const step = steps[0], mineDone = side >= 0 && ended(me);
    this.part("turn", [choosing, eco, step?.id, step?.sub, steps.length, mineDone, waiting.length, soon ? n.clock : -1, picked], () => !choosing || n.watch ? [] : [
      ...(mineDone ? [b([icon("check"), el("b", {}, waiting.length ? "Turn ended" : "Everybody is ready"), el("small", {}, waiting.length ? `Waiting for ${waiting.length === 1 ? of(waiting[0]) : `${waiting.length} people`}${eco ? ". Tap to change" : ""}` : "The bell is about to ring")], () => { if (eco) this.does.send({ k: "go" }); }, "step done"), ...(picked ? [b([icon("ship"), "Walk around in your ship"], () => this.does.board(), "skip")] : [])]
        : step ? [b([icon(step.icon), el("b", {}, step.text), el("small", {}, step.sub)], step.go, `step${step.must ? " must" : ""}`), ...(step.must ? [] : [b("Skip", () => { this.skipped.add(step.id); this.does.pickFleet(-1); }, "skip"), b("End turn", () => this.does.send({ k: "go" }), "skip")])]
        : [b([icon("check"), el("b", {}, "End turn"), el("small", {}, waiting.length > 1 ? `${waiting.length - 1} others are still busy` : "Everybody waits for you")], () => this.does.send({ k: "go" }), "step end")]),
    ]);

    // ---- windows
    const w = this.panel, shut = (label = "Close") => b(label, () => { this.panel = ""; }, "wide");
    const wishes = war.sides.map((s, k) => [k, s.wish] as const).filter(([, x]) => x > 0);
    if (!this.wish) this.wish = S?.wish || war.rules.chapters;
    if (this.deal.to === side || !war.sides[this.deal.to]) this.deal.to = war.sides.findIndex((_, k) => k !== side);
    this.part("panel", [w, w === "ideas" || w === "trade" ? [S?.goods, S?.ideas, this.deal, war.pacts, seen.offers] : "", w === "law" ? [war.cards, this.card] : "", w === "length" ? [this.wish, wishes, war.rules.chapters, war.chapter] : ""], () => {
      if (w === "law") {
        const input = el("input", { maxLength: 28, placeholder: "The name of your law", value: this.title, ariaLabel: "The name of your law", autocomplete: "off" }); input.oninput = () => { this.title = input.value; this.typed = !!input.value; };
        const why = writerPlayed ? "You finished last" : "You took over";
        return [el("h2", {}, "You write the law"), el("p", {}, `${why} on ${planetName(war.writes)}. Pick a law for everyone who plays there.`), lawCards(war.cards, this.card, (l) => { if (!this.typed) this.title = TITLES[Math.floor(Math.random() * TITLES.length)]; this.card = l; tone("choose"); }),
          ...(this.card ? [el("label", { className: "law-name" }, "Your law is called", input)] : []),
          b("Sign the law", () => { if (this.card) this.does.send({ k: "law", law: this.card, title: this.title }); }, "wide main", !this.card), shut("Later, before the bell")];
      }
      if (w === "twist") return [el("h2", {}, "Pick the new rule"), el("p", {}, "It counts for everybody. After three rules the oldest one goes."), ...war.offer.map((t) => b([el("b", {}, TWIST[t]), el("span", {}, TWISTS[t])], () => this.does.send({ k: "twist", twist: t }), "line"))];
      if (w === "goal") return [el("h2", {}, "Your secret goal"), el("p", {}, `Reach it in this chapter for ${war.rules.star.goal} extra stars. Nobody else sees it.`), ...(Object.keys(GOALS) as Goal[]).map((g) => b([el("b", {}, GOAL[g]), el("span", {}, GOALS[g])], () => this.does.send({ k: "goal", goal: g }), "line"))];
      if (w === "ideas") { const price = c.ideaCost(side), full = S.ideas.length >= war.rules.maxIdeas; return [el("h2", {}, "Ideas"), el("p", {}, full ? "You have all ideas you can have." : `An idea is yours for the rest of the war. The next one costs ${price} science, and you have ${S.goods.science}.`), ...(Object.keys(IDEAS) as Idea[]).map((x) => { const has = S.ideas.includes(x); return b([el("b", {}, ...(has ? [icon("check")] : []), IDEA[x]), el("span", {}, IDEAS[x])], () => this.does.send({ k: "learn", idea: x }), `line${has ? " on" : ""}`, has || full || S.goods.science < price); }), shut()]; }
      if (w === "trade") {
        const d = this.deal, set = (x: Partial<typeof d>) => { Object.assign(d, x); }, dial = (key: "give" | "want") => el("div", { className: "amount" }, ...KINDS.map((k) => b(icon(k), () => set({ [key]: [k, d[key][1]] }), d[key][0] === k ? "on" : "")), b("−", () => set({ [key]: [d[key][0], Math.max(key === "want" ? 0 : 1, d[key][1] - 1)] })), el("b", {}, String(d[key][1])), b("+", () => set({ [key]: [d[key][0], Math.min(30, d[key][1] + 1)] })));
        const gift = d.want[1] < 1, busy = war.pacts.some((x) => x.split("-").some((q) => +q === side || +q === d.to)), m = c.marketCost(side);
        return [el("h2", {}, eco ? "Make a deal" : "Make a promise"), el("div", { className: "chips" }, ...war.sides.map((_, k) => k).filter((k) => k !== side).map((k) => b([dot(n.colors[k]), name(k)], () => set({ to: k }), d.to === k ? "on" : ""))),
          ...(eco ? [el("div", { className: "two" }, el("div", {}, el("h3", {}, "You give"), dial("give")), el("div", {}, el("h3", {}, "You get"), dial("want"))), b(gift ? "Give it as a present" : "Offer this deal", () => this.does.send({ k: "offer", to: d.to, give: d.give, want: gift ? null : d.want }), "wide main", S.goods[d.give[0]] < d.give[1])] : []),
          ...(c.has("pacts") ? [b([el("b", {}, icon("deal"), "Promise not to attack each other"), el("span", {}, `Everybody can have one promise. Breaking it costs ${war.rules.star.traitor} stars.`)], () => this.does.send({ k: "offer", to: d.to, pact: true }), "line", busy)] : []),
          ...(eco ? [el("h3", {}, "Or the market, which is never cheap"), el("div", { className: "chips" }, ...KINDS.flatMap((from) => KINDS.filter((to) => to !== from).map((to) => b([amount(m, from), " → ", amount(1, to)], () => this.does.send({ k: "trade", from, to, n: 1 }), "", S.goods[from] < m))))] : []), shut()];
      }
      if (w === "length") {
        const x = this.wish, step = (q: number) => b(q < 0 ? "−" : "+", () => { this.wish = Math.min(LIMITS.chapters[1], Math.max(war.chapter, x + q)); }), people = war.sides.filter((s) => !s.away && s.people.some((id) => !seen.people[id].bot)).length;
        return [el("h2", {}, "How long is this war?"), el("p", {}, `Now it has ${war.rules.chapters} ${war.rules.chapters === 1 ? "chapter" : "chapters"}. It changes when more than half of the ${people} sides want the same number.`), el("div", { className: "amount big" }, step(-1), el("b", {}, `${x} ${x === 1 ? "chapter" : "chapters"}`), step(1)),
          el("p", { className: "note" }, `That is about ${hours(((x - war.chapter + 1) * war.rules.turns - war.turn + 1) * MINUTES_PER_TURN + war.rules.acts * 5)} from now, with the finale. The war is saved all the time, so it can take days.`), ...wishes.map(([k, q]) => el("div", { className: "row" }, dot(n.colors[k]), el("span", {}, name(k)), el("b", {}, `${q}`))), b(S.wish === x ? "You voted for this" : `Vote for ${x}`, () => this.does.send({ k: "length", chapters: x }), "wide main", S.wish === x || (x === war.rules.chapters && !S.wish)), shut()];
      }
      return [];
    });
  }
}
/** Without the small changes during a fight, because a button that is built again under your finger does not work. */
const calm = (v: Front["nodes"][number] | undefined, side: number) => v && { ...v, armies: sizeOf(v.armies[side]) >= 1 };
