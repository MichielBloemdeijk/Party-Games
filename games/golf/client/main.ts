import { Predict } from "@colyseus/sdk";
import { Admin } from "../../../core/client/admin.ts";
import { noGraphics } from "../../../core/client/device.ts";
import { el } from "../../../core/client/dom.ts";
import { buzz } from "../../../core/client/feel.ts";
import { Help } from "../../../core/client/help.ts";
import { Menu } from "../../../core/client/menu.ts";
import { tune } from "../../../core/client/menu-sounds.ts";
import { loadModels } from "../../../core/client/models.ts";
import { padOn } from "../../../core/client/pad.ts";
import { Practice } from "../../../core/client/practice.ts";
import { Replay } from "../../../core/client/replay.ts";
import { Session, lawsNow, saved, startSound } from "../../../core/client/session.ts";
import { TICK_RATE } from "../../../core/shared/config.ts";
import { lies, stepBall, type Ball } from "../ball.ts";
import type { Point } from "../course.ts";
import { store } from "../library.ts";
import { pairOf, paired } from "../oneball.ts";
import { powerOf, targetOf } from "../powers.ts";
import { lessonOf } from "../practice.ts";
import type { Hand } from "../sabotage.ts";
import { IDLE, Input, PREDICTED, STAGE, type Command, type Fx, type GolfState, type Player } from "../schema.ts";
import { holeOf } from "../sim.ts";
import type { Content } from "../spec.ts";
import { Controls } from "./controls.ts";
import { highlight } from "./highlight.ts";
import { Hud, rulesText } from "./hud.ts";
import { levelMap, modeMap } from "./map.ts";
import { GolfMusic } from "./music.ts";
import { Crew } from "./oneball.ts";
import { Placer } from "./placing.ts";
import { PowerButton } from "./powers.ts";
import { View } from "./view.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement, banner = document.getElementById("banner")!;
if (noGraphics) {
  banner.replaceChildren("This browser can't draw 3D", el("small", {}, "Turn on graphics acceleration in the browser's settings, restart it and try again"));
  throw new Error("WebGL 2 is not available");
}
banner.textContent = "Loading…";
await loadModels();

const session = await Session.join<GolfState, Content>("golf"), { room, state, me } = session;
const view = new View(canvas), controls = new Controls(canvas), help = new Help("golf"), placer = new Placer(canvas, view), powers = new PowerButton(), crew = new Crew();
room.onMessage("hand", (h: Hand) => placer.hear(h));
controls.onTouch = (on) => view.setMobile(on);
controls.begin();
let content: Content | null = null;
/** Who has your ball: you, or in One Ball the first of the two on it. */
const myself = me, leadIn = (s: GolfState) => (content && paired(content.modes[s.mode]) ? pairOf(s, myself)[0]?.[0] ?? myself : myself);

/** Something happened, in the match or in practice. */
function happened(f: Fx, s: GolfState): void {
  const me = leadIn(s); if (f.k === "slept") { crew.slept(f.id, s, myself, hud); return; }
  if (controls.touch || padOn()) {
    if (f.k === "hit" && f.id === me) buzz(8 + f.power * 25);
    if (f.k === "knock" && f.id === me) buzz(Math.min(60, 15 + f.power * 90));
    if (f.k === "pick" && f.id === me) buzz(15);
    if (f.k === "power" && f.to === me) buzz([40, 30, 40]);
    if ((f.k === "sunk" || f.k === "scored") && f.id === me) buzz([20, 40, 60]);
  }
  view.event(f, s, me);
  hud.event(f, me);
  placer.event(f, s, me);
}
const replay = new Replay<Fx, GolfState>(highlight, me);
session.onResume(replay.clear);
room.onMessage("fx", (list: Fx[]) => { if (content && !lesson) for (const f of list) { replay.event(f); happened(f, state); } });

// The room owns the clock and who is ready. Only this browser sees the practice game.
let lesson: ReturnType<typeof lessonOf> | null = null;
const practice = new Practice(() => { view.wipe(); const begun = lessonOf(state, content!, me, (f) => happened(f, begun.sim.state)); return begun; }, () => { controls.reset(); view.wipe(); });

const hud = new Hud(() => { menu.open = true; });
hud.self = me;
placer.onCaught = (id, what) => hud.tell(id, `hit your ${what}!`);
const menu = new Menu(saved("name"), { ...session.actions, console: () => admin.toggle() }, { game: "golf", store, points: "points", map: levelMap as never, modeMap: modeMap as never, mapNeeds: (c: Content) => c.holes, teams: () => (content && paired(content.modes[state.mode]) ? Math.max(...[...state.players.values()].map((p) => p.team)) : 0), help: () => help.toggle(true) });
const admin = new Admin({ store, behaviour: false, ...session.console, content: () => content! });
controls.onKey = (code) => {
  if (code === "KeyT") admin.toggle();
  if (code === "KeyR") placer.turn();
  if (code === "KeyC") placer.another();
  if (code === "KeyE") powers.press();
  // A button that has the focus gets this key itself, but not from a controller.
  if (code === "Space" && (padOn() || !document.activeElement?.matches("button"))) { if (placer.open) placer.finish(); else controls.putt(); }
  if (code === "Escape") menu.open = !menu.open;
};
startSound();
const music = new GolfMusic();
// A hidden page draws nothing, so it can't stop the music by itself.
document.addEventListener("visibilitychange", () => { if (document.hidden) music.quiet(); });
addEventListener("pagehide", () => music.quiet());
/** The lobby has its own tune, and Musical Statues its own march that everybody has to hear stop. */
const musical = () => tune.on && !document.hidden && !!state.players.get(me)?.inGame && !lawsNow().some((l) => l.law === "statues");
document.getElementById("menu")!.addEventListener("click", (e) => {
  if (controls.touch && (e.target as HTMLElement).closest(".big") && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
});

// ---------------------------------------------------------------- prediction

const predict = Predict.get(room as any, { mode: "lerp", delay: 50 } as any) as any;
predict.attachAll("players", { mode: "lerp", fields: ["x", "y"], snap: 2.5 });
const input = (room as any).input({ type: Input }), frozen = () => state.phase !== "playing" || state.stage !== STAGE.play;
let mine: any = null, last = performance.now();

function pos(p: Player): Point {
  if (lesson) for (const [id, q] of lesson.sim.state.players) if (p === q) return practice.at(id, p);
  // Nobody rolls a shared ball alone, so you see it like that of anybody else: a moment late, but smooth.
  if (content && paired(content.modes[state.mode]) && p.team === state.players.get(me)?.team) p = pairOf(state, me).find(([id]) => id !== me)?.[1] ?? p;
  return { x: predict.value(p, "x"), y: predict.value(p, "y") };
}
/** The ball itself is a moment old on this page, so a shot that was just made counts as rolling. */
let hitAt = -9999;

function frame(now: number): void {
  requestAnimationFrame(frame);
  view.pace(now - last);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (!session.update(admin, { content: (c) => { content = c; } }) || !state.course) return;
  lesson = practice.update();
  const real = state.players.get(me)!, shown = (lesson?.sim.state ?? state) as GolfState, settings = lesson?.sim.content ?? content!, self = shown.players.get(me)!, pairs = paired(settings.modes[shown.mode]), lead = leadIn(shown);
  mine ??= predict.reconciler(real, { input, fields: PREDICTED, step: (ctx: { dt: number }, b: Ball, cmd: Command) => stepBall(b, cmd, holeOf(content!, state), content!.world.main, frozen(), ctx.dt), smoothMs: 60, snap: 2.5 });

  const still = lesson ? false : frozen(), busy = menu.visible, ready = !still && !busy && self.alive && self.inGame && lies(self, settings.world.main) && now - hitAt > 160;
  controls.full = Math.min(innerWidth, innerHeight) * settings.view.main.pull;
  const above = !lesson && state.phase === "playing" && (state.stage === STAGE.place || state.stage === STAGE.show);
  if (busy || above) controls.reset();
  placer.steer(above && !busy ? controls.way() : null, dt);
  placer.update(state, content!, me, above, busy);
  if (!busy && !above && !still && self.inGame && !self.sunk) { const at = pos(self), { cup } = holeOf(settings, shown); controls.tick(dt, Math.atan2(cup.y - at.y, cup.x - at.x)); }
  const power = !lesson && !still && !busy && self.alive && self.inGame && !self.sunk ? powerOf(self.item) : null, hit = power && targetOf(holeOf(content!, state), content!.world.main, state.players, real, power);
  view.target = hit?.[1] ?? null; powers.update(self.item, hit?.[1].name ?? null, !!power, controls.touch);
  crew.update(pairs && !busy ? shown : null, settings, me, controls, dt);
  const steps = predict.tick(now);
  for (let i = 0; i < steps; i++) {
    const shot = pairs ? null : controls.take(ready && now - hitAt > 160), d: Command = lesson ? { ...IDLE } : input.data;
    d.hit = !!shot; d.aim = Math.fround(shot?.aim ?? 0); d.power = Math.fround(shot?.power ?? 0);
    if (!lesson) { placer.fill(d); d.use = powers.take(); }
    if (pairs) crew.fill(d);
    if (shot) hitAt = now;
    if (lesson) { practice.step(d, 1 / TICK_RATE); Object.assign(input.data, IDLE); }
    input.send();
  }

  music.follow(state, musical());
  help.set(rulesText(content!, state, controls.touch));
  menu.update(state, content!, me);
  const pull = busy || self.sunk ? null : pairs ? crew.pull : controls.pull;
  view.pair = pairs ? crew : null;
  view.update(shown, settings, lead, pos, pull, ready, shown.clock, dt, state.phase === "lobby" || !real.inGame);
  replay.frame(state, view.camera, view.renderer);
  hud.update(shown, settings, lead, view, pos, ready, controls.touch, pairs ? false : !!pull, dt);
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { golf: { lesson: () => lesson, placer, crew, room, state, me, view, menu, controls, predict, reconciler: () => mine, pos, content: () => content } });
