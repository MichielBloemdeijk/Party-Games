import { Predict } from "@colyseus/sdk";
import { Admin } from "../../../core/client/admin.ts";
import { noGraphics } from "../../../core/client/device.ts";
import { el } from "../../../core/client/dom.ts";
import { Help } from "../../../core/client/help.ts";
import { Menu } from "../../../core/client/menu.ts";
import { loadModels } from "../../../core/client/models.ts";
import { Session, mirror, saved, startSound } from "../../../core/client/session.ts";
import { stepCar, type Car, type Road } from "../drive.ts";
import { store } from "../library.ts";
import { Input, PREDICTED, type Command, type Fx, type RaceState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { Controls, type Key } from "./hud/controls.ts";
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
const view = new View(canvas), controls = new Controls(canvas), touch = new Touch((on) => view.setPhone(on)), help = new Help("race"), all = new Everybody();
view.setPhone(touch.active);
let content: Content | null = null;

room.onMessage("fx", (list: Fx[]) => {
  if (content) for (const f of list) {
    view.event(f, (id) => all.get(id), state, me);
    hud.event(f, state, me);
    if (touch.active && "id" in f && f.id === me) { if (f.k === "hit") navigator.vibrate?.(80); else if (f.k === "wall") navigator.vibrate?.(20 + f.p * 40); else if (f.k === "drift" && f.n) navigator.vibrate?.(12); }
  }
});

const hud = new Hud(() => { menu.open = true; }, touch.buttons);
const menu = new Menu(saved("name"), { ...session.actions, console: () => admin.toggle() }, { game: "race", store, points: "points", map: levelMap, help: () => help.toggle(true), minutes: (m: Content["modes"][string]) => (m.winBy === "none" ? undefined : Math.round(m.races * 2.3)) } as never);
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
  get help() { return state.players.get(me)!.help * content!.world.main.catchUp; },
};
/** Do you drive yourself now? After the finish the car goes on by itself, and then it is just one of the others. */
const driving = (): boolean => { const p = state.players.get(me); return !!p?.inGame && !p.time && (state.phase === "countdown" || (state.phase === "playing" && state.stage !== "table")); };
const step = (s: Car, cmd: Command, dt: number) => { if (driving()) stepCar(s, cmd, road, dt); };
const held = (k: Key): boolean => (touch.active && (k === "drift" || k === "boost" || k === "item") ? touch.held(k) : k === "brake" && touch.active ? touch.brake : controls.down(k));
let mine: any = null, last = performance.now(), wasTrack = "";
/** Turn the steering help off with localStorage "race-help" = "0". Agent C gives it a button. */
const helped = (): boolean => saved("race-help") !== "0";

function frame(now: number): void {
  requestAnimationFrame(frame);
  view.studio.pace(now - last);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (!session.update(admin, { content: (c) => { content = c; } })) return;
  const self = state.players.get(me)!;
  view.load(state, content!);
  mine ??= predict.reconciler(self, { input, fields: PREDICTED, step: (ctx: { dt: number }, s: Car, cmd: Command) => step(s, cmd, ctx.dt), smoothMs: 70, snap: 6 });

  const steps = predict.tick(now), busy = menu.visible;
  for (let i = 0; i < steps; i++) {
    const d: Command = input.data;
    d.steer = busy ? 0 : Math.fround((touch.active ? touch.steer : controls.steer) * mirror);
    d.gas = true; d.brake = !busy && held("brake"); d.drift = !busy && held("drift"); d.boost = !busy && held("boost"); d.item = !busy && held("item"); d.help = helped() || busy;
    input.send(); controls.used(); touch.used();
  }
  const drive = driving(), lead = Math.max(0, Math.min(12, (input.sentCount ?? 0) - (input.lastProcessed ?? 0))) / 60, value = (k: string) => predict.value(self, k) as number;
  const list = all.update(state.players as never, me, view.track, now, dt, drive ? lead : 0, drive ? value : null), exact = drive ? (mine.state as Car) : self;
  const tour = state.phase === "lobby" || !self.inGame || (state.phase === "playing" && state.stage === "intro" && state.clock < content!.world.main.introTime - 1.4);
  if (state.track + state.race + state.stage !== wasTrack) { wasTrack = state.track + state.race + state.stage; if (state.stage === "lights") view.chase.cut(); }
  view.target = me;
  help.set(rulesText(content!, state, touch.active));
  menu.update(state as never, content! as never, me);
  touch.update(!menu.visible && (state.phase === "playing" || state.phase === "countdown") && state.stage !== "table", exact.power / 100, !!self.item && !self.roll);
  view.update(state, content!, list, dt, tour);
  view.sounds.update(list.find((o) => o.mine), content!, !tour && !document.hidden && state.phase !== "results");
  hud.update({ state, content: content!, me, view, list, own: exact as never, touch: touch.active, down: held, dt });
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { race: { room, state, me, view, menu, touch, controls, predict, input, all, reconciler: () => mine, content: () => content } });
