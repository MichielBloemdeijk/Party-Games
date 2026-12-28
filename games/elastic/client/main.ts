import { Predict } from "@colyseus/sdk";
import { Admin } from "../../../core/client/admin.ts";
import { noGraphics } from "../../../core/client/device.ts";
import { el } from "../../../core/client/dom.ts";
import { Help } from "../../../core/client/help.ts";
import { Menu } from "../../../core/client/menu.ts";
import { loadModels } from "../../../core/client/models.ts";
import { Session, saved, startSound } from "../../../core/client/session.ts";
import { HEX_FLOOR, TILE } from "../../../core/shared/floor.ts";
import { matesOf, type Point } from "../group.ts";
import { store } from "../library.ts";
import { stepPlayer, type Mover, type MoveWorld } from "../move.ts";
import { Input, PREDICTED, type Command, type ElasticState, type Fx, type Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { Controls } from "./controls.ts";
import { Hud, rulesText } from "./hud.ts";
import { levelMap } from "./map.ts";
import { Touch } from "./touch.ts";
import { View } from "./view.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement, banner = document.getElementById("banner")!;
if (noGraphics) {
  banner.replaceChildren("This browser can't draw 3D", el("small", {}, "Turn on graphics acceleration in the browser's settings, restart it and try again"));
  throw new Error("WebGL 2 is not available");
}
banner.textContent = "Loading…";
await loadModels();

const session = await Session.join<ElasticState, Content>("elastic"), { room, state, me } = session;
const view = new View(canvas), controls = new Controls(canvas), touch = new Touch((on) => view.stage.setMobile(on)), help = new Help("elastic");
view.stage.setMobile(touch.active);
let content: Content | null = null;

room.onMessage("fx", (list: Fx[]) => {
  if (content) for (const f of list) {
    if (f.k === "hit" && f.id === me && touch.active) navigator.vibrate?.(Math.min(60, 12 + f.power * 8));
    if (f.k === "yank" && f.id === me) touch.done();
    view.event(f, state, me);
    hud.event(f, state);
  }
});

const hud = new Hud(() => { menu.open = true; });
const menu = new Menu(saved("name"), { ...session.actions, console: () => admin.toggle() }, { game: "elastic", store, points: "points", map: levelMap, teams: () => Math.max(...[...state.players.values()].map((p) => p.team)), help: () => help.toggle(true) });
const admin = new Admin({ store, behaviour: false, ...session.console, content: () => content! });
controls.onKey = (code) => {
  if (code === "KeyT") admin.toggle();
  if (code === "Escape") menu.open = !menu.open;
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
  get mode() { return content!.modes[state.mode] ?? Object.values(content!.modes)[0]; },
  get frozen() { return state.phase !== "playing"; },
  solid: (x, y) => { const i = HEX_FLOOR.at(x, y); return i >= 0 && state.tiles[i] !== TILE.GONE; },
};
/** One step of your own movement, just like the server does it. */
const step = (s: Mover, cmd: Command, dt: number) => stepPlayer(s, cmd, world, matesOf<Player>(state.players as never, me, world.mode.groupSize).map(([, q]) => q), dt);
let mine: any = null, last = performance.now();
/** You look where you walk. */
let heading: Point = { x: 0, y: 1 };

function pos(p: Player): Point & { aim: number } {
  return { x: predict.value(p, "x"), y: predict.value(p, "y"), aim: p === state.players.get(me) ? Math.atan2(heading.y, heading.x) : p.aim };
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  view.stage.pace(now - last);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (!session.update(admin, { content: (c) => { content = c; } }) || state.tiles.length < HEX_FLOOR.tiles.length) return;
  const self = state.players.get(me)!;
  mine ??= predict.reconciler(self, { input, fields: PREDICTED, step: (ctx: { dt: number }, s: Mover, cmd: Command) => step(s, cmd, ctx.dt), smoothMs: 50, snap: 3 });

  const steps = predict.tick(now), busy = menu.visible;
  for (let i = 0; i < steps; i++) {
    const { x, y } = busy ? { x: 0, y: 0 } : touch.active ? touch.axis() : controls.axis(), n = Math.hypot(x, y), d: Command = input.data;
    if (n > 0.1) heading = { x: x / n, y: y / n };
    d.mx = Math.fround(x);
    d.my = Math.fround(y);
    d.aim = Math.fround(Math.atan2(heading.y, heading.x));
    d.yank = !busy && (touch.active ? touch.yank : controls.down("yank"));
    input.send();
    controls.used();
  }

  const ready = Math.max(0, Math.min(1, 1 - self.dashCd / Math.max(0.01, world.mode.yankCooldown)));
  help.set(rulesText(content!, state, touch.active));
  menu.update(state, content!, me);
  touch.update(!menu.visible && state.phase !== "results", ready);
  view.update(state, content!, me, pos, heading, dt, state.phase === "lobby" || !self.inGame);
  hud.update(state, content!, me, view, pos, ready, touch.active, touch.active ? touch.yank : controls.down("yank"), dt);
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { elastic: { room, state, me, view, menu, touch, controls, predict, reconciler: () => mine, pos, content: () => content } });
