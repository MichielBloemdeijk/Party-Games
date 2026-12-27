import { Predict } from "@colyseus/sdk";
import { TICK_RATE } from "../../../core/shared/config.ts";
import type { Content } from "../spec.ts";
import { store } from "../library.ts";
import { circleHitsWall } from "../geometry.ts";
import { MAX_TILES, circleHitsBlock, gridOf, wallBetween } from "../grid.ts";
import { solids, stepPlayer, type Mover, type MoveWorld } from "../move.ts";
import { Input, PREDICTED, TILE, type Command, type Fx, type GameState, type Player } from "../schema.ts";
import { Admin } from "../../../core/client/admin.ts";
import { audioState, play, played, setSounds } from "../../../core/client/audio.ts";
import { Controls } from "./controls.ts";
import { setCrosshair } from "./crosshair.ts";
import { colorOf, teams } from "../../../core/client/character.ts";
import { noGraphics } from "../../../core/client/device.ts";
import { STYLES, isStyle, type Style } from "./look.ts";
import { Session, lightAt, showLaws, mirror, save, saved, startSound } from "../../../core/client/session.ts";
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

const session = await Session.join<GameState, Content>("crumble"), { room, state, me, profile } = session;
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
let content: Content | null = null;

room.onMessage("fx", (list: Fx[]) => { if (content) for (const f of list) { if (f.k === "hit" && f.id === me && touch.active) navigator.vibrate?.(Math.min(60, 12 + f.power * 8)); if ((f.k === "dash" || f.k === "boo") && f.id === me) touch.done("dash"); if (f.k === "throw" && f.id === me) touch.done("b"); view.event(f, state, content, me); hud.event(f, state); } });

const pick = (cls: string) => profile({ cls });
const hud = new Hud(() => { menu.open = true; });
const menu = new Menu(saved("name"), {
  ...session.actions, console: () => admin.toggle(), style: (s) => void setStyle(s),
}, { game: "crumble", points: "knockouts", styles: Object.keys(STYLES) as Style[], map: levelMap, mapNeeds: (c: Content) => c.obstacles, painter: paintHero });
const admin = new Admin({
  store, painter: (id, onRefresh) => painter({ content: () => content!, edit: session.console.edit }, id, onRefresh),
  ...session.console, content: () => content!,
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
startSound();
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
  get grid() { return gridOf(content!.levels[state.level]); },
  get tiles() { return state.tiles as unknown as ArrayLike<number>; },
  solid: (x, y) => { const i = world.grid.at(x, y); return i >= 0 && state.tiles[i] !== TILE.GONE; },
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
    const blocked = circleHitsBlock(world.grid, world.tiles, w.x, w.y, 0.05) || wallBetween(world.grid, world.tiles, at.x, at.y, w.x, w.y) || (R.barriersNeedFloor && !world.solid(w.x, w.y)) || [...state.obstacles.values()].some((o) => Math.hypot(o.x - w.x, o.y - w.y) < o.r) || [...state.players.values()].some((p) => p.alive && p.fall === 0 && circleHitsWall(predict.value(p, "x"), predict.value(p, "y"), R.playerRadius, w));
    wall = { ...w, ok: !blocked, ready: self.barrierCd <= 0 };
  }
  if (dash) {
    // Runs the real movement code on a copy, so the preview stops at walls just like the dash will.
    const s = {} as Record<string, unknown>;
    for (const k of PREDICTED) s[k] = mine.state[k];
    const m = Object.assign(s as unknown as Mover, { x: at.x, y: at.y, dashT: 0, dashCd: 0 });
    const cmd: Command = { mx: dash.x, my: dash.y, aim: 0, dist: 1, a: false, b: false, barrier: false, dash: true, reload: false };
    const still = { rules: R, frozen: false, solid: world.solid, walls: world.walls, grid: world.grid, tiles: world.tiles };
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
  if (!session.update(admin, { content: (c) => { content = c; } }) || state.tiles.length < MAX_TILES) return;
  const self = state.players.get(me)!;

  mine ??= predict.reconciler(self, {
    input,
    fields: PREDICTED,
    step: (ctx: { dt: number }, s: Mover, cmd: Command) => stepPlayer(s, cmd, content!.classes[self.cls] ?? Object.values(content!.classes)[0], world, ctx.dt),
    smoothMs: 50,
    snap: 3,
  });

  const steps = predict.tick(now);
  if (touch.active) {
    const at = pos(self), enemies = [...state.players].filter(([id, p]) => id !== me && p.alive && p.fall === 0 && !view.hidden.has(id) && !(teams.count && p.team === self.team)).map(([, p]) => p);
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
    d.mx = Math.fround(axis.x * mirror);
    d.my = Math.fround(axis.y);
    d.aim = Math.fround(Math.atan2(dy, dx));
    d.dist = Math.min(60, Math.hypot(dx, dy));
    for (const k of ["a", "b", "barrier", "dash", "reload"] as const) d[k] = !busy && (touch.active ? touch.down(k) : controls.down(k));
    input.send();
    controls.used();
  }

  menu.update(state, content!, me, style);
  setCrosshair(colorOf(self), style);
  if (!touch.active) aimAt = view.pointAt(controls.ndc.x, controls.ndc.y);
  view.update(state, content!, me, pos, aimAt, dt, state.phase === "lobby" || !self.inGame);
  hud.update(state, content!, me, view, pos, pick);
  const lit = pos(self);
  lightAt(view.toScreen(lit.x, 0.5, lit.y));
  showLaws(view.camera, (id) => { const p = state.players.get(id); return p?.alive && p.fall === 0 ? { ...pos(p), hidden: view.hidden.has(id) } : null; });
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { crumble: { audioState, played, setStyle, room, menu, touch, state, view, controls, predict, reconciler: () => mine, content: () => content } });
