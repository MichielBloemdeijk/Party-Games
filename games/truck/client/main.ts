import { openPane } from "../../../core/client/records.ts";
import { Predict } from "@colyseus/sdk";
import { Admin } from "../../../core/client/admin.ts";
import { noGraphics } from "../../../core/client/device.ts";
import { buzz } from "../../../core/client/feel.ts";
import { Help } from "../../../core/client/help.ts";
import { Menu, type MenuOptions } from "../../../core/client/menu.ts";
import { loadModels } from "../../../core/client/models.ts";
import { padOn } from "../../../core/client/pad.ts";
import { Practice } from "../../../core/client/practice.ts";
import { Replay } from "../../../core/client/replay.ts";
import { steer } from "../../../core/client/steer.ts";
import { Session, lightAt, mirror, saved, showLaws, startSound } from "../../../core/client/session.ts";
import { TICK_RATE } from "../../../core/shared/config.ts";
import { countryOf } from "../country.ts";
import { gripOf, ropeOf, stepRig, type DriveWorld, type Rig } from "../drive.ts";
import { store } from "../library.ts";
import { lessonOf, stepOf } from "../practice.ts";
import { IDLE, Input, PREDICTED, type Command, type Fx, type Player, type TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { highlight } from "./highlight.ts";
import { Between } from "./between.ts";
import { Controls } from "./controls.ts";
import { Garage } from "./garage.ts";
import { Glide } from "./glide.ts";
import { Hud } from "./hud.ts";
import { countryMap } from "./map.ts";
import { NEAR, Pickup } from "./pickup.ts";
import { rulesOf } from "./rules.ts";
import { Engine, hear, initTones } from "./sounds.ts";
import { Steady } from "./steady.ts";
import type { Spot } from "./trucks.ts";
import { View, yardColor } from "./view.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement, banner = document.getElementById("banner")!;
if (noGraphics) {
  banner.replaceChildren("This browser can't draw 3D", Object.assign(document.createElement("small"), { textContent: "Turn on graphics acceleration in the browser's settings, restart it and try again" }));
  throw new Error("WebGL 2 is not available");
}
banner.textContent = "Loading…";
await loadModels();
const session = await Session.join<TruckState, Content>("truck"), { room, state, me } = session;
const replay = new Replay(highlight, me);
session.onResume(replay.clear);
const view = new View(canvas), controls = new Controls(canvas), help = new Help("truck"), engine = new Engine();
const hud = new Hud(() => { menu.open = true; });
let content: Content | null = null;
const minutes = (m: Content["modes"][string]) => (m.shifts * m.shift + (m.shifts - 1) * m.rest) / 60;
const menu = new Menu(saved("name"), { ...session.actions, console: () => admin.toggle() }, { game: "truck", store, points: "dollars", classes: "Truck", minutes, map: countryMap as never, help: () => help.toggle() } as unknown as MenuOptions);
const garage = new Garage();
const admin = new Admin({ store, ...session.console, content: () => content! });
controls.onKey = (code) => {
  if (code === "KeyT") admin.toggle();
  if (code === "Escape") menu.open = !menu.open;
  if (/^Digit[123]$/.test(code) && state.stage === "rest") hud.stop.pick = Number(code.slice(5));
};
startSound(initTones);
// Between two shifts a controller chooses in the shop.
steer({ root: () => (state.stage === "rest" && !menu.visible && !openPane() && !document.body.classList.contains("console") && !hud.stop.root.hidden ? hud.stop.root : null), back: () => {} });
document.getElementById("menu")!.addEventListener("click", (e) => { if (controls.touching && (e.target as HTMLElement).closest(".big") && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); });

// The room owns the clock and who is ready. Only this browser sees the practice game.
const between = new Between(), STEP = 1 / TICK_RATE;
let lesson: ReturnType<typeof lessonOf> | null = null;
const practice = new Practice(() => { hud.clear(); view.chase.cut(); return lessonOf(state, content!, me, (f) => { const { sim } = lesson!; happened(f, sim.state, sim.content); }); }, () => { hud.clear(); view.chase.cut(); });

const country = () => countryOf(content!.levels[state.level] ?? Object.values(content!.levels)[0]);
function happened(f: Fx, on: TruckState, c: Content): void {
  const self = on.players.get(me), kind = on.trailers.get(on.players.get(f.id)?.trailer ?? "")?.kind ?? "";
  view.event(f, me); hud.event(f, on, c, country(), me);
  hear(f, me, self ? Math.hypot(f.x - self.x, f.y - self.y) : 0, c.loads[kind]?.trick === "chords");
  if ((controls.touching || padOn()) && f.id === me && (f.k === "bump" || f.k === "crash" || f.k === "steal" || f.k === "hitch")) buzz(35);
}
room.onMessage("fx", (list: Fx[]) => { if (content && !lesson) for (const f of list) { replay.event(f); happened(f, state, content); } });

// ---------------------------------------------------------------- prediction

const predict = Predict.get(room as any, { mode: "lerp", delay: 60 } as any) as any;
const DRAWN = ["x", "y", "dir", "tail", "ox", "oy", "sway", "v", "steer"] as const;
predict.attachAll("players", { mode: "lerp", fields: [...DRAWN], snap: 9 });
const input = (room as any).input({ type: Input });
let mine: any = null, last = performance.now(), gas = 0;
const world: DriveWorld = {
  get rules() { return content!.world.main; }, get country() { return country(); }, get frozen() { return state.phase !== "playing" || state.stage !== "shift"; },
  get loads() { return content!.loads; }, get gear() { return content!.gear; }, get grip() { return gripOf(state.weather); }, get wind() { return state.wind; },
  get rope() { return ropeOf(state.trailers.get(state.players.get(me)?.trailer ?? "")); },
};
const glide = new Glide(), steady = new Steady(), pickup = new Pickup(); view.scene.add(pickup.obj);
const exact = (p: Player): Spot => ({ x: predict.value(p, "x"), y: predict.value(p, "y"), dir: predict.value(p, "dir"), tail: predict.value(p, "tail"), ox: predict.value(p, "ox"), oy: predict.value(p, "oy"), sway: predict.value(p, "sway"), v: predict.value(p, "v"), steer: predict.value(p, "steer"), burn: p.burn });
/** Where to draw somebody. */
const pos = (id: string, p: Player): Spot => (lesson ? between.at(id, p, STEP) : id === me ? steady.at : glide.get(id) || exact(p));

/** Where to go: the yard of your load, or the nearest yard with loads when you have none. */
function goal(self: Player | undefined): { depot: number; color: string } | null {
  const on = lesson?.sim.state ?? state;
  if (!self?.inGame || on.phase !== "playing") return null;
  const C = country(), t = self.trailer ? on.trailers.get(self.trailer) : undefined;
  if (t) return { depot: t.to, color: yardColor(t.to) };
  let best = -1, least = 1e9;
  for (const d of C.depots) { if (on.want[d.n] === 0) continue; const far = Math.hypot(d.x - self.x, d.y - self.y); if (far < least) { least = far; best = d.n; } }
  return best < 0 || least < NEAR ? null : { depot: best, color: "#ffffff" };
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (!session.update(admin, { content: (c) => { content = c; } })) return;
  lesson = practice.update();
  // In practice everything on the screen comes from the lesson, and the match only hears that you do nothing.
  const real = state.players.get(me)!, on = lesson?.sim.state ?? state, c = lesson?.sim.content ?? content!, self = on.players.get(me)!;
  mine ??= predict.reconciler(real, { input, fields: PREDICTED, smoothMs: 70, snap: 6, step: (ctx: { dt: number }, s: Rig, cmd: Command) => stepRig(s, cmd, world, ctx.dt) });
  const steps = predict.tick(now), busy = menu.visible;
  for (const [id, p] of state.players) if (id !== me && p.inGame) glide.step(id, exact(p), dt);
  between.time(now, STEP);
  for (let i = 0; i < steps; i++) {
    const d: Command = lesson ? { ...IDLE } : input.data;
    d.steer = busy ? 0 : Math.fround(controls.steer * mirror); d.gas = busy ? 0 : controls.gas;
    // The dock stops you, and everybody still pushes backwards at that moment.
    const came = view.show.arrivals.mine; if (came >= 0 && came < 1.3 && d.gas < 0) d.gas = 0;
    d.boost = !busy && controls.down("boost"); d.hook = !busy && controls.down("hook"); d.honk = !busy && controls.down("honk"); d.pick = state.stage === "rest" ? hud.stop.pickFor(state.shift) : 0;
    gas = d.gas;
    if (lesson) { between.keep(lesson.sim.state.players, STEP); practice.step(d, STEP); Object.assign(input.data, IDLE); }
    input.send(); controls.used();
  }
  // Only after this frame's input went out: before that your own place is one step old on a late frame.
  steady.step(exact(real), dt);
  menu.update(state as never, content! as never, me); if (menu.visible) garage.update(content!, state.players.get(me));
  help.set(rulesOf(c, controls.touching));
  const wide = !lesson && (!self.inGame || state.phase === "lobby" || state.phase === "results"), to = goal(self);
  view.goal = to; view.touch = controls.touching; { const [id, q] = lesson?.sim.prey && !self.trailer ? [...on.players].find(([, o]) => o === lesson!.sim.prey)! : []; view.prey = q ? pos(id!, q) : null; }
  // First look at what you brought, and then at what is next.
  const came = view.show.arrivals.mine; pickup.update(on, country(), self, self.inGame && view.country && !view.prey && !(came >= 0 && came < 1.2) ? pos(me, self) : null, dt);
  view.update(on, c, me, pos, gas, dt, wide);
  if (content!.modes[state.mode]?.winBy === "none") replay.clear();
  else replay.frame(state, view.camera, view.renderer);
  hud.step = lesson ? stepOf(lesson.sim, me, view.backing >= 0) : "";
  hud.update(on, c, country(), me, view, pos, controls, to?.depot ?? -1, dt); view.hand = hud.hand;
  // With the lights out you see your truck and a bit of road, and who is parking looks behind it.
  if (self.inGame) { const s = pos(me, self), far = view.backing >= 0 ? -8 : 9, at = view.screen(s.x + Math.cos(s.dir) * far, s.y + Math.sin(s.dir) * far, 1); if (at) lightAt(at); }
  engine.update(self.inGame ? pos(me, self).v : 0, gas, self.burn, on.phase === "playing" && self.inGame, dt);
  showLaws(view.camera, (id) => { const p = on.players.get(id); if (!p?.inGame) return null; const s = pos(id, p); return { x: s.x, y: s.y, aim: s.dir }; }, 1.5);
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { truck: { room, state, me, view, controls, hud, menu, predict, pos, content: () => content, country, lesson: () => lesson, mine: () => mine } });
