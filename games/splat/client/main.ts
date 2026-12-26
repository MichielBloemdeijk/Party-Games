import { Predict } from "@colyseus/sdk";
import { Admin } from "../../../core/client/admin.ts";
import { Session, save, saved, startSound } from "../../../core/client/session.ts";
import { Menu, type MenuContent } from "../../../core/client/menu.ts";
import { loadModels } from "../../../core/client/models.ts";
import { UNIT, fieldOf } from "../level.ts";
import { store } from "../library.ts";
import { bunkerSolid, stepPlayer, type Mover, type MoveWorld } from "../move.ts";
import { Input, PREDICTED, type Command, type Fx, type PaintState, type Player } from "../schema.ts";
import type { Content, LevelDef } from "../spec.ts";
import { Controls, Looker } from "./controls.ts";
import { canvasTexture } from "./field.ts";
import { PaintHud } from "./hud.ts";
import { initWet } from "./sounds.ts";
import { Touch } from "./touch.ts";
import { PaintView, type Place } from "./view.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { el } from "../../../core/client/dom.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement, banner = document.getElementById("banner")!;
banner.textContent = "Loading…";
await loadModels();
const session = await Session.join<PaintState, Content>("splat"), { room, state, me, profile } = session;
const look = new Looker(), view = new PaintView(canvas), controls = new Controls(canvas, look), touch = new Touch(look, (on) => view.setMobile(on));
look.sensitivity = Number(saved("sensitivity")) || 1;
view.third = saved("camera") === "third";
view.setMobile(touch.active);
let content: Content | null = null, wasAlive = false;

const blots = [0, 1, 2].map(() => canvasTexture(128, (g, s) => {
  g.fillStyle = "#000";
  for (let i = 0; i < 26; i++) { const a = Math.random() * 7, r = Math.random() * s * 0.34; g.beginPath(); g.arc(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r, s * (0.15 - (r / s) * 0.3), 0, 7); g.fill(); }
}, false).image as HTMLCanvasElement);

room.onMessage("fx", (list: Fx[]) => {
  if (!content) return;
  for (const f of list) {
    if (f.k === "hit" && f.id === me && touch.active) navigator.vibrate?.(30);
    view.event(f, state, content, me);
    hud.event(f, state, me, look.yaw, blots);
  }
});

const pick = (cls: string) => profile({ cls });

/** A small drawing of a field. Higher is lighter. */
const levelMap = (l: LevelDef): SVGSVGElement => drawing(JSON.stringify(l), () => {
  const f = fieldOf(l);
  return { viewBox: `${-f.hx} ${-f.hy} ${f.hx * 2} ${f.hy * 2}`, svg: `<rect x="${-f.hx}" y="${-f.hy}" width="${f.hx * 2}" height="${f.hy * 2}" fill="${l.floorColor}"/>` + f.solids.map((s) => {
    const fill = s.look === "block" ? l.blockColor : s.look === "accent" ? l.accentColor : "#c98f55", dark = Math.max(0, 0.45 - (s.z1 / UNIT) * 0.13);
    const box = `x="${-s.w / 2}" y="${-s.d / 2}" width="${s.w}" height="${s.d}" rx="${s.kind === "can" ? s.w / 2 : 0}" transform="translate(${s.x} ${s.y}) rotate(${(s.a * 180) / Math.PI})"`;
    return `<rect ${box} fill="${fill}"/><rect ${box} opacity="${dark}"/>`;
  }).join("") };
});

const speed = el("input", { type: "range", min: "0.2", max: "3", step: "0.05", value: String(look.sensitivity), ariaLabel: "Look speed" });
speed.oninput = () => { look.sensitivity = Number(speed.value); save("sensitivity", speed.value); };
const camera = el("button", { onclick: () => { swapCamera(); camera.blur(); } });
const cameraName = () => { camera.textContent = view.third ? "Camera: over the shoulder" : "Camera: through your eyes"; };
function swapCamera(): void { view.third = !view.third; save("camera", view.third ? "third" : "first"); cameraName(); }
cameraName();

controls.toggleCrouch = saved("crouch") === "toggle";
const crouch = el("button", { onclick: () => { controls.toggleCrouch = !controls.toggleCrouch; controls.stand(); save("crouch", controls.toggleCrouch ? "toggle" : "hold"); crouchName(); crouch.blur(); } });
const crouchName = () => { crouch.textContent = controls.toggleCrouch ? "Crouch (C): press to switch" : "Crouch (C): hold"; };
crouchName();
let showFps = saved("fps") !== "off";
const fps = el("button", { onclick: () => { swapFps(); fps.blur(); } });
const fpsName = () => { fps.textContent = showFps ? "Framerate (F): shown" : "Framerate (F): hidden"; };
function swapFps(): void { showFps = !showFps; save("fps", showFps ? "on" : "off"); fpsName(); }
fpsName();

const hud = new PaintHud(() => { menu.open = true; });
const menu = new Menu(saved("name"), {
  ...session.actions, match: (m) => { session.actions.match(m); if ((m as { start?: boolean }).start) catchMouse(); }, enter: () => { session.actions.enter(); catchMouse(); }, console: () => admin.toggle(), style: () => {},
}, { game: "splat", points: "splats", styles: ["modern"], map: levelMap as (l: never) => SVGSVGElement, extra: [el("h2", {}, "Look speed"), speed, camera, crouch, fps] });
const admin = new Admin({ store, ...session.console, content: () => content! });
const consoleOpen = () => document.body.classList.contains("console");
function catchMouse(): void { if (!touch.active) controls.lock(); }
document.getElementById("menu")!.addEventListener("click", (e) => {
  if (!(e.target as HTMLElement).closest(".big")) return;
  if (touch.active) { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); }
  else if (!menu.open && state.phase !== "lobby") catchMouse();
});

controls.onKey = (code) => {
  if (code === "KeyT") { controls.unlock(); admin.toggle(); }
  if (code === "Escape") menu.open = !menu.open;
  if (code === "KeyH") hud.toggleHelp();
  if (code === "KeyV") swapCamera();
  if (code === "KeyF") swapFps();
  if (code.startsWith("Digit") && content && !menu.visible) {
    const cls = Object.keys(content.classes)[Number(code.slice(5)) - 1];
    if (cls) pick(cls);
  }
};
// Escape first lets go of the mouse without telling the page, so open the menu then.
controls.onLock = (on) => { if (!on && !consoleOpen() && !document.hidden && state.phase !== "lobby") menu.open = true; };

startSound(initWet);

// ---------------------------------------------------------------- prediction

const predict = Predict.get(room as any, { mode: "lerp", delay: 50 } as any) as any;
predict.attachAll("players", { mode: "lerp", fields: ["x", "y", "z"], snap: 3 });
const input = (room as any).input({ type: Input });
const field = () => fieldOf(content!.levels[state.level] ?? Object.values(content!.levels)[0]);
const world: MoveWorld = {
  get rules() { return content!.world.main; },
  get frozen() { return state.phase === "countdown" || state.phase === "lobby"; },
  get hx() { return field().hx; },
  get hy() { return field().hy; },
  solids: () => solids,
};
let solids: ReturnType<typeof bunkerSolid>[] = [], mine: any = null, last = performance.now();
const pos = (id: string, p: Player): Place => {
  const at = { x: predict.value(p, "x"), y: predict.value(p, "y"), z: predict.value(p, "z") };
  return id === me && p.alive ? { ...at, aim: view.aim.yaw, pitch: view.aim.pitch } : { ...at, aim: p.aim, pitch: p.pitch };
};

function frame(now: number): void {
  requestAnimationFrame(frame);
  view.pace(now - last);
  hud.countFrame(now, showFps);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (!session.update(admin, { content: (c) => { content = c; }, phase: (now) => { if (now === "lobby") controls.unlock(); } })) return;
  const self = state.players.get(me)!;
  // A new life starts by looking at the middle of the field.
  if (self.alive && !wasAlive) { look.yaw = Math.atan2(Math.sin(self.aim), Math.cos(self.aim)); look.pitch = 0; }
  if (!self.alive && wasAlive) { controls.stand(); touch.stand(); }
  wasAlive = self.alive;

  solids = [...field().solids, ...[...state.barriers].map(([id, b]) => bunkerSolid(b, id))];
  mine ??= predict.reconciler(self, {
    input, fields: PREDICTED, smoothMs: 50, snap: 3,
    step: (ctx: { dt: number }, s: Mover, cmd: Command) => stepPlayer(s, cmd, content!.classes[self.cls] ?? Object.values(content!.classes)[0], world, ctx.dt),
  });

  const steps = predict.tick(now), busy = menu.visible, source = touch.active ? touch : controls, gun = content!.weapons[self.a.weapon];
  const zooming = !busy && self.alive && !self.b.weapon && (gun?.zoom ?? 1) > 1 && source.down("b");
  view.zoom = look.zoom = zooming ? gun.zoom : 1;
  touch.update(self, content!, !busy);
  for (let i = 0; i < steps; i++) {
    const { f, r } = busy ? { f: 0, r: 0 } : source.axis(), c = Math.cos(look.yaw), s = Math.sin(look.yaw), d = input.data;
    d.mx = Math.fround(c * f - s * r);
    d.my = Math.fround(s * f + c * r);
    d.aim = Math.fround(view.third ? view.aim.yaw : look.yaw);
    d.pitch = Math.fround(view.third ? view.aim.pitch : look.pitch);
    for (const k of ["a", "b", "barrier", "dash", "jump", "duck", "reload"] as const) d[k] = !busy && source.down(k);
    input.send();
    controls.used();
    touch.used();
  }

  menu.update(state as never, content as unknown as MenuContent, me, "modern");
  view.update(state, content!, me, pos, look, dt, state.phase === "lobby" || !self.inGame);
  hud.update(state, content!, me, view, pos, pick, !menu.visible && !touch.active && !controls.locked && !consoleOpen());
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { splat: { room, state, view, controls, look, menu, touch, predict, reconciler: () => mine, content: () => content } });
