import { Predict } from "@colyseus/sdk";
import { TICK_RATE } from "../../../core/shared/config.ts";
import { PRACTICE } from "../../../core/shared/match.ts";
import type { Content } from "../spec.ts";
import { store } from "../library.ts";
import { circleHitsWall } from "../geometry.ts";
import { MAX_TILES, circleHitsBlock, gridOf, wallBetween } from "../grid.ts";
import { lessonOf } from "../practice.ts";
import { solids, stepPlayer, type Mover, type MoveWorld } from "../move.ts";
import { IDLE, Input, PREDICTED, TILE, type Command, type Fx, type GameState, type Player } from "../schema.ts";
import { Admin } from "../../../core/client/admin.ts";
import { audioState, played } from "../../../core/client/audio.ts";
import { highlight } from "./highlight.ts";
import { Controls } from "./controls.ts";
import { setCrosshair } from "./crosshair.ts";
import { colorOf, teams } from "../../../core/client/character.ts";
import { noGraphics } from "../../../core/client/device.ts";
import { el } from "../../../core/client/dom.ts";
import { buzz } from "../../../core/client/feel.ts";
import { sign } from "../../../core/client/game-signs.ts";
import { hint, hintsNow, padOn, walkHint } from "../../../core/client/pad.ts";
import { Practice } from "../../../core/client/practice.ts";
import { Replay } from "../../../core/client/replay.ts";
import { Session, lightAt, showLaws, mirror, saved, startSound } from "../../../core/client/session.ts";
import { Menu } from "../../../core/client/menu.ts";
import { loadModels } from "../../../core/client/models.ts";
import { Hud } from "./hud.ts";
import { levelMap } from "./map.ts";
import { painter } from "./painter.ts";
import { Select } from "./select.ts";
import { Help } from "../../../core/client/help.ts";
import { howTo } from "./intro.ts";
import { initTones } from "./sounds.ts";
import { Touch } from "./touch.ts";
import { View } from "./view.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const banner = document.getElementById("banner")!;
banner.textContent = "Loading…";
await loadModels();
banner.textContent = "";

if (noGraphics) {
  banner.replaceChildren("This browser can't draw 3D", Object.assign(document.createElement("small"), { textContent: "Turn on graphics acceleration in the browser's settings, restart it and try again" }));
  throw new Error("WebGL 2 is not available");
}

const session = await Session.join<GameState, Content>("crumble"), { room, state, me, profile } = session;
const replay = new Replay(highlight, me);
session.onResume(replay.clear);
const view = new View(canvas), controls = new Controls(canvas), touch = new Touch((on) => view.setMobile(on));
view.setMobile(touch.active);
let content: Content | null = null;

/** Something happened, in the match or in practice. */
function happened(f: Fx, state: GameState, content: Content, quiet = false): void { if (f.k === "hit" && f.id === me && (touch.active || padOn())) buzz(Math.min(60, 12 + f.power * 8)); if (padOn() && (f.k === "fall" || f.k === "down" || f.k === "giant") && f.id === me) buzz(140); if ((f.k === "dash" || f.k === "boo") && f.id === me) touch.done("dash"); if (f.k === "throw" && f.id === me) touch.done("b"); view.event(f, state, content, me); hud.event(f, state, me, view, quiet); }
room.onMessage("fx", (list: Fx[]) => { if (content && !lesson) for (const f of list) { if (!("id" in f) || !view.hidden.has(f.id)) replay.event(f); happened(f, state, content); } });

// The room owns the clock and who is ready. Only this browser sees the practice game.
let lesson: ReturnType<typeof lessonOf> | null = null;
const practice = new Practice(() => { view.wipe(); return lessonOf(state, content!, me, (f) => { const { sim } = lesson!; happened(f, sim.state, sim.content, !lesson!.got); }); }, () => { controls.reset(); touch.release(); view.wipe(); });

const pick = (cls: string) => { profile({ cls }); lesson?.sim.setClass(me, cls); };
const hud = new Hud(() => { menu.open = true; }), select = new Select(pick);
// The same screen is one tap away during a match.
const swap = el("button", { id: "swap", type: "button", tip: "Change fighter", onclick: () => { select.open = true; } }, sign("swap"));
hud.kit.root.append(swap); view.onSave = (a, mine) => hud.saved(a, mine);
const help = new Help("crumble");
let explained = "";
const explain = () => { const now = `${touch.active} ${hintsNow()}`; if (now === explained) return; explained = now; help.set(rules()); if (padOn()) swap.dataset.key = hint("C"); else delete swap.dataset.key; };
const rules = (): [string, string[]][] => [["Knock them off the edge", [howTo(), touch.active ? "Left thumb walks. Right thumb aims, and shoots when you push it further." : padOn() ? `<b>${walkHint()}</b> walk, <b>Right stick</b> aim, <b>${hint("Left click")}</b> shoot, <b>${hint("Space")}</b> dash. Push the right stick less far to throw closer. <b>${hint("R")}</b> reload, <b>${hint("C")}</b> another fighter.` : `<b>${walkHint()}</b> walk, <b>mouse</b> aim and shoot, <b>${hint("Space")}</b> dash. The buttons at the bottom name the rest.`]]];
const menu = new Menu(saved("name"), {
  ...session.actions, console: () => admin.toggle(),
}, { game: "crumble", store, points: "knockouts", map: levelMap, mapNeeds: (c: Content) => c.obstacles, suits: (m: Content["modes"][string], l: Content["levels"][string]) => m.playedOn === "any" || m.playedOn === l.grid, help: () => help.toggle(true), classes: "Change fighter", kit: { open: () => { select.open = true; } } });
const admin: Admin = new Admin({
  store, painter: (id, onRefresh) => painter({ content: () => content!, edit: session.console.edit }, id, onRefresh),
  ...session.console, content: () => content!,
});
controls.onKey = (code) => {
  if (code === "KeyT") admin.toggle();
  if (code === "Escape") menu.open = !menu.open;
  if (code === "KeyC" && !menu.visible) select.open = true;
  if (code.startsWith("Digit") && content && !menu.visible) {
    const cls = Object.keys(content.classes)[Number(code.slice(5)) - 1];
    if (cls) select.choose(cls);
  }
};
startSound(initTones);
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
  if (lesson) for (const [id, q] of lesson.sim.state.players) if (p === q) { const { x, y } = practice.at(id, p); return { x, y, aim: id === me ? Math.atan2(aimAt.y - y, aimAt.x - x) : p.aim }; }
  const own = p === state.players.get(me);
  return { x: predict.value(p, "x"), y: predict.value(p, "y"), aim: own ? Math.atan2(aimAt.y - predict.value(p, "y"), aimAt.x - predict.value(p, "x")) : p.aim };
}

/** Previews of what the held touch buttons would do. */
function showHeld(self: Player, at: { x: number; y: number }): void {
  const { b, barrier, dash } = menu.visible || !self.alive || self.fall > 0 ? {} as typeof touch.held : touch.held;
  // The same questions about the floor and the walls, asked of the game that is on the screen.
  const { state: now, content: settings } = lesson?.sim ?? { state, content: content! }, floor = now.tiles as unknown as ArrayLike<number>, solid = (x: number, y: number) => { const i = world.grid.at(x, y); return i >= 0 && floor[i] !== TILE.GONE; };
  const C = settings.classes[self.cls] ?? Object.values(settings.classes)[0], R = settings.world.main;
  view.setTarget(b ? { x: at.x + b.x, y: at.y + b.y } : null, settings.weapons[self.b?.weapon ?? ""]?.blastRadius || 0.5);

  let wall = null, run = null;
  if (barrier) {
    const w = { x: at.x + barrier.x * C.barrierDistance, y: at.y + barrier.y * C.barrierDistance, a: Math.atan2(barrier.y, barrier.x), len: C.barrierLength };
    const blocked = circleHitsBlock(world.grid, floor, w.x, w.y, 0.05) || wallBetween(world.grid, floor, at.x, at.y, w.x, w.y) || (R.barriersNeedFloor && !solid(w.x, w.y)) || [...now.obstacles.values()].some((o) => Math.hypot(o.x - w.x, o.y - w.y) < o.r) || [...now.players.values()].some((p) => p.alive && p.fall === 0 && circleHitsWall(pos(p).x, pos(p).y, R.playerRadius, w));
    wall = { ...w, ok: !blocked, ready: self.barrierCd <= 0 };
  }
  if (dash) {
    // Runs the real movement code on a copy, so the preview stops at walls just like the dash will.
    const s = {} as Record<string, unknown>;
    for (const k of PREDICTED) s[k] = lesson ? self[k] : mine.state[k];
    const m = Object.assign(s as unknown as Mover, { x: at.x, y: at.y, dashT: 0, dashCd: 0 });
    const cmd: Command = { mx: dash.x * mirror, my: dash.y, aim: 0, dist: 1, a: false, b: false, barrier: false, dash: true, reload: false };
    const still = { rules: R, frozen: false, solid: solid, walls: () => solids(now), grid: world.grid, tiles: floor };
    for (let i = 0; i < TICK_RATE; i++) { stepPlayer(m, cmd, C, still, 1 / TICK_RATE); if (m.dashT <= 0) break; }
    run = { to: { x: m.x, y: m.y }, ok: floor[world.grid.at(m.x, m.y)] < TILE.FALLING, ready: self.dashCd <= 0 };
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
  lesson = practice.update();
  // In practice everything on the screen comes from the lesson, and the match only hears that you do nothing.
  const real = state.players.get(me)!, shown = lesson?.sim.state ?? state, settings = lesson?.sim.content ?? content!, self = shown.players.get(me)!;

  mine ??= predict.reconciler(real, {
    input,
    fields: PREDICTED,
    step: (ctx: { dt: number }, s: Mover, cmd: Command) => stepPlayer(s, cmd, content!.classes[real.cls] ?? Object.values(content!.classes)[0], world, ctx.dt),
    smoothMs: 50,
    snap: 3,
  });

  const steps = predict.tick(now);
  let stickAim: { x: number; y: number } | null = null;
  if (touch.active) {
    const enemies = [...shown.players].filter(([id, p]) => id !== me && p.alive && p.fall === 0 && !view.hidden.has(id) && !(!lesson && teams.count && p.team === self.team)).map(([, p]) => p);
    // A stick gives a direction relative to the fighter, even during a dash.
    stickAim = touch.update(shown, settings, self, lesson ? self : mine.state, enemies, !menu.visible && !select.open && state.phase !== "results");
  } else {
    // A bomb lands where a controller points, so there a ring shows the place, as the mouse does by itself.
    const second = settings.weapons[self.b?.weapon ?? ""], lob = second?.kind === "lob" && self.giant <= 0, pad = controls.point(lob ? second.range : 9, mirror, menu.visible || select.open);
    stickAim = pad;
    if (!pad) aimAt = view.pointAt(controls.ndc.x, controls.ndc.y);
    document.getElementById("touch")!.hidden = true;
    const from = pos(self);
    view.setTarget(pad?.aimed && lob && self.alive && self.fall === 0 && self.b.cd <= 0 && shown.phase === "playing" ? { x: from.x + pad.x, y: from.y + pad.y } : null, second?.blastRadius || 0.5);
    view.setGhosts(null, null);
  }
  for (let i = 0; i < steps; i++) {
    const busy = menu.visible || select.open, s = lesson ? self : mine.state as Mover, axis = busy ? { x: 0, y: 0 } : touch.active ? touch.axis() : controls.axis(), dx = stickAim?.x ?? aimAt.x - s.x, dy = stickAim?.y ?? aimAt.y - s.y;
    const d: Command = lesson ? { ...IDLE } : input.data;
    d.mx = Math.fround(axis.x * mirror);
    d.my = Math.fround(axis.y);
    view.steer.set(d.mx, d.my);
    d.aim = Math.fround(Math.atan2(dy, dx));
    d.dist = Math.min(60, Math.hypot(dx, dy));
    for (const k of ["a", "b", "barrier", "dash", "reload"] as const) d[k] = !busy && (touch.active ? touch.down(k) : controls.down(k));
    if (lesson) { practice.step(d, 1 / TICK_RATE); Object.assign(input.data, IDLE, { aim: real.aim }); }
    input.send();
    controls.used();
  }

  // Sample the rendered position only after prediction has processed every input this frame.
  if (stickAim) {
    const at = pos(self);
    aimAt = { x: at.x + stickAim.x, y: at.y + stickAim.y };
    if (touch.active) showHeld(self, at);
  }
  menu.update(state, content!, me); choose();
  setCrosshair(colorOf(self));
  view.update(shown, settings, me, pos, aimAt, dt, state.phase === "lobby" || !real.inGame);
  if (content!.modes[state.mode]?.winBy === "none") replay.clear();
  else replay.frame(state, view.camera, view.renderer);
  hud.update(shown, settings, me, view, touch.active, (k) => !menu.visible && !select.open && (touch.active ? touch.down(k) : controls.down(k)), dt, state.practice);
  select.update(shown, settings, me);
  explain();
  const lit = pos(self);
  lightAt(view.toScreen(lit.x, 0.5, lit.y));
  showLaws(view.camera, (id) => { const p = shown.players.get(id); return p?.alive && p.fall === 0 ? { ...pos(p), hidden: view.hidden.has(id) } : null; });
}
/** Before the first match everybody chooses a fighter. Then the pictures, and then it starts. */
let choosing = false;
function choose(): void {
  const m = content!.modes[state.mode], on = state.phase === "countdown" && state.practice !== PRACTICE.on && !!m && state.players.get(me)!.inGame && state.timer > m.countdown + m.introTime + 0.05 && Object.keys(content!.classes).length > 1;
  if (on && !choosing) { select.open = true; select.wait = state.timer - m.countdown - m.introTime; }
  if (on && !select.open && !state.players.get(me)!.ready) profile({ ready: true });
  if (!on && choosing) select.open = false;
  select.left = on ? state.timer - m.countdown - m.introTime : 0; choosing = on;
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { crumble: { lesson: () => lesson, hud, select, audioState, played, room, menu, touch, state, view, controls, predict, reconciler: () => mine, content: () => content } });
