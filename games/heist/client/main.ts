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
import { Ground } from "../ground.ts";
import { store } from "../library.ts";
import { stepPlayer, type Lump, type Mover, type MoveWorld } from "../move.ts";
import { DOOR, readPlace } from "../place.ts";
import { lessonOf } from "../practice.ts";
import { IDLE, Input, LIE, PREDICTED, type Command, type Fx, type HeistState, type Player } from "../schema.ts";
import type { Content, LevelDef } from "../spec.ts";
import { highlight } from "./highlight.ts";
import { Controls } from "./controls.ts";
import { loadHeroes } from "./hero.ts";
import { Hud } from "./hud.ts";
import { rulesOf } from "./rules.ts";
import { some } from "./shapes.ts";
import { initTones, tone, type ToneName } from "./sounds.ts";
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
let content: Content | null = null, ground: Ground | null = null, made = "", open = "";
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
  if (code === "KeyT") admin.toggle();
  if (code === "Escape") menu.open = !menu.open;
};
startSound(initTones);
document.getElementById("menu")!.addEventListener("click", (e) => {
  if (controls.touching && (e.target as HTMLElement).closest(".big") && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
});

// ---------------------------------------------------------------- sounds

const TONE: Partial<Record<Fx["k"], [ToneName, number]>> = {
  drop: ["drop", 0.6], throw: ["throw", 0.7], catch: ["grab", 0.8], load: ["cash", 0.8], heave: ["heave", 0.7], honk: ["honk", 0.7], bite: ["honk", 1], wake: ["huh", 1], splash: ["splash", 0.7],
  open: ["lock", 1], ram: ["ram", 0.9], shove: ["shove", 0.8], caught: ["cuffs", 1], free: ["free", 0.9], wriggle: ["wriggle", 0.5], camera: ["camera", 0.8], phone: ["phone", 1], dark: ["dark", 1], alarm: ["alarm", 1],
  sit: ["sit", 0.8], pull: ["pull", 1], kick: ["shove", 1], go: ["engine", 1], bin: ["bin", 0.9], cling: ["grab", 1], fall: ["fall", 0.9], cone: ["throw", 0.6], hit: ["bonk", 0.9], tally: ["tally", 0.9], smash: ["ram", 1], laser: ["zap", 0.9], full: ["gasp", 1], shut: ["slam", 1],
  shortcut: ["throw", 1], tug: ["heave", 0.8], belt: ["free", 0.9], junk: ["throw", 0.9], block: ["ram", 1], spill: ["drop", 0.9],
};
/** These matter to everybody, wherever they are. */
const FAR = new Set<Fx["k"]>(["alarm", "phone", "dark", "go", "tally", "full", "shut"]);
function hear(f: Fx): void {
  if (f.k === "say") return;
  const self = state.players.get(me), far = self && !FAR.has(f.k) ? Math.hypot(f.x - self.x, f.y - self.y) : 0, near = Math.max(0, 1 - far / 17), kind = state.loot.get(f.id)?.kind ?? "", def = content?.loot[kind];
  if (f.k === "open" && f.n === DOOR.VAULT) { view.heard = (k) => tone(k === "bolt" ? "lock" : "vault", Math.max(0.35, near)); return; }
  if (f.k === "tick") return tone("tick", 0.7);
  if (f.k === "prize") return tone(f.n ? "cash" : "tally", 0.9);
  if (near <= 0) return;
  if (f.k === "grab") return tone(def?.trick === "goose" ? "honk" : f.n > 1 ? "heavy" : "grab", near * 0.7);
  if (f.k === "bump") return tone(def?.trick === "piano" ? "piano" : def && ["vase", "tank", "chandelier"].includes(def.shape) ? "glass" : "bump", near * Math.min(1, 0.45 + f.n * 0.5));
  if (f.k === "steal") return tone(f.n ? "horn" : "grab", near * 0.7);
  if (f.k === "whistle") return tone(f.n ? "horn" : "whistle", near * 0.7);
  if (f.k === "spot") return tone(f.n ? "hey" : "huh", near * 0.8);
  const t = TONE[f.k];
  if (t) tone(t[0], near * t[1]);
}
let lastThrow = -Infinity;
function show(f: Fx): void {
  if (f.id === me && (f.k === "junk" || f.k === "cone")) lastThrow = performance.now();
  view.event(f, me, state); hud.event(f, state, me);
  if (view.wrecked) { hud.shout(view.wrecked); view.wrecked = ""; }
  hear(f);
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

/** The same building as on the server, with the doors that are open there. */
function build(): Ground | null {
  if (!match.place) return null;
  if (made !== match.place) { made = match.place; ground = new Ground(readPlace(match.place)); open = ""; }
  const now = [...match.locks].map((l) => (l > 0 ? 1 : 0)).join("") + [...match.cars].map((c) => (c.gone ? 1 : 0)).join("") + match.broken.length;
  if (now !== open) { open = now; ground!.update((n) => match.locks[n] ?? 0, (n) => !!match.cars[n]?.gone, match.broken); }
  return ground;
}
function moving(g: Ground, c: Content): MoveWorld {
  const lumps: Lump[] = [];
  for (const l of match.loot.values()) { const d = c.loot[l.kind]; if (d && d.people > 1 && l.state === LIE) lumps.push({ x: l.x, y: l.y, a: l.a, long: d.long / 2, wide: d.wide / 2 }); }
  return { rules: c.world.main, frozen: match.phase === "countdown" || (match.phase === "playing" && (match.stage === "plan" || match.stage === "door")), solid: g.solid, lumps, wet: [...match.bits.values()].filter((b) => b.kind === "water") };
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (!session.update(admin, { content: (c) => { content = c; view.kinds = c.loot; view.shake = c.view.main.shake; view.zoom = c.view.main.zoom; } })) return;
  const c = content!, own = build();
  if (!own) return;
  lesson = practice.update();
  // In practice everything on the screen comes from the lesson, and the match only hears that you do nothing.
  state = lesson?.sim.state ?? match;
  // The building is that of the match, with all of its cameras.
  if (lesson) view.build(own, made, match, c);
  const self = state.players.get(me)!, g = lesson?.sim.ground ?? own;
  world = moving(own, c);
  mine ??= predict.reconciler(match.players.get(me)!, { input, fields: PREDICTED, smoothMs: 60, snap: 4, step: (ctx: { dt: number }, s: Mover, cmd: Command) => stepPlayer(s, cmd, world, ctx.dt * (match.slow || 1)) });
  const steps = predict.tick(now), busy = menu.visible;
  for (let i = 0; i < steps; i++) {
    const axis = busy ? { x: 0, y: 0 } : controls.axis(), d: Command = lesson ? { ...IDLE } : input.data;
    d.mx = Math.fround(axis.x * mirror); d.my = Math.fround(axis.y);
    d.a = !busy && controls.down("a"); d.b = !busy && controls.down("b"); d.c = !busy && controls.down("c");
    if (lesson) { practice.step(d, 1 / TICK_RATE); Object.assign(input.data, IDLE); }
    input.send();
    controls.used();
  }

  menu.update(match as never, c as never, me);
  help.set(rulesOf(c, state, controls.touching));
  const playing = state.phase === "playing", wide = !self.inGame || state.phase === "lobby" || state.phase === "countdown" || state.phase === "results" || state.stage === "plan" || state.stage === "tally", mode = c.modes[state.mode] ?? Object.values(c.modes)[0];
  view.update(state, c, g, made, me, pos, dt, wide, playing && state.stage === "quiet" ? mode.quiet - state.clock : 0);
  replay.frame(match, view.camera, view.renderer);
  const lit = view.spots.get(me);
  if (lit) lightAt(lit);
  showLaws(view.camera, (id) => { const p = state.players.get(id); return p?.inGame && p.alive && !p.seat ? pos(id, p) : null; }, 1.5);
  const R = c.world.main, ride = state.stage === "chase" ? self.seat || self.bumper : 0;
  const dash = self.seat ? R.kickWait * (ride ? 0.5 : 1) : R.dashCooldown;
  const wait = self.can === "junk" ? R.tossWait : self.can === "cone" ? R.coneWait : 0;
  const ready: [number, number, number] = [wait ? (now - lastThrow) / (1000 * wait) : 1, 1 - self.dashCd / Math.max(0.1, dash), self.shortcut ? 1 : 1 - self.whistleCd / Math.max(0.1, R.whistleWait)];
  hud.update(state, c, g, me, view, controls.touching, dt, wide, (k) => !busy && controls.down(k), ready, lesson?.sim.todo ?? null);
  controls.show(!busy && self.inGame && playing && state.stage !== "tally" && state.stage !== "plan" && state.stage !== "door" && !state.cars[ride - 1]?.escaped, hud.labels, ready, ride ? view.carAt(ride - 1).a : null);
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { heist: { room, state: match, lesson: () => lesson, me, view, controls, menu, predict, content: () => content, ground: () => ground } });
