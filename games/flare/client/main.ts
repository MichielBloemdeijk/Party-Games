import * as THREE from "three";
import { Admin } from "../../../core/client/admin.ts";
import { colorOf, teams } from "../../../core/client/character.ts";
import { Session, save, saved, startSound } from "../../../core/client/session.ts";
import { joinToWatch } from "../../../core/client/long.ts";
import { Menu, type MenuContent } from "../../../core/client/menu.ts";
import { volume } from "../../../core/client/audio.ts";
import { loadModels } from "../../../core/client/models.ts";
import { HEX_SIZE, TILES } from "../../../core/shared/hex.ts";
import { store } from "../library.ts";
import { LAND, SIZE, buildGalaxy, distance } from "../map.ts";
import { BUILD, BUILDABLES, costOf, covered, friends, isShip, powerCache, powered, reach, sites, type Buildable, type Cells, type Order, type World } from "../rules.ts";
import type { CampaignOrder, Mine } from "../campaign-sim.ts";
import type { FlareState, Fx, Plan } from "../schema.ts";
import type { Content, LevelDef } from "../spec.ts";
import { STYLES, isStyle, type Style } from "./art.ts";
import { MARK } from "./board.ts";
import { CampaignScreen } from "./campaign.ts";
import { CAMPAIGN_HELP } from "./campaign-hud.ts";
import { FlareHud, HELP } from "./hud.ts";
import { initTones, tone } from "./sounds.ts";
import { FlareView, type Seen } from "./view.ts";
import type { HelpPart } from "../../../core/client/help.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { el, toast } from "../../../core/client/dom.ts";
import { rngFrom } from "../../../core/shared/random.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement, banner = document.getElementById("banner")!;
banner.textContent = "Loading…";
await loadModels();
const watch = new URLSearchParams(location.search).has("watch");
const session = watch ? null : await Session.join<FlareState, Content>("flare"), room = session?.room ?? await joinToWatch("flare"), me = session?.me ?? "", state = room.state as unknown as FlareState;
const view = new FlareView(canvas);
let content: Content | null = null, turnKey = "";
let selected = -1, hover = -1, chosen: Buildable | null = null, mouse = { x: 0, y: 0, over: false }, dirty = true, homeFor = "", plan: Plan | null = null, heard = 0;

const seat = () => state.seats.indexOf(me) + 1;
/** Your own plan, once it belongs to the round that is going on. */
const mine = () => (plan && plan.serial === state.serial && state.phase === "playing" && state.players.get(me)?.alive ? plan : null);
const myTurn = () => { const p = mine(); return !!p && !p.locked; };
const NONE: number[] = Array(SIZE).fill(0);
/** What you see: your own plan, or else what everybody knows. */
const seen = (): Seen => camp.finale ? finale() : mine() ?? { owners: state.owners as unknown as Cells, ships: state.ships as unknown as Cells, builds: state.builds as unknown as Cells, wrecks: state.wrecks as unknown as Cells, done: NONE };
/** In the finale only the places that everybody fights for still have buildings. */
const finale = (): Seen => { const at = new Set(camp.front!.tiles.filter((_, k) => !camp.front!.nodes[k].gone)); return { owners: camp.owners(), ships: NONE, builds: [...state.builds].map((b, i) => (at.has(i) ? b : 0)), wrecks: NONE, done: NONE }; };
/** Teammates share a colour, so each gets their own shade. */
function hex(o: number): string {
  const p = state.players.get(state.seats[o - 1]);
  if (!p) return "#8892aa";
  const c = colorOf(p as never);
  if (!teams.count) return c;
  const n = [...state.seats].slice(0, o - 1).filter((id) => state.players.get(id)?.team === p.team).length;
  return n ? `#${new THREE.Color(c).offsetHSL([0, 0.045, -0.045, 0.08][n % 4], 0, [0, 0.12, -0.1, 0.05][n % 4]).getHexString()}` : c;
}
const colors = new Map<string, THREE.Color>();
const color = (o: number) => { const h = hex(o); let c = colors.get(h); if (!c) colors.set(h, (c = new THREE.Color(h))); return c; };
const world = (): World => { const v = seen(); return {
  board: { land: state.land as unknown as Cells, lanes: state.lanes as unknown as Cells, owner: v.owners, ship: v.ships, done: v.done, build: v.builds, wreck: v.wrecks },
  content: content!, lit: state.lit, start: state.owners as unknown as Cells,
  extra: camp.extra(),
  cls: (o) => state.players.get(state.seats[o - 1])?.cls ?? "", team: (o) => (camp.on ? camp.team(o) : teams.count ? state.players.get(state.seats[o - 1])?.team ?? 0 : 0),
}; };

room.onMessage("plan", (p: Plan) => { plan = p; dirty = true; });
room.onMessage("fx", (list: Fx[]) => {
  if (!content) return;
  // When a round is over everybody's moves arrive together. Your own were already shown while planning.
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
    if (f.k === "take") tone(f.lost ? "boom" : "take", f.lost ? 0.7 : 0.35);
    if (f.k === "wreck") tone("boom", 0.4);
    if (f.k === "salvage") tone("salvage", 0.4);
    if (f.k === "broke" && f.id === me) toast("Your energy ran out, and all your fleets were lost");
    if (f.k === "fall") tone("fall", 0.9);
    if (f.k === "flare") tone("flare", 0.8);
    if (f.k === "undo") tone("select", 0.4);
    if (f.k === "turn" && f.id === me && state.phase !== "lobby" && !camp.round.frame) { tone("turn", 0.7); navigator.vibrate?.(60); }
  }
});
room.onStateChange(() => { dirty = true; });
room.onMessage("mine", (m: Mine) => { camp.mine = m; dirty = true; });

const send = (o: Order | CampaignOrder) => room.send("order", o);
const camp = new CampaignScreen({ state, view, me, watch, send, content: () => content!, plan: () => mine(), redraw: () => { dirty = true; }, clear: () => clear(), again: () => room.send("match", { lobby: true }) });
send({ k: "sync" });

/** A small drawing of a galaxy. */
const levelMap = (l: LevelDef): SVGSVGElement => drawing(JSON.stringify(l), () => {
  const { land } = buildGalaxy(l, 3, rngFrom(5)), path = ["", "", "", "", "", ""], r = (Math.max(...land.map((v, i) => (v ? TILES[i].ring : 0))) + 0.8) * 2;
  const pts = [0, 1, 2, 3, 4, 5].map((i) => [Math.sin((i * Math.PI) / 3) * HEX_SIZE * 0.9, Math.cos((i * Math.PI) / 3) * HEX_SIZE * 0.9]);
  land.forEach((v, i) => { path[v] += "M" + pts.map(([x, y]) => `${(TILES[i].x + x).toFixed(2)} ${(TILES[i].y + y).toFixed(2)}`).join("L") + "Z"; });
  const fill = ["", "#c9a25c", "#a05cff", "#6aa8f0", l.holeColor, "#a8543c"];
  return { viewBox: `${-r} ${-r} ${r * 2} ${r * 2}`, svg: [LAND.SUN, LAND.NEBULA, LAND.GIANT, LAND.HOLE, LAND.DWARF].map((k) => `<path d="${path[k]}" fill="${fill[k]}"/>`).join("") };
});

// ---------------------------------------------------------------- orders

function clear(): void { selected = -1; chosen = null; camp.raising = false; dirty = true; }
/** What you have for this. In a campaign everything except fleets costs minerals. */
const purse = (b: Buildable) => (camp.on && !isShip(b) ? plan!.minerals ?? 0 : plan!.energy);
function wonder(): void {
  if (!myTurn()) return;
  const again = camp.raising;
  clear();
  if (again) return;
  camp.raising = true; tone("select");
  if (document.body.classList.contains("touch")) toast("Tap one of your systems. Whoever has it gets the stars");
}
function choose(b: Buildable): void {
  if (!myTurn()) return;
  if (purse(b) < costOf(world(), seat(), b)) { tone("no"); return toast(camp.on && !isShip(b) ? "Not enough minerals" : "Not enough energy"); }
  const again = chosen === b;
  clear();
  if (!again) { chosen = b; tone("select"); }
}
const fresh = () => { const o = seat(), v = seen(), out: number[] = []; for (let i = 0; i < SIZE; i++) if (v.owners[i] === o && v.ships[i] && !v.done[i]) out.push(i); return out; };
function nextShip(): void {
  if (!myTurn()) return;
  const all = fresh();
  if (!all.length) return;
  clear();
  selected = all.find((i) => i > lastPick) ?? all[0];
  lastPick = selected;
  view.focus(selected);
  tone("select");
}
let lastPick = -1;
/** Done with planning, or on second thought not yet. */
function end(): void { const p = mine(); if (p) { clear(); send({ k: p.locked ? "open" : "end" }); } }
function undo(): void { if (myTurn() && plan!.canUndo) { clear(); send({ k: "undo" }); } }

function click(i: number): void {
  if (!content || !myTurn()) return;
  if (i < 0) return clear();
  const w = world(), power = powerCache(w), o = seat(), v = seen();
  if (camp.raising) {
    if (!camp.wonder(w).sites.includes(i)) { tone("no"); return toast("A wonder goes in a system of your own, but not in your Capital"); }
    send({ k: "raise", at: i });
    return clear();
  }
  if (chosen) {
    if (!sites(w, o, chosen, power).has(i)) { tone("no"); return toast(isShip(chosen) ? "New fleets go to your own systems, or over a lane into the next one" : chosen === "mine" ? "Mining worlds go next to your Capital or another mining world, along a lane" : "This needs a system of your own with a free planet"); }
    send({ k: "build", what: chosen, at: i });
    dirty = true;
    return;
  }
  if (selected >= 0 && i !== selected) {
    if (reach(w, selected, power).has(i)) { send({ k: "move", from: selected, to: i }); return clear(); }
    if (!(v.owners[i] === o && v.ships[i])) {
      if (v.owners[i] && !friends(w, o, v.owners[i])) { tone("no"); toast("Out of range, or too well protected"); }
      return clear();
    }
  }
  if (v.owners[i] === o && v.ships[i] && selected !== i) {
    if (v.done[i]) { tone("no"); return toast("This fleet has already moved"); }
    clear();
    selected = lastPick = i;
    tone("select");
  } else clear();
}

// ---------------------------------------------------------------- mouse and touch

const fingers = new Map<number, { x: number; y: number }>();
let moved = 0, multi = false, dragFrom = -1;
canvas.addEventListener("pointerdown", (e) => {
  (document.activeElement as HTMLElement | null)?.blur?.();
  if (!fingers.size) { moved = 0; multi = false; dragFrom = camp.finale ? camp.pick(e.clientX, e.clientY) : -1; if (!camp.holds(dragFrom)) dragFrom = -1; }
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size > 1) { multi = true; dragFrom = -1; }
  try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ }
});
canvas.addEventListener("pointermove", (e) => {
  mouse = { x: e.clientX, y: e.clientY, over: e.pointerType === "mouse" };
  const old = fingers.get(e.pointerId);
  if (!old) return;
  moved += Math.hypot(e.clientX - old.x, e.clientY - old.y);
  const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
  if (other) {
    const before = Math.hypot(old.x - other.x, old.y - other.y), after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
    if (before > 10 && after > 10) view.zoom(before / after);
    view.drag((old.x + other.x) / 2, (old.y + other.y) / 2, (e.clientX + other.x) / 2, (e.clientY + other.y) / 2);
  } else if (moved > 8 && dragFrom < 0) view.drag(old.x, old.y, e.clientX, e.clientY);
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
});
const up = (e: PointerEvent, tap: boolean) => {
  if (!fingers.delete(e.pointerId) || !tap || multi) return;
  // In the finale you can also drag ships from one place to the next.
  if (moved > 8) { const to = dragFrom >= 0 ? camp.pick(e.clientX, e.clientY) : -1; if (to >= 0 && to !== dragFrom) camp.drag(dragFrom, to); return; }
  if (camp.finale) { if (!watch) camp.tap(camp.pick(e.clientX, e.clientY)); return; }
  if (e.button === 2) return clear();
  if (camp.on && camp.tapHouse(e.clientX, e.clientY)) return;
  const i = view.pick(e.clientX, e.clientY);
  if (e.pointerType !== "mouse") { hover = i; mouse = { x: e.clientX, y: e.clientY, over: false }; touched = performance.now(); }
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
addEventListener("keydown", (e) => {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName) || e.ctrlKey && e.code !== "KeyZ" || e.metaKey) return;
  if (watch) return;
  if (e.code === "KeyT") admin!.toggle();
  if (e.code === "Escape" && camp.hud.panel) { camp.hud.panel = ""; dirty = true; }
  else if (e.code === "Escape") { if (!menu!.open && (chosen || selected >= 0 || camp.raising)) clear(); else menu!.open = !menu!.open; }
  if (e.code === "KeyV") setStyle(style === "clear" ? "galaxy" : "clear");
  if (menu!.visible) return;
  if (e.code === "KeyX") clear();
  if (e.code === "KeyZ") undo();
  if (e.code === "KeyC") view.overview();
  if (e.code === "Space") { e.preventDefault(); nextShip(); }
  if (e.code === "Enter" && !e.repeat) { e.preventDefault(); end(); }
  if (/^Digit[1-8]$/.test(e.code)) choose(BUILDABLES[Number(e.code[5]) - 1]);
});

const hud = new FlareHud({ wonder, menu: () => { if (menu) menu.open = true; }, undo, end, next: nextShip, overview: () => view.overview(), choose: (b, note) => {
  choose(b);
  // There is no mouse to point with, so say what it does.
  if (chosen && document.body.classList.contains("touch")) toast(note);
}, find: (id) => {
  const o = state.seats.indexOf(id) + 1;
  for (let i = 0; i < SIZE; i++) if (state.owners[i] === o && state.builds[i] & BUILD.CORE) return view.focus(i);
} });
// The help opens by itself the first time, but nobody can close it on a big screen.
if (watch) document.getElementById("help")!.hidden = true;
const looks = (Object.keys(STYLES) as Style[]).map((s) => el("button", { title: "Changes how the game looks, only for you (V)", onclick: () => setStyle(s) }, STYLES[s]));
let style: Style = "galaxy";
function setStyle(next: Style, keep = true): void {
  style = next;
  if (keep) save("flare-style", next);
  view.setStyle(next);
  looks.forEach((b, n) => b.classList.toggle("on", Object.keys(STYLES)[n] === next));
  dirty = true;
}
const wish = saved("flare-style");
setStyle(isStyle(wish) ? wish : "galaxy", false);
const extra = el("div");
const menu = session && new Menu(saved("name"), {
  ...session.actions, console: () => admin!.toggle(), style: () => {},
}, { game: "flare", points: "percent of all systems", classes: "Faction", styles: ["modern"], extra: [el("h2", {}, "Look"), el("div", { className: "style" }, ...looks), extra], map: levelMap as (l: never) => SVGSVGElement });
const admin = session && new Admin({ store, behaviour: false, ...session.console, content: () => content! });

startSound(initTones);

// ---------------------------------------------------------------- every frame

let last = performance.now(), hoverKey = "", lastClock = 0, watched = "";
function frame(now: number): void {
  requestAnimationFrame(frame);
  if (!camp.round.frame) view.pace(now - last);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (session) { if (!session.update(admin!, { content: (c) => { content = c; dirty = true; }, phase: clear })) return; }
  else if (state.content !== watched) { if (!state.content || state.content === "{}") return; watched = state.content; content = JSON.parse(watched) as Content; volume.value = content.view.main.volume; dirty = true; }
  if (!content) return;
  if (state.land.length < SIZE || !state.seats.length) return;
  camp.read();
  // The other game has the screen, so it also gets the graphics card.
  if (camp.round.frame) { menu?.update(state as never, menuContent(content!), me, "modern"); return; }
  const self = state.players.get(me);
  const tk = `${state.serial}`;
  if (tk !== turnKey) { turnKey = tk; clear(); }
  if (myTurn() && content!.modes[state.mode].turnTime && state.clock <= 5 && state.clock !== lastClock) tone("tick", 0.5);
  lastClock = state.clock;

  const w = world(), o = seat(), v = seen(), over = menu?.visible || camp.finale ? -1 : mouse.over ? view.pick(mouse.x, mouse.y) : now - touched < 2500 ? hover : -1;
  if (over !== hover && mouse.over) hover = over;
  const hk = `${over}`;
  if (hk !== hoverKey) { hoverKey = hk; dirty = true; }
  if (dirty) {
    dirty = false;
    const marks = new Map<number, number>(), power = powerCache(w), dead = new Set<number>(), planned = new Set<number>();
    if (myTurn()) {
      // Keep building as long as there is money for another one.
      if (chosen && purse(chosen) < costOf(w, o, chosen)) chosen = null;
      if (camp.raising) { const x = camp.wonder(w); if (x.can) for (const i of x.sites) marks.set(i, MARK.BUILD); else camp.raising = false; }
      if (selected >= 0 && (v.owners[selected] !== o || !v.ships[selected] || v.done[selected])) selected = -1;
      const to = chosen ? sites(w, o, chosen, power).keys() : selected >= 0 ? reach(w, selected, power).keys() : [];
      for (const i of to) marks.set(i, v.owners[i] && !friends(w, o, v.owners[i]) ? MARK.ATTACK : chosen ? MARK.BUILD : MARK.MOVE);
    }
    // Which systems a shield or fortress protects, or would protect here. A finger cannot point, but sees it after placing one.
    const wall = chosen === "shield" || chosen === "fort";
    if (over >= 0 && (wall && marks.has(over) || (wall || !chosen && selected < 0) && v.builds[over] & (BUILD.SHIELD | BUILD.FORT))) for (const i of covered(w, over)) marks.set(i, MARK.COVER);
    for (let i = 0; i < SIZE; i++) {
      if (v.owners[i] && !power(v.owners[i]).has(i)) dead.add(i);
      if (!camp.finale && v.owners[i] !== state.owners[i]) planned.add(i);
    }
    if (camp.finale) dead.clear();
    view.update(state, v, content!, hex, { ...(camp.on && !camp.finale ? { sectors: camp.sectors(), host: camp.host } : {}), color, dead, planned, marks, hover: over, selected, warn: state.phase !== "lobby" && !camp.finale && state.flareIn && state.flareIn <= 2 ? state.flareDir : -1, lit: state.lit - 1 }, myTurn() ? o : 0);
    camp.update(w, [...state.seats].map((_, n) => hex(n + 1)), myTurn());
    const head = camp.head(), goods = camp.goods;
    hud.update(state, w, { owner: o, planning: myTurn(), locked: !!mine()?.locked, energy: mine()?.energy ?? self?.energy ?? 0, canUndo: !!mine()?.canUndo, chosen, fresh: myTurn() ? fresh().length : 0 }, hex, camp.on && head && goods ? { head, goods, planning: camp.planning, score: (n) => camp.score(n), note: (n) => camp.note(n), wonder: camp.canWonder && o ? { ...camp.wonder(w), on: camp.raising } : null } : undefined);
    if (watch && state.phase === "lobby") hud.idle(state.winner || "Nobody has started yet");
    extras();
    // What else is at the bottom of the screen has to stay above the bar.
    const bar = document.getElementById("bar")!;
    document.body.style.setProperty("--bar", `${bar.hidden ? 0 : innerHeight - bar.getBoundingClientRect().top}px`);
    // Start a match close to your own Core.
    const home = state.phase === "lobby" || !o ? "" : `${state.seats.join()}${[...state.land].join("")}`;
    if (home !== homeFor) {
      homeFor = home;
      if (!home) view.overview();
      else for (let i = 0; i < SIZE; i++) if (state.owners[i] === o && state.builds[i] & BUILD.CORE) view.focus(i, 17);
    }
  }
  hud.tip(state, w, menu?.visible || camp.hud.panel ? -1 : over, mouse.x, mouse.y, over >= 0 && camp.on ? camp.tip(w, over) : []);
  camp.render(dt);
  menu?.update(state as never, menuContent(content!), me, "modern");
  view.render(dt, content!);
}
requestAnimationFrame(frame);
let extraKey = "";
/** What the menu and the explanation say about campaigns. */
function extras(): void {
  const long = content!.modes[state.mode]?.chapters > 0, old = state.phase === "lobby" && state.players.get(me)?.host ? state.old ?? "" : "", key = `${long}${old}`;
  if (key === extraKey) return;
  extraKey = key;
  // Nobody can take a Capital in a campaign, and there is no final round.
  hud.explain(long ? [...CAMPAIGN_HELP, ...HELP.map(([t, items]): HelpPart => [t, items.filter((x) => !/^Capture a Capital|^After the final round|^In the mode Black/.test(x))])] : HELP);
  extra.replaceChildren(...(old ? [el("h2", {}, "The campaign before this one"), el("button", { className: "line", onclick: () => send({ k: "revive" }) }, el("b", {}, "Go on with it"), el("span", {}, `Somebody stopped it in ${old}.`))] : []),
    ...(long ? [el("p", { className: "note" }, "For a big screen that everybody can see: ", el("a", { href: "/flare?watch", target: "_blank" }, "open the map without buttons"), ".")] : []));
}
/** Without factions there is nothing to choose. */
function menuContent(c: Content): MenuContent {
  return (c.world.main.factions ? c : { ...c, classes: Object.fromEntries(Object.entries(c.classes).slice(0, 1)) }) as unknown as MenuContent;
}

// For automated tests and debugging in the browser console.
Object.assign(window, { flare: { room, state, view, menu, setStyle, click, choose, end, undo, seat, world, distance, powered, fresh, seen, plan: () => plan, camp, send } });
