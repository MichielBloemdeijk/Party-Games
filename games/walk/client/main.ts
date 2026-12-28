import { Predict } from "@colyseus/sdk";
import { Vector3 } from "three";
import { Admin } from "../../../core/client/admin.ts";
import { noGraphics } from "../../../core/client/device.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { Help } from "../../../core/client/help.ts";
import { Menu } from "../../../core/client/menu.ts";
import { Session, lightAt, saved, showLaws, startSound } from "../../../core/client/session.ts";
import { offer } from "../acts.ts";
import { store } from "../library.ts";
import { groundOf, step, type Ground, type Mover } from "../move.ts";
import { within, spot, parts } from "../road.ts";
import { Input, PREDICTED, mirrored, type Command, type Fx, type Player, type WalkState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { AIR } from "./air.ts";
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
const session = await Session.join<WalkState, Content>("walk"), { room, state, me } = session;
const help = new Help("walk"), view = new View(canvas), controls = new Controls(canvas, (on) => { view.setMobile(on); help.set(HELP(on)); });
view.setMobile(controls.touching);
help.set(HELP(controls.touching));
let content: Content | null = null;
banner.textContent = "";
const hud = new Hud(() => { menu.open = true; });

room.onMessage("fx", (list: Fx[]) => { if (content) for (const f of list) { view.event(f); hud.event(f, state, me); } });

const LOOK: Record<string, string> = {
  field: '<circle cx="-22" cy="-3" r="5"/><rect x="-23" y="0" width="2" height="8"/><circle cx="23" cy="-1" r="4"/><rect x="22" y="1" width="2" height="7"/>',
  forest: '<path d="M-26 8l5-15 5 15zM-17 8l4-11 4 11zM17 8l5-16 5 16zM11 8l3-9 3 9z"/>',
  coast: '<path d="M8 4q4-3 8 0t8 0 8 0v14H8z" opacity=".5"/><path d="M-26 8q2-9 8-9t8 9z"/>',
};
const menu = new Menu(saved("name"), { ...session.actions, console: () => admin.toggle() }, {
  game: "walk", store, points: "metres", help: () => help.toggle(true),
  map: ((l: Content["levels"][string]) => drawing([l.skyColor, l.glowColor, l.sunColor, l.grassColor, l.roadColor, l.treeColor, l.plants].join(), () => ({
    viewBox: "-32 -18 64 36", svg: `<defs><linearGradient id="w${l.plants}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${l.skyColor}"/><stop offset="1" stop-color="${l.glowColor}"/></linearGradient></defs><rect x="-32" y="-18" width="64" height="24" fill="url(#w${l.plants})"/><circle cx="4" cy="2" r="6" fill="${l.sunColor}"/><rect x="-32" y="4" width="64" height="14" fill="${l.grassColor}"/><path d="M-13 18L1 4h4l10 14z" fill="${l.roadColor}"/><path d="M1 18l1.700-6h.8l.6 6zM2.900 10l.4-4h.5l.2 4z" fill="#efe6d2"/><g fill="${l.treeColor}">${LOOK[l.plants]}</g>`,
  }))) as (l: never) => SVGSVGElement,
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

// ---------------------------------------------------------------- prediction

const predict = Predict.get(room as any, { mode: "lerp", delay: 60 } as any) as any;
predict.attachAll("players", { mode: "lerp", fields: ["x", "y", "z"], snap: 6 });
const input = (room as any).input({ type: Input });
const spare = new Vector3();
let mine: any = null, ground: Ground, last = performance.now(), clock = 0, was = "";
const own = () => (mine ? (mine.state as Mover) : null);
const pos = (id: string, p: Player): Place => {
  // Whoever is carried sits on the back of somebody else, without any delay in between.
  const by = p.by ? state.players.get(p.by) : undefined;
  const bike = p.by ? state.things.get(p.by) : undefined;
  if (bike) { const x = predict.value(p, "x"); return { x: x - 0.25, y: predict.value(p, "y"), z: 0.62, aim: 0 }; }
  if (by) { const b = pos(p.by, by); return { x: b.x - 0.3, y: b.y, z: b.z + 0.75, aim: b.aim }; }
  return { x: predict.value(p, "x"), y: predict.value(p, "y"), z: Math.max(0, predict.value(p, "z")), aim: id === me && mine ? own()!.aim ?? p.aim : p.aim };
};

/** What only the server knows, but a step depends on: company, what you carry and who carries you. */
function given(s: Mover, p: Player): Mover {
  return Object.assign(s, { form: p.form, near: p.near, lead: p.lead, load: p.load, slow: p.slow, arm: p.arm, by: p.by });
}

/** Footsteps, the motor behind you, wind, and a beat for the last stretch. */
const heard = { step: 0, beat: 0, motor: 0, gust: 0, groove: 0, piano: 0, wild: 0 };
function listen(self: Player, dt: number): void {
  const p = own(), W = content!.world.main;
  if (state.phase !== "playing" || !p) return;
  const foot = Math.floor(p.stride / 0.82);
  if (foot !== heard.step) { heard.step = foot; if (self.alive && p.down <= 0) tone("step", 0.22); }
  if (p.groove > heard.groove) tone("good", 0.4 + p.groove * 0.08);
  heard.groove = p.groove;
  const near = Math.max(0, 1 - (p.x - state.bus - 2) / 16);
  if ((heard.motor -= dt) < 0) { heard.motor = 0.2 - Math.min(0.08, state.busV * 0.015); tone("motor", 0.1 + near * near * 0.75); }
  if ((heard.wild -= dt) < 0) { heard.wild = 1.2 + Math.random() * 2.6; const late = AIR.night.value; tone(late > 0.5 ? (Math.random() < 0.16 ? "owl" : "cricket") : Math.random() < 0.5 ? "cricket" : "bird", 0.35); }
  if ((heard.gust -= dt) < 0 && (state.wind || state.gust)) { heard.gust = 1.3; tone("gust", state.wind ? 0.9 : 0.4); }
  for (const t of state.things.values()) if (t.kind === "piano" && t.n && (heard.piano -= dt) < 0) { heard.piano = 0.22 + Math.random() * 0.4; tone("key", Math.max(0, 1 - Math.abs(t.x - p.x) / 25) * 0.5); }
  // The last stretch
  const kinds = parts(state.route), front = Math.max(...[...state.players.values()].filter((q) => q.alive && q.inGame).map((q) => q.x), 0);
  if (front >= (kinds.length - 1) * W.part) { const far = (front - (kinds.length - 1) * W.part) / content!.modes[state.mode].stretch, n = Math.floor((clock += dt * (2.6 + far * 2))); if (n !== heard.beat) { heard.beat = n; tone(n % 4 === 3 ? "high" : "low", 0.45); } }
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  view.pace(now - last);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (!session.update(admin, { content: (c) => { content = c; } })) return;
  const self = state.players.get(me)!, W = content!.world.main;
  // Another round or another way of taking part: forget what was predicted.
  const life = `${self.alive} ${self.form} ${state.seed}`;
  if (life !== was) { was = life; }

  ground = groundOf(state, W, () => offer(state, me, self, W).a === "step", me, state.timer);
  mine ??= predict.reconciler(self, {
    input, fields: PREDICTED, smoothMs: 80, snap: 5,
    step: (ctx: { dt: number }, s: Mover, cmd: Command) => step(given(s, state.players.get(me)!), content!.world.main.mirror ? mirrored(cmd) : cmd, ground, ctx.dt),
  });
  const steps = predict.tick(now), busy = menu.visible;
  for (let i = 0; i < steps; i++) {
    const axis = busy ? { x: 0, y: 0 } : controls.axis(), d = input.data;
    d.mx = Math.fround(axis.x); d.my = Math.fround(axis.y);
    d.a = !busy && controls.down("a"); d.b = !busy && controls.down("b"); d.c = !busy && controls.down("c");
    input.send();
    controls.used();
  }

  menu.update(state as never, content! as never, me);
  const overview = state.phase === "lobby" || !self.inGame, p = own()!;
  view.update(state, content!, me, pos, p, ground.steps, dt, overview);
  // On the bends of the road that you see, not on the straight one of the rules.
  showLaws(view.camera, (id) => { const q = state.players.get(id); if (!q?.inGame || !q.alive) return null; const o = pos(id, q), v = view.land.path.at(o.x, o.y, o.z, spare); return { x: v.x, y: v.z, z: v.y }; }, 1.75 * W.size);
  document.body.classList.toggle("mirror", view.mirrorOn);
  if (self.inGame) { listen(self, dt); const at = pos(me, self); lightAt(view.onScreen(at.x, at.y, at.z + 0.8)); }
  const ready = self.alive ? [1, 1 - self.dashCd / W.pushCooldown, 1] : [1 - self.dashCd / 11, 1 - self.barrierCd / 8, 1 - self.cd2 / 6];
  view.teach = hud.up;
  hud.update(state, content!, me, view, controls.touching, p, (k) => !busy && controls.down(k), ready as [number, number, number], dt);
  controls.show(!busy && self.inGame && state.phase !== "results" && state.phase !== "lobby", hud.labels, ready as [number, number, number]);
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { walk: { room, state, me, view, controls, menu, predict, content: () => content, own, spot, within } });
