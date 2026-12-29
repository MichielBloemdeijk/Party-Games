import { Predict } from "@colyseus/sdk";
import { Admin } from "../../../core/client/admin.ts";
import { noGraphics } from "../../../core/client/device.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { Help } from "../../../core/client/help.ts";
import { Menu } from "../../../core/client/menu.ts";
import { Session, lightAt, saved, showLaws, startSound } from "../../../core/client/session.ts";
import { Practice } from "../../../core/client/practice.ts";
import { Replay } from "../../../core/client/replay.ts";
import { TICK_RATE } from "../../../core/shared/config.ts";
import { store } from "../library.ts";
import { buttonAt, groundOf, poleNear, step, type Ground, type Mover } from "../move.ts";
import { lessonOf } from "../practice.ts";
import { HANDLE, IDLE, Input, LIT, PREDICTED, mirrored, type BusState, type Command, type Fx, type Player } from "../schema.ts";
import { rulesOf } from "../sim.ts";
import type { Content } from "../spec.ts";
import { highlight } from "./highlight.ts";
import { Controls } from "./controls.ts";
import { loadHeroes } from "./hero.ts";
import { HELP, Hud } from "./hud.ts";
import { initTones, tone } from "./sounds.ts";
import { View, type Place } from "./view.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement, banner = document.getElementById("banner")!;
if (noGraphics) {
  banner.replaceChildren("This browser can't draw 3D", Object.assign(document.createElement("small"), { textContent: "Turn on graphics acceleration in the browser's settings, restart it and try again" }));
  throw new Error("WebGL 2 is not available");
}
banner.textContent = "Loading…";
await loadHeroes();
const session = await Session.join<BusState, Content>("walk"), { room, state, me } = session;
const replay = new Replay(highlight, me);
session.onResume(replay.clear);
const help = new Help("walk"), view = new View(canvas), controls = new Controls(canvas, (on) => { view.setMobile(on); help.set(HELP(on)); });
view.setMobile(controls.touching); help.set(HELP(controls.touching));
let content: Content | null = null;
banner.textContent = "";
const hud = new Hud(() => { menu.open = true; });
const happened = (f: Fx, of: BusState) => { view.event(f); hud.event(f, of, me, view); };
room.onMessage("fx", (list: Fx[]) => { if (content && !lesson) for (const f of list) { replay.event(f); happened(f, state); } });
// The room owns the clock and who is ready. Only this browser sees the practice game.
let lesson: ReturnType<typeof lessonOf> | null = null;
const practice = new Practice(() => lessonOf(state, content!, me, (f) => { if (lesson) happened(f, lesson.sim.state); }), () => controls.reset());

const menu = new Menu(saved("name"), { ...session.actions, console: () => admin.toggle() }, {
  game: "walk", store, points: "points", help: () => help.toggle(true),
  map: ((l: Content["levels"][string]) => drawing([l.skyColor, l.glowColor, l.grassColor].join(), () => ({
    viewBox: "-32 -18 64 36", svg: `<rect x="-32" y="-18" width="64" height="24" fill="${l.skyColor}"/><rect x="-32" y="-2" width="64" height="8" fill="${l.glowColor}"/><rect x="-32" y="4" width="64" height="14" fill="${l.grassColor}"/><rect x="-32" y="8" width="64" height="7" fill="${l.roadColor}"/><rect x="-17" y="-1" width="34" height="10" rx="2" fill="#d2413a"/><rect x="-17" y="-2" width="34" height="2" fill="#f6e8c8"/><circle cx="-10" cy="10" r="3" fill="#221f2e"/><circle cx="10" cy="10" r="3" fill="#221f2e"/><circle cx="0" cy="-6" r="3" fill="#ff3a2c"/>`,
  }))) as (l: never) => SVGSVGElement,
});
const admin = new Admin({ store, ...session.console, content: () => content! });
controls.onKey = (code) => { if (code === "KeyT") admin.toggle(); if (code === "Escape") menu.open = !menu.open; };
startSound(initTones);
document.getElementById("menu")!.addEventListener("click", (e) => { if (controls.touching && (e.target as HTMLElement).closest(".big") && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); });

// ---------------------------------------------------------------- prediction

const predict = Predict.get(room as any, { mode: "lerp", delay: 60 } as any) as any;
predict.attachAll("players", { mode: "lerp", fields: ["x", "y"], snap: 4 });
const input = (room as any).input({ type: Input });
let mine: any = null, ground: Ground, last = performance.now();
const own = () => (mine && !lesson ? (mine.state as Mover) : null);
const pos = (id: string, p: Player): Place => (lesson ? { ...practice.at(id, p), z: 0, aim: p.aim } : { x: predict.value(p, "x"), y: predict.value(p, "y"), z: 0, aim: id === me && mine ? own()!.aim ?? p.aim : p.aim });
/** What only the server knows, but a step depends on: which wheel you are at, what you carry, and how long you are still out. */
const given = (s: Mover, p: Player): Mover => Object.assign(s, { seat: p.seat, up: p.up, bag: p.bag });
/** What is within reach, for the word on the button. */
function within(p: Mover, s: BusState, G: Ground): number {
  if (s.what === LIT) for (const b of [s.lit, s.lit2]) if (b >= 0) { const [x, y] = buttonAt(b, s.long, s.wide, s.wheels.length); if (Math.hypot(p.x - x, p.y - y) < G.W.reach + 0.1) return HANDLE + b; }
  return poleNear(p, G);
}
/** The way you walked when you got the wheel. That is not steering yet: let go first, or push another way. */
let walked: { x: number; y: number } | null = null, sat = false;
/** From the thumb to the bus. At the wheel only the sides count: that way the bus throws everybody. */
function aimed(axis: { x: number; y: number }, seat: number): { x: number; y: number } {
  if (!!seat !== sat) { sat = !!seat; walked = sat ? axis : null; }
  if (!seat) return view.steer(axis.x, axis.y);
  if (walked) { if (Math.hypot(axis.x, axis.y) < 0.3 || axis.x * walked.x + axis.y * walked.y < 0.4) walked = null; else return { x: 0, y: 0 }; }
  const side = view.upright || Math.abs(axis.x) > Math.abs(axis.y) ? axis.x : axis.y;
  return { x: 0, y: Math.abs(side) > 0.35 ? Math.sign(side) : 0 };
}
const heard = { motor: 0, lit: "" };
function frame(now: number): void {
  requestAnimationFrame(frame);
  view.pace(now - last);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000)); last = now;
  if (!session.update(admin, { content: (c) => { content = c; } })) return;
  lesson = practice.update();
  // In practice everything on the screen comes from the lesson, and the match only hears that you do nothing.
  const real = state.players.get(me)!, shown = lesson?.sim.state ?? state, settings = lesson?.sim.content ?? content!, self = shown.players.get(me)!, W = settings.world.main;
  view.practice = !!lesson; view.part = lesson?.sim.part ?? 0; view.eager = !menu.visible && (controls.down("a") || controls.down("b")); ground = groundOf(state, rulesOf(content!, state.twist), me);
  mine ??= predict.reconciler(real, {
    input, fields: PREDICTED, smoothMs: 80, snap: 4,
    step: (ctx: { dt: number }, s: Mover, cmd: Command) => step(given(s, state.players.get(me)!), content!.world.main.mirror ? mirrored(cmd) : cmd, ground, ctx.dt),
  });
  const steps = predict.tick(now), busy = menu.visible;
  for (let i = 0; i < steps; i++) {
    const at = aimed(busy ? { x: 0, y: 0 } : controls.axis(), self.seat), d: Command = lesson ? { ...IDLE } : input.data;
    d.mx = Math.fround(at.x); d.my = Math.fround(at.y); d.a = !busy && controls.down("a"); d.b = !busy && controls.down("b");
    if (lesson) { practice.step(d, 1 / TICK_RATE); Object.assign(input.data, IDLE); }
    input.send(); controls.used();
  }
  menu.update(state as never, content! as never, me);
  const p = own() ?? (self as Mover);
  view.update(shown, settings, me, pos, own(), dt);
  if (content!.modes[state.mode]?.winBy === "none") replay.clear();
  else replay.frame(state, view.camera, view.renderer);
  showLaws(view.camera, (id) => { const q = shown.players.get(id); if (!q?.inGame || !q.alive) return null; const o = pos(id, q), v = view.place(o.x, o.y, 0); return { x: v.x, y: v.z, z: v.y }; }, 1.75 * W.size);
  if (self.inGame) { const o = pos(me, self); lightAt(view.onScreen(o.x, o.y, 0.8)); }
  if (shown.phase === "playing" || shown.phase === "countdown") {
    if ((heard.motor -= dt) < 0) { heard.motor = 0.2 - Math.min(0.12, view.speed * 0.005); tone("motor", view.speed > 1 ? 0.14 + view.speed * 0.008 : 0.06); }
    const lit = shown.what === LIT ? `${shown.lit} ${shown.since}` : ""; if (lit !== heard.lit) { heard.lit = lit; if (lit) tone("lit", 0.6); }
  }
  const ready: [number, number] = [1, Math.max(0, Math.min(1, 1 - (p.dashCd ?? 0) / W.dashCooldown))];
  hud.update(shown, settings, me, view, controls.touching, { x: p.x, y: p.y, held: p.held, grip: p.grip }, self.alive && !self.seat ? within(p, shown, lesson ? lesson.sim.ground(me) : ground) : -1, (k) => !busy && controls.down(k), ready, dt);
  help.set(HELP(controls.touching));
  controls.show(!busy && self.inGame && shown.phase === "playing" && shown.pause <= 0, hud.labels, ready);
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { walk: { room, state, me, view, controls, menu, predict, content: () => content, own, lesson: () => lesson } });
