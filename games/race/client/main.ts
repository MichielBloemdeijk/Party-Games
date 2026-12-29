import { Predict } from "@colyseus/sdk";
import { Admin } from "../../../core/client/admin.ts";
import { noGraphics } from "../../../core/client/device.ts";
import { el } from "../../../core/client/dom.ts";
import { buzz } from "../../../core/client/feel.ts";
import { Help } from "../../../core/client/help.ts";
import { Menu } from "../../../core/client/menu.ts";
import { padOn } from "../../../core/client/pad.ts";
import { Practice } from "../../../core/client/practice.ts";
import { Replay } from "../../../core/client/replay.ts";
import { loadModels } from "../../../core/client/models.ts";
import { Session, mirror, saved, startSound } from "../../../core/client/session.ts";
import { TICK_RATE } from "../../../core/shared/config.ts";
import { stepCar, type Car, type Road } from "../drive.ts";
import { store } from "../library.ts";
import { lessonOf } from "../practice.ts";
import { IDLE, Input, PREDICTED, type Command, type Fx, type RaceState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { highlight } from "./highlight.ts";
import { Controls, type Key } from "./hud/controls.ts";
import { wholeCups, withCups } from "./hud/cups.ts";
import { Garage } from "./hud/garage.ts";
import { Hud, rulesText } from "./hud/hud.ts";
import { levelMap } from "./hud/map.ts";
import { Touch } from "./hud/touch.ts";
import { Everybody } from "./seen.ts";
import { View } from "./view.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement, banner = document.getElementById("banner")!;
if (noGraphics) {
  banner.replaceChildren("This browser can't draw 3D", el("small", {}, "Turn on graphics acceleration in the browser's settings, restart it and try again"));
  throw new Error("WebGL 2 is not available");
}
banner.textContent = "Loading…";
await loadModels();

const session = await Session.join<RaceState, Content>("race"), { room, state, me } = session;
const replay = new Replay(highlight, me);
session.onResume(replay.clear);
const view = new View(canvas), controls = new Controls(canvas), touch = new Touch((on) => view.setPhone(on)), help = new Help("race"), all = new Everybody();
view.setPhone(touch.active);
let content: Content | null = null;

/** Something happened: in the match, or in your own practice. */
function happened(f: Fx, s: RaceState): void {
  view.event(f, (id) => all.get(id), s, me);
  hud.event(f, s, me, lesson?.sim.content ?? content!);
  if ((touch.active || padOn()) && "id" in f && f.id === me) { if (f.k === "hit") buzz(80); else if (f.k === "wall") buzz(20 + f.p * 40); else if (f.k === "drift" && f.n) buzz(12); }
}
room.onMessage("fx", (list: Fx[]) => { if (content && !lesson) for (const f of list) { replay.event(f); happened(f, state); } });
// The room owns the clock and who is ready. Only this browser sees the practice.
let lesson: ReturnType<typeof lessonOf> | null = null;
const practice = new Practice(() => lessonOf(state, content!, me, (f) => happened(f, lesson!.sim.state)), () => { hud.clear(); view.chase.cut(); });

const hud = new Hud(() => { menu.open = true; }, touch.buttons);
/** Steering by yourself is for who wants it, and only counts for you. */
const helpKey = "race-help", helpButtons = [true, false].map((on) => el("button", { type: "button", onclick: () => { try { localStorage.setItem(helpKey, on ? "1" : "0"); } catch { /* private window */ } helping(); } }, on ? "On" : "Off"));
const helping = (): void => { steers = saved(helpKey) !== "0"; helpButtons.forEach((b, i) => { b.classList.toggle("on", steers === (i === 0)); b.setAttribute("aria-pressed", String(steers === (i === 0))); }); };
let steers = true; helping();
const menu = new Menu(saved("name"), { ...session.actions, console: () => admin.toggle() }, { game: "race", store, points: "points", classes: "Car", map: levelMap, help: () => help.toggle(true), extra: [el("h2", {}, "Steering help"), el("div", { className: "chips" }, ...helpButtons), el("p", { className: "note" }, "Keeps your car on the road a little. Without it you can be faster.")], minutes: (m: Content["modes"][string]) => (m.winBy === "none" ? undefined : Math.round(m.races * 2.3)), facts: (m: Content["modes"][string]) => (m.races > 1 ? [`${m.races} tracks`, `about ${Math.round(m.races * 2.3)} minutes`] : []), pickerLabels: { get place() { return wholeCups(content, state.mode) ? "Cup" : "Track"; } } } as never);
const garage = new Garage();
const admin = new Admin({ store, behaviour: false, ...session.console, content: () => content! });
controls.onKey = (code) => {
  if (code === "KeyT") admin.toggle();
  if (code === "Escape") menu.open = !menu.open;
};
startSound(() => view.sounds.make());
// Phones have little room, so the main menu button also hides the browser's bars where that is possible.
document.getElementById("menu")!.addEventListener("click", (e) => {
  if (touch.active && (e.target as HTMLElement).closest(".big") && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
});

// ---------------------------------------------------------------- prediction

const predict = Predict.get(room as any, { mode: "lerp", delay: 50 } as any) as any, input = (room as any).input({ type: Input });
const road: Road = {
  get track() { return view.track; }, get rules() { return content!.drive.main; },
  get car() { return content!.classes[state.players.get(me)!.cls] ?? Object.values(content!.classes)[0]; },
  get frozen() { return state.phase === "countdown" || (state.phase === "playing" && (state.stage === "intro" || state.stage === "lights")); },
  get draft() { return state.players.get(me)!.draft; }, get wing() { return state.players.get(me)!.wing; }, get slow() { return state.players.get(me)!.slow; },
  get help() { return state.players.get(me)!.help * content!.world.main.catchUp; }, get use() { return state.final ? content!.world.main.lastUse : 1; },
};
/** Do you drive yourself now? After the finish the car goes on by itself, and then it is just one of the others. */
const driving = (): boolean => { const p = state.players.get(me); return !!p?.inGame && !p.time && (state.phase === "countdown" || (state.phase === "playing" && state.stage !== "table")); };
const step = (s: Car, cmd: Command, dt: number) => { if (driving()) stepCar(s, cmd, road, dt); };
const held = (k: Key): boolean => (touch.active && (k === "drift" || k === "boost" || k === "item") ? touch.held(k) : k === "brake" && touch.active ? touch.brake : controls.down(k));
let mine: any = null, last = performance.now(), wasTrack = "";

function frame(now: number): void {
  requestAnimationFrame(frame);
  view.studio.pace(now - last);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (!session.update(admin, { content: (c) => { content = c; } })) return;
  lesson = practice.update();
  // In practice everything on the screen comes from the lesson, and the match only hears that you do nothing.
  const real = state.players.get(me)!, shown = lesson?.sim.state ?? state, settings = lesson?.sim.content ?? content!, self = shown.players.get(me)!;
  view.load(shown, settings);
  mine ??= predict.reconciler(real, { input, fields: PREDICTED, step: (ctx: { dt: number }, s: Car, cmd: Command) => step(s, cmd, ctx.dt), smoothMs: 150, snap: 6 });

  const steps = predict.tick(now), busy = menu.visible;
  for (let i = 0; i < steps; i++) {
    const d: Command = lesson ? { ...IDLE } : input.data;
    d.steer = busy ? 0 : Math.fround((touch.active ? touch.steer : controls.steer) * mirror);
    d.gas = true; d.brake = !busy && held("brake"); d.drift = !busy && held("drift"); d.boost = !busy && held("boost"); d.item = !busy && held("item"); d.help = steers || busy;
    if (lesson) { practice.step(d, 1 / TICK_RATE); Object.assign(input.data, IDLE); }
    input.send(); controls.used(); touch.used();
  }
  const drive = !lesson && driving(), lead = Math.max(0, Math.min(12, (input.sentCount ?? 0) - (input.lastProcessed ?? 0))) / 60, value = (k: string) => predict.value(real, k) as number;
  const list = all.update(shown.players as never, me, view.track, now, dt, drive ? lead : 0, drive ? value : null), exact = drive ? (mine.state as Car) : self;
  const tour = !lesson && (state.phase === "lobby" || !self.inGame || (state.phase === "playing" && state.stage === "intro" && state.clock < content!.world.main.introTime - 1.4));
  const part = lesson ? `practice ${lesson.tries}` : state.track + state.race + state.stage;
  if (part !== wasTrack) { wasTrack = part; if (lesson || state.stage === "lights") view.chase.cut(); }
  view.target = me;
  help.set(rulesText(settings, shown, touch.active));
  menu.update(state as never, withCups(content!, state.mode, state.level) as never, me); if (menu.visible) garage.update(content!, real);
  touch.update(!menu.visible && (shown.phase === "playing" || shown.phase === "countdown") && shown.stage !== "table" && !(real.time > 0), exact.boosting || exact.power > settings.drive.main.boostFrom, !!self.item && !self.roll);
  // The first lap says that you can pull to brake.
  touch.teach(!!lesson || (state.race === 0 && real.lap <= 1 && state.stage === "race"));
  if (view.things) view.things.cars = list;
  view.update(shown, settings, list, dt, tour);
  if (content!.modes[state.mode]?.winBy === "none") replay.clear();
  else replay.frame(state, view.camera, view.renderer);
  view.sounds.update(list.find((o) => o.mine), settings, !tour && !document.hidden && shown.phase !== "results");
  hud.update({ state: shown, content: settings, me, view, list, own: exact as never, touch: touch.active, down: held, dt, practice: lesson?.sim });
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { race: { room, state, me, view, hud, menu, touch, controls, predict, input, all, reconciler: () => mine, lesson: () => lesson, content: () => content } });
