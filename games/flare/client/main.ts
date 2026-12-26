import { Client, type Room } from "@colyseus/sdk";
import * as THREE from "three";
import { Admin } from "../../../core/client/admin.ts";
import { initAudio, play, unlockAudio, volume } from "../../../core/client/audio.ts";
import { colorOf, teams } from "../../../core/client/character.ts";
import { Menu, type MenuContent } from "../../../core/client/menu.ts";
import { loadModels } from "../../../core/client/models.ts";
import { HEX_SIZE, TILES } from "../../../core/shared/hex.ts";
import type { Profile } from "../../../core/shared/match.ts";
import { store } from "../library.ts";
import { LAND, SIZE, buildGalaxy, distance } from "../map.ts";
import { BUILD, BUILDABLES, costOf, friends, isShip, powerCache, powered, reach, sites, type Buildable, type Cells, type Order, type World } from "../rules.ts";
import type { FlareState, Fx, Plan } from "../schema.ts";
import type { Content, LevelDef } from "../spec.ts";
import { MARK } from "./board.ts";
import { FlareHud } from "./hud.ts";
import { initTones, tone } from "./sounds.ts";
import { FlareView, type Seen } from "./view.ts";
import { toast } from "../../../core/client/dom.ts";
import { rngFrom } from "../../../core/shared/random.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement, banner = document.getElementById("banner")!;
const saved = (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private browsing */ } };
/** Survives a reload of this tab, so the server can give you your empire back. */
function tabId(): string {
  try {
    const id = sessionStorage.getItem("uid") ?? Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
    sessionStorage.setItem("uid", id);
    return id;
  } catch { return ""; }
}
const NAMES = ["Biscuit", "Comet", "Pickle", "Waffle", "Turbo", "Noodle", "Pebble", "Mango", "Sprout", "Rocket", "Badger", "Pancake"];
if (!saved("name")) save("name", NAMES[Math.floor(Math.random() * NAMES.length)]);

async function connect(): Promise<Room> {
  const client = new Client(import.meta.env.DEV ? `ws://${location.hostname}:${import.meta.env.VITE_GAME_PORT ?? 2567}` : location.origin.replace(/^http/, "ws")), color = saved("color");
  for (;;) {
    try { return await client.join("flare", { uid: tabId(), name: saved("name"), cls: saved("flare-class"), skin: saved("skin"), color: color ? Number(color) : undefined }); }
    catch (e) {
      console.warn("Could not join", e);
      banner.textContent = /full|locked/i.test(String(e)) ? "The game is full, waiting for a spot…" : "Looking for the game…";
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

banner.textContent = "Loading…";
await loadModels();
const room = await connect();
banner.textContent = "";
const state = room.state as unknown as FlareState, me = room.sessionId, view = new FlareView(canvas);
let content: Content | null = null, contentText = "", matchKey = "", phase = "", turnKey = "";
let selected = -1, hover = -1, chosen: Buildable | null = null, mouse = { x: 0, y: 0, over: false }, dirty = true, homeFor = "", plan: Plan | null = null, heard = 0;

const seat = () => state.seats.indexOf(me) + 1;
/** Your own plan, once it belongs to the round that is going on. */
const mine = () => (plan && plan.serial === state.serial && state.phase === "playing" && state.players.get(me)?.alive ? plan : null);
const myTurn = () => { const p = mine(); return !!p && !p.locked; };
const NONE: number[] = Array(SIZE).fill(0);
/** What you see: your own plan, or else what everybody knows. */
const seen = (): Seen => mine() ?? { owners: state.owners as unknown as Cells, ships: state.ships as unknown as Cells, builds: state.builds as unknown as Cells, wrecks: state.wrecks as unknown as Cells, done: NONE };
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
  cls: (o) => state.players.get(state.seats[o - 1])?.cls ?? "", team: (o) => (teams.count ? state.players.get(state.seats[o - 1])?.team ?? 0 : 0),
}; };

room.onMessage("toast", (t: string) => toast(t));
room.onMessage("plan", (p: Plan) => { plan = p; dirty = true; });
room.onMessage("fx", (list: Fx[]) => {
  if (!content) return;
  // When a round is over everybody's moves arrive together. Your own were already shown while planning.
  const now = performance.now(), reveal = list.some((f) => f.k === "move" && f.by !== seat());
  if (reveal && now - heard > 500) { heard = now; tone("reveal", 0.5); }
  if (list.length > 1 || reveal) list = list.filter((f) => f.k !== "move" || f.by !== seat());
  for (const f of list) {
    view.event(f, color, content);
    hud.event(f, state);
    if (f.k === "move" && !reveal) tone("move", 0.4);
    if (f.k === "clash") tone("clash", 0.6);
    if (f.k === "end") tone("fall", 1);
    if (f.k === "place") tone("build", 0.4);
    if (f.k === "take") tone(f.lost ? "boom" : "take", f.lost ? 0.7 : 0.35);
    if (f.k === "wreck") tone("boom", 0.4);
    if (f.k === "salvage") tone("salvage", 0.4);
    if (f.k === "fall") tone("fall", 0.9);
    if (f.k === "flare") tone("flare", 0.8);
    if (f.k === "undo") tone("select", 0.4);
    if (f.k === "turn" && f.id === me && state.phase !== "lobby") { tone("turn", 0.7); navigator.vibrate?.(60); }
  }
});
room.onStateChange(() => { dirty = true; });
room.onLeave(() => { banner.textContent = "Reconnecting…"; setTimeout(() => location.reload(), 1500); });

const send = (o: Order) => room.send("order", o);
send({ k: "sync" });
const isHost = () => !!state.players.get(me)?.host;
function profile(p: Profile): void {
  if (p.name !== undefined) save("name", p.name);
  if (p.cls !== undefined) save("flare-class", p.cls);
  if (p.skin !== undefined) save("skin", p.skin);
  if (p.color !== undefined) save("color", String(p.color));
  room.send("profile", p);
}

/** A small drawing of a galaxy. */
const maps = new Map<string, SVGSVGElement>();
function levelMap(l: LevelDef): SVGSVGElement {
  const key = JSON.stringify(l);
  let svg = maps.get(key);
  if (!svg) {
    if (maps.size > 60) maps.clear();
    const { land } = buildGalaxy(l, 3, rngFrom(5)), path = ["", "", "", "", "", ""], r = (Math.max(...land.map((v, i) => (v ? TILES[i].ring : 0))) + 0.8) * 2;
    const pts = [0, 1, 2, 3, 4, 5].map((i) => [Math.sin((i * Math.PI) / 3) * HEX_SIZE * 0.9, Math.cos((i * Math.PI) / 3) * HEX_SIZE * 0.9]);
    land.forEach((v, i) => { path[v] += "M" + pts.map(([x, y]) => `${(TILES[i].x + x).toFixed(2)} ${(TILES[i].y + y).toFixed(2)}`).join("L") + "Z"; });
    const fill = ["", "#c9a25c", "#a05cff", "#6aa8f0", l.holeColor, "#a8543c"];
    svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `${-r} ${-r} ${r * 2} ${r * 2}`);
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = [LAND.SUN, LAND.NEBULA, LAND.GIANT, LAND.HOLE, LAND.DWARF].map((k) => `<path d="${path[k]}" fill="${fill[k]}"/>`).join("");
    maps.set(key, svg);
  }
  return svg.cloneNode(true) as SVGSVGElement;
}

// ---------------------------------------------------------------- orders

function clear(): void { selected = -1; chosen = null; dirty = true; }
function choose(b: Buildable): void {
  if (!myTurn()) return;
  if (plan!.energy < costOf(world(), seat(), b)) { tone("no"); return toast("Not enough energy"); }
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
  if (chosen) {
    if (!sites(w, o, chosen, power).has(i)) { tone("no"); return toast(isShip(chosen) ? "New fleets go to your own systems, or over a lane into the next one" : "This needs a system of your own with a free planet"); }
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
let moved = 0, multi = false;
canvas.addEventListener("pointerdown", (e) => {
  (document.activeElement as HTMLElement | null)?.blur?.();
  if (!fingers.size) { moved = 0; multi = false; }
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size > 1) multi = true;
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
  } else if (moved > 8) view.drag(old.x, old.y, e.clientX, e.clientY);
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
});
const up = (e: PointerEvent, tap: boolean) => {
  if (!fingers.delete(e.pointerId) || !tap || moved > 8 || multi) return;
  if (e.button === 2) return clear();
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
addEventListener("keydown", (e) => {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName) || e.ctrlKey && e.code !== "KeyZ" || e.metaKey) return;
  if (e.code === "KeyT") admin.toggle();
  if (e.code === "Escape") { if (!menu.open && (chosen || selected >= 0)) clear(); else menu.open = !menu.open; }
  if (e.code === "KeyH") hud.toggleHelp();
  if (menu.visible) return;
  if (e.code === "KeyX") clear();
  if (e.code === "KeyZ") undo();
  if (e.code === "KeyC") view.overview();
  if (e.code === "Space") { e.preventDefault(); nextShip(); }
  if (e.code === "Enter" && !e.repeat) { e.preventDefault(); end(); }
  if (/^Digit[1-8]$/.test(e.code)) choose(BUILDABLES[Number(e.code[5]) - 1]);
});

const hud = new FlareHud({ menu: () => { menu.open = true; }, choose, undo, end, find: (id) => {
  const o = state.seats.indexOf(id) + 1;
  for (let i = 0; i < SIZE; i++) if (state.owners[i] === o && state.builds[i] & BUILD.CORE) return view.focus(i);
} });
const menu = new Menu(saved("name"), {
  profile, match: (m) => room.send("match", m), enter: () => room.send("enter"), leave: () => room.send("leave"), claim: () => room.send("claim"), console: () => admin.toggle(), style: () => {},
}, { game: "flare", points: "percent of all systems", classes: "Faction", styles: ["modern"], map: levelMap as (l: never) => SVGSVGElement });
const admin = new Admin({ store, behaviour: false, state: () => state, content: () => content!, me: () => me, isHost, edit: (op) => room.send("content", op), match: (m) => room.send("match", m) });

try { initAudio(); initTones(); } catch (e) { console.warn("No sound on this device", e); }
for (const type of ["pointerdown", "keydown", "pointerup"]) addEventListener(type, unlockAudio);
if (!saved("flare-help")) { save("flare-help", "seen"); hud.toggleHelp(true); }

// ---------------------------------------------------------------- every frame

let last = performance.now(), hoverKey = "", lastClock = 0;
function frame(now: number): void {
  requestAnimationFrame(frame);
  view.pace(now - last);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  const self = state.players?.get(me);
  if (!self || !state.content || state.content === "{}" || state.land.length < SIZE || !state.seats.length) return;
  if (state.content !== contentText) {
    contentText = state.content;
    content = JSON.parse(contentText) as Content;
    volume.value = content.view.main.volume;
    admin.refresh();
    dirty = true;
  }
  const mk = [state.mode, state.level, state.botCount, state.botLevel, state.openAdmin, isHost()].join();
  if (mk !== matchKey) { matchKey = mk; admin.refresh(); }
  teams.count = (content!.modes[state.mode]?.teams ?? 0) >= 2 ? Math.floor(content!.modes[state.mode].teams) : 0;
  if (state.phase !== phase) { if (state.phase === "results" && phase) play("win"); phase = state.phase; clear(); }
  const tk = `${state.serial}`;
  if (tk !== turnKey) { turnKey = tk; clear(); }
  if (myTurn() && content!.modes[state.mode].turnTime && state.clock <= 5 && state.clock !== lastClock) tone("tick", 0.5);
  lastClock = state.clock;

  const w = world(), o = seat(), v = seen(), over = menu.visible ? -1 : mouse.over ? view.pick(mouse.x, mouse.y) : now - touched < 2500 ? hover : -1;
  if (over !== hover && mouse.over) hover = over;
  const hk = `${over}`;
  if (hk !== hoverKey) { hoverKey = hk; dirty = true; }
  if (dirty) {
    dirty = false;
    const marks = new Map<number, number>(), power = powerCache(w), dead = new Set<number>(), planned = new Set<number>();
    if (myTurn()) {
      // Keep building as long as there is money for another one.
      if (chosen && plan!.energy < costOf(w, o, chosen)) chosen = null;
      if (selected >= 0 && (v.owners[selected] !== o || !v.ships[selected] || v.done[selected])) selected = -1;
      const to = chosen ? sites(w, o, chosen, power).keys() : selected >= 0 ? reach(w, selected, power).keys() : [];
      for (const i of to) marks.set(i, v.owners[i] && !friends(w, o, v.owners[i]) ? MARK.ATTACK : chosen ? MARK.BUILD : MARK.MOVE);
    }
    for (let i = 0; i < SIZE; i++) {
      if (v.owners[i] && !power(v.owners[i]).has(i)) dead.add(i);
      if (v.owners[i] !== state.owners[i]) planned.add(i);
    }
    view.update(state, v, content!, hex, { color, dead, planned, marks, hover: over, selected, warn: state.phase !== "lobby" && state.flareIn && state.flareIn <= 2 ? state.flareDir : -1, lit: state.lit - 1 }, myTurn() ? o : 0);
    hud.update(state, w, { owner: o, planning: myTurn(), locked: !!mine()?.locked, energy: mine()?.energy ?? self.energy, canUndo: !!mine()?.canUndo, chosen, fresh: myTurn() ? fresh().length : 0 }, hex);
    // Start a match close to your own Core.
    const home = state.phase === "lobby" || !o ? "" : `${state.seats.join()}${[...state.land].join("")}`;
    if (home !== homeFor) {
      homeFor = home;
      if (!home) view.overview();
      else for (let i = 0; i < SIZE; i++) if (state.owners[i] === o && state.builds[i] & BUILD.CORE) view.focus(i, 17);
    }
  }
  hud.tip(state, w, menu.visible ? -1 : over, mouse.x, mouse.y);
  menu.update(state as never, content as unknown as MenuContent, me, "modern");
  view.render(dt, content!);
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { flare: { room, state, view, menu, click, choose, end, undo, seat, world, distance, powered, fresh, seen, plan: () => plan } });
