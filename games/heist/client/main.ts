import { Predict } from "@colyseus/sdk";
import { Admin } from "../../../core/client/admin.ts";
import { noGraphics } from "../../../core/client/device.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { Help } from "../../../core/client/help.ts";
import { Menu, type MenuOptions } from "../../../core/client/menu.ts";
import { Practice } from "../../../core/client/practice.ts";
import { Replay } from "../../../core/client/replay.ts";
import { Session, lightAt, mirror, saved, showLaws, startSound } from "../../../core/client/session.ts";
import { TICK_RATE } from "../../../core/shared/config.ts";
import type { Ground } from "../ground.ts";
import { store } from "../library.ts";
import { stepPlayer, type Lump, type Mover, type MoveWorld } from "../move.ts";
import { canOpen } from "../gates.ts";
import { lessonOf } from "../practice.ts";
import { IDLE, Input, LIE, PREDICTED, type Command, type Fx, type HeistState, type Player } from "../schema.ts";
import { lookout } from "../seats.ts";
import type { Content, LevelDef } from "../spec.ts";
import { highlight } from "./highlight.ts";
import { Controls } from "./controls.ts";
import { FloorPlan } from "./floor.ts";
import { hear } from "./hearing.ts";
import { loadHeroes } from "./hero.ts";
import { Hud } from "./hud.ts";
import { rulesOf } from "./rules.ts";
import { some } from "./shapes.ts";
import { initTones } from "./sounds.ts";
import { View, type Spot } from "./view.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement, banner = document.getElementById("banner")!;
if (noGraphics) {
  banner.replaceChildren("This browser can't draw 3D", Object.assign(document.createElement("small"), { textContent: "Turn on graphics acceleration in the browser's settings, restart it and try again" }));
  throw new Error("WebGL 2 is not available");
}
banner.textContent = "Loading…";
await loadHeroes();
const session = await Session.join<HeistState, Content>("heist"), { room, me } = session, match = session.state;
const replay = new Replay(highlight, me);
session.onResume(replay.clear);
const view = new View(canvas), controls = new Controls(canvas, () => {}), help = new Help("heist");
/** What is on the screen now: the match, or in practice the lesson. */
let state = match;
let content: Content | null = null;
const floor = new FloorPlan();
const hud = new Hud(() => { menu.open = true; });

/** A small floor plan for the menu. Every robbery has another one, so this only shows the kind of building. */
function plan(l: LevelDef): SVGSVGElement {
  return drawing(JSON.stringify([l.name, l.wallColor, l.floorColor, l.rugColor, l.rooms, l.width, l.height]), () => {
    const seed = [...l.name].reduce((n, c) => n * 31 + c.charCodeAt(0) & 0xffff, 7), rooms = [{ x: 0, y: 0, w: l.width, h: l.height }];
    for (let i = 0; rooms.length < l.rooms && i < 60; i++) {
      const n = rooms.reduce((b, r, k) => (r.w * r.h > rooms[b].w * rooms[b].h ? k : b), 0), r = rooms[n], cut = 0.38 + some(seed + i) * 0.24;
      rooms.splice(n, 1, ...(r.w > r.h ? [{ ...r, w: r.w * cut }, { ...r, x: r.x + r.w * cut, w: r.w * (1 - cut) }] : [{ ...r, h: r.h * cut }, { ...r, y: r.y + r.h * cut, h: r.h * (1 - cut) }]));
    }
    return { viewBox: `-5 -4 ${l.width + 10} ${l.height + 8}`, svg: `<rect x="-5" y="-4" width="${l.width + 10}" height="${l.height + 8}" fill="${l.outColor}"/>${rooms.map((r, i) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${i % 3 === 1 ? l.rugColor : l.floorColor}" stroke="${l.wallColor}" stroke-width=".9"/>`).join("")}<rect x="-4" y="${l.height / 2 - 2}" width="2.2" height="4" rx=".7" fill="#ff5a5a"/><rect x="${l.width + 1.8}" y="${l.height / 2 - 2}" width="2.2" height="4" rx=".7" fill="#4a8dff"/>` };
  });
}
const menu = new Menu(saved("name"), { ...session.actions, console: () => admin.toggle() }, { game: "heist", store, points: "thousand", minutes: (m: Content["modes"][string]) => (m.heists * (m.quiet + m.getaway + m.chase + m.door + m.tally) + (m.heists - 1) * m.plan) / 60, map: plan as never, help: () => help.toggle(true) } satisfies MenuOptions);
const admin = new Admin({ store, ...session.console, content: () => content! });
controls.onKey = (code) => {
  if (!menu.visible && state.phase === "playing" && !lesson) {
    if (code === "KeyM") hud.map.toggle();
    if (code === "KeyI") hud.toggleCargo();
  }
  if (code === "KeyT") admin.toggle();
  if (code === "Escape") menu.open = !menu.open;
};
startSound(initTones);
document.getElementById("menu")!.addEventListener("click", (e) => {
  if (controls.touching && (e.target as HTMLElement).closest(".big") && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
});

// ---------------------------------------------------------------- sounds

let lastThrow = -Infinity;
function show(f: Fx): void {
  if (f.id === me && (f.k === "junk" || f.k === "cone")) lastThrow = performance.now();
  view.event(f, me, state); hud.event(f, state, me);
  if (view.wrecked) { hud.shout(view.wrecked); view.wrecked = ""; }
  hear(f, state, me, content, view);
}
room.onMessage("fx", (list: Fx[]) => { if (content && !lesson) for (const f of list) { replay.event(f); show(f); } });

// The room owns the clock and who is ready. Only this browser sees the practice game.
let lesson: ReturnType<typeof lessonOf> | null = null;
const practice = new Practice(() => { controls.reset(); hud.reset(); return lessonOf(match, content!, me, show); }, () => { controls.reset(); hud.reset(); });

// ---------------------------------------------------------------- prediction

const predict = Predict.get(room as any, { mode: "lerp", delay: 50 } as any) as any;
predict.attachAll("players", { mode: "lerp", fields: ["x", "y"], snap: 4 });
const input = (room as any).input({ type: Input });
let mine: any = null, last = performance.now();
let world: MoveWorld;
const pos = (id: string, p: Player): Spot => lesson ? { ...practice.at(id, p), aim: p.aim } : ({ x: predict.value(p, "x"), y: predict.value(p, "y"), aim: id === me && mine ? (mine.state as Mover).aim ?? p.aim : p.aim });

function moving(g: Ground, c: Content): MoveWorld {
  const lumps: Lump[] = [];
  for (const l of match.loot.values()) { const d = c.loot[l.kind]; if (d && d.people > 1 && l.state === LIE) lumps.push({ x: l.x, y: l.y, a: l.a, long: d.long / 2, wide: d.wide / 2 }); }
  return { rules: c.world.main, frozen: match.phase === "countdown" || (match.phase === "playing" && (match.stage === "plan" || match.stage === "door")), solid: g.solid, lumps, wet: [...match.bits.values()].filter((b) => b.kind === "water") };
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (!session.update(admin, { content: (c) => { content = c; view.shake = c.view.main.shake; view.zoom = c.view.main.zoom; } })) return;
  const c = content!, own = floor.build(match);
  if (!own) return;
  lesson = practice.update();
  // In practice everything on the screen comes from the lesson, and the match only hears that you do nothing.
  state = lesson?.sim.state ?? match;
  // The building is that of the match, with all of its cameras.
  if (lesson) view.build(own, match.place, match, c);
  const self = state.players.get(me)!, g = lesson?.sim.ground ?? own;
  world = moving(own, c);
  mine ??= predict.reconciler(match.players.get(me)!, { input, fields: PREDICTED, smoothMs: 60, snap: 4, step: (ctx: { dt: number }, s: Mover, cmd: Command) => stepPlayer(s, cmd, world, ctx.dt * (match.slow || 1)) });
  const steps = predict.tick(now), busy = menu.visible || !document.getElementById("help")!.hidden;
  for (let i = 0; i < steps; i++) {
    const axis = busy ? { x: 0, y: 0 } : controls.axis(), d: Command = lesson ? { ...IDLE } : input.data;
    d.mx = Math.fround(axis.x * mirror); d.my = Math.fround(axis.y);
    d.a = !busy && controls.down("a"); d.b = !busy && controls.down("b"); d.c = !busy && controls.down("c");
    if (lesson) { practice.step(d, 1 / TICK_RATE); Object.assign(input.data, IDLE); }
    input.send();
    controls.used();
  }

  menu.update(match as never, c as never, me);
  help.set(rulesOf(c, state, controls.touching, me));
  const playing = state.phase === "playing", wide = !self.inGame || state.phase === "lobby" || state.phase === "countdown" || state.phase === "results" || state.stage === "plan" || state.stage === "tally", mode = c.modes[state.mode] ?? Object.values(c.modes)[0];
  view.update(state, c, g, match.place, me, pos, dt, wide, playing && state.stage === "quiet" ? mode.quiet - state.clock : 0);
  replay.frame(match, view.camera, view.renderer);
  const lit = view.spots.get(me);
  if (lit) lightAt(lit);
  showLaws(view.camera, (id) => { const p = state.players.get(id); return p?.inGame && p.alive && !p.seat ? pos(id, p) : null; }, 1.5);
  const R = c.world.main, aboard = self.seat || self.bumper, ride = state.cars[aboard - 1]?.gone ? aboard : 0;
  const watching = !!(self.seat && ride && lookout(state.cars[ride - 1], me));
  const dash = watching ? R.guardWait : self.seat ? R.kickWait * (ride ? 0.5 : 1) : R.dashCooldown;
  const wait = self.can === "junk" ? R.tossWait : self.can === "cone" ? R.coneWait : 0;
  const horn = 1 - self.whistleCd / Math.max(0.1, R.whistleWait);
  const ready: [number, number, number] = [self.bumper ? 1 - self.dashCd / R.guardWait : self.can === "cover" ? horn : wait ? (now - lastThrow) / (1000 * wait) : 1, 1 - self.dashCd / Math.max(0.1, dash), self.shortcut || (self.seat && !ride) ? 1 : horn];
  if (ride && self.seat) ready[2] = canOpen(state.cars[ride - 1], R) ? 1 : 0;
  hud.update(state, c, g, me, view, controls.touching, dt, wide, (k) => !busy && controls.down(k), ready, lesson?.sim.todo ?? null);
  controls.show(!busy && self.inGame && playing && state.stage !== "tally" && state.stage !== "plan" && state.stage !== "door" && !state.cars[ride - 1]?.escaped, hud.labels, ready, ride && !watching ? view.carAt(ride - 1).a : null, !self.seat || (!!ride && !watching));
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { heist: { room, state: match, lesson: () => lesson, me, view, controls, menu, predict, content: () => content, ground: () => floor.ground } });
