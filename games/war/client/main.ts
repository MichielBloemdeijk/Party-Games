import { buzz } from "../../../core/client/feel.ts";
import { roundMusic } from "../../../core/client/round-music.ts";
import { Admin } from "../../../core/client/admin.ts";
import { speaker, volume } from "../../../core/client/audio.ts";
import { COLORS } from "../../../core/client/character.ts";
import { $, el, setText } from "../../../core/client/dom.ts";
import { explain as hint } from "../../../core/client/tooltip.ts";
import { hint as keyHint, hintsNow, padKeys, padOn } from "../../../core/client/pad.ts";
import { PadPointer, pointKeys, type Spot } from "../../../core/client/pad-pointer.ts";
import { openPane } from "../../../core/client/records.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { Help, type HelpPart } from "../../../core/client/help.ts";
import { RoundFrame, joinToWatch } from "../../../core/client/long.ts";
import { home as toMenu } from "../../../core/client/curtain.ts";
import { Menu } from "../../../core/client/menu.ts";
import { loadModels } from "../../../core/client/models.ts";
import { Practice } from "../../../core/client/practice.ts";
import { pointed } from "../../../core/client/frame.ts";
import { showPractice } from "../../../core/client/practice.ts";
import { face as portrait } from "../../../core/client/portraits.ts";
import { Session, giveStake, roomOf, save, saved, startSound, table } from "../../../core/client/session.ts";
import { TICK_RATE } from "../../../core/shared/config.ts";
import { COUNT, PRACTICE } from "../../../core/shared/match.ts";
import { VisitBar } from "../../../core/client/visit.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { Campaign } from "../campaign.ts";
import { battleStore, store } from "../library.ts";
import { buildMap, homeAt } from "../map.ts";
import { lessonOf } from "../practice.ts";
import type { Front, Fx, Mine, Order, Seen, Stage, WarRoomState } from "../schema.ts";
import { BATTLE_GOAL, SHIELD, minutesOf, planetName, type Content, type LevelDef } from "../spec.ts";
import { BlackHoleSound, meal, mealText, warning, type Meal, type Risk, type Warning } from "./black-hole.ts";
import "./battle.css";
import { Coach } from "./coach.ts";
import { FINALE, UNIT_IDS, canSplit, sizeOf } from "../finale.ts";
import { builds, cap, cycle, digits, firstOrders, initialShare, keyGuide, picks, tapWord } from "./commands.ts";
import { badge, destinations, fleet, fleetMarks } from "./fleets.ts";
import { fightWords } from "./aim.ts";
import { dangers, withOrders } from "./destinations.ts";
import { WarHud, gameIcon, gameName } from "./hud.ts";
import { bellClock } from "./boarding.ts";
import { Flight } from "./flight.ts";
import { prizeVisit } from "./prize-visit.ts";
import { Opening, shortHelp, TECH_PAGE } from "./intro.ts";
import { Bell } from "./bell.ts";
import { chip, emblem } from "./emblems.ts";
import { FIND_ICONS, icon } from "./icons.ts";
import "./fly.css";
import "./phone.css";
import { Labels, wallsNow, type Disc, type Tag } from "./labels.ts";
import { MapMusic } from "./music.ts";
import { brave, gripOf, lootOf, planetsOf, turnOf, waysBack, type Grip } from "./grip.ts";
import { Omen } from "./omen.ts";
import { Spoils } from "./spoils.ts";
import { readyCount } from "./recap.ts";
import { mapForShip } from "./shipmap.ts";
import { battleStory, taleOf, warStory } from "./story.ts";
import { initTones, tone } from "./sounds.ts";
import { Victory } from "./victory.ts";
import { Ceremony } from "./ceremony.ts";
import { Reveal } from "./reveal.ts";
import { GamesWindow } from "./games.ts";
import { GoalSign } from "./goal.ts";
import { WarView } from "./view.ts";
import { Television } from "./television.ts";

const query = new URLSearchParams(location.search), watch = query.has("watch"), battle = table === "battle", canvas = $("game") as HTMLCanvasElement;
$("banner").textContent = "Loading…";
startSound(initTones);
const music = new MapMusic();
const holeSound = new BlackHoleSound();
let danger: Warning | null = null;
let musicOn = saved("war-music") !== "off";
roundMusic.own(() => music.quiet());
await loadModels();

const session = watch ? null : await Session.join<WarRoomState, Content>("war"), room = session?.room ?? await joinToWatch("war"), me = session?.me ?? "", state = room.state as unknown as WarRoomState;
const view = new WarView(canvas), labels = $("labels");
const television = watch ? new Television(canvas, view) : null;
let content: Content | null = null, seen: Seen | null = null, front: Front | null = null, mine: Mine = { planet: -1, orders: [], goal: "", plan: "", foe: -1, charm: -1 };
/** The fleet you are sending somewhere, or -1. */
let flying = -1;
let warText = "", frontText = "", stage: Stage | "" = "", rang = false, holding = false, selected = -1, share = 0.5, dirty = true, whole = false, fitKey = "", turnKey = "", lastTick = -1;
/** Your own small battle before the real one. As long as it is there, the map and your orders are for that. */
let lesson: ReturnType<typeof lessonOf> | null = null, orders: Order[] = [], owedTime = 0;
const send = (o: Order) => { if (watch) return; if (lesson && o.k !== "hold") orders.push(o); else room.send("order", o); };
/** Another map: nothing of the one before it stays. */
const turnOver = () => { warText = frontText = "-"; stage = ""; seen = front = null; selected = lastLaunch = -1; orders = []; owedTime = took = 0; lead = holder = -1; owed = null; omen.stop(); spoils.clear(); danger = null; dirty = true; };
const practice = new Practice(() => { turnOver(); return lessonOf(state, content!, me, (f) => happened([f])); }, () => { lesson = null; turnOver(); });

const side = () => (seen ? seen.war.sides.findIndex((s) => s.people.includes(me)) : -1);
const rules = () => new Campaign(() => 0, { ...seen!.war, choices: {} });
/** Your own turn on the map: your orders, and which planets of yours somebody can reach. Only made again when something changed. */
let planned: { seen: Seen; mine: Mine; c: Campaign; danger: Map<number, number[]> } | null = null;
const myTurn = () => (planned?.seen === seen && planned?.mine === mine ? planned : (planned = ((c) => ({ seen: seen!, mine, c, danger: stage === "choose" && !front && !watch ? dangers(c, side()) : new Map() }))(withOrders(seen!, side(), mine))))!;
/** Where a fleet can go: to guard a planet of yours, or along with you. */
const posts = () => rules().reach(side()).filter((i) => i === mine.planet || seen!.war.planets[i].owner === side());
const face = (id: string) => COLORS[(seen!.people[id]?.color ?? 0) % COLORS.length];
const colors = () => seen!.war.sides.map((s) => face(s.people[0]));
/** What the clock of the map says, also while you practise. */
const ticks = (): number => (lesson?.sim.state ?? state).clock;
/** The clock, once the bell is near. Before that it hurries nobody. */
const near = () => bellClock(stage, ticks(), content?.world.main.bell ?? 10);
const isHost = () => !!state.players.get(me)?.host;
const small = (): boolean => Math.min(innerWidth, innerHeight) < 560;
/** What the mouse is on, or -1. */
let hover = -1;
const upright = () => innerWidth <= 720 && innerHeight > innerWidth;

if (!watch) room.onMessage("mine", (m: Mine) => { mine = m; dirty = true; });
room.onMessage("fx", (all: Fx[]) => { if (!lesson) happened(all); });
function happened(all: Fx[]): void {
  if (!seen) return;
  // Several bots can choose in the same step. Give the group one reply.
  if (!round.frame && !document.hidden && all.some((f) => f.k === "ready" && f.id !== me)) {
    if (musicOn) music.ready();
    else tone("ready", 0.4);
  }
  for (const f of all) {
    if (f.k === "law") { tone("law", 0.7); view.ripple(f.planet, "#ff4d5e"); }
    if (f.k === "built") { tone("build", f.side === side() ? 0.5 : 0.25); view.ripple(f.planet, colors()[f.side]); }
    if (f.k === "fall") { view.ripple(f.planet, colors()[f.to]); if (f.from === side()) buzz(120); if (f.from >= 0) view.wreck(f.planet, colors()[f.from]); tone("take", 0.6); }
    if (f.k === "wonder") { tone("wonder", 0.6); view.ripple(f.planet, "#ffd84d"); }
    if (f.k === "deal") tone("deal", 0.5);
    if (f.k === "send" && f.side === side()) {
      tone("send", 0.4);
      hud.confirm(f.to >= seen.war.planets.length ? "Home" : planetName(f.to));
    }
    if (f.k === "helm") flight.helm.hear(f.all);
  }
}
room.onStateChange(() => { dirty = true; });
send({ k: "sync" });
session?.onResume(() => send({ k: "sync" }));

// ---------------------------------------------------------------- one round of another game, on top of the map

const round = new RoundFrame(() => { fitKey = ""; dirty = true; });
/** There is time to walk around in the ship. */
const breather = (): boolean => stage === "chapter" || stage === "wait";
function showRound(): void {
  if (!breather() && stage !== "finale" && seen && selected >= seen.war.planets.length) { selected = -1; dirty = true; }
  giveStake(seen?.round?.stake);
  round.show(stage === "play" && (watch || (seen!.here.includes(me) && seen!.round?.invited?.includes(me))) ? seen!.round : null);
}
const visit = new VisitBar(round, "war");
const waitingFor = el("b"), returnWhen = el("span");
const shortVisit = el("div", { className: "short-visit", hidden: true }, waitingFor, returnWhen);
$("visit").prepend(shortVisit);
const aboardReady = el("button", { className: "main aboard-ready", hidden: true, onclick: () => {
  if ((stage === "chapter" || stage === "result") && round.visiting) send({ k: "go" });
} });
$("visit").append(aboardReady);
// The menu of the war is one tap away from the ship too. It needs the map below it.
$("visit").append(el("button", { className: "visit-menu", tip: "Menu", ariaLabel: "Menu", onclick: () => { round.leave(); if (menu) menu.open = true; } }, el("i"), el("i"), el("i")));

// ---------------------------------------------------------------- taps

/** How many fleets you sent in this battle. */
let lastLaunch = -1, sent = 0;
let arrivals: ReturnType<typeof destinations> = new Map();
const targets = () => front ? destinations(front, selected, side(), share) : new Map();
const canChoose = () => stage === "choose" && side() >= 0;
function select(i: number): void {
  if (front && stage === "finale" && i !== selected) share = lesson || brave(front, side()) ? 1 : initialShare(front.nodes[i]?.armies[side()]);
  selected = i; given = false; dirty = true;
}
/** Your ship was chosen for you, so a tap on it does not let go of it. */
let given = false;
/** Somebody holds everything and a flight takes most of the time that is left, so your ship is ready to send: one tap on a planet is enough. */
function readyShip(): void {
  const s = side(), i = front?.nodes.findIndex((v) => v.home && v.owner === s) ?? -1;
  if (watch || selected >= 0 || i < 0 || sizeOf(front!.nodes[i].armies[s]) < 1) return;
  select(i); given = true;
}
function dispatch(to: number): boolean {
  if (watch || stage !== "finale" || !targets().has(to)) return false;
  lastLaunch = selected; sent++;
  send({ k: "send", from: selected, to, share });
  // Release the source so selecting the next planet never sends a second wave by accident.
  select(-1);
  return true;
}
function tap(i: number): void {
  if (!seen || watch) return;
  hud.panel = "";
  if (front && stage === "finale") {
    if (front.pause > 0 || dispatch(i)) return;
    tone("select"); if (i === selected && given) { given = false; return; }
    return select(i === selected ? -1 : i);
  }
  if (canChoose() && flying >= 0) {
    // The next tap is for the fleet. A tap next to everything lets go of it, and one on your own ship calls it home.
    const fleet = flying, home = i >= seen.war.planets.length;
    flying = -1; dirty = true;
    if (home || posts().includes(i)) { send({ k: "fly", fleet, to: home ? -1 : i }); tone("send", 0.5); buzz(20); return; }
  }
  // Somebody's home is no place to go to in a turn, but it tells who lives there.
  if (i >= seen.war.planets.length && canChoose()) { tone("card", 0.3); const home = i - seen.war.planets.length; if (seen.war.rules.economy) hud.empire(home); else focus(home); dirty = true; return; }
  // A tap only looks. The window of the planet has the button to go there.
  if (i >= 0) tone("select");
  select(i);
}
const fingers = new Map<number, { x: number; y: number }>();
let moved = 0, multi = false, from = -1, twice = { i: -1, at: 0 };
/** Two quick taps on a planet fly to it, and two more fly back. */
function second(i: number): boolean {
  const now = performance.now(), again = i === twice.i && now - twice.at < 380; twice = { i, at: again ? 0 : now };
  if (!again || front || watch) return false;
  look(i); return true;
}
/** Close to a planet, or back to where you were. */
function look(i: number): void { tone("select", 0.6); if (view.closeTo === i || i < 0 && view.zoomed) view.away(); else if (i >= 0) view.close(mapIndex(i)); dirty = true; }
canvas.addEventListener("pointerdown", (e) => {
  const { x, y } = pointed(e);
  (document.activeElement as HTMLElement | null)?.blur?.();
  if (!fingers.size) { moved = 0; multi = false; from = front && stage === "finale" ? view.pick(x, y, true) : -1; if (e.button !== 0 || watch || (from >= 0 && !front!.nodes[from]?.armies[side()])) from = -1; }
  fingers.set(e.pointerId, { x, y });
  if (fingers.size > 1) { multi = true; from = -1; }
  try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ }
});
canvas.addEventListener("pointermove", (e) => {
  const { x, y } = pointed(e);
  const old = fingers.get(e.pointerId);
  if (!old) { if (e.pointerType === "mouse") { const i = flight.helm.on || watch ? -1 : view.pick(x, y); if (i !== hover) { hover = i; canvas.style.cursor = i >= 0 ? "pointer" : ""; dirty = true; } } return; }
  moved += Math.hypot(x - old.x, y - old.y);
  const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
  if (other) {
    const before = Math.hypot(old.x - other.x, old.y - other.y), after = Math.hypot(x - other.x, y - other.y);
    if (before > 10 && after > 10) { view.zoom(before / after, (x + other.x) / 2, (y + other.y) / 2); let turn = Math.atan2(old.y - other.y, old.x - other.x) - Math.atan2(y - other.y, x - other.x); if (turn > Math.PI) turn -= Math.PI * 2; if (turn < -Math.PI) turn += Math.PI * 2; view.turn(turn); }
    view.drag((old.x + other.x) / 2, (old.y + other.y) / 2, (x + other.x) / 2, (y + other.y) / 2);
  } else if (e.buttons & 2) view.turn((old.x - x) * 0.005);
  else if (moved > 8 && from >= 0 && selected !== from) select(from);
  else if (moved > 8 && from < 0) view.drag(old.x, old.y, x, y);
  fingers.set(e.pointerId, { x, y });
});
const up = (e: PointerEvent, ok: boolean) => {
  if (!fingers.delete(e.pointerId) || !ok || multi) return;
  // Homes can be tapped too when there is time for a visit.
  const { x, y } = pointed(e), to = view.pick(x, y, breather() || canChoose() || (!!front && stage === "finale"));
  // In the finale you can also drag ships from one planet to the next.
  if (moved > 8) {
    if (from >= 0 && to >= 0 && to !== from) { select(from); if (!dispatch(to)) tone("no", 0.4); }
    return;
  }
  if (e.button === 2) { if (stage === "finale") select(-1); return; }
  if (e.shiftKey && front && stage === "finale" && !watch) return select(to);
  if (!second(to)) tap(to);
};
canvas.addEventListener("pointerleave", () => { if (hover >= 0) { hover = -1; dirty = true; } });
canvas.addEventListener("pointerup", (e) => up(e, true));
canvas.addEventListener("pointercancel", (e) => up(e, false));
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("wheel", (e) => { e.preventDefault(); const { x, y } = pointed(e); view.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0016), x, y); }, { passive: false });
const touching = (on: boolean) => { document.body.classList.toggle("touch", on); };
touching(matchMedia("(pointer: coarse)").matches);
addEventListener("pointerdown", (e) => touching(e.pointerType !== "mouse"), true);
addEventListener("click", (e) => { if (document.body.classList.contains("touch") && (e.target as HTMLElement).closest(".big") && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); }, true);
// The windows and buttons keep a few things to themselves.
addEventListener("click", (e) => {
  if (stage === "finale" && e.detail && e.target instanceof Element) e.target.closest<HTMLButtonElement>("#hud button")?.blur();
  dirty = true;
});
addEventListener("keydown", (e) => {
  if (e.code !== "Escape" || !menu || round.frame || e.repeat || guide.open) return;
  if (stage === "finale" && !menu.visible && !flight.helm.on && selected >= 0) return select(-1);
  if (flight.helm.on && !menu.open) flight.helm.stop(); else if (hud.panel && !menu.open) hud.panel = ""; else menu.open = !menu.open;
  dirty = true;
});
addEventListener("resize", () => { fitKey = ""; dirty = true; });

// ---------------------------------------------------------------- menu

// The battle counts homes after the planets. The map counts them from -1 down.
function mapIndex(i: number): number {
  const count = seen!.war.planets.length;
  return i < count ? i : count - 1 - i;
}
/** Find only selects the fleet. Its commander still picks how many ships leave and where they go. */
function findFleet(risk: Risk): void {
  if (!seen || !front) return;
  select(risk.at);
  const routes = risk.exits.length ? risk.exits : [...targets().keys()];
  view.show([risk.at, ...routes.map(mapIndex)]);
  tone("select");
  if (padOn()) ring?.to(mapIndex(risk.at));
}
/** Something picked from a list: the map also goes there. */
function selectFrom(i: number): void { select(i); if (i >= 0 && !front && seen && i < seen.war.planets.length) view.visit(i); }
function focus(s: number): void {
  if (front) {
    const held = front.nodes.flatMap((v, i) => !v.gone && (v.owner === s || v.armies[s]) ? [mapIndex(i)] : []);
    view.show(held);
  } else view.show(s === side() && canChoose() ? [-1 - s, ...rules().owned(s), ...rules().reach(s)] : [-1 - s, ...rules().owned(s)]);
}
const guide = keyGuide();
function jump(i: number) {
  if (!front || i < 0) return;
  select(i);
  const p = view.screen(mapIndex(i), 0);
  if (p.x < 32 || p.x > innerWidth - 32 || p.y < 65 || p.y > innerHeight - 36 || p.z >= 1) view.show();
  tone("select", 0.4);
  if (padOn()) ring?.to(mapIndex(i));
}
function nextFleet(direction: number, bases = false) {
  if (!front) return;
  const i = cycle(front, side(), selected < 0 && !bases ? lastLaunch : selected, direction, bases);
  if (i < 0) tone("no", 0.4); else jump(i);
}
const home = () => jump(front?.nodes.findIndex((v) => v.home && v.owner === side()) ?? -1);
const setShare = (n: number) => {
  share = n; dirty = true;
  // The number is only half of the order, so the places on the map jump up for a moment.
  labels.classList.remove("where"); void labels.offsetWidth; labels.classList.add("where");
};
const hud = new WarHud({ send, keys: () => guide.open_(), next: () => nextFleet(1), home, select: selectFrom, findFleet, share: setShare, whole: () => { view.show(); whole = true; dirty = true; }, menu: () => { if (menu) menu.open = true; }, help: () => help?.toggle(), focus, pickFleet: (i) => { flying = i; selected = -1; dirty = true; if (i >= 0) { tone("select"); view.show([-1 - side(), ...rules().owned(side()), ...rules().reach(side())]); } }, board: (at = "") => flight.board(at), winners: () => victory.show() });
const story = battle ? battleStory(() => session?.room.send("match", { restart: true })) : warStory(() => session?.room.send("match", { lobby: true }));
const reveal = new Reveal(), ceremony = new Ceremony(), goal = new GoalSign();
const visitingPrizes = prizeVisit(story, round);
const victory = new Victory((page) => story.show(page), () => view.show(), () => session?.room.send("match", { restart: true }), () => session?.room.send("match", { lobby: true }), toMenu);
story.leave = toMenu;
const partners = el("div", { className: "partners" }), revive = el("div"), screen_ = el("p", { className: "note" }, "For a big screen that everybody can see: ", el("a", { href: battle ? "/war?table=battle&watch" : "/war?watch", target: "_blank" }, "open the map without buttons"), ".");
/** Aboard your ship, or at the helm of your small rocket. */
const flight = new Flight({ view, round, me, mirror: (look) => session?.profile(look), tint: () => state.players.get(me)?.color, seen: () => seen, clock: () => near(), side, chosen: () => mine.planet >= 0, busy: () => ceremony.on || reveal.running || opening.waits(mine.planet >= 0) || !!hud.panel || !!menu?.visible || watch || document.getElementById("help")?.hidden === false, tone: (n) => tone(n), map: () => (seen ? mapForShip(seen, side(), mine.planet, colors(), gameName) : null) },
  { send, front: () => front, mine: () => mine, rules, choosing: canChoose, color: (id) => face(id), skin: (id) => skinOf(id), colors, calm: () => !!round.frame || document.hidden });
const skinOf = (id: string) => content!.skins[seen!.people[id]?.skin ?? ""] ?? Object.values(content!.skins)[0];
const bell = new Bell({ view, me, color: (id) => face(id), skin: skinOf, tone: (n) => tone(n, 0.55) });
view.extra = (dt, t) => flight.helm.update(dt, t, !round.frame && !hud.panel && !menu?.visible && !story.open && !guide.open && rulesBox?.hidden !== false);
const musicButton = el("button", { className: "line music", onclick: () => {
  musicOn = !musicOn;
  save("war-music", musicOn ? "on" : "off");
  showMusic();
} });
function showMusic(): void {
  musicButton.classList.toggle("on", musicOn);
  musicButton.setAttribute("aria-pressed", String(musicOn));
  musicButton.replaceChildren(el("b", {}, musicOn ? "Map music on" : "Map music off"), el("span", {}, "Only on this device. The bell still rings."));
}
showMusic();
/** Whoever likes the ship best can begin every turn there. Nobody is brought there without asking for it. */
const startButton = el("button", { className: "line music", onclick: () => { save("war-start", saved("war-start") === "ship" ? "" : "ship"); showStart(); } });
function showStart(): void { const on = saved("war-start") === "ship"; startButton.classList.toggle("on", on); startButton.setAttribute("aria-pressed", String(on)); startButton.replaceChildren(el("b", {}, on ? "Turns begin in your ship" : "Turns begin on the map"), el("span", {}, "Only on this device. The Ship button is always there.")); }
showStart();
const levelMap = (l: LevelDef): SVGSVGElement => drawing(JSON.stringify(l), () => {
  const n = 6, map = buildMap(n, rngFrom(3)), hue = ["#4cc9f0", "#ff6b6b", "#ffd166", "#80ed99", "#c77dff", "#ff9f1c"];
  return { viewBox: "-4 -4 8 8", svg: map.flatMap((p, i) => p.next.filter((j) => j > i).map((j) => `<path d="M${p.x} ${p.y}L${map[j].x} ${map[j].y}" stroke="#55608a" stroke-width=".08"/>`)).join("") + `<circle r=".4" fill="#ff9a4d"/><circle r=".28" fill="#000"/>` + map.map((p) => `<circle cx="${p.x}" cy="${p.y}" r=".36" fill="#8a97bd"/>`).join("")
    + Array.from({ length: n }, (_, i) => { const h = homeAt(i, n); return (l.pairs ? [-0.27, 0.27] : [0]).map((d) => `<circle cx="${h.x + d}" cy="${h.y}" r=".3" fill="${hue[i]}"/>`).join(""); }).join("") };
});
const timerLabel = el("span"), timerHint = el("p", { className: "note2", id: "timer-hint" });
const timerSwitch = el("button", { className: "switch", ariaLabel: "Turn timer", onclick: () =>
  session?.console.edit({ op: "set", group: "world", id: "main", key: "turnTimer", value: !content!.world.main.turnTimer }) }, timerLabel, el("i"));
timerSwitch.setAttribute("aria-describedby", timerHint.id);
const expertLabel = el("span"), expertHint = el("p", { className: "note2", id: "expert-hint" },
  battle ? "Bots plan attacks and defend their planets. The same ships and rules for everyone."
    : "Bots plan purchases, guard planets and fight smarter in the Last Battle. Minigames keep their own difficulty.");
const expertSwitch = el("button", { className: "switch", ariaLabel: "Expert bots", onclick: () =>
  session?.console.edit({ op: "set", group: "world", id: "main", key: "expert", value: !content!.world.main.expert }) }, expertLabel, el("i"));
expertSwitch.setAttribute("aria-describedby", expertHint.id);
const difficulty = el("div", {}, expertSwitch, expertHint);
const gamesWindow = session && !battle ? new GamesWindow((key, value) => session.console.edit({ op: "set", group: "world", id: "main", key, value }), (changes, own) => {
  for (const [key, value] of Object.entries(changes)) session.console.edit({ op: "set", group: "modes", id: "own", key, value });
  if (!own) { played = "own"; session.console.match({ mode: "own" }); }
}) : null;
/** The war that was chosen last. Whoever picks their own one gets the window to set it up. */
let played = "";
const menu = session && new Menu(saved("name"), { ...session.actions, console: () => admin!.toggle() }, { game: roomOf("war"), store: battle ? battleStore : store, points: battle ? "crowns" : "stars", minutes: battle ? undefined : (m: Content["modes"][string]) => minutesOf(m, content!.world.main.bigGames), help: () => help?.toggle(true), extra: [partners, revive, ...(battle ? [] : [musicButton, startButton]), screen_], hostOptions: battle ? [difficulty] : [el("div", {}, timerSwitch, timerHint), el("div", { className: "pick-games" }, gamesWindow!.button, gamesWindow!.hint), difficulty], map: levelMap as (l: never) => SVGSVGElement });
const admin = session && new Admin({ store: battle ? battleStore : store, behaviour: false, ...session.console, content: () => content! });
// Keep the shortcuts tied to the same controls as a tap. The helm has its own bindings.
addEventListener("keydown", (e) => {
  if (!guide.open || (padOn() && !e.isTrusted)) return;
  if (e.code === "KeyK" || e.code === "Escape") { e.preventDefault(); if (!e.repeat) guide.close(); }
  if (e.code !== "Tab") e.stopImmediatePropagation();
}, true);
const help = watch ? null : new Help(roomOf("war"));
const rulesBox = document.getElementById("help");
let fromLobby = false, firstGuide = false;
let learned = saved("war-guide");

/** The lobby is for joining friends. Teach once at the first turn, never on a reconnect or a late arrival. */
function firstTurnHelp(): void {
  if (battle || !help || !rulesBox) return;
  if (state.phase === "lobby") fromLobby = true;
  if (firstGuide && (rulesBox.hidden || stage !== "choose" || menu?.visible || round.covers)) {
    firstGuide = false;
    rulesBox.classList.remove("short");
    help.toggle(false);
    dirty = true;
  }
  if (!fromLobby || !seen || stage !== "choose" || menu?.visible || round.covers) return;
  fromLobby = false;
  if (seen.war.chapter !== 1 || seen.war.turn !== 1 || side() < 0 || mine.planet >= 0 || front) return;
  const economy = seen.war.rules.economy;
  if (learned === "economy" || (!economy && learned === "quick")) return;
  learned = economy ? "economy" : "quick";
  save("war-guide", learned);
  firstGuide = true;
  rulesBox.classList.add("short");
  help.toggle(true);
  rulesBox.querySelector<HTMLButtonElement>(".close")?.focus({ preventScroll: true });
}
addEventListener("keydown", (e) => {
  if (!front || !seen || (stage !== "finale" && stage !== "over") || watch || side() < 0 || menu?.visible || round.frame || story.open ||
    hud.panel || hud.hold || rulesBox?.hidden === false || document.body.classList.contains("console") || guide.open ||
    e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing ||
    (e.target instanceof Element && e.target.closest("input,textarea,select,[contenteditable]"))) return;
  if ((e.code === "Enter" || e.code === "Space") && e.target instanceof HTMLButtonElement) return;
  const code = e.code;
  touching(false);
  if (stage === "over") {
    if (!e.repeat && !victory.root.hidden) {
      const shortcut = code === "KeyN" && e.shiftKey ? "Shift+N" : code === "KeyP" ? "P" : code === "KeyC" ? "C" : code === "KeyS" || code === "Space" || code === "Enter" ? "S" : "";
      if (shortcut) victory.root.querySelector<HTMLButtonElement>(`footer [aria-keyshortcuts="${shortcut}"]`)?.click();
    }
    return;
  }
  if (code === "KeyK" || code === "KeyV") {
    e.preventDefault(); if (lesson) return;
    if (!e.repeat) {
      if (code === "KeyK") guide.open_();
      else if (flight.helm.on) flight.helm.stop(); else flight.fly();
    }
    return;
  }
  if (flight.helm.on) return;
  const press = (key: string) => document.querySelector<HTMLButtonElement>(`#hud button[aria-keyshortcuts="${key}"]:enabled`)?.click();
  if (code === "Enter" && front.pause > 0) { e.preventDefault(); if (!e.repeat) press("Enter"); return; }
  if (front.pause > 0 || front.phase !== "map") return;
  const camera: Record<string, () => void> = {
    Equal: () => view.zoom(0.85), Minus: () => view.zoom(1 / 0.85),
    KeyZ: () => view.turn(-0.15), KeyX: () => view.turn(0.15),
    ArrowLeft: () => view.drag(0, 0, 48, 0), ArrowRight: () => view.drag(0, 0, -48, 0),
    ArrowUp: () => view.drag(0, 0, 0, 48), ArrowDown: () => view.drag(0, 0, 0, -48),
  };
  const move = camera[code === "NumpadAdd" ? "Equal" : code === "NumpadSubtract" ? "Minus" : code];
  if (move) { e.preventDefault(); move(); return; }
  if (code === "Space") e.preventDefault();
  if (e.repeat) return;
  if (code === "Space" || code === "KeyB") nextFleet(e.shiftKey ? -1 : 1, code === "KeyB");
  else if (code === "BracketLeft" || code === "BracketRight") {
    const places = front.nodes.flatMap((v, i) => v.gone ? [] : [i]);
    const back = code === "BracketLeft", start = Math.max(back ? 0 : -1, places.indexOf(selected));
    if (places.length) jump(places[(start + (back ? -1 : 1) + places.length) % places.length]);
  }
  else if (code === "KeyI") focus(side());
  else if (code === "KeyL") focus(front.crowns.indexOf(Math.max(...front.crowns)));
  else if (code === "KeyR") home();
  else if (code === "KeyF" || code === "KeyC") press(code.slice(3));
  else if (code === "Comma") press(share === 1 ? "S" : "A");
  else if (/^Key[SAQWE]$/.test(code)) {
    // A quick pair of keystrokes may arrive before the next frame has redrawn the card.
    const node = front.nodes[selected], army = node?.armies[side()];
    if (code === "KeyA" || code === "KeyS") {
      if (army && sizeOf(army) >= 1 && (code === "KeyA" || canSplit(army))) setShare(code === "KeyA" ? 1 : 0.5);
      else tone("no", 0.4);
    } else if (node?.owner === side() && !node.gone) {
      const unit = UNIT_IDS[builds.findIndex((k) => code === "Key" + k)];
      send({ k: "make", planet: selected, unit });
      tone(unit, 0.35);
    } else tone("no", 0.4);
  }
  else if (/^(Digit|Numpad)[0-9]$/.test(code)) {
    const target = [...targets().keys()][digits.indexOf(code.slice(-1))];
    if (target === undefined || !dispatch(target)) tone("no", 0.4);
  } else return;
  e.preventDefault();
});
const opening = new Opening(view, (n) => tone(n, 0.45));
let opened = saved("war-opening");
/** The rules that end a battle which is decided, and that let people come back into it. */
const HOLD = `Whoever holds every planet for ${FINALE.grip} seconds ends the act, and wins in the last one. Take one back in time and it goes on. Without any planet your ships hit ${FINALE.brave} times as hard, and every planet you take steals a tenth of the crowns of its owner.`;
function explain(eco: boolean, pairs: boolean, tech = eco, leaders = eco): HelpPart[] {
  if (battle) return [["The idea", ["This is how every war ends, without the war before it. You start with a ship and one planet, and planets build more ships by themselves.", `Every planet you hold gives crowns all the time, more in every act. <b>The most crowns wins.</b>${pairs ? " You win and lose together with your partner." : ""}`]],
    ["Fighting", [`Tap a fleet to see how many ships will leave. Tap a flight time to send them there, or drag between planets. A red time means they may arrive too late. ${padOn() ? `${keyHint("Space")} goes to your next fleet.` : `${keyHint("K")} shows the controls. ${keyHint("Space")} picks a fleet and the number beside a flight time sends ships.`}`, "Darts beat bombers, bombers beat tanks, and tanks beat darts. Tap your own planet or ship to change what it builds.", "A fort helps whoever defends the planet. A shipyard builds faster."]],
    ["The black hole", ["The black hole eats the planets with striped rings. When the alarm sounds, tap Find, then an EXIT to send ships away.", "Your own ship can't be taken or eaten, so you are never out."]], ["Coming back", [HOLD]]];
  return [["Your first turn", []],
    ["The idea", ["Take planets by playing minigames. Hold them to earn stars at the end of each chapter. The game saves after every step.", `<b>Two winners</b> can claim victory. Collect the most stars by the end of the last chapter, or win the final battle.${pairs ? " You and your partner share an empire and win together." : ""}`]],
    ["Every turn", [`Pick a planet with arrows, then a <b>tactic</b> if you like, and tap <b>End turn</b>. All of it stays secret until the bell. The host can switch the <b>Turn timer</b> off under <b>Menu → Bots and rules</b>.`,
      "The busiest planet decides the minigame. <b>Everyone plays</b>, even if they chose a different planet.",
      "A <b>tactic</b> is one extra goal for the next game, like ending above somebody. At the bell everybody’s tactic turns over, and during the game a small sign says if yours works right now.",
      "<b>Power</b> is 1 for everybody you beat in the minigame, and 1 for every fleet that goes with you. Every planet shows its <b>Defence</b>. Come with more Power and the planet is yours. On a tie the owner keeps it.",
      "Guards and forts add Defence. If the owner is there too, their own result counts when it is higher. A free, empty planet goes to the highest Power.",
      "Finish last among the players on the busiest planet and you write a <b>law</b> for that planet."]],
    ...(eco ? [
      ["Resources", [...(leaders ? ["Pick a <b>leader</b> for your empire. Check the downside as well as the bonus."] : []),
        `Your planets produce resources each turn. Spend <b>energy</b> to open gates to distant planets, <b>minerals</b> on buildings and fleets, and ${tech ? "<b>science</b> on technology" : "all three on wonders"}.`,
        "Try a trade under <b>Deals</b> if you’re short on something. The big button on the map tells you what you can do next."]] as HelpPart,
      ...(tech ? [[TECH_PAGE, []] as HelpPart] : []),
      ["Fleets", ["A fleet has two jobs. Tap a planet and use + to send one.", "<b>With you</b> it gives 1 Power. When you win it stays there as a guard, and when you lose it is gone.", "<b>On your own planet</b> it is a guard and gives 1 Defence, also when you are away. Red swords on the map show which of your planets somebody can attack."]] as HelpPart] : []),
    ["Flying", ["Tap <b>Fly</b> to fly over the map in your own small rocket. Drag to steer, or hold the mouse where you want to go. Tap Boost twice to roll.", "Close to a planet you can do everything that you can do on the map. Land on your own planet, or dock at the ship of a friend.", "Tap <b>Ship</b> to walk around in your own ship. The star map on the bridge brings you back here, and from the captain's chair you fly."]],
    ["The last battle", ["Tap your fleet, then tap a flight time to send ships. A red time means they may arrive too late. The symbol beside a fleet total shows its most common ship. When space is tight you see your fleet or the largest one. Coloured dots show other fleets. Tap a planet to see them all. Darts beat bombers, bombers beat tanks, tanks beat darts.", "Planets give crowns all the time. The black hole eats planets with striped rings. When the alarm sounds, tap Find and choose an EXIT.", HOLD]]];
}
let menuKey = "";
function updateMenu(): void {
  const c = content!, pairs = !!c.levels[state.level]?.pairs, eco = !!c.modes[state.mode]?.economy, lobby = state.phase === "lobby", self = state.players.get(me)!, others = [...state.players].filter(([id, p]) => id !== me && !p.bot).map(([id, p]) => [id, p.name, p.partner] as const);
  const { expert, turnTimer, choose, think, without, bigGames } = c.world.main, mode = c.modes[state.mode], turns = Number(mode?.turns ?? 6), tech = eco && !!mode?.tech, leaders = eco && !!mode?.leaders;
  const masterpiece = seen?.war.rules.star.masterpiece;
  const key = JSON.stringify([hintsNow(), pairs, eco, lobby, others, self.partner, self.host, state.old, expert, turnTimer, choose, think, without, bigGames, mode, masterpiece]);
  if (key === menuKey) return;
  menuKey = key;
  expertSwitch.classList.toggle("on", expert);
  expertSwitch.setAttribute("aria-pressed", String(expert));
  setText(expertLabel, expert ? "Expert bots on" : "Expert bots off");
  if (!battle) {
    if (mode) gamesWindow?.update({ without, bigGames, turns }, { setup: mode, id: state.mode, name: mode.name, lobby });
    if (lobby && self.host && played && played !== state.mode && state.mode === "own") gamesWindow?.open();
    played = state.mode;
    timerSwitch.classList.toggle("on", turnTimer);
    timerSwitch.setAttribute("aria-pressed", String(turnTimer));
    setText(timerLabel, turnTimer ? "Turn timer on" : "Turn timer off");
    setText(timerHint, turnTimer ? `Up to ${choose + (eco ? think : 0)} seconds to plan in multiplayer. Everyone can finish early.`
      : "Play starts when everyone picks a planet and taps End turn.");
  }
  help?.set(explain(eco, pairs, tech, leaders).map(([t, all]): HelpPart => [t, all.map(picks)])); if (!battle) shortHelp(eco, masterpiece);
  partners.replaceChildren(...(pairs && lobby ? [el("h2", {}, "Your partner"), el("div", { className: "chips" }, ...others.map(([id, name, wish]) => el("button", { className: self.partner === id ? "on" : "", onclick: () => send({ k: "partner", id: self.partner === id ? "" : id }) }, name, ...(wish === me ? [" ❤️"] : [])))), el("p", { className: "note" }, others.length ? "Pick each other. Whoever is left over gets somebody at random, or a bot." : "Nobody else is here yet.")] : []));
  revive.replaceChildren(...(lobby && state.old && self.host ? [el("h2", {}, "The war before this one"), el("button", { className: "line", onclick: () => send({ k: "revive" }) }, el("b", {}, "Go on with it"), el("span", {}, `Somebody stopped it in ${state.old}.`))] : []));
}

// ---------------------------------------------------------------- names and numbers on the map

const coach = new Coach();
/** When you took your first planet, while you practise. */
let took = 0;
/** The first time: first your ship, and then the planet right next to it. */
function guideThem(): void {
  const s = side(), going = front?.moves.some((m) => m.side === s);
  if (!lesson) {
    const tip = stage === "finale" && front && !watch && !omen.on && !flight.helm.on && !document.querySelector("dialog[open]") && !menu?.visible && rulesBox?.hidden !== false ? firstOrders(front, s, sent, selected, lastLaunch) : null;
    if (!tip) return coach.show("", null);
    const picked = selected === tip.from, i = mapIndex(picked ? tip.to : tip.from), at = view.screen(i), tap = tapWord();
    return coach.show(picked ? tip.text : `${tap} your ${front!.nodes[tip.from].home ? "ship" : "planet"}`, { x: at.x, y: at.y, r: view.sizeOf(i) }, picked ? view.screen(mapIndex(tip.from)) : undefined);
  }
  if (stage !== "finale") return coach.show("", null);
  // What it was for. After that you are on your own.
  if (lesson.got) { const i = mapIndex(lesson.sim.first), at = view.screen(i); took ||= last; return coach.show("Now it gives you crowns!", last - took < 4500 && front?.nodes[lesson.sim.first].owner === s ? { x: at.x, y: at.y, r: view.sizeOf(i) } : null); }
  if (going) return coach.show("", null);
  const { ship, first } = lesson.sim, picked = selected === ship, i = mapIndex(picked ? first : ship), at = view.screen(i);
  coach.show(picked ? "Now this planet" : `${tapWord()} your ship`, { x: at.x, y: at.y, r: view.sizeOf(i) });
}
const names = new Labels(labels);
const ORBIT = 1.5;
function drawLabels(dt: number): void {
  if (!seen) { names.clear(); return; }
  const w = seen.war, big = rules().big, all = colors(), s = side(), near = canChoose() ? new Set(rules().reach(s)) : null, count = (list: Record<string, number>, i: number) => Object.values(list).filter((x) => x === i).length, tags: Tag[] = [];
  const compact = !!front && view.laneWidth < (watch ? 116 : 90), away = view.far > 0.35, tight = small() && view.laneWidth < 150 && !front, discs: Disc[] = [];
  for (const p of view.places()) { const at = view.screen(p.i); if (at.z < 1) discs.push({ i: p.i, x: at.x, y: at.y, r: view.sizeOf(p.i) }); }
  const add = (i: number, t: Omit<Tag, "x" | "y" | "r">, r = ORBIT, up = 0) => { const p = view.screen(i, up), size = view.sizeOf(i); if (flight.helm.on ? flight.helm.far(i) || view.behind(i) : view.far < 0.3 && view.behind(i)) return; if (flight.helm.on && flight.helm.seen === i) return; tags.push({ ...t, x: p.x, y: p.y, r: (size > 90 ? 1.08 : r) * size, hidden: p.z > 1 || t.hidden || (!t.fixed && discs.some((o) => o.i !== i && o.r > size * 1.15 && Math.hypot(o.x - p.x, o.y - p.y) < o.r * 0.96)), disc: i, over: !t.fixed && !front && size > 90 }); };
  // How many fleets of each side are above a planet. From close by you can see them yourself, and your own follow your orders at once.
  const fleets = (i: number): [number, number][] => (front || !w.rules.economy ? [] : w.sides.map((x, k) => [k, (k === s && canChoose() ? myTurn().c.state.sides[k].orders : x.fleets).filter((f) => (f < 0 ? -1 - k : f) === i).length] as [number, number]).filter(([k, n]) => n && (k === s || away || flight.helm.on)));
  // On a phone only what you have and what you can reach has a number. The rest says whose it is.
  const reach = compact && upright() && s >= 0 ? new Set(front!.nodes.flatMap((v, i) => (sizeOf(v.armies[s]) >= 1 ? [i, ...v.next] : []))) : null;
  const ships = (list: [number, number][], own = -1, guards = -1) => list.map(([k, n]) => { const e = el("i", { className: `ships${k === guards ? " guards" : ""}` }, ...(k === own ? [] : [emblem(all[k])]), icon(k === guards ? "shield" : "fleet"), String(n)); e.style.background = all[k]; return e; });
  // How the fights of the last turn ended, until you choose again.
  const who = (k: number) => (k === s ? "You" : w.sides[k].people.map((id) => seen!.people[id].name).join(" & ")), exposed = canChoose() && !front ? myTurn().danger : null;
  const fought = !front && (stage === "result" || (stage === "choose" && mine.planet < 0)) && !reveal.running ? w.fights ?? [] : [];
  w.planets.forEach((p, i) => {
    const f = front?.nodes[i];
    if (f) {
      if (f.gone || stage === "over") return;
      const armies = Object.entries(f.armies).map(([k, a]) => ({ ...fleet(a), color: all[+k], mine: +k === s, brave: brave(front, +k) })).filter((a) => a.total);
      const far = !!reach && !reach.has(i);
      if (armies.length) add(i, { id: `p${i}`, key: JSON.stringify(far ? armies.map((a) => a.color) : [armies, compact]), build: () => (far ? [el("span", { className: "rivals" }, ...armies.map((a) => chip(a.color)))] : fleetMarks(armies, compact)), cls: "fleets", rank: armies.some((a) => a.mine) ? 60 : 40 }, 1.7);
      return;
    }
    // From far a planet says what you play there and how many fleets it has. The rest is for the one you point at, and for close by.
    const open = near?.has(i) ?? false, busy = (stage === "bell" || stage === "play") && w.host === i, chosen = mine.planet === i && stage === "choose", go = stage === "choose" ? 0 : count(seen!.choices, i), here = fleets(i), own = p.owner >= 0 ? all[p.owner] : "", asked = selected === i || hover === i, more = asked || !away, named = !tight || open || asked || chosen || busy;
      const guest = !w.rules.economy || p.owner >= 0 ? "" : p.hidden ? "eye" : p.guest === "natives" ? "heart" : p.guest ? "shield" : "", comet = w.comet === i && stage === "choose", risk = !!exposed?.has(i), bare = risk && !chosen && !here.some(([k]) => k === s), fight = fought.find((x) => x.planet === i), told = fight ? fightWords(fight, s, who).sum : "", along = chosen && p.owner !== s ? here.find(([k]) => k === s)?.[1] ?? 0 : 0, to = chosen && mine.plan === "dayoff" ? "day off" : p.owner === s ? "you stay here" : `you go here${along ? ` with ${along}` : ""}`;
    add(i, { id: `p${i}`, key: JSON.stringify([big || p.game, go, p.dark, chosen, chosen && to, own, here, more, named, guest, comet, p.find, risk, bare, told]), keep: chosen, cls: `${near && !open && p.owner !== s && !asked ? "far" : ""}${open ? " open" : ""}${busy ? " busy" : ""}${p.dark ? " dark" : ""}${asked ? " asked" : ""}`, rank: (busy ? 50 : 0) + (chosen ? 200 : 0) + (told ? 15 : 0) + (asked ? 70 : 0) + (open ? 20 : 0) + (p.owner === s ? 12 : 0) + go, build: () => {
      const name = el("b", { className: own ? "own" : "" }, planetName(i)); if (own) name.style.setProperty("--own", own);
      return [...(p.dark ? [] : [gameIcon(big || p.game)]), ...(named ? [name] : []), ...(more && w.rules.economy ? [el("span", { className: "res" }, icon(p.kind), ...(p.find ? [icon(FIND_ICONS[p.find])] : []))] : []), ...(guest && (more || open || guest !== "eye") ? [icon(guest)] : []), ...(comet ? [icon("comet")] : []), ...ships(along ? here.filter(([k]) => k !== s) : here, -1, p.owner), ...(risk ? [icon("swords")] : []), ...(p.dark && named ? [el("em", {}, "closed")] : []), ...(chosen ? [el("em", { className: "going" }, to)] : bare && named && (asked || !told) ? [el("em", { className: "risky" }, asked || !tight ? "Can be attacked" : "No guards")] : []), ...(told ? [el("em", { className: "told" }, told)] : []), ...(go && stage !== "result" ? [el("em", {}, `${go} ${go === 1 ? "goes" : "go"} here`)] : [])];
    } });
  });
  w.sides.forEach((x, i) => {
    const a = front?.nodes[w.planets.length + i]?.armies[i], army = a && fleet(a), name = x.people.map((id) => (id === me ? "You" : seen!.people[id].name)).join(" & "), here = fleets(-1 - i);
    if (stage === "over" && !watch) return;
    const hide = (compact && i !== s && (name.length > 6 || w.sides.length > 8)) || (tight && i !== s);
    add(-1 - i, { id: `h${i}`, key: JSON.stringify([name, army, all[i], hide, here, brave(front, i), !!reach && i !== s]), cls: "home", rank: i === s ? 45 : 10, build: () => {
      const b = el("b", { className: "own" }, emblem(all[i]), name); b.style.setProperty("--own", all[i]);
      if (reach && i !== s) return [el("span", { className: "rivals" }, chip(all[i]))];
      return [...(army?.total ? [badge(army, all[i], hide, brave(front, i))] : []), ...(hide && army?.total ? [] : [b]), ...ships(here, i)];
    } }, 1.2);
  });
  // On your own arrow: how many fleets go with you.
  if (canChoose() && !front && !flight.helm.on && mine.planet >= 0 && w.planets[mine.planet].owner !== s) {
    const n = myTurn().c.state.sides[s].orders.filter((to) => to === mine.planet).length, at = view.halfway(-1 - s, mine.planet);
    if (n) tags.push({ id: "with", key: `${n}${all[s]}`, x: at.x, y: at.y, r: 0, rank: 190, fixed: true, hidden: at.z > 1, cls: "with", build: () => { const e = el("i", {}, icon("fleet"), String(n)); e.style.background = all[s]; return [e]; } });
  }
  // Point at the actual tap targets, even when a fleet badge is offset or a planet is empty.
  const escape = danger?.fleets.find((f) => f.at === selected && f.exits.length);
  for (const risk of danger?.fleets ?? []) {
    // A neighbouring endangered fleet may already have a numbered route on it.
    if (!arrivals.has(risk.at) || flight.helm.on) add(mapIndex(risk.at), {
      id: `m${risk.at}`, key: "risk", build: () => ["!"], cls: "risk", rank: 100, fixed: true,
    }, 0);
  }
  // How long your own planets are still safe: a ring that runs out.
  if (front?.shield && stage === "finale" && front.pause <= 0) w.planets.forEach((_, i) => {
    if (front!.nodes[i].owner !== s || arrivals.has(i)) return;
    const n = Math.ceil(front!.shield!);
    add(i, { id: `s${i}`, key: `shield.${n}`, rank: 95, fixed: true, cls: "shielded", build: () => { const e = el("i", {}, icon("shield"), String(n)); e.style.setProperty("--k", (front!.shield! / SHIELD).toFixed(3)); return [e]; } }, 0);
  });
  if (!flight.helm.on) {
    let index = 0;
    for (const [i, { seconds, late }] of arrivals) {
      const key = digits[index++], exit = escape?.exits.includes(i);
      add(mapIndex(i), { id: `eta${i}`, key: `${key}.${seconds}.${exit}.${padOn()}`, build: () => [...(key ? [cap(key)] : []), exit ? "EXIT" : `${seconds}s`],
        cls: exit ? "escape" : late ? "arrival late" : "arrival", rank: 90, fixed: true }, 0);
    }
  }
  tags.push(...flight.helm.tags());
  names.draw(tags, discs, dt);
}

// ---------------------------------------------------------------- every frame

function changed(before: Stage | ""): void {
  if (!seen) return;
  if (before === "play" && round.visiting) { tone("reveal", 0.45); buzz(40); }
  const c = rules();
  if (stage !== "play" && stage !== "bell") view.land();
  if (stage === "choose") { selected = -1; mine = { ...mine, planet: -1, orders: [] }; flying = -1; send({ k: "sync" }); if (before) tone("reveal", 0.35); }
  if (stage === "bell" || (stage === "play" && before !== "bell")) { selected = -1; hud.panel = ""; if (!front) view.fly(seen, seen.choices, (id) => c.sideOf(id), stage === "play"); tone(stage === "bell" ? "bell" : "reveal", 0.6); }
  if (stage === "finale" || stage === "result") selected = lastLaunch = -1;
  if (stage === "finale" && front?.act === 1) sent = 0;
  // Nothing can be picked while the war waits, and the card says who is missing.
  if (stage === "wait") { selected = -1; hud.panel = ""; }
  if (stage === "over") { hud.panel = ""; selected = -1; end = before === "finale" && !matchMedia("(prefers-reduced-motion: reduce)").matches ? performance.now() + (front?.swept ? 2500 : 1900) : 0; if (!end) victory.start(); }
  else if (before === "over") victory.clear();
  if (stage === "result" && before === "play") reveal.start(seen, me); else reveal.stop(view);
  if (stage === "chapter" && before === "result") ceremony.start(seen, { side: side(), colors: colors(), name: (k) => (k === side() ? "You" : seen!.war.sides[k].people.map((id) => seen!.people[id].name).join(" and ")), camera: (k) => { if (k >= 0) view.close(-1 - k); else { fitKey = ""; view.show(); } dirty = true; } }); else ceremony.end();
  whole = false; fitKey = "";
  if (stage !== "finale") { omen.stop(); document.body.classList.toggle("eating", stage === "over" && end > 0); }
  if (stage === "over" && end) {
    const w = front?.swept ? front.winner : -1, many = w === side() && !watch || (seen.war.sides[w]?.people.length ?? 0) > 1;
    if (w < 0) omen.say("Time is up!", "", 1.8, "next"); else { omen.say(`${w === side() && !watch ? "You" : seen.war.sides[w].people.map((id) => seen!.people[id].name).join(" and ")} ${many ? "hold" : "holds"} everything!`, "That wins the battle", 2.4, "next"); view.triumph(w); }
    view.finish(); tone("bell", 0.7); tone("gulp", 0.8); buzz(120); }
  if (stage === "bell") bell.start(seen, Math.max(1, ticks()), !!front); else if (stage !== "play") bell.end();
}
/** What the camera shows: the whole map between the panels, as big as it can be. Only when planets would be too small for a finger it starts at your own. */
function aim(): void {
  // The menu hides the HUD. Its zero-sized dock would put the map above the screen.
  if (!seen || stage === "over" || menu?.visible || reveal.running || ceremony.on || round.frame || flight.helm.on || (stage === "play" && !front)) return;
  const s = side(), key = JSON.stringify([innerWidth, innerHeight, stage, front?.act, seen.war.planets.length, folded(), $("sides").offsetHeight > 0]);
  if (key === fitKey) return;
  fitKey = key;
  const tiny = small(), asked = selected >= 0;
  view.walls = wallsNow(!watch && asked ? ["card"] : []);
  view.room = tiny ? { side: 15, low: 15 } : { side: 40, low: 22 };
  // In the small window there is nothing next to the map. Your ship is on the left, or below.
  if (lesson) { view.walls = []; view.room = { side: 30, low: 30 }; view.swing = innerHeight > innerWidth * 1.15 ? Math.PI / 2 : -Math.PI / 2; return view.show(); }
  // Reserve room for the fleet controls before the first tap, so targets stay put.
  if (upright() && !watch && stage === "finale") {
    const space = 226;
    view.walls.push({ x0: 0, y0: innerHeight - space, x1: innerWidth, y1: innerHeight });
    $("card").style.setProperty("--fleet-space", `${space + 14}px`);
  }
  if (stage === "finale" && !watch) {
    // Keep room for home badges and the tallest command panel even before selection.
    view.room = { side: 22, low: 25 };
    if (upright()) view.walls.push({ x0: 0, y0: 0, x1: innerWidth, y1: 145 });
    if (!upright()) {
      const card = $("card").getBoundingClientRect();
      view.walls.push({ x0: 0, y0: Math.max(48, innerHeight - (tiny ? 275 : 345)), x1: card.right, y1: innerHeight });
    }
  }
  // At the bell the map has the whole screen.
  if (stage === "bell") { view.walls = []; view.room = { side: 20, low: 14 }; }
  // In a battle the map keeps the turn that it got, also when planets are gone. Only another screen can need another one.
  const turned = stage === "finale" ? `${innerWidth} ${innerHeight} ${seen.war.planets.length} ${seen.war.sides.length}` : "";
  if (turned !== turnKey) { turnKey = turned; if (turned) view.widest(); else view.swing = 0; }
  view.show();
  if (tiny && canChoose() && !whole && view.gap() < 40) view.show([...rules().reach(s), ...rules().owned(s), -1 - s]);
}
/** On a small screen the rules of this chapter are one button. They open by themselves once in every chapter. */
let rulesOpen = false, rulesSeen = saved("war-rules");
const ruled = () => !!seen && !front && !watch && stage === "choose" && selected < 0 && flying < 0;
const folded = () => small() && ruled() && !rulesOpen;
const rulesButton = el("button", { className: "rules-button", hidden: true, tip: "The rules now", ariaLabel: "The rules now", onclick: () => { rulesOpen = !rulesOpen; tone("select"); dirty = true; } }, icon("law"));
$("hud").append(rulesButton);
canvas.addEventListener("pointerdown", () => { if (rulesOpen) { rulesOpen = false; dirty = true; } });
const lens = el("button", { className: "lens", onclick: () => look(selected) }); lens.innerHTML = `<svg viewBox="0 0 24 24" class="ico"><path fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" d="M15.500 15.500 21 21M10 4a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13z"/></svg>`;
/** The window of a planet never lies on the planet itself: the map moves out from under it, and back when the window closes. */
let pushed = -1;
function uncover(): void {
  const card = $("card");
  if (!seen || front || watch || stage !== "choose" || selected < 0 || selected >= seen.war.planets.length || card.hidden || flight.helm.on || view.closeTo !== null) { if (pushed >= 0 && selected < 0) { fitKey = ""; view.show(); } if (selected < 0) pushed = -1; return; }
  if (pushed === selected) return;
  pushed = selected;
  const b = card.getBoundingClientRect(), p = view.screen(selected), r = view.sizeOf(selected) * 2 + 34;
  if (upright()) { const low = b.top - r - p.y; if (low < 0) view.nudge(0, low); }
  else { const over = b.right + r + 14 - p.x; if (over > 0 && p.y > b.top - r) view.nudge(over, 0); }
}
/** Small things that belong to the map, on panels that others make. */
function fold(): void {
  const chapter = seen ? `${seen.war.chapter}/${seen.war.sides.map((x) => x.people[0]).join()}` : "";
  if (small() && ruled() && seen!.war.twists.length && chapter !== rulesSeen && !round.frame && !$("card").hidden) { rulesSeen = chapter; save("war-rules", chapter); rulesOpen = seen!.war.turn === 1; }
  if (!ruled()) rulesOpen = false;
  document.body.classList.toggle("rules-folded", folded()); rulesButton.hidden = !(small() && ruled() && !$("card").hidden); rulesButton.classList.toggle("on", rulesOpen);
  const head = $("card").querySelector(":scope > header");
  if (head && !front && lens.parentElement !== head) head.append(lens);
  const close = view.closeTo !== null && view.closeTo === selected; lens.classList.toggle("on", close); const label = close ? "Back to the map" : "Look from close by";
  if (lens.ariaLabel !== label) { lens.ariaLabel = label; hint(lens, label); }
}
/** Somebody's head in a window of their colour. */
const headOf = (id: string): HTMLElement => { const e = el("i", { className: "gh-head" }, portrait(face(id), content!.skins[seen!.people[id]?.skin ?? ""])); e.style.setProperty("--c", face(id)); return e; };
let last = performance.now(), pulsed = 0;
const omen = new Omen($("hud"));
/** The words look for a place where they cover the least: first of all not your own ship, then the other ships and the planets. */
omen.room = (w, h) => {
  const W = innerWidth, H = innerHeight, own = -1 - side(), edge = 10, y0 = $("top").getBoundingClientRect().bottom + 12;
  const things = [...view.places()].filter((p) => p.i < 0 || !front?.nodes[p.i]?.gone).map((p) => { const at = view.screen(p.i), r = Math.max(24, view.sizeOf(p.i) * 1.5); return { x0: at.x - r, x1: at.x + r, y0: at.y - r, y1: at.y + r + 22, k: p.i === own ? 5 : 1 }; });
  const hole = view.holeSpot(); things.push({ x0: hole.x - hole.r, x1: hole.x + hole.r, y0: hole.y - hole.r, y1: hole.y + hole.r, k: 2 });
  for (const id of ["card", "sides", "pilot"]) { const b = document.getElementById(id)?.getBoundingClientRect(); if (b?.width) things.push({ x0: b.left, x1: b.right, y0: b.top, y1: b.bottom, k: 4 }); }
  let best = { x: W / 2, y: y0 }, least = Infinity;
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 8; j++) {
    const x = edge + w / 2 + (Math.max(0, W - w - edge * 2) * i) / 6, y = y0 + (Math.max(0, H - h - y0 - edge) * j) / 8;
    let cost = (Math.abs(x - W / 2) / W + (y - y0) / H) * 500;
    for (const t of things) cost += Math.max(0, Math.min(t.x1, x + w / 2 + 6) - Math.max(t.x0, x - w / 2 - 6)) * Math.max(0, Math.min(t.y1, y + h + 6) - Math.max(t.y0, y - 6)) * t.k;
    if (cost < least) { least = cost; best = { x, y }; }
  }
  return best;
};
/** Until when the map stays after the last second, so that everybody sees where it stopped. */
let end = 0;
/** Who was in front in the last act, the last time that it was said. */
let lead = -1;
let owed: Meal | null = null;
/** Who held every planet until the act was over, until that is said. */
let holder = -1;
const spoils = new Spoils($("hud"));
/** The moments of a battle that everybody has to notice: the hole gets hungry, it eats, the next act begins, and the end comes near. */
function herald(was: Front | null, now: Front | null): void {
  if (!was || !now || now.phase === "over" || !seen) return;
  const s = watch ? -1 : side(), who = (k: number) => (k === s ? "You" : seen!.war.sides[k].people.map((id) => seen!.people[id].name).join(" and ")), last = now.act === now.acts;
  const many = (k: number) => k === s || seen!.war.sides[k].people.length > 1, harder = `Your ships hit ${FINALE.brave} times as hard`, turn = turnOf(was, now), next = now.act > was.act;
  const act = () => omen.say(last ? "Final act" : `Act ${now.act}`, brave(now, s) ? harder : `Every planet earns ${now.act} crowns`, 1.7, "next");
  if (!round.frame && !flight.helm.on) for (const l of lootOf(was, now)) { const mine = l.to === s ? 1 : l.from === s ? -1 : 0, a = view.screen(-1 - l.from), b = view.screen(-1 - l.to); spoils.fly({ x: a.x, y: a.y }, { x: b.x, y: b.y }, l.crowns, mine, seen.war.sides.length > 6); if (mine > 0) tone("coin", 0.4); }
  // The words of the countdown stay as long as it runs, see omens().
  if (turn?.k === "begins") { tone("alarm", 0.7); buzz(90); if (brave(now, s)) readyShip(); return; }
  if (turn?.k === "broken") { view.ripple(turn.planet, turn.by >= 0 ? colors()[turn.by] : "#ffffff"); tone("won", 0.6); buzz(60); return omen.say(`${turn.by >= 0 ? who(turn.by) : "Somebody"} took ${planetName(turn.planet)}!`, "The battle goes on", 1.9, "next"); }
  if (turn?.k === "held") holder = turn.side;
  // With a game between the acts the hole waits until the map is back, and so do the words.
  const fresh = meal(was, now, s); if (!next && (fresh || turn)) { owed = fresh; return; }
  const eaten = fresh ?? (next ? owed : null); if (next) owed = null;
  const early = next ? holder : -1; if (next) holder = -1;
  const ate = () => (eaten ? omen.say(eaten.planets === 1 ? "A planet is gone" : `${eaten.planets} planets gone`, mealText(eaten, who), early >= 0 ? 1.7 : 2.7, "hole", act) : act());
  if (early >= 0) { tone("won", 0.5); return omen.say(`${who(early)} held everything`, `So act ${now.act - 1} ended early`, 1.6, "next", ate); }
  if (next) return ate();
  if (was.pause > 0 && now.pause <= 0) return omen.say("Go!", "", 0.8, "next");
  // The countdown says all there is to say.
  if (gripOf(now)) return;
  if (brave(now, s) && planetsOf(was, s)) return omen.say("No planets left", "Your ship can land anywhere now. It hits harder too", 2.2, "hole");
  // Somebody goes past the one in front. In the last act everybody hears it.
  const ahead = now.crowns.reduce((a, c, k) => (c > now.crowns[a] ? k : a), 0);
  if (!last || lesson) lead = -1; else if (lead < 0) lead = ahead;
  else if (ahead !== lead && now.left > 1 && !omen.on && now.crowns[ahead] - now.crowns[lead] > 0.15) { lead = ahead; tone(ahead === s ? "take" : "alarm", 0.6); buzz(50); return omen.say(`${who(ahead)} ${ahead === s ? "take" : "takes"} the lead!`, "", 1.5, "next"); }
  const passed = (left: number) => now.pause <= 0 && was.left > left && now.left <= left;
  if (!last && passed(FINALE.warning)) { const risk = warning(now, now.left, s), ships = risk?.fleets.reduce((a, f) => a + f.ships, 0) ?? 0; if (risk) omen.say("The black hole is hungry", ships ? `Get your ${ships === 1 ? "ship" : `${ships} ships`} off the striped planets` : `${risk.planets === 1 ? "The striped planet is" : `${risk.planets} striped planets are`} next`, 2.4, "hole"); }
  if (last && passed(30)) { const order = now.crowns.map((c, k) => [c, k]).sort((a, b) => b[0] - a[0]), gap = Math.round((order[0][0] - (order[1]?.[0] ?? 0)) * 10) / 10; omen.say("Last 30 seconds", gap ? `${who(order[0][1])} ${order[0][1] === s ? "are" : "is"} ${gap} ${gap === 1 ? "crown" : "crowns"} ahead` : "It is a tie", 2.4, "next"); }
}
view.swallowed = () => { if (!document.hidden && !round.frame) { tone("gulp", 0.8); buzz(60); } };
/** What the countdown says to you. */
function gripWords(g: Grip): { title: string; task: string; extra: string; color: string } {
  const s = watch ? -1 : side(), people = seen!.war.sides[g.side].people, you = g.side === s, many = you || people.length > 1, name = you ? "You" : people.map((id) => seen!.people[id].name).join(" and ");
  return { color: colors()[g.side], title: `${name} ${many ? "hold" : "holds"} everything`, task: you ? "Hold on!" : s < 0 ? "Can anybody take one back?" : "Take one planet back!",
    extra: you ? (g.wins ? "Then you win the battle" : "Then the act ends early") : s >= 0 ? `Your ships hit ${FINALE.brave} times as hard` : g.wins ? `Or ${name} ${many ? "win" : "wins"} the battle` : "Or the act ends early" };
}
/** Every frame: the number in the hole, and room to see it eat. */
function omens(now: number): void {
  omen.update(now);
  // After the last look at the map it counts down in the middle.
  if (soon() && front && stage === "finale" && !menu?.visible) { const n = state.practice !== PRACTICE.on && state.timer <= COUNT ? Math.ceil(state.timer) : -1; if (omen.count(n, n > 0 ? { ...view.holeSpot(), r: 60 } : null, true) && !document.hidden) { tone("tick", 0.5); view.beat(); } return; }
  document.body.classList.toggle("eating", end > 0 || stage === "finale" && !!front && front.pause > 0 && view.eating);
  const grip = stage === "finale" && !menu?.visible && !round.frame ? gripOf(front) : null;
  if (omen.grip(grip, grip && gripWords(grip), FINALE.grip, flight.helm.on ? { x: innerWidth / 2, y: innerHeight * 0.42, r: 30 } : view.holeSpot()) && !document.hidden) { tone("gulp", grip!.left <= 5 ? 0.6 : 0.35); view.beat(); if (grip!.left <= 5) buzz(35); 
    // The planets next to your ship pulse, as long as you have ships there to send.
    const home = watch ? undefined : front!.nodes.find((v) => v.home && v.owner === side()); if (home && Math.ceil(grip!.left) % 2 === 0 && sizeOf(home.armies[side()]) >= 5) { const ways = waysBack(front, side()); for (const i of home.next) if (ways.has(i)) view.ripple(i, colors()[side()]); }
  }
  if (grip) return;
  const on = stage === "finale" && front && front.phase === "map" && front.pause <= 0 && !flight.helm.on && !menu?.visible, last = !!front && front.act === front.acts, from = last ? 10 : 5;
  if (omen.count(on && ticks() <= from ? ticks() : -1, on && ticks() <= from ? view.holeSpot() : null, last) && last && ticks() <= 3 && !document.hidden) { tone("gulp", 0.5); view.beat(); buzz(30); }
}
/** The card next to the window. The words before the battle itself begin with the same goal. */
const lessonCard = (touch: boolean) => ({ name: "Last Battle", icon: '<circle cx="12" cy="12" r="6.500"/><path d="M19.500 7.500c2.600 0 4 .6 4 1.700 0 2.700-6.300 7.300-13 9.300-5.500 1.600-10 1.500-10-.7 0-1.300 1.600-3 4.200-4.700l.5 1.800c-1.300.9-2 1.700-2 2.100.8.800 4 .5 7.600-.6 5.500-1.700 10.200-4.700 10.700-6.500-.3-.4-1-.6-2-.6z" opacity=".75"/>',
  goal: `${BATTLE_GOAL}!`, about: "", tip: `${touch ? "Tap" : tapWord()} your ship, and then the planet next to it.`, colors: ["#3a3fb0", "#1a1250", "#ffc94d"] as [string, string, string] });
/** Before a battle, while everybody looks at the map. */
const soon = (): boolean => !lesson && state.phase === "countdown";
/** The rules of the lesson run here, at their own pace, and the card next to the window says what to do. */
function rehearse(dt: number): void {
  for (owedTime = Math.min(0.1, owedTime + dt); owedTime >= 1 / TICK_RATE; owedTime -= 1 / TICK_RATE) practice.step(orders.shift() ?? {}, 1 / TICK_RATE);
  const touch = document.body.classList.contains("touch"), click = padOn() ? "Left click" : "Click";
  showPractice({ phase: "practice", timer: state.timer, me, touch, card: lessonCard(touch), people: [], heads: new Map(), actions: touch ? [{ label: "Tap", key: "", how: "Your ship", sign: "launch" }, { label: "Tap", key: "", how: "Then the planet", sign: "aim" }] : [{ label: "", key: click, how: "Your ship", sign: "launch" }, { label: "", key: click, how: "Then the planet", sign: "aim" }] });
}
function frame(now: number): void {
  requestAnimationFrame(frame);
  // The other game has the screen, so it also gets the graphics card.
  if (!round.covers) view.pace(now - last);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (session) { if (!session.update(admin!, { content: (c) => { content = c; dirty = true; }, phase: () => { dirty = true; } })) return; }
  else { if (!state.content || state.content === "{}") return; if (!content) { content = JSON.parse(state.content) as Content; speaker.volume = volume.value = content.view.main.volume; } }
  // The door of a ship may still be closing.
  if (session && (lesson || (!round.frame && !flight.moving))) lesson = practice.update();
  if (lesson) rehearse(dt);
  const live = lesson?.sim.state ?? state;
  if (live.war !== warText) {
    warText = live.war;
    seen = warText ? JSON.parse(warText) as Seen : null;
    if (!seen) {
      // A host can reopen the lobby mid-reveal. Stop projecting routes before clearing their planets.
      bell.stop(); reveal.stop(view); ceremony.end(); omen.stop(); spoils.clear();
      victory.clear(); view.clear(); front = null; frontText = ""; stage = ""; hud.panel = ""; fitKey = "";
    }
    dirty = true;
  }
  if (live.front !== frontText) { frontText = live.front; const before = front; front = frontText ? JSON.parse(frontText) as Front : null; if (front && soon()) front.pause = Math.max(0.1, state.timer); dirty = true; if (front && stage === "finale") { if (front.pause > 0) selected = lastLaunch = -1; else if (front.nodes[selected]?.gone) selected = -1; } if (stage === "finale" || seen?.stage === "finale") herald(before, front); }
  const next = seen?.stage ?? "";
  if (next !== "finale" && guide.open) guide.close();
  if (next !== stage) { const before = stage; stage = next; changed(before); }
  if (visitingPrizes(stage === "over")) return;
  if (content) flight.update(dt);
  showRound();
  // The planet and the big name stay until the game has something to show.
  if (stage === "play" && !round.waits) { if (round.frame) bell.stop(); else bell.end(); }
  visit.update(ticks(), 0, seen?.are ?? 0, stage === "wait" ? seen?.need : 0);
  if (round.visiting && seen) {
    shortVisit.hidden = breather();
    if (!shortVisit.hidden) {
      const { warn, bell: ring } = content!.world.main, left = ticks(), open = mine.planet < 0, time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
      setText(waitingFor, stage === "choose" ? (open ? (left >= 0 && left <= warn ? `Back to the map in ${Math.max(0, left - ring)}` : "Where to this turn?") : mine.plan === "dayoff" ? "Your day off" : `You go to ${planetName(mine.planet)}`) : stage === "result" ? "The game is over" : stage === "twist" ? "Somebody picks a new rule" : gameName(seen.round?.game ?? ""));
      setText(returnWhen, stage !== "choose" ? (stage === "play" ? "You play the next one" : "See it on the map")
        : open ? (left < 0 ? "Pick a planet on the map" : left > warn ? `Pick a planet · ${time}` : "You still have to pick a planet")
          : left < 0 ? "Your ship is open until the bell" : left > ring ? `The game begins in ${time} at the latest` : `The game begins in ${left}`);
      if (stage === "choose" && left >= 0 && left <= warn) $("visit").classList.add("soon");
    }
    aboardReady.hidden = stage !== "chapter" && stage !== "result";
    if (!aboardReady.hidden) {
      const ready = seen.go.includes(me);
      aboardReady.disabled = ready;
      setText(aboardReady, `${ready ? "Ready" : "Go on"} · ${readyCount(seen)}/${seen.are}`);
    }
  }
  if (stage === "chapter" && ticks() > 0 && ticks() <= 10 && lastTick > 10) { tone("bell", 0.6); buzz(40); }
  if (ticks() !== lastTick) { lastTick = ticks(); dirty = true; if (stage === "choose" && lastTick === content!.world.main.warn && mine.planet < 0 && side() >= 0) { tone("bell", 0.4); buzz(40); } if (near() >= 0 && stage === "choose" && !round.frame) { tone(rang ? "tick" : "bell", 0.5); rang = true; if (mine.planet < 0 && side() >= 0) buzz(40); } else if (near() < 0) rang = false; }
  document.body.classList.toggle("war", !!seen); document.body.classList.toggle("fight", stage === "finale");
  if (session) { updateMenu(); menu!.update(state as never, content as never, me); }
  if (end && now >= end) { end = 0; dirty = true; document.body.classList.remove("eating"); if (stage === "over") victory.start(); }
  // The last ten seconds of a battle have the tune of the last ten seconds of a turn.
  const close = stage === "finale" && !!front && front.act === front.acts && front.pause <= 0 && ticks() >= 0 && ticks() <= 10;
  const grip = stage === "finale" ? gripOf(front) : null, tight = grip && grip.left <= 10 ? Math.ceil(grip.left) : close && !grip ? ticks() : -1;
 // The choices are open now: every planet that is really attacked pulses.
  if (stage === "bell" && seen && !front && now - pulsed > 1100) { pulsed = now; const c = rules(), hit = new Set(Object.entries(seen.choices).filter(([id, i]) => seen!.war.planets[i].owner >= 0 && seen!.war.planets[i].owner !== c.sideOf(id)).map(([, i]) => i)); for (const i of hit) view.ripple(i, "#ff4a3d"); }
  music.update(stage === "choose" || tight >= 0, tight >= 0 ? tight : near(), musicOn && roundMusic.allowed() && !round.frame && !story.open, stage === "over" && victory.won);
  if (dirty) {
    danger = warning(stage === "finale" ? front : null, ticks(), watch ? -1 : side());
    const cue = holeSound.update(front, ticks(), danger);
    if (cue && !document.hidden && !round.frame) {
      tone(cue, cue === "tick" ? 0.46 : 0.6);
      if (cue === "alarm") buzz(70);
    }
  }
  goal.update(seen, me, round.frame, now);
  firstTurnHelp();
  // An open menu stops the war when nobody else plays.
  const hold = !!seen && !watch && (!!menu?.visible || rulesBox?.hidden === false); if (hold !== holding) { holding = hold; send({ k: "hold", on: hold }); }
  if (round.covers) return;
  // The very first turn of a war starts with a flight to your home.
  if (seen && stage === "choose" && seen.war.chapter === 1 && seen.war.turn === 1 && side() >= 0 && !watch && !front && rulesBox?.hidden && !round.visiting && !flight.helm.on) {
    const key = `${seen.war.sides.map((x) => x.people[0]).join()}/${seen.war.planets.map((x) => x.game).join()}`;
    if (key !== opened) { opened = key; save("war-opening", key); if (mine.planet < 0) opening.start(side(), rules().reach(side())); }
  }
  if (stage !== "choose") opening.stop(); else opening.update(dt);
  bell.update(dt, !round.visiting && !flight.moving);
  if (seen && reveal.running) {
    reveal.wait = flight.moving || !!round.frame;
    if (reveal.update(view, { color: (k) => colors()[k], name: (k) => (k === side() ? "You" : seen!.war.sides[k].people.map((id) => seen!.people[id].name).join(" and ")), head: headOf }, dt)) { dirty = true; fitKey = ""; }
  }
  if (ceremony.on) { ceremony.update(dt); if (!ceremony.on) dirty = true; }
  hud.hold = reveal.running || ceremony.on || opening.on || !!rulesBox?.matches(".short:not([hidden])");
  if (seen && dirty) {
    dirty = false;
    const s = side(), eager = canChoose();
    arrivals = stage === "finale" ? targets() : new Map();
    view.later = stage === "bell" || stage === "play";
    view.update(reveal.veil(seen), front, colors(), content!.skins, Object.fromEntries(Object.keys(seen.people).map((id) => [id, face(id)])), { side: s, danger: new Set(eager ? myTurn().danger.keys() : []), reach: eager ? new Set(flying >= 0 ? posts() : rules().reach(s)) : stage === "finale" && !watch ? waysBack(front, s) : new Set(), mine: eager ? mine.planet : -1, selected, hover, targets: new Set(arrivals.keys()), routes: eager ? [...(mine.planet >= 0 ? [{ from: -1 - s, to: mine.planet, you: true }] : []), ...seen.war.sides[s].fleets.flatMap((at, k) => { const to = mine.orders[k] ?? at; return to === at ? [] : [{ from: at < 0 ? -1 - s : at, to: to < 0 ? -1 - s : to, you: false }]; })] : [] });
    if (stage === "over" && front && !end) victory.update(seen, front, battle, me, watch, isHost(), face, content!.skins);
    hud.update({ seen, front, mine, me, side: s, clock: ticks(), colors: colors(), selected, share, watch, warn: content!.world.main.warn ?? 20, bell: content!.world.main.bell, battle, fleet: flying, host: isHost(), begin: soon() ? { go: state.practice !== PRACTICE.over && state.timer > COUNT } : null }, danger);
    fold(); uncover();
  }
  if (seen && (stage === "over" || story.open)) story.update(taleOf({ seen, front, mine, me, side: side(), clock: ticks(), colors: colors(), selected, share, watch, warn: 20, bell: 10, battle, fleet: flying, host: isHost() }, headOf), isHost());
  else if (!seen && story.open) { story.open = false; $("story").hidden = true; document.body.classList.remove("story"); }
  if (!seen && watch) hud.idle(battle ? "Last Battle" : "War", state.winner);
  aim();
  television?.update(seen, front, ticks(), now, dt, fingers.size > 0);
  if (!victory.root.hidden && !story.open && !menu?.visible) { victory.frame(dt); if (!victory.covers) view.render(dt); return; }
  view.render(dt); omens(now);
  drawLabels(dt); guideThem();
}
// ---------------------------------------------------------------- a controller

// The ring clicks on the map like a mouse. At the helm the stick steers, and the arrows still go through the buttons.
const buttons = (): void => padKeys("war", [...pointKeys().map(([what, key, b]) => [key === "Equal" ? "Zoom in, boost" : what, key, b] as [string, string, number]),
  ["Next fleet, big button", "Space", 3], ["Fly, back to the map", "KeyV", 2], ["Half or all, honk", "Comma", 4], ["Fleet in danger, wave", "KeyF", 5], ["Home ship, roll", "KeyR", 10], ["Whole map", "KeyC", 11]]);
buttons(); addEventListener("pad-on", () => { buttons(); touching(false); dirty = true; });
/** Nothing else is in front of the map. */
const open_ = (): boolean => !!seen && !menu?.visible && !openPane() && !round.frame && !reveal.running && !flight.moving && !document.body.classList.contains("console");
/** The planets and ships that can be chosen now. Where you can go pulls the most. */
function spots(): Spot[] {
  const homes = breather() || canChoose() || stage === "finale", near = canChoose() ? new Set(rules().reach(side())) : null, out: Spot[] = [];
  for (const { i } of view.places()) {
    if (i < 0 && !homes || front?.nodes[i]?.gone) continue;
    const p = view.screen(i, 0), k = i < 0 ? seen!.war.planets.length - 1 - i : i, good = arrivals.has(k) || near?.has(i) || !!front?.nodes[k]?.armies[side()];
    if (p.z < 1) out.push({ id: i, x: p.x, y: p.y, pull: Math.max(good ? 74 : 44, view.sizeOf(i) * 1.4) });
  }
  return out;
}
const front_ = (): HTMLElement | null => (guide.open ? guide : story.open ? $("story") : !victory.root.hidden ? victory.root : ceremony.on ? $("ceremony") : hud.panel ? $("panel") : null);
const ring = watch ? null : new PadPointer({
  canvas, spots, hud: "#hud", on: open_, window: front_, busy: () => flight.helm.on,
  map: () => !["bell", "play"].includes(stage), drag: (x0, y0, x1, y1) => view.drag(x0, y0, x1, y1), zoom: (by, x, y) => view.zoom(by, x, y),
  aiming: () => flying >= 0 || stage === "finale" && selected >= 0,
  back: () => {
    dirty = true;
    if (guide.open) guide.close(); else if (story.open) $("story").querySelector<HTMLElement>("nav .main")?.click(); else if (ceremony.on) document.querySelector<HTMLElement>("#ceremony .cy-skip")?.click(); else if (!victory.root.hidden) return; else if (hud.panel) hud.panel = "";
    else if (flight.helm.on) flight.helm.stop(); else if (flying >= 0) flying = -1; else if (selected >= 0) select(-1); else if (view.zoomed) view.away();
  },
});
addEventListener("keydown", (e) => {
  // Only what comes from pad.ts. Real keys do what they always did.
  if (e.isTrusted || !padOn() || !seen || watch || menu?.visible || openPane() || round.frame || (e.target as HTMLElement).matches?.("input, textarea, select")) return;
  // Everybody can go on to the next part of what a round changed.
  if (reveal.running) { if (e.code === "MouseLeft" || e.code === "Space") document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse", pointerId: 78 })); return; }
  if (front_()) return;
  if (stage !== "finale" && e.code === "KeyV") { if (flight.helm.on) flight.helm.stop(); else flight.fly(); }
  if (flight.helm.on) return;
  if (stage !== "finale" && e.code === "KeyC") { view.show(); whole = true; dirty = true; }
  if (e.code === "Space" && (stage !== "finale" || (front?.pause ?? 0) > 0)) for (const at of ["#card .go-there", "#card .main", "#turn .step:not(.done)"]) { const b = document.querySelector<HTMLButtonElement>(`${at}:enabled`); if (b?.offsetWidth) { b.click(); break; } }
});
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { war: { lesson: () => lesson, room, state, view, menu, hud, send, tap, flight, seen: () => seen, front: () => front, mine: () => mine, side, stage: () => stage, reach: () => rules().reach(side()), round: () => round.frame } });
