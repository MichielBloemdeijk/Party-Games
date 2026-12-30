import { el, setText } from "../../../core/client/dom.ts";
import { gameIcon, gameName } from "../../../core/client/long.ts";
import { place } from "../../../core/client/story.ts";
import { PATIENT } from "../../../core/shared/long.ts";
import { WHY } from "../../../core/shared/ship.ts";
import { dangers, made, outlook, summary, takes, withOrders, type Outlook } from "./destinations.ts";
import { fightWords } from "./aim.ts";
import type { Campaign, Side } from "../campaign.ts";
import { EVENTS, GUESTS, HONOURS, LEADERS, PLANS, WONDERS, fleetName, sectorName, type Title } from "../deck.ts";
import { hintsNow, padOn } from "../../../core/client/pad.ts";
import { builds, cap, picks, tagged, tapWord } from "./commands.ts";
import { FINALE, UNIT_IDS, canSplit, sizeOf } from "../finale.ts";
import { type Building } from "../map.ts";
import { emblem } from "./emblems.ts";
import { FIND_ICONS, amount, eachKind, icon, type Icon } from "./icons.ts";
import type { Front, Mine, Order, Seen } from "../schema.ts";
import { BATTLE_GOAL, BUILDINGS, FOUND, GOALS, LAWS, SHIELD, TWISTS, planetName, type Law } from "../spec.ts";
import type { Risk, Warning } from "./black-hole.ts";
import { art, dot, face, honour, preload, tile, tip } from "./cards.ts";
import { brave, gripOf } from "./grip.ts";
import { crownRace, launch, roster, unitKey } from "./fleets.ts";
import { report, tacticNews } from "./report.ts";
import { tone } from "./sounds.ts";
import { canWaitAboard, finishedTurn, planetResult, readyCount } from "./recap.ts";
import { TWIST, WINDOWS, memory } from "./windows.ts";
import { paintOf } from "../worlds.ts";
import { prizePicture } from "../../../core/client/game-bits.ts";

export { gameIcon, gameName };
/** What you do with a finger, or with a mouse. */
const TAP = tapWord;
/** The button of a controller for the big button on the screen. */
const big = () => (padOn() ? [cap("Space")] : []);
const BUILT = { mine: "Mine", fort: "Fort", yard: "Shipyard", monument: "Monument" } as const;
const WHAT = { mine: "Gives more", fort: "Hard to take", yard: "Cheaper fleets", monument: "Gives a star" } as const satisfies Record<keyof typeof BUILT, string>;
/** The emblem that is also on their land and their fleets. */
const crest = (color: string) => { const e = emblem(color); e.style.color = color; return e; };
const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
const signed = (n: number) => n < 0 ? String(n) : `+${n}`;
const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export type PanelId = "" | "ideas" | "trade" | "length" | "law" | "twist" | "goal" | "event" | "vote" | "leader" | "wonders" | "empire" | "fleets" | "plan" | "destinations";
export interface Now { seen: Seen; front: Front | null; mine: Mine; me: string; side: number; clock: number; colors: string[]; selected: number; host: boolean; share: number; watch: boolean; /** At how many seconds left the clock of a turn gets clearer, and when the bell is near. */ warn: number; bell: number; /** The fleet you are sending somewhere, or -1. */ fleet: number; /** Only the last battle, without a war. */ battle: boolean; /** The map before a battle begins. `go`: you can still say that you are ready. `again`: practise it after all. */ begin?: { go: boolean } | null }
export interface Does { keys(): void; next(): void; home(): void; send(o: Order): void; select(i: number): void; findFleet(risk: Risk): void; share(n: number): void; whole(): void; menu(): void; help(): void; focus(side: number): void; /** Picks a fleet to send, or none with -1. */ pickFleet(i: number): void; /** To your ship, on top of the map. */ board(at?: string): void; winners(): void }
/** What every part of the screen needs to know. */
export interface Context extends Pick<Now, "seen" | "me" | "side" | "colors" | "selected"> {
  war: Seen["war"]; c: Campaign; S: Side; name(side: number): string; /** Sides from most to fewest stars. */ order: number[]; /** Where your fleets go. */ orders: number[]; choosing: boolean; writerPlayed: boolean; /** What you do in this turn. */ plan: Pick<Mine, "planet" | "plan" | "foe" | "allInBlocked">;
  does: Does; send(o: Order): void; open(p: PanelId): void; close(): void;
}

/** Everything on top of the map. Each part is only built again when something it shows has changed. */
export class WarHud {
  panel: PanelId = "";
  /** The map still shows what the round changed: no window opens before that is done. */
  hold = false;
  private parts: Record<string, { box: HTMLElement; key: string }> = {};
  private does: Does;
  /** What you are busy with in the windows. */
  private memory = memory();
  private unfolded = false;
  /** The turn in which you saw the tactics, and if they come next. */
  private tactic = ""; private next = false;
  /** The windows that came up by themselves. */
  private shown = new Set<string>();
  /** On a small screen: everything about a planet that you do not need to decide. */
  private more = false;
  private fleets = el("div", { className: "roster" });
  private fleetsKey = "";
  private crowns: HTMLElement[] = [];
  private score = el("span");
  private half = el("b");
  private all = el("b");
  private opened: PanelId = "";
  private heard = "";

  constructor(does: Does) {
    this.does = does;
    for (const id of ["bar", "top", "sides", "tasks", "card", "dock", "turn", "panel"]) this.parts[id] = { box: document.getElementById(id)!, key: "" };
    document.getElementById("hud")!.append(this.notice);
  }
  private part(id: string, key: unknown, build: () => (Node | string)[]): void {
    const p = this.parts[id], k = JSON.stringify(key) + hintsNow();
    if (p.key === k) return;
    p.key = k;
    const kids = build(), at = p.box.scrollTop;
    p.box.replaceChildren(...kids); p.box.hidden = !kids.length;
    if (id === "panel" || id === "sides") p.box.scrollTop = at;
  }
  /** A stopped match must not leave the previous standings or report on TV. */
  idle(title: string, last: string): void {
    this.part("top", ["idle", title, last], () => {
      this.parts.top.box.className = "";
      return [el("b", {}, title), el("span", {}, last || "Waiting for the players")];
    });
    for (const id of ["sides", "tasks", "card", "dock", "turn", "panel"]) this.part(id, "idle", () => []);
  }
  /** For the host: a bot plays for somebody who is away. */
  private stand(seen: Seen, id: string): HTMLElement {
    const { name } = seen.people[id];
    return tip(el("button", { className: "stand", onclick: () => { this.does.send({ k: "stand", id }); tone("select"); } }, icon("dice"), el("span", {}, el("b", {}, `Let a bot play for ${name}`), el("small", {}, "Until they are back"))), `A bot for ${name}`, "It plays with everything they have. When they come back, it is all theirs again.");
  }
  /** Everything about one empire. */
  empire(side: number): void { this.panel = "empire"; this.memory.who = side; }
  open(p: PanelId): void { this.panel = this.panel === p ? "" : p; if (p === "length") this.memory.wish = 0; if (p === "empire") this.memory.who = -1; }

  private readonly countdown = el("b");
  private readonly atRisk = el("span");
  /** How long this turn can still take. It changes without building the banner again under a finger. */
  private readonly timer = el("i", { className: "timer" });
  private readonly find = tagged(el("button", { className: "find" }, "Find"), "F");
  private readonly pace = el("span", { className: "crown-pace" });
  private readonly notice = el("div", { className: "dispatch", role: "status", hidden: true });
  private clearNotice = 0;
  confirm(target: string): void {
    this.notice.textContent = "Fleet sent to " + target;
    this.notice.hidden = false;
    clearTimeout(this.clearNotice);
    this.clearNotice = window.setTimeout(() => { this.notice.hidden = true; }, 1900);
  }

  update(n: Now, danger: Warning | null): void {
    document.body.style.setProperty("--low", `${Math.max(this.parts.dock.box.offsetHeight, this.parts.turn.box.hidden ? 0 : innerHeight - this.parts.turn.box.offsetTop - 12)}px`);
    const { seen, front, me, side } = n, { war, stage } = seen;
    const c = withOrders(seen, side, n.mine);
    const name = (i: number) => (i === side ? "You" : list(war.sides[i].people.map((id) => seen.people[id].name))), of = (id: string) => (id === me ? "you" : seen.people[id]?.name ?? "somebody");
    const b = (label: string | Node | (string | Node)[], onclick: () => void, className = "", disabled = false) => el("button", { className, onclick, disabled }, ...(Array.isArray(label) ? label : [label]));
    /** One person does something, two do. */
    const many = (i: number) => i === side || war.sides[i].people.length > 1, verb = (i: number, one: string, more: string) => `${name(i)} ${many(i) ? more : one}`;
    const S = c.state.sides[side], eco = war.rules.economy, choosing = stage === "choose" && side >= 0, host = war.host;
    const ended = (id: string) => seen.chosen.includes(id) && seen.go.includes(id), waiting = seen.here.filter((id) => !seen.people[id].bot && !ended(id));
    const timed = stage === "choose" && n.clock >= 0, soon = timed && n.clock <= n.bell;
    const visit = !n.watch && side >= 0 && seen.homes && canWaitAboard(seen, me);
    const picked = visit && choosing && !soon && n.mine.planet >= 0 && waiting.length > 0;
    const late = visit && stage === "play";
    const ready = seen.go.includes(me);
    const writerPlayed = seen.last?.places.some((p) => p.id === war.writer);
    const go = b([ready ? "Ready " : "Go on ", el("small", {}, `${readyCount(seen)} of ${seen.are}`)], () => this.does.send({ k: "go" }), `wide main${ready ? " on" : ""}`, ready);
    if (front && stage === "finale") tagged(go, "Enter");
    const start = n.begin && !n.begin.go ? [] : [go];
    const settled = stage === "chapter" || stage === "result";
    const turn = settled ? finishedTurn(seen) : war;

    /** What you do this turn, as a sentence. */
    const going = (i: number) => n.mine.plan === "dayoff" ? "Your day off" : `${c.state.planets[i].owner === side ? c.cradled(i) ? "You stay on" : "You defend" : c.state.planets[i].owner >= 0 ? "You attack" : "You go to"} ${planetName(i)}`;
    const danger_ = choosing && !front ? dangers(c, side) : new Map<number, number[]>(), at = (i: number) => (choosing ? c.state.sides[side].orders : S?.fleets ?? []).filter((to) => to === i).length;

    // ---- what is going on
    const grip = gripOf(front), held = grip ? `${grip.wins ? `${name(grip.side)} ${grip.side === side || war.sides[grip.side].people.length > 1 ? "win" : "wins"}` : "The act ends"} in ${Math.max(1, Math.ceil(grip.left))}` : "", act = front?.act ?? 0, doomed = front ? front.nodes.filter((v) => v.doomed && !v.gone).length : 0;
    const [title, sub] = ((): [string, string] => {
      switch (stage) {
        case "choose": return soon ? [`${n.clock}`, n.mine.planet >= 0 || side < 0 ? waiting.length ? "The bell is about to ring" : "Everybody is ready" : picks("Quick, tap a planet!")]
          : side < 0 || n.watch ? ["Everybody picks a planet", waiting.length ? `Waiting for ${list(waiting.map(of))}` : ""]
          : n.fleet >= 0 ? ["Where does it go?", "To a planet of yours, or with you"]
          : n.mine.planet < 0 ? ["Where do you go?", c.big ? `The big game: ${gameName(c.big)}` : "The arrows show where you can go"] : [going(n.mine.planet), waiting.includes(me) ? n.mine.plan ? "End your turn when you are ready" : "Pick a tactic, or just end your turn" : waiting.length > 1 ? `${waiting.length} still choosing` : waiting.length ? `Waiting for ${of(waiting[0])}` : "Everybody is ready"];
        case "bell": return front ? [`Act ${act} is over`, `Next: ${gameName(seen.round?.game ?? "")}`] : [`Everybody plays ${gameName(seen.round?.game ?? "")}`, c.big ? "This turn is a big game" : `because ${planetName(host)} is the busiest planet`];
        case "play": return [gameName(seen.round?.game ?? ""), n.watch || side < 0 ? "Everybody is playing now" : seen.round?.invited?.includes(me) ? "Loading the game…" : late ? "You play next. We’ll bring you back." : "You’re in the war. You play after this game."];
        case "result": {
          const outcome = planetResult(seen, me, side, name), places = seen.last?.places ?? [], rank = places.find((p) => p.id === me);
          const game = seen.last?.dice ? "Luck decided" : gameName(seen.last?.game ?? "");
          return [outcome || game, rank ? `${place(rank.place)} of ${places.length}${outcome ? " · " + game : ""}` : "This is what changed"];
        }
        case "chapter": {
          const stars = seen.last?.gains?.[side], next = war.phase === "finale" ? "Last battle" : `Chapter ${war.chapter}`;
          return [`Chapter ${turn.chapter} complete`, `${stars === undefined ? "" : `${signed(stars)} ${stars === 1 ? "star" : "stars"} · `}${n.clock < 0 ? `Next: ${next.toLowerCase()}` : `${next} in ${time(n.clock)}`}`];
        }
        case "twist": return war.chooser === side ? ["You pick a new rule", "because you are in last place"] : [`${verb(war.chooser, "picks", "pick")} a new rule`, "Whoever is last may choose"];
        case "wait": return ["The war waits", `${seen.are} ${seen.are === 1 ? "person is" : "people are"} here, and it takes ${seen.need}`];
        case "over": return [n.battle ? "The battle is over" : "The war is over", ""];
        case "finale":
          if (front!.pause > 0) return [`Act ${act} of ${front!.acts}`, "Get ready"];
          if (act === front!.acts) return [`Final act · ${time(n.clock)}`, held || crownRace(front!, side)];
          return [`Act ${act} of ${front!.acts} · ${time(n.clock)}`, held ? held : front!.shield ? `Shields go down in ${Math.ceil(front!.shield)}` : doomed ? "Striped planets vanish next" : `×${act} crowns`];
      }
    })();
    const small = front || stage === "over" || stage === "chapter" ? "" : `Chapter ${turn.chapter} of ${war.rules.chapters}, turn ${turn.turn} of ${war.rules.turns}`;
    const selectedRisk = danger?.fleets.find((f) => f.at === n.selected);
    const risk = selectedRisk ?? danger?.fleets[0];
    const route = !selectedRisk ? "" : !selectedRisk.exits.length ? "No direct exit from here." :
      n.share === 1 ? "Choose an EXIT for all." : selectedRisk.canSplit ? "Choose an EXIT for half." : "Pick All, then EXIT.";
    const top = this.parts.top.box;
    top.classList.toggle("finish", stage === "finale" && !!front && front.act === front.acts && front.pause <= 0);
    top.classList.toggle("rush", top.classList.contains("finish") && n.clock <= 10);
    top.classList.toggle("collapse", !!danger);
    top.classList.toggle("urgent", !!risk);
    if (danger) {
      // Keep Find under the finger when the clock or a fleet count changes.
      this.part("top", ["collapse"], () => { this.find.replaceChildren("Find", cap("F")); return [el("div", {}, this.countdown, this.atRisk), this.find]; });
      setText(this.countdown, `Black hole · ${time(n.clock)}`);
      setText(this.atRisk, risk ? `${risk.ships} ${risk.ships === 1 ? "ship" : "ships"} on ${planetName(risk.at)}` : `${danger.planets} striped ${danger.planets === 1 ? "planet" : "planets"} will vanish`);
      this.find.hidden = !risk;
      this.find.onclick = risk ? () => this.does.findFleet(risk) : null;
    } else { const left = stage === "choose" && !soon ? [this.timer] : []; this.part("top", [title, sub, small, soon, timed, turn.chapter, turn.turn, side >= 0 && !front], () => [
      el("b", { className: soon ? "count" : title.length > 21 ? "long" : "" }, title), el("span", {}, sub), ...(small && side >= 0 && !front && !n.watch ? [(() => { const e = b([icon("clock"), el("span", { className: "all" }, small), el("span", { className: "few" }, `Chapter ${turn.chapter}  ·  ${turn.turn}/${war.rules.turns}`), ...left], () => this.open("length"), "length"); e.setAttribute("aria-label", "Length"); return tip(e, "How long the war takes"); })()] : small ? [el("small", {}, small, ...left)] : []),
    ]);
    if (stage === "choose") setText(this.timer, timed ? time(n.clock) : "No timer"); this.timer.classList.toggle("none", !timed); }
    top.classList.toggle("late", timed && !soon && n.clock <= n.warn);
    document.title = soon && !seen.chosen.includes(me) && side >= 0 ? `(${n.clock}) The bell!` : n.battle ? "Last Battle" : "War";

    // ---- who is who
    const order = war.sides.map((_, i) => i).sort((x, y) => front ? Number(!!front.swept && y === front.winner) - Number(!!front.swept && x === front.winner) || front.crowns[y] - front.crowns[x] : war.sides[y].stars - war.sides[x].stars || c.owned(y).length - c.owned(x).length || x - y);
    const orders = S && choosing ? n.mine.orders : [], where = (at: number) => (at < 0 ? "home" : planetName(at));
    const x: Context = { seen, me, side, colors: n.colors, selected: n.selected, war, c, S, name, order, orders, choosing, writerPlayed: !!writerPlayed, plan: n.mine, does: this.does, send: (o) => this.does.send(o), open: (p) => { this.panel = p; }, close: () => { this.panel = ""; } };
    if (eco) preload();
    // A tenth of a crown must not replace the menu and scoreboard buttons under a finger.
    if (front && stage === "finale" && side >= 0) {
      const owned = front.nodes.filter((v) => !v.gone && !v.home && v.owner === side).length;
      setText(this.pace, brave(front, side) ? `No planets · your ship can land anywhere` : `+${owned * front.act} / 10s` + (front.act === front.acts ? "" : " · " + crownRace(front, side)));
    }
    if (front) {
      front.crowns.forEach((v, i) => setText(this.crowns[i] ??= el("b"), String(v)));
      if (side >= 0) setText(this.score, String(front.crowns[side]));
    }
    const rows = order.map((i) => { const s = war.sides[i], people = s.people.filter((id) => !seen.people[id].bot); return { i, leader: s.leader, name: i === side && s.people.length > 1 ? `You and ${list(s.people.filter((id) => id !== me).map((id) => seen.people[id].name))}` : name(i), color: n.colors[i], stars: front ? 0 : s.stars, planets: front ? front.nodes.filter((v) => v.owner === i && !v.home && !v.gone).length : c.owned(i).length, away: s.away || (people.length > 0 && !people.some((id) => seen.here.includes(id))), bot: s.people.some((id) => seen.people[id].stand), done: stage === "choose" && s.people.every((id) => ended(id) || !seen.here.includes(id)), pact: side >= 0 && i !== side && c.allied(i, side), route: side >= 0 && c.partners(side).includes(i), titles: front ? [] : c.titlesOf(i) }; });
    // While the war waits, the card on the left asks the same.
    const lost = n.host && stage !== "wait" && stage !== "over" ? war.sides.flatMap((s) => (s.away ? s.people.filter((id) => !seen.people[id].bot && !seen.here.includes(id)) : [])) : [];
    const yours = side >= 0 && !front && stage !== "over" && !n.watch ? c.owned(side) : [], windows = eco && !front && !n.watch && side >= 0;
    this.part("sides", [rows, lost, side, front?.act, yours.map((i) => [i, war.planets[i]]), n.selected, S?.fleets, S?.crew, orders, n.fleet, choosing, [...danger_.keys()]], () => [
      el("h4", {}, front ? "Crowns" : "Empires", icon(front ? "crown" : "star")),
      ...rows.map((r) => tip(el("button", { className: `empire${r.i === side ? " me" : ""}${r.away ? " away" : ""}`, onclick: () => { if (!windows) return this.does.focus(r.i); tone("card", 0.3); this.panel = "empire"; this.memory.who = r.i; } }, face(r.leader, r.color, r.leader ? "" : "bare"), el("span", {}, ...(r.leader ? [crest(r.color)] : []), r.name, ...(r.titles.length ? [el("small", {}, ...r.titles.map((t: Title) => icon(t)))] : [])), el("em", {}, ...(r.pact ? [icon("deal")] : []), ...(r.route ? [icon("route")] : []), ...(r.away ? ["away"] : r.bot ? ["bot"] : r.done ? [icon("check")] : [])), el("u", {}, String(r.planets), icon("planet")), front ? this.crowns[r.i] : el("b", {}, String(r.stars))), r.leader ? LEADERS[r.leader].name : r.name, [r.pact ? "You promised not to attack each other." : "", r.route ? "You have a trade route." : "", r.titles.map((t: Title) => HONOURS[t].name).join(", ")].filter(Boolean).join(" ") || (front ? `${r.planets} planets · ${r.planets * front.act} crowns per 10s` : `${r.stars} stars, ${r.planets} planets`))),
      ...lost.map((id) => this.stand(seen, id)),
      ...(yours.length ? [el("h4", { className: "more" }, "Your planets", el("small", {}, String(yours.length))), ...yours.map((i) => { const p = war.planets[i]; return b([...(eco ? [icon(p.kind)] : [gameIcon(p.game)]), el("span", {}, planetName(i)), el("em", {}, ...(p.great && p.wonder ? [icon("wonder"), c.done(i) ? "" : `${p.wonder}/${war.rules.maxWonder}`] : []), ...(p.building ? [el("span", {}, `${BUILT[p.building]} ${p.level}`)] : []), ...(at(i) ? [el("span", { className: "post" }, icon("shield"), String(at(i)))] : []), ...(danger_.has(i) ? [icon("swords")] : []), ...(p.find ? [icon(FIND_ICONS[p.find])] : []))], () => this.does.select(i), `more own${n.selected === i ? " on" : ""}`); })] : []),
      ...(S && yours && eco && !front && !n.watch && stage !== "over" ? [el("h4", { className: "more" }, "Your fleets", el("small", {}, `${S.fleets.length}/${war.rules.maxFleets}`)), ...S.fleets.map((at, k) => { const to = orders[k] ?? at, crew = S.crew[k]; return b([icon("fleet"), el("span", {}, crew ? fleetName(crew.name) : `Fleet ${k + 1}`, ...(crew ? [el("small", {}, ...Array.from({ length: c.rank(crew) }, () => icon("star")))] : [])), el("em", {}, to === at ? where(at) : `to ${where(to)}`)], () => this.does.pickFleet(n.fleet === k ? -1 : k), `more own${n.fleet === k ? " on" : ""}${to !== at ? " going" : ""}`, !choosing); })] : []),
    ]);

    // ---- things that ask for you, as round pictures. The first time a window comes up by itself.
    const writer = side >= 0 && war.writer === me && war.cards.length > 0 && !front && !["wait", "play", "bell", "over"].includes(stage), chooser = stage === "twist" && war.chooser === side && !n.watch, goal = choosing && c.has("goals") && war.turn === 1 && !n.mine.goal;
    const busy = choosing && !n.watch && eco, offers = choosing ? seen.offers.filter((o) => o.to === side || o.from === side) : [], now = `${war.chapter}-${war.turn}`;
    const learn = busy && S.goods.science >= c.ideaCost(side) && S.cards.length > 0, rival = busy ? war.planets.findIndex((p, i) => p.owner !== side && p.owner >= 0 && !c.done(i) && p.wonder === war.rules.maxWonder - 1) : -1;
    const queue: { id: PanelId; key: string; picture: string; text: string; must?: boolean }[] = [
      ...(chooser ? [{ id: "twist" as const, key: `twist${now}`, picture: "council", text: "Pick the new rule", must: true }] : []),
      ...(busy && !S.leader && S.leaders.length ? [{ id: "leader" as const, key: "leader", picture: S.leaders[0], text: "Choose your leader", must: true }] : []),
      ...(busy && S.event ? [{ id: "event" as const, key: `event${now}`, picture: S.event, text: EVENTS[S.event].name, must: true }] : []),
      ...(busy && war.motion ? [{ id: "vote" as const, key: `vote${now}`, picture: "council", text: S.vote < 0 ? "Vote in the council" : "You voted", must: S.vote < 0 }] : []),
      ...(writer ? [{ id: "law" as const, key: `law${war.writes}-${war.cards.join()}`, picture: "law", text: `Write a law for ${planetName(war.writes)}`, must: stage === "choose" }] : []),
      ...(goal ? [{ id: "goal" as const, key: `goal${war.chapter}`, picture: "secret", text: "Pick a secret goal", must: true }] : []),
    ];
    const open = this.panel;
    if (open && ((open === "law" && !writer) || (open === "twist" && !chooser) || (open === "goal" && !goal) || (open === "leader" && !!S?.leader) || (open === "event" && !(busy && (S.event || S.outcome))) || (open === "vote" && !(busy && war.motion)) || (["ideas", "trade", "wonders", "fleets", "destinations"].includes(open) && !choosing) || (open === "plan" && (!choosing || n.watch || n.mine.planet < 0)) || (open === "empire" && !windows) || (open === "length" && (side < 0 || !!front)))) this.panel = "";
    // Without anything to build the tactic is all that is left, so its window comes by itself.
    if (this.next && !this.panel && choosing && n.mine.planet >= 0) { this.next = false; if (this.tactic !== now) this.panel = "plan"; }
    if (this.panel === "plan") this.tactic = now;
    // The first turn of a war begins with the map. The questions come after the first planet.
    const fresh = choosing && war.chapter === 1 && war.turn === 1 && n.mine.planet < 0;
    const first = !fresh && queue.find((q) => q.must && !this.shown.has(q.key));
    if (first && !this.panel && !this.hold) { this.shown.add(first.key); this.panel = first.id; tone("card", 0.6); }
    const note = (picture: HTMLElement, text: string, go: () => void, className = "") => tip(b([picture, el("span", {}, text)], go, `note-button ${className}`), text), round = (name: string) => art(name, "round");
    this.part("tasks", [queue, offers, side, n.watch, learn, rival, war.comet, stage, S?.leader], () => n.watch ? [] : [
      ...queue.map((q) => note(round(q.picture), q.text, () => { tone("card", 0.4); this.panel = q.id; }, q.must ? "must" : "")),
      ...(learn ? [note(round(S.cards[0]), "A new technology", () => { tone("card", 0.4); this.panel = "ideas"; }, "learn")] : []),
      ...(busy && war.comet >= 0 ? [note(round("comet"), `A comet on ${planetName(war.comet)}`, () => this.does.select(war.comet))] : []),
      ...(rival >= 0 ? [note(round(war.planets[rival].great || "monument"), `${name(war.planets[rival].owner)} almost ${many(war.planets[rival].owner) ? "have" : "has"} ${war.planets[rival].great ? WONDERS[war.planets[rival].great!].name : "a wonder"}`, () => this.does.select(rival), "alarm")] : []),
      // On a small screen the offers fold up into one button, so that they never cover the map.
      ...(offers.length ? [el("div", { className: `offers${this.unfolded ? " open" : ""}` }, b([face(war.sides[offers[0].to === side ? offers[0].from : offers[0].to].leader, n.colors[offers[0].to === side ? offers[0].from : offers[0].to]), icon("deal"), el("i", {}, String(offers.length))], (e?: Event) => { this.unfolded = !this.unfolded; (e?.currentTarget as HTMLElement | undefined)?.parentElement?.classList.toggle("open", this.unfolded); tone("card", 0.4); }, "fold"), ...offers.map((o) => {
        const to = o.to === side, other = to ? o.from : o.to, text: (Node | string)[] = o.pact ? [to ? "No attacks, a promise?" : "You asked for a promise"] : o.route ? [to ? "A trade route?" : "You asked for a trade route"] : [...(o.give ? [amount(o.give[1], o.give[0])] : ["Nothing"]), " for ", ...(o.want ? [amount(o.want[1], o.want[0])] : ["nothing"])];
        return el("div", { className: "offer" }, face(war.sides[other].leader, n.colors[other]), el("span", {}, el("b", {}, to ? name(o.from) : `To ${name(o.to)}`), ...text), ...(to ? [b(icon("check"), () => { this.does.send({ k: "answer", id: o.id, yes: true }); tone("deal"); }, "yes")] : []), b(icon("close"), () => this.does.send({ k: "answer", id: o.id, yes: false }), "no"));
      }))] : []),
    ]);

    // ---- the card: the planet you tapped, or what just happened
    const i = n.selected, p = c.state.planets[i];
    // A hit changes the numbers, but must not replace a button under a finger.
    const spot = front?.nodes[i];
    if (spot && !spot.gone && !n.watch && front.pause <= 0) {
      const key = JSON.stringify([spot.armies, side, seen.people, n.colors]);
      if (key !== this.fleetsKey) {
        this.fleetsKey = key;
        const army = spot.armies[side];
        setText(this.half, String(launch(army, 0.5)?.total ?? 0));
        setText(this.all, String(launch(army, 1)?.total ?? 0));
        this.fleets.replaceChildren(...roster(spot.armies, side, name, n.colors));
      }
    }
    this.parts.card.box.classList.toggle("planet-card", !front && !!p && (choosing || stage === "choose"));
    this.parts.card.box.classList.toggle("report", stage === "result");
    this.part("card", [stage, i, route, side, n.mine, n.watch, n.share, front ? [front.act, n.begin?.go, front.pause > 0, front.winner, front.pause > 0 ? 0 : calm(front.nodes[i], side)] : [p, S, war.pacts, war.twists, war.motion, war.comet, war.mood, war.fights, danger_.get(i), c.state.planets.map((q) => q.owner), war.sides.map((s) => [s.away, s.fleets])], seen.last, seen.go, seen.are, seen.need, seen.waited, seen.round, war.sides.map((s) => [s.stars, s.plan, s.foe, s.leader]), seen.here, war.emperor, war.standing, seen.ship, seen.homes, n.host], () => {
      const laws = (at: { law: Law; title: string; by: string }[]) => at.map((l) => tip(el("div", { className: "law" }, el("b", {}, l.title || LAWS[l.law][0]), ` ${LAWS[l.law][1]}`, ...(l.by ? [el("small", {}, `by ${of(l.by)}`)] : [])), l.title || LAWS[l.law][0], LAWS[l.law][1]));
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
          actions.push(b(["Your ship", ...(stage === "chapter" && seen.ship ? [el("small", {}, "Bags and loot boxes")] : [])], () => this.does.board(), "main ship"));
          actions.push(b("My planet", () => this.does.board(me), "planet"));
          if (stage === "chapter") go.classList.remove("main");
        }
        if (stage !== "wait" && stage !== "result" && !late) actions.push(go);
        return actions.length ? [el("div", { className: "recap" }, ...details), el("div", { className: "next" }, ...actions)] : details;
      };
      const tour = seen.homes && side >= 0 && !n.watch ? [el("p", { className: "note" }, picks("Tap a friend’s home to visit them."))] : [];
      if (stage === "bell" || stage === "play") {
        const r = seen.round; if (!r) return [];
        const details = [el("div", { className: "battle-head" }, gameIcon(r.game), el("div", {}, el("small", {}, "The next game"), el("b", {}, gameName(r.game)))), ...(r.laws.length ? laws(front ? [] : war.planets[host].laws) : []), ...(front ? [el("p", {}, "The best third gets crowns and 8 extra darts. Without planets, the top half lands again with new units.")] : [])];
        return late ? recap(details) : details;
      }
      if (stage === "result") return recap(eco ? report(x) : [...tacticNews(x), el("div", { className: "places" }, ...seen.last!.places.slice(0, 16).sort((q, w) => q.place - w.place).map((q) => el("div", { className: q.id === me ? "me" : "" }, el("b", {}, place(q.place)), who(q.id)))),
        ...seen.last!.falls.map((f) => el("p", { className: "news" }, dot(n.colors[f.to]), `${name(f.to)} ${f.from < 0 ? "found" : "took"} ${planetName(f.planet)}${f.from < 0 ? "" : ` from ${f.from === side ? "you" : name(f.from)}`}`)), ...seen.last!.held.map((k) => el("p", { className: "news" }, dot(n.colors[war.planets[k].owner] ?? "#8892aa"), `${planetName(k)} was defended`)),
        ...(war.writer && war.writer !== me ? [el("p", { className: "note" }, writerPlayed ? `${of(war.writer)} finished last on ${planetName(war.writes)} and may write a law there.` : `${of(war.writer)} may write a law on ${planetName(war.writes)}.`)] : [])]);
      if (stage === "chapter") {
        const gains = seen.last?.gains, gift = war.phase === "finale" ? null : seen.ship?.gifts[side];
        return recap([el("div", { className: "standings" }, ...order.map((k, at) => { const e = el("div", { className: `standing${k === side ? " me" : ""}` }, el("b", {}, String(at + 1)), face(war.sides[k].leader, n.colors[k], war.sides[k].leader ? "" : "bare"), el("span", {}, name(k), el("small", {}, ...c.titlesOf(k).map(honour))), el("em", {}, gains ? signed(gains[k]) : ""), el("strong", {}, String(war.sides[k].stars), icon("star"))); e.style.setProperty("--who", n.colors[k]); return e; })),
          el("p", { className: "note" }, war.phase === "finale" ? `${verb(war.emperor, "has", "have")} the most stars and will rule the galaxy. The other winner is whoever wins the battle that starts now. All planets, forts and fleets come along.` : "Later planets are worth more stars, so nothing is decided yet."),
          ...(gift ? [el("p", { className: "news" }, icon("ship"), el("span", {}, `${gift.by === me ? "Your ship" : `The ship of ${of(gift.by)}`} brought `, amount(gift.n, gift.kind), ` because ${WHY[gift.kind]}.`))] : []),
          ...tour]);
      }
      if (stage === "twist") return [el("div", { className: "omen" }, art("council"), el("h2", {}, "A new rule")), ...war.offer.map((t) => el("div", { className: "law full" }, el("b", {}, TWIST[t]), ` ${TWISTS[t]}`))];
      if (stage === "wait") { const miss = Object.keys(seen.people).filter((id) => !seen.people[id].bot && !seen.here.includes(id)), crowd = Object.values(seen.people).filter((p) => !p.bot).length; return recap([el("p", {}, `Still needed: ${seen.need - seen.are < miss.length ? `${seen.need - seen.are} of ` : ""}${list(miss.map(of))}.`), el("p", { className: "note" }, `Whoever is missing opens this page, or taps the yellow strip in another game. ${seen.waited < PATIENT && !war.small ? `After ${PATIENT - seen.waited} more ${PATIENT - seen.waited === 1 ? "minute" : "minutes"} ${crowd === 2 ? "you can go on alone" : "half of the people is enough"}. ` : ""}Everything is saved, so you can also close this and go on tomorrow.`), ...(n.host ? miss.map((id) => this.stand(seen, id)) : [el("p", { className: "note" }, "The host can let a bot play for somebody.")]), ...tour]); }
      if (stage === "over") { const { emperor: e, standing: w } = war, won = (k: number, text: string) => el("div", { className: "won" }, dot(n.colors[k]), el("b", {}, name(k)), el("span", {}, text)); return [...(n.battle ? [won(w, "won the battle")] : e === w ? [won(e, "won everything")] : [won(e, `${many(e) ? "rule" : "rules"} the galaxy, with the most stars`), won(w, "won the last battle")]), b("Show winners", () => this.does.winners(), "wide main")]; }
      if (front) {
        if (n.watch) return [];
        if (front.pause > 0) return front.act === 1 ? [el("h2", { className: "objective" }, icon("crown"), BATTLE_GOAL), el("p", {}, `${TAP()} a place with your ships, then ${TAP().toLowerCase()} the planet they go to. Take free planets first: for ${SHIELD} seconds nobody can attack yours.`), el("p", { className: "note" }, `Each planet earns a crown every 10 seconds. Later acts pay more. Most crowns wins, or hold every planet for ${FINALE.grip} seconds.`), ...(side >= 0 && !n.watch ? [el("p", { className: "first-keys" }, cap("Space"), " Pick fleet  →  ", padOn() ? cap("Left click") : cap("1–9"), " Launch"), ...start] : [])]
          : [el("p", {}, n.battle && !seen.last ? "The black hole took the outer planets. Follow the new lanes from your ship." : seen.last?.gains ? `Crowns from the game: ${order.filter((k) => seen.last!.gains![k] > 0).map((k) => `${name(k)} +${seen.last!.gains![k]}`).join(", ") || "none"}.` : ""), el("p", {}, `Each planet now earns ${front.act} crowns every 10 seconds.`), ...(side >= 0 && !n.watch ? [go] : [])];
        const v = front.nodes[i];
        if (n.watch || !v || v.gone) return [
          el("div", { className: "ships legend" }, ...UNIT_IDS.map((u) => el("div", {}, ...unitKey(u)))),
          el("p", { className: "note" }, "Dots mark rivals.", n.watch ? "" : ` ${TAP()} your ships, then where they go.`),
          ...(side >= 0 && !n.watch ? [el("div", { className: "pick fleet-nav" },
            tagged(b("Next fleet", this.does.next), "Space"), tagged(b("Home ship", this.does.home), "R"))] : []),
        ];
        const mine = v.armies[side], own = side >= 0 && v.owner === side;
        const split = mine && canSplit(mine), canSend = sizeOf(mine) >= 1;
        const hint = canSend && !split && n.share !== 1 ? "Pick All" : canSend && !route ? `Now ${TAP().toLowerCase()} where to` : "";
        return [el("h2", {}, v.home ? (own ? "Your ship" : `The ship of ${name(v.owner)}`) : planetName(i), ...(v.home ? [] : [el("small", {}, v.owner < 0 ? "nobody" : own ? "yours" : name(v.owner))]), ...(hint ? [el("span", { className: "target-hint" }, hint)] : [])),
          ...(route ? [el("div", { className: "route" }, route)] :
            v.doomed ? [el("div", { className: "bad" }, "The black hole eats this planet next.")] : []),
          ...(v.building === "fort" ? [el("div", {}, "The fort boosts defenders.")] : v.building === "yard" ? [el("div", {}, "The shipyard builds faster.")] : []),
          this.fleets,
          ...(canSend ? [el("div", { className: "pick send" }, el("span", {}, "How many?", ...(padOn() ? [" ", cap(",")] : [])), ...[0.5, 1].map((x) => {
            const half = x === 0.5, label = half ? "Half" : "All", on = n.share === x && (!half || split);
            const button = b([label, half ? this.half : this.all], () => this.does.share(x), on ? "on" : "", half && !split);
            button.setAttribute("aria-label", half ? "Send half" : "Send all");
            button.setAttribute("aria-pressed", String(on));
            return tagged(button, half ? "S" : "A");
          }))] : []),
          ...(own ? [el("h3", {}, sizeOf(mine) >= FINALE.full ? "Full · send ships to build more" : Object.keys(v.armies).some((k) => +k !== side) ? "Build paused during combat" : "Build"),
            el("div", { className: "ships pick" }, ...UNIT_IDS.map((u, j) => tagged(b(unitKey(u), () => {
            this.does.send({ k: "make", planet: i, unit: u });
            tone(u, 0.35);
          }, v.make === u ? "on" : ""), builds[j])))] : [])];
      }
      if (!p) return stage === "choose" && side >= 0 && war.chapter === 1 && war.turn === 1 && !n.watch ? [el("p", {}, "Everybody picks a planet in secret. Then you all play one game."), el("p", {}, "Everybody you beat there gives you 1 Power. More Power than the planet has Defence, and it is yours.")]
        : stage === "choose" && !n.watch && (war.twists.length || n.mine.goal || war.mood) ? [el("h2", {}, "The rules now"), ...(war.mood ? [el("div", { className: "law full" }, el("b", {}, "The council"), ` ${war.mood === "far" ? "Everybody can go one planet further." : war.mood === "peace" ? "Nobody can take a planet from somebody this turn." : "Nothing has any Defence this turn."}`)] : []), ...war.twists.map((t) => { const text = t === "gold" && war.gold >= 0 ? `${planetName(war.gold)} is worth ${war.rules.star.gold} extra stars this chapter.` : t === "boom" && war.boom ? `Planets with ${war.boom} give twice as much.` : TWISTS[t]; return tip(el("div", { className: "law full" }, el("b", {}, TWIST[t]), ` ${text}`), TWIST[t], text); }), ...(n.mine.goal ? [el("p", {}, icon("target"), el("b", {}, " Your goal: "), GOALS[n.mine.goal])] : [])] : [];
      const own = p.owner === side && side >= 0, can = choosing && c.reach(side).includes(i), here = choosing && n.mine.planet === i, foe = p.owner >= 0 ? name(p.owner) : "", R = war.rules, game = c.big || p.game, dark = p.hidden;
      const taken = !own && p.owner >= 0, safe = own && c.cradled(i), finished = c.done(i);
      const picture = finished ? p.great! : dark ? "unknown" : p.guest && p.owner < 0 ? p.guest : p.building || p.kind;
      const head = el("header", { className: eco ? "view" : "view plain" }, eco ? art(picture) : "", el("div", {}, ...(eco ? [] : [prizePicture(paintOf(war, i))]), el("h2", {}, planetName(i)), el("small", {}, ...(p.owner >= 0 ? [face(war.sides[p.owner].leader, n.colors[p.owner], war.sides[p.owner].leader ? "" : "bare")] : []), own ? "Yours" : foe || (dark ? "Nobody has been here" : p.guest ? GUESTS[p.guest].name : "Free"))), tip(b(icon("close"), () => this.does.select(-1), "x"), "Close")); head.style.setProperty("--owner", p.owner >= 0 ? n.colors[p.owner] : "#7d8bc4");
      const stat = (i: Icon, big: string, title: string, text: string, className = "") => tip(el("div", { className: `stat ${className}` }, icon(i), el("b", {}, big)), title, text), region = war.planets.filter((q) => q.region === p.region);
      const out: Node[] = [head];

      // ---- the one thing to understand: your Power against its Defence
      const fight = war.fights?.find((f) => f.planet === i), told = fight && fightWords(fight, side, name);
      if (told?.sum) out.push(el("div", { className: "told" }, el("b", {}, "Last turn ", el("span", {}, told.sum)), el("small", {}, `${told.reason} ${told.parts}`)));
      if (here) out.push(el("div", { className: "chosen" }, icon("check"), going(i)));
      const force = (who: Node | string, big: string, small: Node | string, color: string, className = "") => { const e = el("div", { className: `force ${className}` }, el("h4", {}, who), el("b", {}, big), el("small", {}, small)); e.style.setProperty("--who", color); return e; };
      const say = (...text: (Node | string)[]) => el("p", { className: "say" }, ...text), peace = taken && war.mood === "peace";
      if (side >= 0 && (can || own) && !p.dark) {
        const o: Outlook = outlook(c, side, i), mineColor = n.colors[side], who = danger_.get(i) ?? [];
        if (safe) out.push(say(el("b", {}, "Nobody can take this in the first chapter."), " Stay, and your people work and earn more."));
        else if (own) {
          const faces = el("span", { className: "faces" }, ...who.slice(0, 5).map((k) => tip(face(war.sides[k].leader, n.colors[k], war.sides[k].leader ? "" : "bare"), name(k))));
          out.push(el("div", { className: "powers" }, force("Your Defence", String(o.defence.n), made(o.defence) || "Nothing yet", mineColor), who.length ? force("To take it", String(o.defence.n + 1), faces, "#ff6f61", "risk") : force("Rivals", "0", "Nobody is close enough", "#7d8bc4")),
            say(...(who.length ? [el("b", {}, `${list(who.slice(0, 3).map(name))}${who.length > 3 ? ` and ${who.length - 3} more` : ""} can attack this. `)] : []), el("small", {}, "If you stay, your own result counts when it is higher.")));
        } else if (peace) out.push(say(el("b", {}, "Peace this turn."), " Nobody can take it."));
        else {
          const joins = S.fleets.length, power = force("You", `+${o.power.n}`, made(o.power) || (joins ? "No fleets yet" : "No fleets"), mineColor);
          out.push(el("div", { className: "powers" }, power, o.kind === "unknown" ? force("Defence", "?", "Nobody knows", "#7d8bc4") : o.kind === "free" ? force("Defence", "0", "Nobody lives here", "#7d8bc4") : force(taken ? el("span", {}, "Defence", el("i", {}, ` of ${foe}`)) : "Defence", String(o.defence.n), made(o.defence) || "Nothing", taken ? n.colors[p.owner] : "#ff9d5c")),
            say("You also get 1 Power for everybody you beat.", ...(o.kind === "unknown" ? [] : [el("b", { className: "goal" }, icon("target"), takes(o))]), ...(taken && !war.sides[p.owner].away ? [el("small", {}, `Harder if ${foe} ${many(p.owner) ? "are" : "is"} there and ${many(p.owner) ? "do" : "does"} better.`)] : [])));
        }
        if (n.mine.plan === "dayoff") out.push(say(el("b", {}, "Day Off."), eco ? " Only your guards defend." : " You sit out each fight."));
      } else if ((choosing && !can) || p.dark) out.push(say(p.dark ? "Closed this turn, because everybody just fought here." : c.cradled(i) ? "Safe in the first chapter." : taken && war.sides[p.owner].safe ? `${verb(p.owner, "is", "are")} away, so nobody can attack this.` : p.shield ? "Defended last turn, so nobody can attack it now." : "Too far away. You can go to planets next to yours."));
      if (taken && side >= 0 && c.allied(side, p.owner)) out.push(el("p", { className: "bad" }, `You promised not to attack ${foe}. Breaking that costs ${R.star.traitor} stars.`));
      if (taken && side >= 0 && c.partners(side).includes(p.owner)) out.push(el("p", { className: "bad" }, `An attack ends your trade route with ${foe}.`));

      // ---- what to do about it: one yellow button, and after that only small things
      if (can && !here) out.push(b([icon(n.mine.plan === "dayoff" ? "target" : own ? "shield" : taken ? "swords" : "target"), `${n.mine.plan === "dayoff" ? "Pick this planet" : own ? (safe ? "Stay here" : "Stay and defend") : taken && !peace ? "Attack" : "Go here"}${n.mine.planet >= 0 ? " instead" : ""}`, ...big()], () => {
        const from = n.mine.planet;
        this.does.send({ k: "choose", planet: i }); tone("choose"); this.next = !eco;
        // The fleets that went along before come along now too.
        if (from >= 0 && war.planets[from].owner !== side && S.people.length === 1) n.mine.orders.forEach((to, k) => { if (to === from) this.does.send({ k: "fly", fleet: k, to: own ? S.fleets[k] : i }); });
      }, `wide go-there${n.mine.planet < 0 ? " main" : ""}`));
      const sent = choosing ? n.mine.orders.map((to, k) => (to === i ? k : -1)).filter((k) => k >= 0) : [];
      if (can && eco && S.fleets.length && (own ? !safe || sent.length : here && n.mine.plan !== "dayoff")) {
        const room = c.room(side, i), over = c.idle(side, i), next = c.next(side, i), idle = next >= 0, from = !idle ? "" : (n.mine.orders[next] ?? S.fleets[next]) < 0 ? "home" : planetName(n.mine.orders[next] ?? S.fleets[next]), back = sent.findLast((k) => S.fleets[k] !== i) ?? sent.at(-1);
        out.push(el("div", { className: "stepper" }, icon(own ? "shield" : "fleet"), el("span", {}, own ? "Guards here" : "Fleets with you", el("small", { className: room < 1 || !idle ? "stop" : "" }, over ? `Only ${sent.length - over} of ${sent.length} counts here` : room < 1 ? own ? "More guards don't help here" : "More fleets don't help here" : !idle ? sent.length ? "You have no more fleets" : "All your fleets are busy" : `+1 ${own ? "Defence" : "Power"}, next one from ${from}`)),
          b("−", () => { if (back !== undefined) this.does.send({ k: "fly", fleet: back, to: S.fleets[back] === i ? -1 : S.fleets[back] }); tone("select", 0.3); }, "", !sent.length), el("b", {}, String(sent.length)), b("+", () => { this.does.send({ k: "escort", planet: i }); tone("send", 0.3); }, "", !idle || room < 1)));
      }
      if (here) out.push(el("div", { className: "links" }, b([icon("map"), "Other planet"], () => { this.panel = "destinations"; tone("card", 0.4); }), b([icon("target"), n.mine.plan ? PLANS[n.mine.plan].name : "Pick a tactic"], () => { this.panel = "plan"; tone("card", 0.5); }, n.mine.plan ? "on" : "")));
      if (can && eco && p.guest === "natives" && p.owner < 0 && !dark && !c.led(side, "fang")) out.push(n.mine.charm === i ? el("p", { className: "say good" }, icon("heart"), " They think about joining you") : b([icon("heart"), "Ask them to join you ", amount(c.nativesCost(side), "energy")], () => { this.does.send({ k: "befriend", planet: i }); tone("deal"); }, "wide", S.goods.energy < c.nativesCost(side) || n.mine.charm >= 0));
      if (choosing && !own && !can && eco && !p.dark && !p.shield && !c.cradled(i) && !(taken && war.sides[p.owner].safe)) out.push(b([icon("gate"), "Open a gate to it ", amount(c.gateCost(side), "energy")], () => { this.does.send({ k: "gate", planet: i }); tone("send"); }, "wide", S.goods.energy < c.gateCost(side)));

      // ---- everything else about it
      const extras: Node[] = [];
      if (eco) extras.push(el("div", { className: "stats" }, stat(p.kind, `+${c.planetYield(i)}`, `${c.planetYield(i)} ${p.kind}`, "What this planet gives its owner every turn."), ...(p.find && !dark ? [stat(FIND_ICONS[p.find], FOUND[p.find][0].split(" ").at(-1)!, FOUND[p.find][0], FOUND[p.find][1])] : []),
        ...(p.building ? [stat(p.building === "mine" ? "hammer" : p.building === "fort" ? "shield" : p.building === "yard" ? "fleet" : "star", String(p.level), `${BUILT[p.building]}, level ${p.level}`, BUILDINGS[p.building])] : []), ...(p.great && p.wonder ? [stat("wonder", finished ? "" : `${p.wonder}/${R.maxWonder}`, WONDERS[p.great].name, `${WONDERS[p.great].about} ${finished ? `And ${R.star.wonder} stars every chapter. Take the planet and it is yours.` : "Not finished yet."}`, "gold")] : []),
        ...(p.friend ? [stat("heart", "", "Friends", "The natives here like you. They give one more of everything, and two stars every chapter.")] : []),
        tip(el("div", { className: "stat sector" }, icon("map"), el("span", { className: "pips" }, ...region.map((q) => { const o = el("i", { className: q.owner >= 0 ? "on" : "" }); if (q.owner >= 0) o.style.background = n.colors[q.owner]; return o; }))), sectorName(p.region), `These ${region.length} planets belong together. Have them all, and they give ${region.length} more every turn.`)));
      extras.push(el("div", { className: "battle-head" }, gameIcon(game), el("div", {}, el("small", {}, "If it gets busy here, you play"), el("b", {}, gameName(game)))), ...laws(p.laws));
      if (p.guest && p.owner < 0 && !dark && eco) extras.push(tile(p.guest, [GUESTS[p.guest].name], [GUESTS[p.guest].about], "guest"));
      if (war.comet === i) extras.push(tile("comet", ["A comet comes down here"], ["Win here this turn and get a star at once."], "good"));
      if (choosing && own && eco) {
        const site = c.site(side), wonder = !finished && (site < 0 || site === i);
        extras.push(el("h3", {}, "Build"), el("div", { className: "build" }, ...(Object.keys(BUILDINGS) as Exclude<Building, "">[]).map((w) => { const full = p.building === w && p.level >= R.maxLevel, cost = c.buildCost(i, w); return tip(b([art(w, ""), el("b", {}, BUILT[w], ...(p.building === w ? [el("small", {}, `level ${Math.min(R.maxLevel, p.level + 1)}`)] : [])), full ? el("small", {}, "done") : amount(cost, "minerals"), el("span", {}, WHAT[w])], () => { this.does.send({ k: "build", planet: i, what: w }); tone("build"); }, p.building === w ? "on" : "", full || S.goods.minerals < cost), BUILT[w], `${BUILDINGS[w]}${p.building && p.building !== w ? ` It replaces your ${BUILT[p.building].toLowerCase()}.` : ""}`); })));
        if (wonder) extras.push(b([icon("wonder"), p.wonder && p.great ? `${WONDERS[p.great].name}, part ${p.wonder + 1}` : "Build a wonder"], () => { this.memory.site = i; this.panel = "wonders"; tone("card", 0.4); }, "wide"));
      }
      const rest_ = el("div", { className: `extras${this.more ? " open" : ""}` }, ...extras);
      out.push(b(own ? "Build and more" : "More about it", () => { this.more = !this.more; rest_.classList.toggle("open", this.more); tone("card", 0.3); if (this.more) rest_.scrollIntoView({ block: "nearest" }); }, "more-about"), rest_);
      return out;
    });


    // ---- the bar on top: what you have, and what comes in
    const y = side >= 0 && eco && !front && stage !== "over" ? c.yields(side) : null, cost = side >= 0 ? c.fleetCost(side) : 0, crown = front ? "crown" : "star", mineRow = rows.find((r) => r.i === side);
    const standing = front ? front.crowns.filter((v) => v > front.crowns[side]).length : order.indexOf(side);
    const controls = !!front && stage === "finale";
    const tool = (id: Icon, run: () => void, label: string, key: string) => {
      const button = tip(b(icon(id), run, "tool " + id), label);
      return controls ? tagged(button, key) : button;
    };
    this.part("bar", [controls, y, S?.goods, S?.fleets.length, S?.leader, side, !!front, n.watch, mineRow?.stars, standing, stage === "over"], () => n.watch || stage === "over" ? [] : [
      ...(mineRow ? [tip(b([face(S.leader, n.colors[side], S.leader ? "" : "bare"), el("b", {}, front ? this.score : String(mineRow.stars), icon(crown)), el("small", {}, place(standing + 1))], () => { if (windows) { this.panel = "empire"; this.memory.who = side; tone("card", 0.3); } }, "crest"), front ? "Your crowns" : "Your empire", front ? "Hold planets to earn more." : picks("Tap to see where your stars come from."))] : []),
      ...(y ? [el("div", { className: "goods" }, ...eachKind((k) => { const plus = y[k] - (k === "energy" ? c.upkeep(side) : 0), full = S.goods[k] >= c.store(side); return tip(el("span", { className: `good ${k}${full ? " full" : ""}` }, icon(k), el("b", {}, String(S.goods[k])), el("small", { className: plus < 0 ? "bad" : "" }, full ? "full" : signed(plus))), `${k[0].toUpperCase()}${k.slice(1)}`, `${k === "energy" ? "For natives, gates, trade routes and big plans." : k === "minerals" ? "For fleets and buildings." : "For new technologies."} You get ${plus} more every turn, and you can keep ${c.store(side)}.`); }), tip(el("span", { className: "good fleet" }, icon("fleet"), el("b", {}, String(S.fleets.length)), el("small", {}, `of ${war.rules.maxFleets}`)), "Fleets", `The first two are free. Every other one needs ${war.rules.cost.upkeep} energy a turn.`))] : []),
      ...(controls && side >= 0 ? [this.pace] : []),
      el("div", { className: "tools" },
        ...(controls ? [tagged(b("Keys", this.does.keys, "tool key-list"), "K")] : []),
        tool("map", this.does.whole, "Whole map", "C"), tool("help", this.does.help, "How to play", "H"), tool("menu", this.does.menu, "Menu", "Esc")),
    ]);

    // ---- what you can do in your turn, and what is next
    const ring = busy ? Math.min(1, S.goods.science / c.ideaCost(side)) : 0, site = busy ? c.site(side) : -1, rich = busy && eachKind((k) => S.goods[k] >= c.wonderCost(side)).every(Boolean) && c.owned(side).some((i) => !c.done(i));
    const court = busy && !rich && (S.palace ?? 0) < war.rules.maxPalace && eachKind((k) => S.goods[k] >= c.palaceCost(side)).every(Boolean);
    this.part("dock", [court, choosing, eco, cost, S?.goods.minerals, S?.fleets.length, learn, ring, rich, site, this.panel, c.has("pacts"), seen.offers.length], () => {
      if (n.watch || !choosing) return [];
      const key = (id: PanelId, picture: Icon, text: string, extra: Node[] = [], className = "") => tip(b([el("i", { className: "disc" }, icon(picture)), el("span", {}, text), ...extra], () => { tone("card", 0.35); this.open(id); }, `dock-key ${id}${this.panel === id ? " on" : ""} ${className}`), text);
      if (!eco) return c.has("pacts") ? [key("trade", "deal", "Promises")] : [];
      const tech = key("ideas", "idea", "Technology", [], learn ? "hot" : ""); tech.style.setProperty("--done", String(ring));
      return [key("fleets", "fleet", "Fleets", [amount(cost, "minerals")]), ...(war.rules.tech ? [tech] : []), key("wonders", "wonder", "Wonders", site >= 0 ? [el("small", {}, `${war.planets[site].wonder}/${war.rules.maxWonder}`)] : [], rich ? "hot" : ""), key("trade", "deal", "Deals"), key("empire", "crown", "Empire", [], court ? "hot" : "")];
    });
    const bare = busy ? c.owned(side).find((i) => !war.planets[i].building && S.goods.minerals >= c.buildCost(i, "mine")) : undefined;
    // Things you can also do. They are small, because nothing of it has to happen before you end your turn.
    type Hint = { icon: Icon; text: string; go: () => void };
    const hints = !choosing || n.watch ? [] : ([
      ...queue.filter((q) => q.must && q.id !== "twist").map((q) => ({ icon: q.id === "vote" ? "vote" : q.id === "law" ? "law" : q.id === "event" ? "news" : q.id === "leader" ? "crown" : "target", text: q.id === "event" ? "Something happened" : q.id === "vote" ? "Vote" : q.id === "leader" ? "Choose a leader" : q.id === "law" ? "Write your law" : "Secret goal", go: () => { this.panel = q.id; } } as Hint)),
      learn && { icon: "idea", text: "Learn something", go: () => { this.panel = "ideas"; tone("card", 0.4); } },
      rich && { icon: "wonder", text: site >= 0 ? "Build your wonder" : "Start a wonder", go: () => { this.panel = "wonders"; tone("card", 0.4); } },
      bare !== undefined && { icon: "hammer", text: `Build on ${planetName(bare)}`, go: () => this.does.select(bare) },
    ] as (Hint | false)[]).filter((x): x is Hint => !!x).slice(0, 2);
    const ask = !n.mine.plan && this.tactic !== now, mineDone = side >= 0 && ended(me), chosen = n.mine.planet >= 0, sum = choosing && chosen ? summary(c, side, n.mine.planet, danger_) : null;
    // There is one yellow button on the screen. A window with its own takes it over.
    const quiet = !!this.panel || (choosing && !chosen && !!p && c.reach(side).includes(i));
    // The same button of a controller takes the one in the window of the planet first.
    const taken = quiet || (choosing && !!p && n.mine.planet !== i && c.reach(side).includes(i));
    this.part("turn", [taken, choosing, eco, chosen, ask, n.mine.plan, n.mine.foe, sum, hints.map((h) => h.text), quiet, mineDone, waiting.length, soon ? n.clock : -1, picked, stage, ready, seen.here.filter((id) => !seen.people[id].bot && !seen.go.includes(id))], () => {
      // After a turn the same button is in the same place.
      if (stage === "result" && !n.watch) { const last = turn.turn >= war.rules.turns, slow = seen.here.filter((id) => !seen.people[id].bot && !seen.go.includes(id) && id !== me); return [b([icon(ready ? "check" : "target"), el("b", {}, ready ? "Ready" : last ? "Go on" : "Next turn"), el("small", {}, slow.length ? `Waiting for ${slow.length === 1 ? of(slow[0]) : `${slow.length} people`}` : ready ? "Here we go" : "Everybody waits for you")], () => { this.does.send({ k: "go" }); tone("select"); }, `step go-on${ready ? " done" : ""}`, ready)]; }
      if (!choosing || n.watch) return [];
      if (mineDone) return [b([icon("check"), el("b", {}, waiting.length ? "Turn ended" : "Everybody is ready"), el("small", {}, waiting.length ? `Waiting for ${waiting.length === 1 ? of(waiting[0]) : `${waiting.length} people`}${picks(". Tap to change")}` : "Here we go")], () => this.does.send({ k: "go" }), "step done"), ...(picked ? [b([icon("ship"), "Walk around in your ship"], () => this.does.board(), "skip")] : [])];
      return [...hints.map((h) => tip(b([icon(h.icon), el("span", {}, h.text)], h.go, "also"), h.text)),
        chosen && ask ? b([icon("target"), el("b", {}, "Pick a tactic"), el("small", {}, "Win something extra"), ...(taken ? [] : big())], () => { this.open("plan"); tone("card", 0.4); }, `step${quiet ? " quiet" : " must"}`)
        : chosen ? b([icon("check"), el("b", {}, "End turn"), el("small", {}, `${sum!.does}${n.mine.plan && n.mine.plan !== "dayoff" ? ` ${PLANS[n.mine.plan].name}${n.mine.foe >= 0 ? ` against ${name(n.mine.foe)}` : ""}.` : ""}`, ...(sum!.warns ? [el("i", { className: "warns" }, icon("shield"), sum!.warns)] : [])), ...(taken ? [] : big())], () => this.does.send({ k: "go" }), `step${quiet ? " quiet" : ""}`)
          : b([icon("target"), el("b", {}, "Choose a planet"), el("small", {}, "See where you can go"), ...(taken ? [] : big())], () => { this.open("destinations"); tone("card", 0.4); }, `step${quiet ? " quiet" : " must"}`)];
    });


    // ---- windows
    const w = this.panel, m = this.memory;
    if (!m.wish) m.wish = S?.wish || war.rules.chapters;
    if (m.deal.to === side || !war.sides[m.deal.to]) m.deal.to = order.find((k) => k !== side) ?? -1;
    const box = this.parts.panel.box;
    if (w !== this.opened) { this.opened = w; box.className = w ? `window-${w}` : ""; box.scrollTop = 0; document.body.classList.toggle("asking", !!w); }
    // Typing a name does not build the window again, because then the field would lose the cursor.
    this.part("panel", [w, w === "law" ? m.card : m, !w ? "" : w === "destinations" ? [n.mine, seen.here, n.selected, war.planets, war.sides, war.mood, war.comet] : w === "law" ? war.cards : w === "twist" ? war.offer : w === "goal" ? "" : w === "event" ? [S?.event, S?.outcome, S?.goods, S?.fleets.length, war.rules.maxFleets, S && c.store(side)] : w === "vote" ? war.sides.map((s) => s.vote) : w === "leader" ? [S?.leaders, war.sides.map((s) => s.leader)] : w === "plan" ? [n.mine.planet, n.mine.plan, n.mine.foe, n.mine.allInBlocked, S?.goods.energy, war.sides.map((s) => s.away)] : [war.rules.star.masterpiece, S?.goods, S?.ideas, S?.cards, S?.crew, S?.wish, orders, war.pacts, war.routes, war.titles, seen.offers, war.planets.map((q) => [q.owner, q.wonder, q.great]), war.sides.map((s) => [s.stars, s.wish, s.leader, s.ideas.length])]], () => (w ? WINDOWS[w](x, m) : []));

    // ---- one sound for the best or worst that the last turn brought
    const news = `${stage}${now}`;
    if (stage === "result" && this.heard !== news && side >= 0 && !this.hold) {
      const all = war.news, own = all.filter((q) => "side" in q && q.side === side), good = own.some((q) => ["beat", "comet", "bounty", "stood", "friends"].includes(q.k)) || all.some((q) => q.k === "title" && q.to === side), bad = seen.last?.falls.some((f) => f.from === side) || own.some((q) => q.k === "robbed");
      const fights = war.fights ?? [], took = seen.last?.falls.some((f) => f.to === side && f.from >= 0), held = fights.some((f) => f.from === side && f.to === side), failed = fights.some((f) => f.to !== side && f.raids.some((q) => q.side === side));
      if (took || (held && !bad)) tone("won", 0.6); else if (good) tone("treasure", 0.5); else if (bad || failed) tone("lost", 0.55);
      if (fights.some((f) => (f.from === side && f.sunk.length) || f.raids.some((q) => q.side === side && q.sunk.length))) setTimeout(() => tone("crash", 0.6), 650);
    }
    if (this.heard !== news && !this.hold) this.heard = news;
  }
}
/** Without the small changes during a fight, because a button that is built again under your finger does not work. */
const calm = (v: Front["nodes"][number] | undefined, side: number) => v && { ...v, full: sizeOf(v.armies[side]) >= FINALE.full, fighting: Object.keys(v.armies).some((k) => +k !== side), armies: sizeOf(v.armies[side]) >= 1, split: v.armies[side] && canSplit(v.armies[side]) };
