import { Client, Predict, type Room } from "@colyseus/sdk";
import { TICK_RATE } from "../../../core/shared/config.ts";
import type { Content } from "../spec.ts";
import { store } from "../library.ts";
import { circleHitsWall } from "../geometry.ts";
import { TILES, tileAt } from "../../../core/shared/hex.ts";
import { solids, stepPlayer, type Mover, type MoveWorld } from "../move.ts";
import type { Profile } from "../sim.ts";
import { Input, PREDICTED, TILE, type Command, type Fx, type GameState, type Player } from "../schema.ts";
import { Admin } from "../../../core/client/admin.ts";
import { audioState, initAudio, play, played, setSounds, unlockAudio, volume } from "../../../core/client/audio.ts";
import { Controls } from "./controls.ts";
import { setCrosshair } from "./crosshair.ts";
import { colorOf, teams } from "../../../core/client/character.ts";
import { noGraphics } from "../../../core/client/device.ts";
import { STYLES, isStyle, type Style } from "./look.ts";
import { Menu } from "../../../core/client/menu.ts";
import { loadModels } from "../../../core/client/models.ts";
import { Hud } from "./hud.ts";
import { levelMap } from "./map.ts";
import { painter } from "./painter.ts";
import { paintHero } from "./sprites.ts";
import { Touch } from "./touch.ts";
import { View } from "./view.ts";
import { toast } from "../../../core/client/dom.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const banner = document.getElementById("banner")!;
const saved = (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private browsing */ } };

/** Survives a reload of this tab, so the server can give you your score and team back. */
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
  // In development the page and the game server use different ports.
  const client = new Client(import.meta.env.DEV ? `ws://${location.hostname}:${import.meta.env.VITE_GAME_PORT ?? 2567}` : location.origin.replace(/^http/, "ws"));
  const color = saved("color");
  for (;;) {
    try { return await client.join("crumble", { uid: tabId(), name: saved("name"), cls: saved("class"), skin: saved("skin"), color: color ? Number(color) : undefined }); }
    catch (e) {
      console.warn("Could not join", e);
      banner.textContent = /full|locked/i.test(String(e)) ? "The game is full, waiting for a spot…" : "Looking for the game…";
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

// ---------------------------------------------------------------- look and sound, a personal choice

let style: Style = isStyle(saved("style")) ? saved("style") as Style : "modern";
function dress(): void {
  document.body.classList.toggle("retro", style === "retro");
  setSounds(style);
}
dress();
if (style === "modern") {
  banner.textContent = "Loading…";
  await loadModels().catch((e) => { console.warn("Could not load the 3D characters", e); style = "retro"; dress(); });
}

if (noGraphics) {
  banner.replaceChildren("This browser can't draw 3D", Object.assign(document.createElement("small"), { textContent: "Turn on graphics acceleration in the browser's settings, restart it and try again" }));
  throw new Error("WebGL 2 is not available");
}

const room = await connect();
banner.textContent = "";
const state = room.state as unknown as GameState;
const me = room.sessionId;
const view = new View(canvas, style), controls = new Controls(canvas), touch = new Touch((on) => view.setMobile(on));
view.setMobile(touch.active);
async function setStyle(next: Style): Promise<void> {
  if (next === style) return;
  if (next === "modern") {
    try { await loadModels(); } catch { toast("Could not load the 3D characters"); return; }
  }
  style = next;
  save("style", next);
  dress();
  view.setStyle(next);
  play("ko");
}
let content: Content | null = null, contentText = "", matchKey = "", phase = "";

room.onMessage("toast", (t: string) => toast(t));
room.onMessage("fx", (list: Fx[]) => { if (content) for (const f of list) { if (f.k === "hit" && f.id === me && touch.active) navigator.vibrate?.(Math.min(60, 12 + f.power * 8)); if ((f.k === "dash" || f.k === "boo") && f.id === me) touch.done("dash"); if (f.k === "throw" && f.id === me) touch.done("b"); view.event(f, state, content, me); hud.event(f, state); } });
// The dev server restarts on code changes, so reconnect by reloading.
room.onLeave(() => { banner.textContent = "Reconnecting…"; setTimeout(() => location.reload(), 1500); });

const isHost = () => !!state.players.get(me)?.host;
function profile(p: Profile): void {
  if (p.name !== undefined) save("name", p.name);
  if (p.cls !== undefined) save("class", p.cls);
  if (p.skin !== undefined) save("skin", p.skin);
  if (p.color !== undefined) save("color", String(p.color));
  room.send("profile", p);
}
const pick = (cls: string) => profile({ cls });
const hud = new Hud(() => { menu.open = true; });
const menu = new Menu(saved("name"), {
  profile, match: (m) => room.send("match", m), enter: () => room.send("enter"), leave: () => room.send("leave"), claim: () => room.send("claim"), console: () => admin.toggle(), style: (s) => void setStyle(s),
}, { game: "crumble", points: "knockouts", styles: Object.keys(STYLES) as Style[], map: levelMap, mapNeeds: (c: Content) => c.obstacles, painter: paintHero });
const admin = new Admin({
  store, painter: (id, onRefresh) => painter({ content: () => content!, edit: (op) => room.send("content", op) }, id, onRefresh),
  state: () => state, content: () => content!, me: () => me, isHost,
  edit: (op) => room.send("content", op),
  match: (m) => room.send("match", m),
});
controls.onKey = (code) => {
  if (code === "KeyT") admin.toggle();
  if (code === "Escape") menu.open = !menu.open;
  if (code === "KeyH") hud.toggleHelp();
  if (code === "KeyV") { const all = Object.keys(STYLES) as Style[]; void setStyle(all[(all.indexOf(style) + 1) % all.length]); }
  if (code.startsWith("Digit") && content && !menu.visible) {
    const cls = Object.keys(content.classes)[Number(code.slice(5)) - 1];
    if (cls) pick(cls);
  }
};
try { initAudio(); } catch (e) { console.warn("No sound on this device", e); }
addEventListener("pointerdown", unlockAudio);
addEventListener("keydown", unlockAudio);
// On touch screens only the end of a tap counts as permission to play sound.
addEventListener("pointerup", unlockAudio);
// Phones have little room, so the main menu button also hides the browser's bars where that is possible.
document.getElementById("menu")!.addEventListener("click", (e) => {
  if (touch.active && (e.target as HTMLElement).closest(".big") && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
});

// ---------------------------------------------------------------- prediction

const predict = Predict.get(room as any, { mode: "lerp", delay: 50 } as any) as any;
predict.attachAll("players", { mode: "lerp", fields: ["x", "y"], snap: 3 });
const input = (room as any).input({ type: Input });
const world: MoveWorld = {
  get rules() { return content!.world.main; },
  get frozen() { return state.phase === "countdown" || state.phase === "lobby"; },
  solid: (x, y) => { const i = tileAt(x, y); return i >= 0 && state.tiles[i] !== TILE.GONE; },
  walls: () => solids(state),
};
let mine: any = null;
const fallback = { x: 0, y: 0 };

function pos(p: Player): { x: number; y: number; aim: number } {
  const own = p === state.players.get(me);
  return { x: predict.value(p, "x"), y: predict.value(p, "y"), aim: own ? Math.atan2(aimAt.y - predict.value(p, "y"), aimAt.x - predict.value(p, "x")) : p.aim };
}

/** Previews of what the held touch buttons would do. */
function showHeld(self: Player, at: { x: number; y: number }): void {
  const { b, barrier, dash } = menu.visible || !self.alive || self.fall > 0 ? {} as typeof touch.held : touch.held;
  const C = content!.classes[self.cls] ?? Object.values(content!.classes)[0], R = content!.world.main;
  view.setTarget(b ? { x: at.x + b.x, y: at.y + b.y } : null, content!.weapons[self.b?.weapon ?? ""]?.blastRadius || 0.5);

  let wall = null, run = null;
  if (barrier) {
    const w = { x: at.x + barrier.x * C.barrierDistance, y: at.y + barrier.y * C.barrierDistance, a: Math.atan2(barrier.y, barrier.x), len: C.barrierLength };
    const blocked = (R.barriersNeedFloor && !world.solid(w.x, w.y)) || [...state.obstacles.values()].some((o) => Math.hypot(o.x - w.x, o.y - w.y) < o.r) || [...state.players.values()].some((p) => p.alive && p.fall === 0 && circleHitsWall(predict.value(p, "x"), predict.value(p, "y"), R.playerRadius, w));
    wall = { ...w, ok: !blocked, ready: self.barrierCd <= 0 };
  }
  if (dash) {
    // Runs the real movement code on a copy, so the preview stops at walls just like the dash will.
    const s = {} as Record<string, unknown>;
    for (const k of PREDICTED) s[k] = mine.state[k];
    const m = Object.assign(s as unknown as Mover, { x: at.x, y: at.y, dashT: 0, dashCd: 0 });
    const cmd: Command = { mx: dash.x, my: dash.y, aim: 0, dist: 1, a: false, b: false, barrier: false, dash: true, reload: false };
    const still = { rules: R, frozen: false, solid: world.solid, walls: world.walls };
    for (let i = 0; i < TICK_RATE; i++) { stepPlayer(m, cmd, C, still, 1 / TICK_RATE); if (m.dashT <= 0) break; }
    run = { from: at, to: { x: m.x, y: m.y }, ok: world.solid(m.x, m.y), ready: self.dashCd <= 0 };
  }
  view.setGhosts(wall, run);
}
let aimAt = fallback, last = performance.now();

function frame(now: number): void {
  requestAnimationFrame(frame);
  view.pace(now - last);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  const self = state.players?.get(me);
  if (!self || !state.content || state.tiles.length < TILES.length) return;

  if (state.content !== contentText) {
    contentText = state.content;
    content = JSON.parse(contentText) as Content;
    volume.value = content.view.main.volume;
    admin.refresh();
  }
  const mk = [state.mode, state.level, state.botCount, state.botMode, state.openAdmin, isHost()].join();
  if (mk !== matchKey) { matchKey = mk; admin.refresh(); }
  if (state.phase !== phase) { if (state.phase === "results" && phase) play("win"); phase = state.phase; }

  mine ??= predict.reconciler(self, {
    input,
    fields: PREDICTED,
    step: (ctx: { dt: number }, s: Mover, cmd: Command) => stepPlayer(s, cmd, content!.classes[self.cls] ?? Object.values(content!.classes)[0], world, ctx.dt),
    smoothMs: 50,
    snap: 3,
  });

  const steps = predict.tick(now);
  if (touch.active) {
    const at = pos(self), enemies = [...state.players].filter(([id, p]) => id !== me && p.alive && p.fall === 0 && !(teams.count && p.team === self.team)).map(([, p]) => p);
    const v = touch.update(state, content!, self, at, enemies, !menu.visible);
    aimAt = { x: at.x + v.x, y: at.y + v.y };
    showHeld(self, at);
  } else {
    document.getElementById("touch")!.hidden = true;
    view.setTarget(null, 1);
    view.setGhosts(null, null);
  }
  for (let i = 0; i < steps; i++) {
    const busy = menu.visible, s = mine.state as Mover, axis = busy ? { x: 0, y: 0 } : touch.active ? touch.axis() : controls.axis(), dx = aimAt.x - s.x, dy = aimAt.y - s.y;
    const d = input.data;
    d.mx = Math.fround(axis.x);
    d.my = Math.fround(axis.y);
    d.aim = Math.fround(Math.atan2(dy, dx));
    d.dist = Math.min(60, Math.hypot(dx, dy));
    for (const k of ["a", "b", "barrier", "dash", "reload"] as const) d[k] = !busy && (touch.active ? touch.down(k) : controls.down(k));
    input.send();
    controls.used();
  }

  teams.count = (content!.modes[state.mode]?.teams ?? 0) >= 2 ? content!.modes[state.mode].teams : 0;
  menu.update(state, content!, me, style);
  setCrosshair(colorOf(self), style);
  if (!touch.active) aimAt = view.pointAt(controls.ndc.x, controls.ndc.y);
  view.update(state, content!, me, pos, aimAt, dt, state.phase === "lobby" || !self.inGame);
  hud.update(state, content!, me, view, pos, pick);
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { crumble: { audioState, played, setStyle, room, menu, touch, state, view, controls, predict, reconciler: () => mine, content: () => content } });
