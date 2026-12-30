import { Predict } from "@colyseus/sdk";
import { Admin } from "../../../core/client/admin.ts";
import { noGraphics } from "../../../core/client/device.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { Menu } from "../../../core/client/menu.ts";
import { Practice } from "../../../core/client/practice.ts";
import { Replay } from "../../../core/client/replay.ts";
import { Session, lightAt, showLaws, saved, startSound } from "../../../core/client/session.ts";
import { TICK_RATE } from "../../../core/shared/config.ts";
import { store } from "../library.ts";
import type { Ground, Mover } from "../move.ts";
import { lessonOf } from "../practice.ts";
import { MINIS } from "../rules/index.ts";
import { Input, PREDICTED, mirrored, type Command, type Fx, type PartyState, type Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { highlight } from "./highlight.ts";
import { Controls } from "./controls.ts";
import { loadHeroes } from "./hero.ts";
import { Hud } from "./hud.ts";
import type { Place } from "./stage.ts";
import { initTones } from "./sounds.ts";
import { View } from "./view.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement, banner = document.getElementById("banner")!;
if (noGraphics) {
  banner.replaceChildren("This browser can't draw 3D", Object.assign(document.createElement("small"), { textContent: "Turn on graphics acceleration in the browser's settings, restart it and try again" }));
  throw new Error("WebGL 2 is not available");
}
banner.textContent = "Loading…";
await loadHeroes();
const session = await Session.join<PartyState, Content>("minigames"), { room, state, me } = session;
const replay = new Replay(highlight, me);
session.onResume(replay.clear);
const view = new View(canvas), controls = new Controls(canvas, (on) => view.setMobile(on));
view.setMobile(controls.touching);
let content: Content | null = null;
const hud = new Hud(() => { menu.open = true; });

room.onMessage("fx", (list: Fx[]) => { if (content && !lesson) for (const f of list) { replay.event(f); view.event(f); hud.event(f, state, me); } });

const menu = new Menu(saved("name"), { ...session.actions, console: () => admin.toggle() }, {
  game: "minigames", store, points: "points",
  map: ((l: { size: number }) => drawing(String(l.size), () => ({ viewBox: "-10 -10 20 20", svg: `<circle r="${6.6 * l.size}" fill="#8fa8c8" stroke="#5b6b8f"/><circle r="1" cx="-2" cy="-1" fill="#ff6b6b"/><circle r="1" cx="2" cy="2" fill="#ffd166"/><circle r="1" cx="1.6" cy="-2.6" fill="#80ed99"/>` }))) as (l: never) => SVGSVGElement,
});
const admin = new Admin({ store, ...session.console, content: () => content! });
controls.onKey = (code) => {
  if (code === "KeyT") admin.toggle();
  if (code === "Escape") menu.open = !menu.open;
};
startSound(initTones);
document.getElementById("menu")!.addEventListener("click", (e) => {
  if (controls.touching && (e.target as HTMLElement).closest(".big") && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
});
// A link such as /minigames?play=rocket picks that minigame, when you may choose.
const wanted = new URLSearchParams(location.search).get("play");
let asked = !wanted;

// ---------------------------------------------------------------- prediction

const predict = Predict.get(room as any, { mode: "lerp", delay: 50 } as any) as any;
predict.attachAll("players", { mode: "lerp", fields: ["x", "y", "z"], snap: 4 });
const input = (room as any).input({ type: Input });
let mine: any = null, ground: Ground, last = performance.now();
const moves = () => MINIS[(content!.modes[state.mode] ?? Object.values(content!.modes)[0]).game].moves;
const pos = (id: string, p: Player): Place => ({ x: predict.value(p, "x"), y: predict.value(p, "y"), z: predict.value(p, "z"), aim: id === me && mine ? (mine.state as Mover).aim ?? p.aim : p.aim });

// The room owns the clock and who is ready. Only this browser sees the practice game.
const practice = new Practice(() => lessonOf(state, content!, me, (f) => { if (view.stage) { view.event(f); hud.event(f, lesson!.sim.state, me); } }), () => controls.reset());
let lesson: ReturnType<typeof lessonOf> | null = null;
const localPos = (id: string, p: Player): Place => ({ ...practice.at(id, p), aim: p.aim });

function frame(now: number): void {
  requestAnimationFrame(frame);
  view.pace(now - last);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (!session.update(admin, { content: (c) => { content = c; } })) return;
  const self = state.players.get(me)!;
  if (!asked && state.phase === "lobby" && session.isHost()) { asked = true; if (content!.modes[wanted!] && state.mode !== wanted) session.actions.match({ mode: wanted! }); }

  lesson = practice.update();
  ground = { ...moves().ground(state, content!), world: content!.world.main, frozen: state.phase === "countdown" || state.phase === "lobby" };
  mine ??= predict.reconciler(self, {
    input, fields: PREDICTED, smoothMs: 60, snap: 4,
    step: (ctx: { dt: number }, s: Mover, cmd: Command) => moves().step(s, content!.world.main.mirror ? mirrored(cmd) : cmd, ground, ctx.dt),
  });
  const steps = predict.tick(now), busy = menu.visible;
  for (let i = 0; i < steps; i++) {
    const axis = busy ? { x: 0, y: 0 } : controls.axis(), d = input.data;
    const a = !busy && controls.down("a"), b = !busy && controls.down("b");
    const cmd = { mx: axis.x, my: axis.y, a, b };
    if (!busy && view.practice === !!lesson) view.stage?.steer?.(cmd, lesson?.sim.state.players.get(me)?.x ?? mine.state.x);
    // Keep prediction in sync with the real countdown, with neutral inputs until the rehearsal ends.
    if (lesson) practice.step(cmd, 1 / TICK_RATE);
    d.mx = lesson ? 0 : Math.fround(cmd.mx); d.my = lesson ? 0 : Math.fround(cmd.my);
    d.a = !lesson && cmd.a; d.b = !lesson && cmd.b;
    input.send();
    controls.used();
  }

  menu.update(state as never, content! as never, me);
  const shown = lesson?.sim.state ?? state, settings = lesson?.sim.content ?? content!, at = lesson ? localPos : pos;
  const player = shown.players.get(me)!;
  view.practice = !!lesson;
  view.update(shown, settings, me, at, dt, state.phase === "lobby" || !self.inGame);
  if (content!.modes[state.mode]?.winBy === "none") replay.clear();
  else replay.frame(state, view.camera, view.renderer);
  const s = view.stage!, ready: [number, number] = player.ghost ? [1 - player.barrierCd / Math.max(0.1, settings.world.main.ghostCooldown), 1] : [s.ready(player, 0), s.ready(player, 1)];
  hud.update(shown, settings, me, view, controls.touching, (k) => !busy && controls.down(k), ready, dt);
  const lit = at(me, player);
  lightAt(view.toScreen(lit.x, lit.z + 0.8, lit.y));
  showLaws(view.camera, (id) => { const p = shown.players.get(id); return p?.alive ? at(id, p) : null; }, 1.75 * settings.world.main.size);
  controls.show(!busy && self.inGame && state.phase !== "results" && state.phase !== "lobby", hud.labels, ready);
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { minigames: { room, state, view, controls, menu, predict, hud, lesson: () => lesson, content: () => content } });
