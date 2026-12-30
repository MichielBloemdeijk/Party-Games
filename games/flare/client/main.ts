import * as THREE from "three";
import { Admin } from "../../../core/client/admin.ts";
import { colorOf, teams } from "../../../core/client/character.ts";
import { buzz } from "../../../core/client/feel.ts";
import { Session, saved, startSound } from "../../../core/client/session.ts";
import { Practice } from "../../../core/client/practice.ts";
import { pointed } from "../../../core/client/frame.ts";
import { TICK_RATE } from "../../../core/shared/config.ts";
import { joinToWatch } from "../../../core/client/long.ts";
import { Menu, type MenuContent } from "../../../core/client/menu.ts";
import { volume } from "../../../core/client/audio.ts";
import { roundMusic } from "../../../core/client/round-music.ts";
import { loadModels } from "../../../core/client/models.ts";
import { HEX_SIZE, TILES } from "../../../core/shared/hex.ts";
import { store } from "../library.ts";
import { lessonOf } from "../practice.ts";
import { LAND, SIZE, buildGalaxy, distance, isOpen } from "../map.ts";
import { BUILD, WRECK, costOf, covered, fleetUpkeep, freePlanets, friends, isShip, linked, MAX_SHIP, powerCache, powered, reach, reasons, shopFor, sites, type Buildable, type Cells, type Order, type Why, type World } from "../rules.ts";
import type { CampaignOrder, Mine } from "../campaign-sim.ts";
import type { FlareState, Fx, Plan } from "../schema.ts";
import type { Content, LevelDef } from "../spec.ts";
import { forecast, options, threats, walls, type Forecast } from "../forecast.ts";
import { DOUBT, burnReach, fireOf, targets, tuned } from "../suns.ts";
import type { CardId } from "../spec.ts";
import { CARDS, SKIN_IDS } from "../spec.ts";
import type { Arrow } from "./arrows.ts";
import { Coach } from "./coach.ts";
import { MARK } from "./fields.ts";
import { Tale } from "./tale.ts";
import { Replay, heatOf, type Known } from "./replay.ts";
import { CampaignScreen } from "./campaign.ts";
import { CAMPAIGN_HELP } from "./campaign-hud.ts";
import { FlareMusic, SPACE, sceneOf } from "./music.ts";
import { SKINS, skinOf } from "./skins/index.ts";
import { FlareHud, standardHelp, sunsHelp, cardText, type Label, clashes } from "./hud.ts";
import { initTones, tone } from "./sounds.ts";
import { X, Z } from "./look.ts";
import { FlareView, type Seen, type Shot } from "./view.ts";
import { Television } from "./television.ts";
import type { HelpPart } from "../../../core/client/help.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { unit } from "../../../core/client/game-bits.ts";
import { hint, hintsNow, padKeys, padOn } from "../../../core/client/pad.ts";
import { PadPointer, pointKeys, type Spot } from "../../../core/client/pad-pointer.ts";
import { openPane } from "../../../core/client/records.ts";
import { el, toast as say } from "../../../core/client/dom.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { teamsSeen } from "../../../core/shared/split.ts";

/** A line of words. It says what went wrong, or what something does the first time, and never stays when a film starts. */
/** One voice at a time: while the first turn is explained, nothing else speaks. */
const toast = (text: string): void => { if (!replay.active && !coach.speaks) say(text); };
const canvas = document.getElementById("game") as HTMLCanvasElement, banner = document.getElementById("banner")!;
banner.textContent = "Loading…";
await loadModels();
const watch = new URLSearchParams(location.search).has("watch");
const session = watch ? null : await Session.join<FlareState, Content>("flare"), room = session?.room ?? await joinToWatch("flare"), me = session?.me ?? "", live = room.state as unknown as FlareState;
/** What is on the screen: the match, or the practice before it, that only exists in this browser. */
let state = live;
const view = new FlareView(canvas);
const television = watch ? new Television(canvas, view) : null;
/** The settings of the match, and of what is on the screen. */
let settings: Content | null = null, content: Content | null = null, rules: Content | null = null, turnKey = "";
let selected = -1, hover = -1, chosen: Buildable | null = null, mouse = { x: 0, y: 0, over: false }, dirty = true, homeFor = "", plan: Plan | null = null, livePlan: Plan | null = null, heard = 0;

// ---------------------------------------------------------------- practice before the match

let lesson: ReturnType<typeof lessonOf> | null = null, orders: Order[] = [], owedTime = 0, news: Fx[] = [];
/** Another galaxy comes on the screen, so nothing of the one before may stay. */
function turnOver(): void {
  replay.skip(); tale.clear(); clear(); hush(); view.touched = false; view.speed = 7; view.effects.clear();
  known = { land: [], lanes: [], suns: [], calm: [] }; knownSerial = -1; rememberKey = turnKey = scarsOf = ""; homeFor = "?"; returning = ending = rules = null; fought = -1; barred = null; fireKey = ""; filming = holding = false;
  orders = []; news = []; owedTime = 0; dirty = true;
}
const practice = new Practice(() => { turnOver(); plan = null; return lessonOf(live, settings!, me, (f) => news.push(f), (p) => { plan = p; dirty = true; }); }, () => { turnOver(); plan = livePlan; });
/** The rules of the lesson run here, and its effects arrive together, just like those of a match. */
function rehearse(dt: number): void {
  for (owedTime = Math.min(0.1, owedTime + dt); owedTime >= 1 / TICK_RATE; owedTime -= 1 / TICK_RATE) practice.step(orders.shift() ?? {}, 1 / TICK_RATE);
  if (news.length) { const all = news; news = []; happened(all); }
}

const seat = () => state.seats.indexOf(me) + 1;
/** Your own plan, once it belongs to the round that is going on. */
const mine = () => (plan && plan.serial === state.serial && state.phase === "playing" && state.players.get(me)?.alive ? plan : null);
const myTurn = () => { const p = mine(); return !!p && !p.locked; };
const NONE: number[] = Array(SIZE).fill(0);
/** The skin of this match. `?skin=` shows another one, only for you. A campaign is always in space. */
const wish = new URLSearchParams(location.search).get("skin");
const skin = () => (camp.on ? null : SKINS[wish && wish in SKINS ? wish as keyof typeof SKINS : skinOf(content!)]);
/** The numbers of this mode. */
const numbers = (): Content => (rules ??= tuned(content!, state.mode));
/** The galaxy before the round that was just played. The server changes it at once, but the film still has to show how that went. */
let known: Known = { land: [], lanes: [], suns: [], calm: [] }, knownSerial = -1, waitFilm = 0;
const fromState = (): Known => ({ land: [...state.land], lanes: [...state.lanes], suns: [...state.suns], calm: [...state.calm] });
const remember = (): void => { known = fromState(); knownSerial = state.serial; };
/** What everybody knows, or the moment that the film shows. */
const now_ = (): Known => (tale.active ? tale.known : replay.active ? replay : known.land.length ? known : fromState());
/** What you see: your own plan, or else what everybody knows. */
const seen = (): Seen => tale.active ? tale.seen : replay.active ? replay.seen : camp.finale ? finale() : mine() ?? { owners: state.owners as unknown as Cells, ships: state.ships as unknown as Cells, builds: state.builds as unknown as Cells, wrecks: state.wrecks as unknown as Cells, done: NONE };
/** In the finale only the places that everybody fights for still have buildings. */
const finale = (): Seen => { const at = new Set(camp.front!.tiles.filter((_, k) => !camp.front!.nodes[k].gone)); return { owners: camp.owners(), ships: NONE, builds: [...state.builds].map((b, i) => (at.has(i) ? b : 0)), wrecks: NONE, done: NONE }; };
/** Fire is yellow and orange here, so nobody else may be: lemon, lime and peach instead. */
const CLEAR: Record<string, string> = { "#ffd166": "#f3e73c", "#dce775": "#a5e635", "#ff9f1c": "#ffc2a1", "#ffd34d": "#f3e73c" };
/** Teammates share a colour, so each gets their own shade. */
function hex(o: number): string {
  const p = state.players.get(state.seats[o - 1]);
  if (!p) return "#8892aa";
  const base = colorOf(p as never), c = CLEAR[base] ?? base;
  if (!teams.count) return c;
  const n = [...state.seats].slice(0, o - 1).filter((id) => state.players.get(id)?.team === p.team).length;
  return n ? `#${new THREE.Color(c).offsetHSL([0, 0.045, -0.045, 0.08][n % 4], 0, [0, 0.12, -0.1, 0.05][n % 4]).getHexString()}` : c;
}
const colors = new Map<string, THREE.Color>();
const color = (o: number) => { const h = hex(o); let c = colors.get(h); if (!c) colors.set(h, (c = new THREE.Color(h))); return c; };
const world = (): World => { const v = seen(), hot = content!.modes[state.mode]?.suns ? suns() : undefined; return {
  board: { land: state.land as unknown as Cells, lanes: state.lanes as unknown as Cells, owner: v.owners, ship: v.ships, done: v.done, build: v.builds, wreck: v.wrecks },
  content: numbers(), suns: hot, fire: hot && fire(hot), calm: state.calm as unknown as number[], strong: mine()?.card?.id === "overcharge" ? seat() : undefined, hard: mine()?.card?.id === "bulwark" ? new Set([seat()]) : undefined, lit: state.lit, start: state.owners as unknown as Cells,
  extra: camp.extra(),
  cls: (o) => state.players.get(state.seats[o - 1])?.cls ?? "", team: (o) => (camp.on ? camp.team(o) : teams.count ? state.players.get(state.seats[o - 1])?.team ?? 0 : 0),
}; };

/** Which systems burn in how many rounds. */
const reachOf = (left: number) => burnReach(content!, state.round + left - 1, Math.round(content!.modes[state.mode]?.finalRound ?? 0));
let fireKey = "", fireNow = new Map<number, number>();
/** The suns as they will be after the card in your plan: you see at once what it does. */
const suns = (): number[] => {
  const out = [...state.suns], c = mine()?.card;
  if (c?.id === "cool") out[c.at] = 0;
  if (c?.id === "stoke" && !out[c.at]) out[c.at] = Math.round(content!.nova.main.fuse) + 1;
  return out;
};
const fire = (now = suns()): Map<number, number> => { const k = `${state.serial}${now.join("")}`; if (k !== fireKey) { fireKey = k; fireNow = fireOf(now, reachOf); } return fireNow; };
const replay: Replay = new Replay({
  view, color, content: () => content!, me: () => seat(), name: (o) => state.players.get([...state.seats][o - 1])?.name ?? "Nobody", reach: (left) => reachOf(left - 1), tone, dirty: () => { dirty = true; },
  call: (text, small, c, seconds) => { document.body.classList.add("fl-say"); setTimeout(() => document.body.classList.remove("fl-say"), seconds * 1000 + 300); hud.game.call(text, { small, color: c, seconds }); }, versus: (f, order) => hud.versus(f, state, content!, hex, seat(), order), verdict: (f, draw) => hud.verdict(f, draw), toll: (n, text, others) => { if (n > lostNow) buzz(n > 2 ? 160 : 80); lostNow = Math.max(0, n); hud.toll(n, text, (others ?? []).map(([o, k]) => { const p = state.players.get([...state.seats][o - 1]); return { color: hex(o), skin: content!.skins[p?.skin ?? ""] ?? Object.values(content!.skins)[0], n: k }; })); }, burnt: (at, tiles) => { holes.add(at); for (const i of tiles) scars.add(i); dirty = true; }, still: () => !!lesson, home: () => (view.touched || !seat() ? { ...view.goal } : homeShot(seat()) ?? { ...view.goal }),
});

/** The match once more, at the end. */
const tale = new Tale({ color: hex, name: (o) => state.players.get([...state.seats][o - 1])?.name ?? "Nobody", dirty: () => { dirty = true; }, tone });
let ending: Fx | null = null;
/** How many of your systems the suns took so far in this film. */
let lostNow = 0;
/** There was a film in the last picture. */
let filming = false;
/** Nothing that was said about your plan is still there when it is played. */
const hush = (): void => { document.getElementById("toast")!.classList.remove("show"); hud.hush(); };
if (!watch) room.onMessage("plan", (p: Plan) => { livePlan = p; if (!lesson) { plan = p; dirty = true; } });
room.onMessage("fx", (list: Fx[]) => { if (!lesson) happened(list); });
function happened(list: Fx[]): void {
  if (!content) return;
  // When a round is over everybody's moves arrive together. Your own were already shown while planning.
  const film = list.find((f) => f.k === "film");
  if (film && film.k === "film") {
    if (content.modes[state.mode]?.suns) tale.add(film, known.land.length ? known : fromState());
    // Everything that happened is in the film, so nothing has to flash on the map before it.
    if (known.land.length && !document.hidden) { clear(); hush(); replay.start(film, known); }
    // The end of everything waits for the film, and suns that burst are an end by themselves.
    ending = list.find((f) => f.k === "reign" || f.k === "end" && !content!.modes[state.mode]?.suns) ?? null;
    list = list.filter((f) => f.k === "broke");
    if (replay.active) { remember(); dirty = true; }
  }
  const now = performance.now(), reveal = list.some((f) => f.k === "move" && f.by !== seat());
  if (reveal && now - heard > 500) { heard = now; tone("reveal", 0.5); }
  if (list.length > 1 || reveal) list = list.filter((f) => f.k !== "move" || f.by !== seat());
  for (const f of list) {
    hud.say(camp.heard(f));
    view.event(f, color, content);
    hud.event(f, state);
    if (f.k === "move" && !reveal) tone("move", 0.4);
    if (f.k === "clash") tone("clash", 0.6);
    if (f.k === "end") tone("fall", 1);
    if (f.k === "place") tone("build", 0.4);
    if (f.k === "fall" && f.id === me) buzz(250);
    if (f.k === "take") tone(f.lost ? "boom" : "take", f.lost ? 0.7 : 0.35);
    if (f.k === "wreck") tone("boom", 0.4);
    if (f.k === "salvage") tone("salvage", 0.4);
    if (f.k === "broke" && f.id === me) toast("Your energy ran out, and all your fleets were lost");
    if (f.k === "fall") tone("fall", 0.9);
    if (f.k === "flare") tone("flare", 0.8);
    if (f.k === "undo") tone("select", 0.4);
    if (f.k === "turn" && f.id === me && state.phase !== "lobby" && !camp.round.frame && !replay.active) { tone("turn", 0.7); buzz(60); }
  }
}
room.onStateChange(() => { dirty = true; });
if (!watch) room.onMessage("mine", (m: Mine) => { camp.mine = m; dirty = true; });

const send = (o: Order | CampaignOrder) => { if (watch) return; if (lesson) orders.push(o as Order); else room.send("order", o); };
const camp = new CampaignScreen({ state: live, view, me, watch, send, content: () => content!, plan: () => mine(), redraw: () => { dirty = true; }, clear: () => clear(), again: () => room.send("match", { lobby: true }) });
send({ k: "sync" });
session?.onResume(() => send({ k: "sync" }));

/** A small drawing of a galaxy. */
const levelMap = (l: LevelDef): SVGSVGElement => drawing(JSON.stringify(l), () => {
  const { land } = buildGalaxy(l, 3, rngFrom(5)), path = ["", "", "", "", "", ""], r = (Math.max(...land.map((v, i) => (v ? TILES[i].ring : 0))) + 0.8) * 2;
  const pts = [0, 1, 2, 3, 4, 5].map((i) => [Math.sin((i * Math.PI) / 3) * HEX_SIZE * 0.9, Math.cos((i * Math.PI) / 3) * HEX_SIZE * 0.9]);
  land.forEach((v, i) => { path[v] += "M" + pts.map(([x, y]) => `${(TILES[i].x + x).toFixed(2)} ${(TILES[i].y + y).toFixed(2)}`).join("L") + "Z"; });
  const fill = ["", "#c9a25c", "#a05cff", "#6aa8f0", l.holeColor, "#a8543c"];
  return { viewBox: `${-r} ${-r} ${r * 2} ${r * 2}`, svg: [LAND.SUN, LAND.NEBULA, LAND.GIANT, LAND.HOLE, LAND.DWARF].map((k) => `<path d="${path[k]}" fill="${fill[k]}"/>`).join("") };
});

// ---------------------------------------------------------------- orders

let returning: { to: Shot; at: number } | null = null;
let aiming: CardId | null = null, before: Shot | null = null;
function clear(): void { if (before) { view.shot(before); before = null; } selected = -1; chosen = null; aiming = null; camp.raising = false; dirty = true; }
/** What you have for this. In a campaign everything except fleets costs minerals. */
const purse = (b: Buildable) => (camp.on && !isShip(b) ? plan!.minerals ?? 0 : plan!.energy);
function wonder(): void {
  if (!myTurn()) return;
  const again = camp.raising;
  clear();
  if (again) return;
  camp.raising = true; tone("select");
  if (document.body.classList.contains("touch")) toast("Tap one of your systems. Whoever has it gets the stars");
  else if (padOn()) toast(`Pick one of your systems with ${hint("Left click")}. Whoever has it gets the stars`);
}
function choose(b: Buildable): void {
  if (!myTurn() || lesson) return;
  if (purse(b) < costOf(world(), seat(), b)) { tone("no"); return toast(camp.on && !isShip(b) ? "Not enough minerals" : "Not enough energy"); }
  const again = chosen === b;
  clear();
  if (!again) { chosen = b; tone("select"); }
}
/** A card that needs no place is played at once. You can still undo it. */
function card(id: CardId): void {
  if (!myTurn() || !plan!.hand.includes(id) || plan!.card) return;
  const again = aiming === id;
  clear();
  if (again) return;
  if (!("at" in CARDS[id])) { tone("card", 0.6); hud.game.call(`${CARDS[id].name}!`, { small: cardText(id, content!), seconds: 1.4 }); return send({ k: "card", id, at: -1 }); }
  if (!aims(id).length) { tone("no"); return toast("There is no place for this card now"); }
  aiming = id; tone("select");
  if (id === "stoke" || id === "cool" || id === "wormhole") { before = { ...view.goal }; view.overview(); }
}
const aims = (id: CardId) => targets(world(), seat(), id, state.suns as unknown as number[]);
const fresh = () => { const o = seat(), v = seen(), out: number[] = []; for (let i = 0; i < SIZE; i++) if (v.owners[i] === o && v.ships[i] && !v.done[i]) out.push(i); return out; };
function nextShip(): void {
  if (!myTurn()) return;
  const all = fresh();
  if (!all.length) return;
  clear();
  selected = all.find((i) => i > lastPick) ?? all[0];
  lastPick = selected;
  stepped = true;
  if (camp.on) view.focus(selected);
  else if (!lesson) frameMoves(world(), true);
  if (padOn()) ring?.to(selected);
  tone("select");
}
/** Keep the available moves above the shop. Only Next fleet overrides a manual pan or zoom. */
function frameMoves(w: World, force = false): void {
  if (!force && view.touched) return;
  const tiles = [selected, ...reach(w, selected, powerCache(w)).keys()];
  if (force || tiles.some((i) => !seenWell(i))) view.shot(view.home(tiles, 3.6));
}
let lastPick = -1, /** The attack that you just ordered: its sum stays open for a moment. */ fought = -1;
/** Why a fleet cannot win somewhere. */
let barred: { at: number; mine: Why; wall: Why } | null = null;
function fight(i: number): void { fought = i; setTimeout(() => { if (fought === i) { fought = -1; barred = null; dirty = true; } }, 4000); }
/** Done with planning, or on second thought not yet. */
/** In practice there is nothing to play before you gave your first order. */
const blank = (): boolean => !!lesson && !lesson.got && !mine()?.moves.length;
function end(): void { const p = mine(); if (p && !replay.active && !blank()) { clear(); send({ k: p.locked ? "open" : "end" }); } }
function undo(): void { if (myTurn() && plan!.canUndo) { clear(); send({ k: "undo" }); } }

function click(i: number): void {
  if (!content || replay.active || !myTurn()) return;
  stepped = true;
  if (i < 0) return clear();
  const w = world(), power = powerCache(w), o = seat(), v = seen();
  if (camp.raising) {
    if (!camp.wonder(w).sites.includes(i)) { tone("no"); return toast("A wonder goes in a system of your own, but not in your Capital"); }
    send({ k: "raise", at: i });
    return clear();
  }
  if (aiming) {
    if (!aims(aiming).includes(i)) { tone("no"); return clear(); }
    tone("card", 0.6); hud.game.call(`${CARDS[aiming].name}!`, { small: cardText(aiming, content!), seconds: 1.4 });
    send({ k: "card", id: aiming, at: i });
    // First look at what it did, and then go back to your own empire.
    const back = before; before = null; clear();
    if (back) { view.shot({ x: X(i), z: Z(i), d: 15 }); returning = { to: back, at: performance.now() + 1900 }; view.touched = false; }
    return;
  }
  if (chosen) {
    if (!sites(w, o, chosen, power).has(i)) {
      tone("no");
      if (isShip(chosen)) return toast("New fleets go to your own systems, or over a lane into the next one");
      if (w.start[i] !== o || !power(o).has(i)) return toast("Choose a connected system you held at the start of this round");
      if (chosen === "mine") {
        if (w.board.build[i] & BUILD.MINE) return toast("Only one mine per system");
        if (w.board.wreck[i]) return toast("Clear this system with a fleet first");
        if (!freePlanets(w.board, i)) return toast("No free planet here");
        return toast("Build at your Capital or one lane from it or another mine");
      }
      return toast("This needs a system of your own with a free planet");
    }
    send({ k: "build", what: chosen, at: i });
    dirty = true;
    return;
  }
  if (selected >= 0 && i !== selected) {
    if (reach(w, selected, power).has(i)) { send({ k: "move", from: selected, to: i }); if (v.owners[i] && v.owners[i] !== o) fight(i); return clear(); }
    if (!(v.owners[i] === o && v.ships[i])) {
      if (v.owners[i] && !friends(w, o, v.owners[i])) {
        tone("no");
        // Close enough, but too strong: the sum says why.
        if (walls(w, selected).has(i)) { barred = { at: i, mine: [["fleet", v.ships[selected]], ...(w.strong === o ? [["card", 1]] : [])] as Why, wall: reasons(w, i, power(v.owners[i])) }; fight(i); dirty = true; return; }
        toast("Too far for this fleet");
      }
      return clear();
    }
  }
  if (v.owners[i] === o && v.ships[i] && selected !== i) {
    if (v.done[i]) { tone("no"); return toast("This fleet has already moved"); }
    clear();
    selected = lastPick = i;
    if (!camp.on && !lesson) frameMoves(w);
    tone("select");
  } else clear();
}

// ---------------------------------------------------------------- mouse and touch

const fingers = new Map<number, { x: number; y: number }>();
let downX = 0, downY = 0, moved = 0, multi = false, dragFrom = -1;
canvas.addEventListener("pointerdown", (e) => {
  const { x, y } = pointed(e);
  (document.activeElement as HTMLElement | null)?.blur?.();
  if (!fingers.size) { downX = x; downY = y; moved = 0; multi = false; dragFrom = camp.finale ? camp.pick(x, y) : -1; if (!camp.holds(dragFrom)) dragFrom = -1; }
  fingers.set(e.pointerId, { x, y });
  if (fingers.size > 1) { multi = true; dragFrom = -1; }
  try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ }
});
canvas.addEventListener("pointermove", (e) => {
  const { x, y } = pointed(e);
  mouse = { x, y, over: e.pointerType === "mouse" };
  const old = fingers.get(e.pointerId);
  if (!old) return;
  moved = Math.max(moved, Math.hypot(x - downX, y - downY));
  const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
  if (other) {
    const before = Math.hypot(old.x - other.x, old.y - other.y), after = Math.hypot(x - other.x, y - other.y);
    if (before > 10 && after > 10) view.zoom(before / after);
    view.drag((old.x + other.x) / 2, (old.y + other.y) / 2, (x + other.x) / 2, (y + other.y) / 2);
  } else if (moved > 8 && dragFrom < 0) view.drag(old.x, old.y, x, y);
  fingers.set(e.pointerId, { x, y });
});
const up = (e: PointerEvent, tap: boolean) => {
  if (!fingers.delete(e.pointerId) || !tap || multi) return;
  const { x, y } = pointed(e);
  // In the finale you can also drag ships from one place to the next.
  if (moved > 8) { const to = dragFrom >= 0 ? camp.pick(x, y) : -1; if (to >= 0 && to !== dragFrom) camp.drag(dragFrom, to); return; }
  if (camp.finale) { if (!watch) camp.tap(camp.pick(x, y)); return; }
  if (e.button === 2) return clear();
  if (camp.on && camp.tapHouse(x, y)) return;
  const i = view.pick(x, y);
  if (e.pointerType !== "mouse") { hover = i; mouse = { x, y, over: false }; touched = performance.now(); }
  click(i);
};
let touched = -9999;
canvas.addEventListener("pointerup", (e) => up(e, true));
canvas.addEventListener("pointercancel", (e) => up(e, false));
canvas.addEventListener("pointerleave", () => { mouse.over = false; });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("wheel", (e) => { e.preventDefault(); view.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0012)); }, { passive: false });
// The screen shows bigger buttons and other explanations as long as somebody uses a finger.
const touching = (on: boolean) => { document.body.classList.toggle("touch", on); };
touching(matchMedia("(pointer: coarse)").matches);
addEventListener("pointerdown", (e) => touching(e.pointerType !== "mouse"), true);
addEventListener("click", (e) => {
  if (document.body.classList.contains("touch") && (e.target as HTMLElement).closest(".big") && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
}, true);
addEventListener("resize", () => { dirty = true; });
// A controller moves a ring over the map, and that clicks like a mouse.
const buttons = (): void => padKeys("flare", [...pointKeys(), ["Next fleet, skip", "Space", 3], ["Undo", "KeyZ", 2], ["Done", "KeyE", 5], ["Whole galaxy", "KeyC", 4]]);
buttons(); addEventListener("pad-on", () => { buttons(); touching(false); dirty = true; });
/** Everything that the ring can land on. What you can do now pulls the most. */
function spots(): Spot[] {
  const out: Spot[] = [], put = (id: number, i: number, pull?: number) => { const p = view.project(i, 0.2); if (p.x > -60 && p.x < innerWidth + 60 && p.y > -60 && p.y < innerHeight + 60) out.push({ id, x: p.x, y: p.y, pull }); };
  if (camp.finale) { const to = camp.targets(); camp.front!.nodes.forEach((v, k) => { if (!v.gone) put(k, camp.front!.tiles[k], to.has(k) || v.armies[camp.seat] ? 90 : 60); }); return out; }
  const o = seat(), act = myTurn(), v = act ? seen() : null;
  for (let i = 0; i < SIZE; i++) if (isOpen(state.land[i])) { if (camp.breather) { if (state.builds[i] & BUILD.CORE) put(i, i, 70); } else put(i, i, marked.has(i) || v && v.owners[i] === o && v.ships[i] && !v.done[i] ? 58 : 32); }
  return out;
}
const ring = watch ? null : new PadPointer({
  canvas, spots, hud: "#hud", drag: (x0, y0, x1, y1) => view.drag(x0, y0, x1, y1), zoom: (by) => view.zoom(by),
  on: () => !menu?.visible && !openPane() && !camp.round.frame && !document.body.classList.contains("console") && state.phase !== "lobby",
  map: () => !replay.active && !tale.active && (camp.on || state.phase === "playing"),
  window: () => ["story", "panel"].map((id) => document.getElementById(id)!).find((e) => !e.hidden) ?? null,
  aiming: () => !!chosen || !!aiming || camp.raising || selected >= 0,
  back: () => { dirty = true; if (!document.getElementById("story")!.hidden) document.querySelector<HTMLElement>("#story nav .main")?.click(); else if (camp.hud.panel) camp.hud.panel = ""; else if (camp.house >= 0) camp.house = -1; else if (camp.finale) camp.selected = -1; else clear(); },
});
addEventListener("keydown", (e) => {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName) || e.ctrlKey && e.code !== "KeyZ" || e.metaKey) return;
  if (watch) return;
  if (e.code === "KeyT") admin!.toggle();
  if (e.code === "Escape" && camp.hud.panel) { camp.hud.panel = ""; dirty = true; }
  else if (e.code === "Escape") { if (!menu!.open && (chosen || aiming || selected >= 0 || camp.raising)) clear(); else menu!.open = !menu!.open; }
  if (menu!.visible) return;
  if (e.code === "KeyX") clear();
  if (e.code === "KeyZ") undo();
  if (e.code === "KeyC") view.overview();
  if (e.code === "Space") { e.preventDefault(); if (tale.active) tale.stop(); else if (replay.active) { if (!lesson) replay.skip(); } else nextShip(); }
  if (e.code === "Equal" || e.code === "Minus") view.zoom(e.code === "Equal" ? 0.88 : 1 / 0.88);
  if ((e.code === "Enter" || e.code === "KeyE") && !e.repeat) { e.preventDefault(); end(); }
  if (/^Digit[1-8]$/.test(e.code) && myTurn()) { const b = shopFor(world())[Number(e.code[5]) - 1]; if (b) choose(b); }
});

const coach = new Coach();
const hud = new FlareHud({ showClash: (from, to) => {
  stepped = true; dirty = true; returning = null; view.touched = true;
  view.shot(view.home(from < 0 ? [to, ...linked(world().board, to)] : [from, to], 4));
}, wonder, card, cards: () => { clear(); stepped = false; }, skip: () => { if (tale.active) tale.stop(); else replay.skip(); dirty = true; }, menu: () => { if (menu) menu.open = true; }, undo, end, next: nextShip, overview: () => view.overview(), choose, find: (id) => {
  const o = state.seats.indexOf(id) + 1;
  for (let i = 0; i < SIZE; i++) if (state.owners[i] === o && state.builds[i] & BUILD.CORE) return view.focus(i);
} });
// The help opens by itself the first time, but nobody can close it on a big screen.
if (watch) document.getElementById("help")!.hidden = true;
const extra = el("div");
/** Only looks and sound. The rules stay the same. */
const skinButtons = SKIN_IDS.map((id) => el("button", { onclick: () => room.send("content", { op: "set", group: "world", id: "main", key: "skin", value: id }) }, SKINS[id]?.name ?? "Space"));
const skinChoice = el("div", {}, el("h2", {}, "Skin"), el("div", { className: "chips" }, ...skinButtons), el("p", { className: "note" }, "How everything looks and sounds. The rules stay the same."));
function showSkins(): void {
  const you = state.players.get(me), may = !!you?.host || state.openAdmin;
  skinChoice.hidden = !!content!.modes[state.mode]?.chapters;
  skinButtons.forEach((b, i) => { b.disabled = !may; b.classList.toggle("on", SKIN_IDS[i] === skinOf(content!)); });
}
const menu = session && new Menu(saved("name"), {
  ...session.actions, console: () => admin!.toggle()
}, { game: "flare", store, points: "percent of all systems", minutes: (_, id) => (["suns", "sides"].includes(id) ? 10 : undefined), classes: "Faction", help: () => hud.help.toggle(true), extra: [skinChoice, extra], map: levelMap as (l: never) => SVGSVGElement });
const admin = session && new Admin({ store, behaviour: false, ...session.console, content: () => content! });

startSound(initTones);
const music = new FlareMusic();
roundMusic.own(() => music.quiet());
/** Whoever is still in the lobby hears the tune of the lobby. The big screen has no lobby. */
const musical = () => roundMusic.allowed() && (watch || !!state.players.get(me)?.inGame);

// ---------------------------------------------------------------- every frame

let worn: ReturnType<typeof skin> = null, last = performance.now(), hoverKey = "", lastClock = 0, watched = "";
function frame(now: number): void {
  requestAnimationFrame(frame);
  if (!camp.round.frame) view.pace(now - last);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (session) { if (!session.update(admin!, { content: (c) => { settings = c; rules = null; dirty = true; }, phase: () => { if (!lesson) clear(); } })) return; }
  else if (live.content !== watched) { if (!live.content || live.content === "{}") return; watched = live.content; settings = JSON.parse(watched) as Content; rules = null; volume.value = settings.view.main.volume; dirty = true; }
  if (!settings) return;
  if (session) lesson = practice.update();
  // In practice everything on the screen comes from the lesson, and the match hears nothing.
  state = lesson?.sim.state ?? live; content = lesson?.sim.content ?? settings;
  if (lesson) rehearse(dt);
  if (state.land.length < SIZE || !state.seats.length) {
    if (watch) hud.idle(state.winner || "Nobody has started yet");
    return;
  }
  camp.read();
  if (worn !== skin()) { worn = skin(); view.wear(worn); music.wear(worn?.music ?? SPACE); dirty = true; }
  // The other game has the screen, so it also gets the graphics card.
  if (camp.round.frame) { music.quiet(); menu?.update(live as never, menuContent(settings), me); return; }
  const self = state.players.get(me), mode = content.modes[state.mode], films = !camp.on && !!mode;
  if (watch) teams.count = teamsSeen(mode, state);
  if (modeKey !== state.mode) { modeKey = state.mode; rules = null; dirty = true; }
  if (state.phase === "results" && !holding && !camp.on && !ended) { ended = true; view.speed = 2.2; view.overview(); } else if (state.phase !== "results") ended = false;
  if (ending && !replay.active) { hud.say(camp.heard(ending)); view.event(ending, color, content!); hud.event(ending, state); if (ending.k === "end") tone("fall", 1); ending = null; }
  if (replay.active && (state.phase === "lobby" || state.phase === "countdown" || camp.on)) replay.skip();
  // A new round, but its film is still on the way. Keep showing the old one for a moment.
  const late = films && !tale.active && state.phase !== "lobby" && state.phase !== "countdown" && state.round > 1 && knownSerial >= 0 && knownSerial !== state.serial && !replay.active;
  waitFilm = late ? waitFilm + dt : 0;
  holding = replay.active || tale.active || late && waitFilm <= 0.5;
  if (!replay.active && !tale.active && (!late || waitFilm > 0.5)) { const k = `${state.serial}${state.phase}`; if (k !== rememberKey || knownSerial !== state.serial) { rememberKey = k; remember(); dirty = true; } }
  // Also when somebody skipped it between two pictures.
  const wasFilm = filming || replay.active;
  replay.render(dt);
  // The last film is over: the whole match once more, and then who won.
  if (wasFilm && !replay.active && state.phase === "results" && !camp.on && mode?.suns && tale.start(seat(), (o) => teams.count ? state.players.get(state.seats[o - 1])?.team ?? 0 : o, state.winner === "Draw")) { view.overview(); view.goal.d *= view.camera.aspect < 0.8 ? 1.1 : 1.3; view.speed = 3; }
  if (tale.active && (state.phase !== "results" || !tale.render(dt))) { tale.stop(); dirty = true; }
  filming = replay.active;
  if (wasFilm && !replay.active && myTurn()) {
    tone("turn", 0.7);
    // The gamble of the final round: first look at all of it.
    const doubts = state.suns.filter((n) => n === DOUBT).length, n2 = content!.nova.main, hits = Math.round((doubts * n2.doubtful) / Math.max(1, n2.doubts));
    if (doubts && state.round === Math.round(mode.finalRound)) { hud.game.call("Final round!", { small: `${hits} of the ${doubts} "?" suns will burst`, color: "#ff8a35", seconds: 2.4 }); if (!view.touched) { const back = { ...view.goal }; view.overview(); returning = { to: back, at: now + 2800 }; } }
    if (state.round > 1) dirty = true; }
  const match = `${state.seats.join()}${state.level}${state.phase === "lobby" || state.phase === "countdown"}`; if (match !== scarsOf) { scarsOf = match; scars.clear(); holes.clear(); tale.clear(); dirty = true; }
  if (returning && (replay.active || view.touched || now > returning.at)) { if (!replay.active && !view.touched) view.shot(returning.to); returning = null; }
  const tk = `${state.serial}`;
  if (tk !== turnKey) { turnKey = tk; clear(); against = null; stepped = false; }
  if (myTurn() && mode.turnTime && !replay.active && camp.on && state.clock <= 5 && state.clock !== lastClock) tone("tick", 0.5);
  lastClock = state.clock;

  const w = world(), o = seat(), v = seen(), free = replay.active, act = myTurn() && !free, over = watch || menu?.visible || camp.finale || free ? -1 : mouse.over ? view.pick(mouse.x, mouse.y) : now - touched < 2500 ? hover : -1;
  if (over !== hover && mouse.over) hover = over;
  const hk = `${over}`;
  if (hk !== hoverKey) { hoverKey = hk; dirty = true; }
  if (dirty) {
    dirty = false;
    const marks = new Map<number, number>(), power = powerCache(w), dead = new Set<number>(), planned = new Set<number>();
    let focus = false;
    if (act) {
      // Keep building as long as there is money for another one.
      if (chosen && purse(chosen) < costOf(w, o, chosen)) chosen = null;
      if (camp.raising) { const x = camp.wonder(w); if (x.can) for (const i of x.sites) marks.set(i, MARK.BUILD); else camp.raising = false; }
      if (selected >= 0 && (v.owners[selected] !== o || !v.ships[selected] || v.done[selected])) selected = -1;
      const to = chosen ? sites(w, o, chosen, power).keys() : selected >= 0 ? reach(w, selected, power).keys() : [];
      for (const i of to) marks.set(i, v.owners[i] && !friends(w, o, v.owners[i]) ? MARK.ATTACK : chosen ? MARK.BUILD : v.owners[i] === o ? MARK.OWN : MARK.MOVE);
      if (selected >= 0 || chosen && isShip(chosen)) for (const i of marks.keys()) {
        if (v.owners[i] === o && v.ships[i]) marks.set(i, MARK.JOIN);
      }
      // Where nearly everything is possible, only what belongs to somebody gets a ring.
      if (aiming) { const all = aims(aiming), many = all.length > 24; for (const i of all) marks.set(i, many && !v.owners[i] ? MARK.OWN : MARK.CARD); }
      focus = !!chosen || !!aiming || selected >= 0;
    }
    if (free) for (const i of replay.spotlight) { marks.set(i, MARK.SPOT); focus = true; }
    // Which systems a shield or fortress protects, or would protect here. A finger cannot point, but sees it after placing one.
    const wall = chosen === "shield" || chosen === "fort";
    if (over >= 0 && (wall && marks.has(over) || (wall || !chosen && selected < 0) && v.builds[over] & (BUILD.SHIELD | BUILD.FORT))) for (const i of covered(w, over)) marks.set(i, MARK.COVER);
    for (let i = 0; i < SIZE; i++) {
      if (!free && v.owners[i] && !power(v.owners[i]).has(i)) dead.add(i);
      if (!free && !camp.finale && v.owners[i] !== state.owners[i]) planned.add(i);
    }
    if (camp.finale || state.phase === "results") dead.clear();
    // What your plan will do.
    const start: World = { ...w, board: { ...w.board, owner: state.owners as unknown as Cells, ship: state.ships as unknown as Cells, build: state.builds as unknown as Cells, wreck: state.wrecks as unknown as Cells, done: NONE }, strong: undefined, hard: undefined };
    const p = mine();
    outlook = p && !free && !camp.on ? forecast(start, w, o, p.moves, (against ??= threats(start))) : null;
    const fires = free ? replay.fire() : camp.on || tale.active ? undefined : fire(), places = { ...now_(), ...(free || camp.on || late || tale.active ? {} : { suns: suns() }) }, embers = new Set<number>(), hot = free ? replay.heat : heat;
    for (let i = 0; i < SIZE; i++) { if (v.wrecks[i] === WRECK.EMBER) embers.add(i); hot[i] = heatOf(places.suns[i] ?? 0, Math.round(content!.nova.main.fuse)); }
    arrows.length = 0;
    if (free) arrows.push(...replay.arrows);
    else if (p && !camp.on || p && camp.planning) for (const m of p!.moves) if (m.from !== m.to) arrows.push({ from: m.from, to: m.to, owner: o, on: 1, attack: state.owners[m.to] > 0 && state.owners[m.to] !== o, jump: m.jump, join: state.owners[m.to] === o });
    // A fleet stays where it is until the round is played. Taking the orders back one by one, from the last to the first, shows where everybody stands now.
    const parked = Array.from(v.ships as unknown as ArrayLike<number>), ghosts = new Map<number, { n: number; from: number }>(), goals = new Map<number, number>();
    if (p && !free) { for (const m of p.moves.toReversed()) if (m.from !== m.to) { parked[m.to] -= m.n; if (!m.fresh && !m.jump) { parked[m.from] += m.n; if (!goals.has(m.from)) goals.set(m.from, m.to); } } for (const m of p.moves) if (m.from !== m.to && v.ships[m.to] && parked[m.to] <= 0) ghosts.set(m.to, { n: v.ships[m.to], from: m.from }); }
    if (free || !late || waitFilm > 0.5) view.update({ land: camp.on ? state.land as unknown as number[] : places.land, lanes: camp.on ? state.lanes as unknown as number[] : places.lanes, seen: v, level: numbers().levels[state.level] ?? Object.values(numbers().levels)[0], me: act ? o : 0, parked, ghosts, goals, arrows, heat: hot,
      frost: free ? replay.frost : cold(), scars: holes,
      paint: { ...(camp.on && !camp.finale ? { sectors: camp.sectors(), host: camp.host } : {}), color, dead, planned, marks, hover: over, selected, focus, spot: free ? replay.spotlight : [], fire: fires, embers, scars, warn: state.phase !== "lobby" && !camp.finale && state.flareIn && state.flareIn <= 2 ? state.flareDir : -1, lit: state.lit - 1 } });
    counts.length = 0; for (let i = 0; i < SIZE; i++) { const x = free || tale.active ? v.owners[i] : state.owners[i]; counts[x] = (counts[x] ?? 0) + 1; }
    camp.update(w, [...state.seats].map((_, n) => hex(n + 1)), act);
    const head = camp.head(), goods = camp.goods;
    you = { owner: o, planning: act, locked: !!p?.locked, energy: p?.energy ?? self?.energy ?? 0, canUndo: !!p?.canUndo, chosen, fresh: act ? fresh().length : 0, hand: p?.hand ?? [], card: p?.card?.id ?? null, aiming, forecast: outlook, film: free || tale.active, stepping: stepped, blank: blank() };
    hud.update(state, w, you, hex, camp.on && head && goods ? { head, goods, planning: camp.planning, score: (n) => camp.score(n), note: (n) => camp.note(n), wonder: camp.canWonder && o ? { ...camp.wonder(w), on: camp.raising } : null } : undefined);
    if (watch && state.phase === "lobby") hud.idle(state.winner || "Nobody has started yet");
    else if (watch && !camp.on && !holding) hud.broadcast(state, counts, content, hex);
    extras(); showSkins();
    label(w, v, o, act, places, marks);
    marked = marks;
    // What else is at the bottom of the screen has to stay above the bar.
    const bar = document.getElementById("bar")!;
    document.body.style.setProperty("--bar", `${bar.hidden ? 0 : innerHeight - topOf(bar)}px`);
    // The map moves up to where nothing covers it.
    const cards = document.getElementById("hand")!, high = act && !cards.hidden && innerHeight > 520 && (!cards.classList.contains("aside") || view.camera.aspect < 0.8) ? innerHeight - topOf(cards) + 30 : bar.hidden || camp.finale ? 0 : innerHeight - topOf(bar);
    view.aside = lesson ? (innerHeight < 420 ? 90 : 0) : act && innerWidth >= 700 && innerHeight >= 520 && !camp.on ? 120 * unit() : 0;
    view.covered = lesson ? (innerWidth > innerHeight ? 0 : 74) : tale.active ? document.getElementById("tale")!.offsetHeight + 60 : replay.active ? innerHeight * (view.camera.aspect < 0.8 ? 0.24 : 0.12) : free ? 0 : Math.min(innerHeight * 0.62, high);
    // New cards need room, so the camera looks again at what is left.
    const fan = act && innerHeight > 520 && !cards.hidden && !cards.classList.contains("aside"); if (fan && fanned !== state.serial && !view.touched) { fanned = state.serial; room_ = true; homely(o); }
    // And comes closer again as soon as they are gone and you are not in the middle of an order.
    if (room_ && act && !fan && selected < 0 && !chosen && !aiming && !returning) { room_ = false; if (!view.touched) homely(o); }
    // Start a match close to your own Capital.
    const home = state.phase === "lobby" || !o ? "" : `${state.seats.join()}${state.level}${state.round < 2}${state.phase === "playing"}${innerWidth > innerHeight}`;
    if (home !== homeFor) {
      const first = state.round < 2; homeFor = home;
      if (!home) view.overview();
      else if (first || act && !camp.on && !view.touched && selected < 0 && !aiming) homely(o);
    }
  }
  if (you) hud.frame(state, content, you, me, counts, hex, capitals(), holding, !camp.on && !watch && state.phase !== "lobby", dt, settings);
  hud.place(labels, (i, h) => view.project(i, h));
  coach.update(turnNow(w, v, o, act), (i) => { const f = view.shipAt(i); return f ? view.spot(f.x, 0.6, f.z) : view.project(i, 0.2); }, keepOff, (i) => { const back = { ...view.goal }; view.shot({ x: X(i), z: Z(i), d: Math.max(9, back.d * 0.8) }); returning = { to: back, at: performance.now() + 3000 }; view.touched = false; });
  document.body.classList.toggle("fl-plan", state.phase === "playing" && !camp.on);
  if (coach.speaks) document.getElementById("toast")!.classList.remove("show");
  hud.tip(state, w, menu?.visible || camp.hud.panel || selected >= 0 || chosen || aiming || camp.raising || state.phase !== "playing" || coach.speaks ? -1 : over, cold(), over >= 0 && camp.on ? camp.tip(w, over) : []);
  television?.update(state, camp.seen?.stage ?? "", camp.front, holding, fingers.size > 0, now);
  camp.render(dt);
  menu?.update(live as never, menuContent(settings), me);
  view.stars.pointer = over; view.stars.near = free && view.stars.staged < 0.1 && view.goal.d < 9 ? 1 : 0;
  const urgent = state.phase === "playing" && !free && ((act && mode?.turnTime) || camp.planning || camp.seen?.stage === "finale");
  music.update(sceneOf({ phase: state.phase, round: state.round, last: mode?.finalRound ?? 0, film: replay.active ? replay.part : "", telling: holding || tale.active, stage: camp.seen?.stage ?? "" }), musical(), urgent ? state.clock : 0);
  view.render(dt, content!);
}
requestAnimationFrame(frame);
let holding = false, ended = false, fanned = -1, room_ = false, modeKey = "", rememberKey = "", against: Map<number, number>[] | null = null, stepped = false, outlook: Forecast | null = null;
/** Where you can go or build now. */
let marked: ReadonlyMap<number, number> = new Map();
let you: Parameters<FlareHud["update"]>[2] | null = null;
/** Suns that are cold, and the one that you cool down with your plan. */
const cold = (): Set<number> => { const out = new Set<number>(); if (camp.on) return out; for (let i = 0; i < SIZE; i++) if (state.calm[i]) out.add(i); const c = mine()?.card; if (c?.id === "cool") out.add(c.at); return out; };
/** What was explained in this match. */
/** What burnt in this match. The screen remembers it, because the rules do not need to. */
const scars = new Set<number>(), holes = new Set<number>(); let scarsOf = "";
const heat = new Float32Array(SIZE), arrows: Arrow[] = [], counts: number[] = [], labels: Label[] = [];
/** Where the top of something is, in the window. */
const topOf = (e: HTMLElement): number => pointed({ clientX: 0, clientY: e.getBoundingClientRect().top }).y;
/** Your own empire, with room around it to go somewhere. In practice that is the whole galaxy. */
function homeShot(o: number): Shot | null {
  if (lesson) return view.home(lesson.sim.around, 0.6, true);
  const own: number[] = []; for (let i = 0; i < SIZE; i++) if (state.owners[i] === o) own.push(i);
  return own.length ? view.home(own, view.camera.aspect < 0.8 ? 3.6 : 5.6) : null;
}
function homely(o: number): void { const s = homeShot(o); view.touched = false; if (s) view.shot(s); }
const heads = new Map<string, { x: number; y: number }>();
/** Names float above the Capitals. */
function capitals(): ReadonlyMap<string, { x: number; y: number }> {
  heads.clear();
  for (let i = 0; i < SIZE; i++) if (state.builds[i] & BUILD.CORE && state.owners[i]) { const p = view.project(i, 1.1); if (p.x > 0 && p.x < innerWidth && p.y > 0 && p.y < innerHeight) heads.set(state.seats[state.owners[i] - 1], p); }
  return heads;
}
/** Everything with a symbol above the map. */
function label(w: World, v: Seen, o: number, act: boolean, places: Known, marks: ReadonlyMap<number, number>): void {
  labels.length = 0; if (lesson && !replay.active) { for (const c of act ? outlook?.claims ?? [] : []) labels.push({ key: `c${c.at}`, kind: c.luck, at: c.at, high: 0.3, n: c.strength, ...(c.attack && c.wall.length ? { sum: { mine: c.mine, wall: c.wall, color: hex(state.owners[c.at]), open: false } } : {}) }); return; }
  const threat = new Set<number>();
  if (act && !camp.on) places.suns.forEach((n, i) => { if (!n) return; const r = reachOf(n); for (let j = 0; j < SIZE; j++) if (v.owners[j] === o && distance(i, j) <= r) { threat.add(i); return; } });
  // Show the actual result even when a new ship is placed on an existing fleet.
  // The plan already contains earlier joins and upgrades in this round.
  if (act && !camp.finale) {
    const incoming = selected >= 0 ? v.ships[selected] : chosen && isShip(chosen) ? Number(chosen[4]) : 0;
    for (let at = 0; at < SIZE; at++) {
      const n = v.ships[at];
      if (!n || v.owners[at] !== o) continue;
      const join = marks.get(at) === MARK.JOIN;
      if (!join && at !== selected && (incoming || n < 2)) continue;
      const strength = n + (join ? incoming : 0);
      const cost = Number(fleetUpkeep(w, o, strength).toFixed(2));
      const first = join ? `Merge ${n} + ${incoming} → ${strength}` : `Strength ${strength}`;
      labels.push({ key: `bill${at}`, kind: join ? "join" : "bill", at, high: 0.1, bill: { label: first, cost } });
    }
  }
  if (camp.on || state.phase === "lobby" || state.phase === "results" && !replay.active) return;
  if (!replay.active || replay.part === "reveal") places.suns.forEach((n, i) => { if (n && places.land[i]) labels.push({ key: `s${i}`, kind: "sun", at: i, high: 1.25, n, hot: n === 1, ghost: !replay.active && !state.suns[i], edge: act && threat.has(i) }); });
  // One label for every tie that luck decides next: with your chance if you are in it, and otherwise with the best one.
  if (act) for (const list of clashes(state.breakthroughs)) {
    const b = list.find((x) => x.by === seat()) ?? list.reduce((a, x) => (x.chance > a.chance ? x : a));
    labels.push({ key: `tie${b.from}/${b.to}`, kind: "breakthrough", at: b.to, high: b.from < 0 ? 0.8 : 0.1, clash: { from: b.from, color: hex(b.by), chance: b.chance } });
  }
  if (!act || !outlook) return;
  // What your plan does with a sun: a snowflake where one goes out, and a pale flame where one will light up.
  const card = mine()?.card; if (card?.id === "cool" && state.suns[card.at]) labels.push({ key: `s${card.at}`, kind: "cold", at: card.at, high: 1.25 });
  for (const c of outlook.claims) {
    // The usual sum only compares with stationary defence. A repeat 4v4 is a race against another attacker.
    const rematch = c.strength === MAX_SHIP && state.breakthroughs.some((b) => b.to === c.at && (b.from < 0 || b.from === c.from) || b.from === c.at && b.to === c.from);
    labels.push({ key: `c${c.at}`, kind: rematch && c.luck === "go" ? "risk" : c.luck, at: c.at, high: 0.3, n: c.strength + (card?.id === "overcharge" ? 1 : 0), ...(!rematch && c.attack && c.wall.length ? { sum: { mine: c.mine, wall: c.wall, color: hex(state.owners[c.at]), open: hover === c.at || c.at === fought } } : {}) });
  }
  // Your systems in the fire: which ones burn, and which ones a shield saves.
  for (const i of [...outlook.burning, ...outlook.later]) if (!places.suns[i] && !outlook.claims.some((c) => c.at === i)) labels.push({ key: `f${i}`, kind: "fire", at: i, high: 0.3, hot: outlook.burning.includes(i) });
  for (const i of outlook.safe) labels.push({ key: `f${i}`, kind: "safe", at: i, high: 0.3 });
  if (selected >= 0 && against) for (const opt of options(w, selected, against)) {
    if (opt.kind !== "join" && !outlook.claims.some((c) => c.at === opt.at)) labels.push({ key: `opt${opt.at}`, ...opt, high: 0.1 });
  }
  if (selected >= 0) for (const [i, n] of walls(w, selected)) if (barred?.at === i) labels.push({ key: `w${i}`, kind: "wall", at: i, high: 0.1, sum: { mine: barred.mine, wall: barred.wall, color: hex(v.owners[i]), open: true } }); else if (n <= 5) labels.push({ key: `w${i}`, kind: "wall", at: i, high: 0.1, n });
  if (selected < 0 && !chosen) for (const i of outlook.danger) if (!v.ships[i] && !places.suns[i]) labels.push({ key: `d${i}`, kind: "danger", at: i, high: 0.3 });
}
/** What the explanation may not cover: your own systems, and every fleet. */
const keepOff = (): { x: number; y: number; w: number }[] => { const out: { x: number; y: number; w: number }[] = [], o = seat(); for (let i = 0; i < SIZE; i++) { const ship = !!view.shipAt(i); if (state.owners[i] === o || ship) { const p = view.project(i, 0.2); if (p.x > 0 && p.x < innerWidth && p.y > 0 && p.y < innerHeight) out.push({ ...p, w: ship || state.builds[i] & BUILD.CORE ? 3 : 1 }); } } return out; };
/** Nothing covers it, and it is not at the edge of the screen. */
const seenWell = (i: number): boolean => { const p = view.project(i, 0.2), bar = document.getElementById("bar")!; return p.x > 60 && p.x < innerWidth - 60 && p.y > 90 && p.y < (bar.offsetHeight ? topOf(bar) : innerHeight) - 24; };
function turnNow(w: World, v: Seen, o: number, act: boolean): Parameters<Coach["update"]>[0] {
  const real = settings!.modes[state.mode], p = mine(), all = act ? fresh() : [], { sim } = lesson ?? {}, suns = !!content!.modes[state.mode]?.suns && !camp.on && !!o && state.phase === "playing";
  let goal = -1, best = -9, sun = -1;
  if (sim) goal = sim.won ?? sim.target;
  else if (suns && act && selected >= 0) for (const i of reach(w, selected, powerCache(w)).keys()) { const s = (v.owners[i] === o ? -5 : v.owners[i] ? 1 : 2) + (state.land[i] === LAND.GIANT ? 2 : 0) - (fire().has(i) ? 6 : 0) - (seenWell(i) ? 0 : 3); if (s > best) { best = s; goal = i; } }
  if (suns) state.suns.forEach((n, i) => { if (n && (sun < 0 || distance(i, view.near()) < distance(sun, view.near()))) sun = i; });
  // The first fleet that you buy takes a free star next to your land. Only without one it stands on a star of your own.
  const good = (i: number) => (state.owners[i] ? 0 : 6) + (state.land[i] === LAND.GIANT ? 1 : 0) - (fire().has(i) ? 6 : 0) - (seenWell(i) ? 0 : 3) + view.project(i).y / innerHeight;
  const site = chosen && act ? [...sites(w, o, chosen, powerCache(w)).keys()].filter((i) => !v.ships[i] && (state.owners[i] !== o || !(v.builds[i] & BUILD.CORE)) && !p!.moves.some((m) => m.from === i || m.to === i)).sort((a, b) => good(b) - good(a))[0] ?? -1 : -1;
  const gains = (i: number) => i >= 0 && !state.owners[i], wasted = !!p?.canUndo && !!p.moves.length && p.moves.every((m) => !m.fresh && state.owners[m.to] === o);
  return { practice: !!sim, got: !!lesson?.got, win: real?.suns ? "Most stars wins" : real?.dominion ? `${real.dominion}% wins` : "Now conquer the rest", planning: act, suns: suns && !menu?.visible, round: state.round, fleet: all[0] ?? -1, selected, goal, moved: !!p?.moves.some((m) => !m.fresh), canBuy: act && p!.energy >= costOf(w, o, "ship1"), bought: act && p!.energy < (self_()?.energy ?? 0), chosen: !!chosen, site, gains: gains(chosen ? site : goal), wasted, hand: act && !!p!.hand.length && !p!.card, sun, left: sun >= 0 ? state.suns[sun] : 0 };
}
const self_ = () => state.players.get(me);
let extraKey = "";
/** What the menu and the explanation say about campaigns. */
function extras(): void {
  const mode = content!.modes[state.mode], long = mode?.chapters > 0, old = state.phase === "lobby" && state.players.get(me)?.host ? state.old ?? "" : "", key = `${long}${old}${state.mode}${mode?.together}${mode?.suns}${hintsNow()}`;
  if (key === extraKey) return;
  extraKey = key;
  // Nobody can take a Capital in a campaign, and there is no final round.
  const help = mode?.suns && !long ? sunsHelp(mode.together) : standardHelp(!!mode?.together, long);
  hud.explain(long ? [...CAMPAIGN_HELP, ...help.map(([t, items]): HelpPart => [t, items.filter((x) => !/^Capture a Capital|^After the final round|^You also win as soon|^In the mode Black/.test(x))])] : help);
  extra.replaceChildren(...(old ? [el("h2", {}, "The campaign before this one"), el("button", { className: "line", onclick: () => send({ k: "revive" }) }, el("b", {}, "Go on with it"), el("span", {}, `Somebody stopped it in ${old}.`))] : []),
    ...(long ? [el("p", { className: "note" }, "For a big screen that everybody can see: ", el("a", { href: "/flare?watch", target: "_blank" }, "open the map without buttons"), ".")] : []));
}
/** Without factions there is nothing to choose. */
function menuContent(c: Content): MenuContent {
  return (c.world.main.factions ? c : { ...c, classes: Object.fromEntries(Object.entries(c.classes).slice(0, 1)) }) as unknown as MenuContent;
}

// For automated tests and debugging in the browser console.
Object.assign(window, { flare: { lesson: () => lesson, room, get state() { return state; }, view, menu, click, choose, end, undo, seat, world, distance, powered, fresh, able: () => { const w = world(), power = powerCache(w); return [...(chosen ? sites(w, seat(), chosen, power) : selected >= 0 ? reach(w, selected, power) : new Map<number, number>()).keys()]; }, seen, plan: () => plan, camp, send, replay, hud, card, where: (i: number) => [X(i), Z(i)] } });
