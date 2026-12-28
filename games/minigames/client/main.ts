import { Predict } from "@colyseus/sdk";
import { Admin } from "../../../core/client/admin.ts";
import { noGraphics } from "../../../core/client/device.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { Menu } from "../../../core/client/menu.ts";
import { Session, lawsNow, lightAt, sayReady, showLaws, saved, stakeOf, startSound } from "../../../core/client/session.ts";
import { COUNT } from "../../../core/shared/match.ts";
import { TICK_RATE } from "../../../core/shared/config.ts";
import { sounds } from "../../../core/client/game-sounds.ts";
import { PracticePanel } from "./practice-panel.ts";
import { PracticeSim } from "./practice-sim.ts";
import { PRACTICE_TIPS } from "./practice-tips.ts";
import { store } from "../library.ts";
import type { Ground, Mover } from "../move.ts";
import { MINIS } from "../rules/index.ts";
import { Input, PREDICTED, mirrored, type Command, type Fx, type PartyState, type Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { Controls } from "./controls.ts";
import { loadHeroes } from "./hero.ts";
import { Hud } from "./hud.ts";
import type { Place } from "./stage.ts";
import { View } from "./view.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement, banner = document.getElementById("banner")!;
if (noGraphics) {
  banner.replaceChildren("This browser can't draw 3D", Object.assign(document.createElement("small"), { textContent: "Turn on graphics acceleration in the browser's settings, restart it and try again" }));
  throw new Error("WebGL 2 is not available");
}
banner.textContent = "Loading…";
await loadHeroes();
const session = await Session.join<PartyState, Content>("minigames"), { room, state, me } = session;
const view = new View(canvas), controls = new Controls(canvas, (on) => view.setMobile(on));
view.setMobile(controls.touching);
let content: Content | null = null;
const hud = new Hud(() => { menu.open = true; });

room.onMessage("fx", (list: Fx[]) => { if (content && !practice) for (const f of list) { view.event(f); hud.event(f, state, me); } });

const menu = new Menu(saved("name"), { ...session.actions, console: () => admin.toggle() }, {
  game: "minigames", store, points: "points",
  map: ((l: { size: number }) => drawing(String(l.size), () => ({ viewBox: "-10 -10 20 20", svg: `<circle r="${6.6 * l.size}" fill="#8fa8c8" stroke="#5b6b8f"/><circle r="1" cx="-2" cy="-1" fill="#ff6b6b"/><circle r="1" cx="2" cy="2" fill="#ffd166"/><circle r="1" cx="1.6" cy="-2.6" fill="#80ed99"/>` }))) as (l: never) => SVGSVGElement,
});
const admin = new Admin({ store, ...session.console, content: () => content! });
controls.onKey = (code) => {
  if (code === "KeyT") admin.toggle();
  if (code === "Escape") menu.open = !menu.open;
};
startSound();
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

// The room owns the clock and the ready votes. Only this browser sees the practice match.
let practice: PracticeSim | null = null;
const panel = new PracticePanel(readyUp);
function readyUp(): void {
  if (!practice || menu.visible || state.phase !== "countdown" || state.timer <= COUNT || state.players.get(me)?.ready) return;
  sayReady(); sounds.ready();
}
controls.ready = () => {
  if (!practice || menu.visible) return false;
  readyUp();
  return true;
};
const localPos = (_id: string, p: Player): Place => p;
function updatePractice(self: Player): void {
  const active = self.inGame && state.phase === "countdown" && state.timer > COUNT;
  if (active && !practice) {
    practice = new PracticeSim(state, content!, me, (fx) => { if (practice && view.stage) view.event(fx); });
  } else if (!active && practice) {
    practice = null;
    panel.hide();
    controls.reset();
  }
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  view.pace(now - last);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (!session.update(admin, { content: (c) => { content = c; } })) return;
  const self = state.players.get(me)!;
  if (!asked && state.phase === "lobby" && session.isHost()) { asked = true; if (content!.modes[wanted!] && state.mode !== wanted) session.actions.match({ mode: wanted! }); }

  updatePractice(self);
  ground = { ...moves().ground(state, content!), world: content!.world.main, frozen: state.phase === "countdown" || state.phase === "lobby" };
  mine ??= predict.reconciler(self, {
    input, fields: PREDICTED, smoothMs: 60, snap: 4,
    step: (ctx: { dt: number }, s: Mover, cmd: Command) => moves().step(s, content!.world.main.mirror ? mirrored(cmd) : cmd, ground, ctx.dt),
  });
  const steps = predict.tick(now), busy = menu.visible;
  for (let i = 0; i < steps; i++) {
    const axis = busy ? { x: 0, y: 0 } : controls.axis(), d = input.data;
    const a = !busy && controls.down("a"), b = !busy && controls.down("b");
    // Keep prediction in sync with the real countdown, with neutral inputs until the rehearsal ends.
    if (practice) practice.step({ mx: axis.x, my: axis.y, a, b }, 1 / TICK_RATE);
    d.mx = practice ? 0 : Math.fround(axis.x); d.my = practice ? 0 : Math.fround(axis.y);
    d.a = !practice && a; d.b = !practice && b;
    input.send();
    controls.used();
  }

  menu.update(state as never, content! as never, me);
  const shown = practice?.state ?? state, settings = practice?.content ?? content!, at = practice ? localPos : pos;
  const player = shown.players.get(me)!;
  view.practice = !!practice;
  view.update(shown, settings, me, at, dt, state.phase === "lobby" || !self.inGame);
  const s = view.stage!, ready: [number, number] = player.ghost ? [1 - player.barrierCd / Math.max(0.1, settings.world.main.ghostCooldown), 1] : [s.ready(player, 0), s.ready(player, 1)];
  hud.update(shown, settings, me, view, controls.touching, (k) => !busy && controls.down(k), ready, dt, practice ? state.timer : undefined);
  if (practice) {
    const mode = settings.modes[shown.mode], stake = stakeOf();
    const extra = [stake?.goals?.[me]?.title ?? stake?.title, ...lawsNow().map((law) => law.title)].filter(Boolean).join(" · ");
    let count = 0, total = 0;
    for (const p of state.players.values()) if (p.inGame && !p.bot) { total++; if (p.ready) count++; }
    panel.update({ title: mode.name, ...PRACTICE_TIPS[mode.game], extra, how: hud.how, touch: controls.touching,
      seconds: state.timer - COUNT, ready: self.ready, count, total });
  }
  const lit = at(me, player);
  lightAt(view.toScreen(lit.x, lit.z + 0.8, lit.y));
  showLaws(view.camera, (id) => { const p = shown.players.get(id); return p?.alive ? at(id, p) : null; }, 1.75 * settings.world.main.size);
  controls.show(!busy && self.inGame && state.phase !== "results" && state.phase !== "lobby", hud.labels, ready);
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { minigames: { room, state, view, controls, menu, predict, hud, practice: () => practice?.state ?? null, content: () => content } });
