import { Predict } from "@colyseus/sdk";
import { Admin } from "../../../core/client/admin.ts";
import { buzz } from "../../../core/client/feel.ts";
import { Session, mirror, save, saved, showLaws, startSound } from "../../../core/client/session.ts";
import { Menu, type MenuContent } from "../../../core/client/menu.ts";
import { loadModels } from "../../../core/client/models.ts";
import { hint, hintsNow, padOn, walkHint } from "../../../core/client/pad.ts";
import { mouseLent } from "../../../core/client/mouse.ts";
import { Practice } from "../../../core/client/practice.ts";
import { Replay } from "../../../core/client/replay.ts";
import { TICK_RATE } from "../../../core/shared/config.ts";
import { onSoap } from "../abilities.ts";
import { classFor } from "../goals.ts";
import { UNIT, fieldOf, homesOf } from "../level.ts";
import { store } from "../library.ts";
import { lessonOf } from "../practice.ts";
import { RIDE, placedSolids, stepPlayer, type BunkerSolid, type Mover, type MoveWorld } from "../move.ts";
import { HELD, MISSILE_PITCH } from "../streaks.ts";
import { IDLE, Input, PREDICTED, type Command, type Fx, type Heli, type PaintState, type Player } from "../schema.ts";
import type { Content, LevelDef } from "../spec.ts";
import { highlight } from "./highlight.ts";
import { Controls, Looker } from "./controls.ts";
import { drawSimply } from "./soft.ts";
import { howTo } from "./howto.ts";
import { TRICK_KEY } from "./tricks.ts";
import { PaintHud } from "./hud.ts";
import { initWet } from "./sounds.ts";
import { best, Touch } from "./touch.ts";
import { PaintView, type Place } from "./view.ts";
import { Help, type HelpPart } from "../../../core/client/help.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { el, toast } from "../../../core/client/dom.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement, banner = document.getElementById("banner")!;
banner.textContent = "Loading…";
drawSimply();
await loadModels();
const session = await Session.join<PaintState, Content>("splat"), { room, state, me, profile } = session;
const replay = new Replay(highlight, me);
session.onResume(replay.clear);
const look = new Looker(), view = new PaintView(canvas), controls = new Controls(canvas, look), touch = new Touch(look, (on) => view.setMobile(on));
look.sensitivity = Number(saved("sensitivity")) || 1;
view.third = saved("camera") === "third";
view.setMobile(touch.active);
let hud!: PaintHud;
let content: Content | null = null, wasAlive = false, born = -1, riding = 0, kept = { yaw: 0, pitch: 0 };

const happened = (f: Fx, state: PaintState, content: Content) => {
  if (f.k === "hit" && f.id === me && (touch.active || padOn())) buzz(30);
  if ((f.k === "out" || f.k === "crash") && f.id === me && padOn()) buzz(140);
  view.event(f, state, content, me);
  hud.event(f, state, content, me, look.yaw);
};
room.onMessage("fx", (list: Fx[]) => { if (content && !lesson) for (const f of list) {
  if ((f.k === "out" || f.k === "crash" || (f.k === "hit" && f.head)) && (f.id === me || view.sees(f.x, f.y, f.z))) replay.event(f);
  happened(f, state, content);
} });

// The room owns the clock and who is ready. Only this browser sees the practice game.
let lesson: ReturnType<typeof lessonOf> | null = null;
const practice = new Practice(() => { born = -1; return lessonOf(state, content!, me, (f) => { const { sim } = lesson!; happened(f, sim.state, sim.content); }); }, () => { controls.stand(); touch.stand(); view.wipe(); born = -1; });

let next = { cls: "", at: -1e9 };
const pick = (cls: string) => { profile({ cls }); lesson?.sim.setClass(me, cls); };

/** A small drawing of a field. Higher is lighter. */
const levelMap = (l: LevelDef): SVGSVGElement => drawing(JSON.stringify(l), () => {
  const f = fieldOf(l);
  return { viewBox: `${-f.hx} ${-f.hy} ${f.hx * 2} ${f.hy * 2}`, svg: `<rect x="${-f.hx}" y="${-f.hy}" width="${f.hx * 2}" height="${f.hy * 2}" fill="${l.floorColor}"/>` + f.solids.map((s) => {
    const fill = s.look === "block" ? l.blockColor : s.look === "accent" ? l.accentColor : s.look === "hedge" ? "#3f7d3a" : s.look === "trunk" ? "#2f6b32" : "#c98f55", dark = Math.max(0, 0.45 - (s.z1 / UNIT) * 0.13);
    const box = `x="${-s.w / 2}" y="${-s.d / 2}" width="${s.w}" height="${s.d}" rx="${s.kind === "can" ? s.w / 2 : 0}" transform="translate(${s.x} ${s.y}) rotate(${(s.a * 180) / Math.PI})"`;
    return `<rect ${box} fill="${fill}"/><rect ${box} opacity="${dark}"/>`;
  }).join("") };
});

const speed = el("input", { type: "range", min: "0.2", max: "3", step: "0.05", value: String(look.sensitivity), ariaLabel: "Look speed" });
speed.oninput = () => { look.sensitivity = Number(speed.value); save("sensitivity", speed.value); };
look.aimSpeed = Number(saved("aimSpeed")) || 0.75;
const aimSpeed = el("input", { type: "range", min: "0.2", max: "1.5", step: "0.05", value: String(look.aimSpeed), ariaLabel: "Look speed while aiming" });
aimSpeed.oninput = () => { look.aimSpeed = Number(aimSpeed.value); save("aimSpeed", aimSpeed.value); };
const camera = el("button", { onclick: () => { swapCamera(); camera.blur(); } });
const cameraName = () => { camera.textContent = view.third ? "Camera: over the shoulder" : "Camera: through your eyes"; };
function swapCamera(): void { view.third = !view.third; save("camera", view.third ? "third" : "first"); cameraName(); }
cameraName();

controls.toggleCrouch = saved("crouch") === "toggle";
const crouch = el("button", { className: "by-key", onclick: () => { controls.toggleCrouch = !controls.toggleCrouch; controls.stand(); save("crouch", controls.toggleCrouch ? "toggle" : "hold"); crouchName(); crouch.blur(); } });
const crouchName = () => { crouch.textContent = controls.toggleCrouch ? "Crouch: press to switch" : "Crouch: hold"; };
crouchName();
controls.crouchKey = saved("crouchKey") === "C" ? "C" : "Ctrl";
const crouchKey = el("button", { className: "by-key", onclick: () => { controls.crouchKey = controls.crouchKey === "C" ? "Ctrl" : "C"; controls.stand(); save("crouchKey", controls.crouchKey); keyName(); crouchKey.blur(); } });
const keyName = () => { crouchKey.textContent = `Crouch key: ${controls.crouchKey === "C" ? "C" : "Ctrl or C"}`; };
// Only in full screen may a page keep Ctrl and W for itself, and only in some browsers and on a safe address such as localhost.
const full = el("button", { onclick: async () => {
  full.blur();
  if (document.fullscreenElement) return void document.exitFullscreen();
  try {
    await document.documentElement.requestFullscreen();
    await (navigator as { keyboard?: { lock?(keys: string[]): Promise<void> } }).keyboard?.lock?.(["KeyW", "KeyT", "KeyN"]);
  } catch { /* not supported */ }
} });
const fullName = () => { full.textContent = document.fullscreenElement ? "Leave full screen" : "Full screen"; };
document.addEventListener("fullscreenchange", fullName);
fullName();
let showFps = saved("fps") === "on";
const fps = el("button", { onclick: () => { swapFps(); fps.blur(); } });
const fpsName = () => { fps.replaceChildren("Framerate", el("span", { className: "key" }, " (F)"), showFps ? ": shown" : ": hidden"); };
function swapFps(): void { showFps = !showFps; save("fps", showFps ? "on" : "off"); fpsName(); }
fpsName();
let soft = (saved("flash") || (matchMedia("(prefers-reduced-motion: reduce)").matches ? "soft" : "full")) === "soft";
const flash = el("button", { onclick: () => { soft = !soft; save("flash", soft ? "soft" : "full"); flashName(); flash.blur(); } });
const flashName = () => { flash.textContent = soft ? "Bright flashes: soft" : "Bright flashes: full"; };
flashName();
// For the whole match, so only for whoever may change the match.
const streaks = el("button", { onclick: () => { session.console.edit({ op: "set", group: "streaks", id: "main", key: "on", value: !content!.streaks.main.on }); streaks.blur(); } });

const tricks = el("button", { onclick: () => { session.console.edit({ op: "set", group: "abilities", id: "main", key: "on", value: !content!.abilities.main.on }); tricks.blur(); } });

/** Asked to skip the rest of the round, until a game step has sent it. */
let skip = false;
const askSkip = () => { if (hud.canSkip) { skip = true; catchMouse(); } };
hud = new PaintHud(() => { menu.open = true; }, askSkip);
keyName();
const help = new Help("splat");
const key = (k: string, what: string) => `<b>${hint(k)}</b> ${what}`;
let explained = "";
const explain = () => { const now = `${touch.active}${controls.crouchKey}${hintsNow()}${!!content?.abilities.main.on}`; if (now !== explained) { explained = now; help.set(rules()); } };
const finds = () => content?.abilities.main.on ? [`Walk over a round sign to take what it shows. ${touch.active ? "The green button uses it" : `<b>${hint(TRICK_KEY)}</b> uses it`}.`] : [];
const rules = (): HelpPart[] => [
  ["Splat them all", [howTo(touch.active, !padOn() && controls.crouchKey === "Ctrl" ? "Ctrl" : hint("C")), ...(touch.active ? ["Jump over what is in your way, and Aim at whoever is far away."] : [key("Space", "jump, ") + key("Right click", "aim, ") + key("Shift", "dash, ") + key("Q", "grenade, ") + key("E", "bunker")])]],
  padOn() ? ["And then", [`<b>${walkHint()}</b> walks, <b>right stick</b> looks around. ` + key("C", "crouch, ") + key("R", "reload."), key("Right click", "aim. Then ") + key("Q", "and ") + key("E", "lean to the left and right."), "Splat a few in a row and something big is yours: " + key("U", "uses it. 16 in a row is the nuke."), "<b>◀ ▶</b> on the cross: another class, at any time.", ...finds()]]
    : touch.active ? ["And then", ["Left thumb: move. Right thumb: look around, also while you hold Shoot.", "Splat a few in a row and something big is yours. 16 in a row is the nuke.", ...finds()]]
    : ["And then", [key("Space", "jump, ") + key("Shift", "dash, ") + key("Right click", "aim, ") + key("Q", "grenade, ") + key("E", "bunker, ") + key("1 to 5", "another class"), "Splat a few in a row and something big is yours. 16 in a row is the nuke.", ...finds()]],
];
/** A big battle needs its own field. After it, the one from before comes back. */
let usual = "";
function withField(m: { mode?: string; level?: string }): object {
  if (!content || !m.mode || m.level) return m;
  const own = content.modes[m.mode]?.level, now = content.modes[state.mode]?.level;
  if (own && own !== state.level) { usual = state.level; return { ...m, level: own }; }
  return !own && now && state.level === now && usual ? { ...m, level: usual } : m;
}
const menu = new Menu(saved("name"), {
  ...session.actions, match: (m) => { session.actions.match(withField(m as { mode?: string; level?: string })); if ((m as { start?: boolean }).start) catchMouse(); }, enter: () => { session.actions.enter(); catchMouse(); }, console: () => admin.toggle()
}, { game: "splat", store, points: "splats", map: levelMap as (l: never) => SVGSVGElement, homes: homesOf, help: () => help.toggle(), extra: [el("details", { className: "settings" }, el("summary", {}, "Mouse, camera and picture"), el("h2", {}, "Look speed"), speed, el("h2", {}, "Look speed while aiming"), aimSpeed, camera, crouch, crouchKey, full, fps, flash), streaks, tricks] });
const admin = new Admin({ store, ...session.console, content: () => content! });
const consoleOpen = () => document.body.classList.contains("console");
function catchMouse(): void { if (!touch.active && !padOn()) controls.lock(); }
document.getElementById("menu")!.addEventListener("click", (e) => {
  if (!(e.target as HTMLElement).closest(".big")) return;
  if (touch.active) { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); }
  else if (!menu.open && state.phase !== "lobby") catchMouse();
});

controls.onKey = (code) => {
  if (code === "KeyT") { controls.unlock(); admin.toggle(); }
  if (code === "Escape") menu.open = !menu.open;
  if (code === "KeyV") swapCamera();
  if (code === "KeyF") swapFps();
  if (code === "Enter" && !menu.visible) askSkip();
  if (code.startsWith("Digit") && content && !menu.visible) {
    const cls = Object.keys(content.classes)[Number(code.slice(5)) - 1];
    if (cls) pick(cls);
  }
  // The cross of a controller goes to the next one. Pressed quickly it goes on from the last choice, because the server answers later.
  const way = code === "ArrowRight" ? 1 : code === "ArrowLeft" ? -1 : 0;
  if (way && content && !menu.visible) {
    const all = Object.keys(content.classes), from = performance.now() - next.at < 1000 ? next.cls : state.players.get(me)!.cls;
    next = { cls: all[(all.indexOf(from) + way + all.length) % all.length], at: performance.now() };
    pick(next.cls); if (!hud.choosing) toast(content.classes[next.cls].name);
  }
};
// With a controller + skips.
addEventListener("pad-ready", (e) => { if (hud.canSkip && !menu.visible) { e.preventDefault(); askSkip(); } });
// Escape first lets go of the mouse without telling the page, so open the menu then.
// In practice it only means that you want to click "I'm ready".
controls.onLock = (on) => { if (on) lent = false; else if (!lent && !mouseLent() && !lesson && !consoleOpen() && !document.hidden && state.phase !== "lobby") menu.open = true; };

/** Lend the mouse to the Skip and Replay buttons. */
let lent = false, offered = false;
function lendMouse(): void {
  const needsMouse = hud.canSkip || replay.offered;
  if (needsMouse === offered) return;
  offered = needsMouse;
  if (offered && controls.locked) { lent = true; controls.unlock(); }
  else if (!offered && lent) { lent = false; if (!menu.visible && !consoleOpen()) catchMouse(); }
}

startSound(initWet);

// ---------------------------------------------------------------- prediction

const predict = Predict.get(room as any, { mode: "lerp", delay: 50 } as any) as any;
predict.attachAll("players", { mode: "lerp", fields: ["x", "y", "z", "lean"], snap: 3 });
predict.attachAll("helis", { mode: "lerp", fields: ["x", "y", "z"], snap: 6 });
const input = (room as any).input({ type: Input });
const field = () => fieldOf(content!.levels[state.level] ?? Object.values(content!.levels)[0]);
const world: MoveWorld = {
  get rules() { return content!.world.main; },
  get frozen() { return state.phase === "countdown" || state.phase === "lobby"; },
  get hx() { return field().hx; },
  get hy() { return field().hy; },
  solids: () => solids,
  get tricks() { return content!.abilities.main; },
  slick: (x, y, z) => state.things.size > 0 && onSoap(state.things.values(), x, y, z),
};
let solids: BunkerSolid[] = [], mine: any = null, last = performance.now();
const pos = (id: string, p: Player): Place => {
  const at = lesson ? { ...practice.at(id, p), lean: p.lean } : { x: predict.value(p, "x"), y: predict.value(p, "y"), z: predict.value(p, "z"), lean: predict.value(p, "lean") };
  return id === me && p.alive ? { ...at, aim: view.aim.yaw, pitch: view.aim.pitch } : { ...at, aim: p.aim, pitch: p.pitch };
};

/** Where a helicopter is, and where its gun points. */
const sky = (id: string, h: Heli): Place => ({ x: predict.value(h, "x"), y: predict.value(h, "y"), z: predict.value(h, "z"), lean: 0, ...(id === me ? { aim: view.aim.yaw, pitch: view.aim.pitch } : { aim: h.aim, pitch: h.pitch }) });

function frame(now: number): void {
  requestAnimationFrame(frame);
  view.pace(now - last);
  hud.countFrame(now, showFps);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (!session.update(admin, { content: (c) => { content = c; }, phase: (now) => { if (now === "lobby") controls.unlock(); } })) return;
  lesson = practice.update();
  // In practice everything on the screen comes from the lesson, and the match only hears that you do nothing.
  const real = state.players.get(me)!, shown = lesson?.sim.state ?? state, settings = lesson?.sim.content ?? content!, self = shown.players.get(me)!;
  // Every new life starts by looking where the server put you: also at the start of a match, when you were alive already in the lobby.
  if (self.alive && self.born !== born) { born = self.born; look.yaw = Math.atan2(Math.sin(self.face), Math.cos(self.face)); look.pitch = 0; }
  if (!self.alive && wasAlive) { controls.stand(); touch.stand(); }
  wasAlive = self.alive;
  // On a missile or in a helicopter you look down. After it you look where you looked before.
  if (self.ride !== riding) {
    if (!riding) kept = { yaw: look.yaw, pitch: look.pitch };
    const m = shown.missiles.get(me), h = shown.helis.get(me);
    riding = self.ride;
    if (!riding) { if (self.alive && born === self.born) Object.assign(look, kept); } else { look.pitch = riding === RIDE.missile ? m?.pitch ?? -1.15 : -0.75; if (m) look.yaw = Math.atan2(Math.sin(m.aim), Math.cos(m.aim)); else if (h) look.yaw = Math.atan2(-h.y, -h.x); }
    controls.stand(); touch.stand();
  }
  if (riding === RIDE.missile) look.pitch = Math.max(MISSILE_PITCH.steep, Math.min(MISSILE_PITCH.flat, look.pitch));

  solids = [...field().solids, ...placedSolids(state)];
  mine ??= predict.reconciler(real, {
    input, fields: PREDICTED, smoothMs: 50, snap: 3,
    step: (ctx: { dt: number }, s: Mover, cmd: Command) => stepPlayer(s, cmd, classFor(content!, real), world, ctx.dt),
  });

  const steps = predict.tick(now), busy = menu.visible, source = touch.active ? touch : controls, gun = settings.weapons[riding === RIDE.heli ? "heli" : self.a.weapon];
  const zooming = !busy && self.alive && riding !== RIDE.missile && (gun?.zoom ?? 1) > 1 && source.down("zoom");
  if (!busy) look.stick(dt);
  view.aimDown(zooming, gun?.zoom ?? 1, dt);
  look.zoom = view.zoom;
  look.aiming = view.aiming;
  touch.update(self, settings, !busy, shown.helis.get(me));
  for (let i = 0; i < steps; i++) {
    const { f, r } = busy ? { f: 0, r: 0 } : source.axis(), c = Math.cos(look.yaw), s = Math.sin(look.yaw) * mirror, d: Command = lesson ? { ...IDLE } : input.data;
    d.mx = Math.fround(c * f - s * r);
    d.my = Math.fround(Math.sin(look.yaw) * f + c * mirror * r);
    d.aim = Math.fround(view.third ? view.aim.yaw : look.yaw);
    d.pitch = Math.fround(view.third ? view.aim.pitch : look.pitch);
    d.zoom = zooming;
    d.lean = zooming ? source.lean() : 0;
    for (const k of ["a", "b", "barrier", "dash", "jump", "duck", "reload"] as const) d[k] = !busy && source.down(k);
    d.use = busy ? 0 : source.down("use") ? (riding === RIDE.heli ? HELD.indexOf("heli") + 1 : riding ? 0 : best(self.held)) : touch.active ? 0 : HELD.map((_, i) => i + 1).find((n) => controls.down(`use${n}`)) ?? 0;
    d.ability = !busy && source.down("trick");
    d.skip = skip;
    skip = false;
    if (lesson) { practice.step(d, 1 / TICK_RATE); Object.assign(input.data, IDLE, { aim: real.aim }); }
    input.send();
    controls.used();
    touch.used();
  }

  streaks.hidden = tricks.hidden = !real.host && !state.openAdmin;
  const streaksText = `Kill streaks for everyone: ${content!.streaks.main.on ? "on" : "off"}`;
  if (streaks.textContent !== streaksText) streaks.textContent = streaksText;
  const tricksText = `Abilities on the field: ${content!.abilities.main.on ? "on" : "off"}`;
  if (tricks.textContent !== tricksText) tricks.textContent = tricksText;
  menu.update(state as never, content as unknown as MenuContent, me);
  view.update(shown, settings, me, pos, sky, look, dt, state.phase === "lobby" || !real.inGame);
  if (content!.modes[state.mode]?.winBy === "none") replay.clear();
  else replay.frame(state, view.camera, view.renderer);
  hud.nuke(shown, settings, view.stage, soft);
  hud.match = content!;
  hud.update(shown, settings, me, view, pos, sky, pick, !menu.visible && !touch.active && !padOn() && !controls.locked && !lent && !consoleOpen() && shown.phase === "playing", touch.active, (k) => (k === "move" ? !!(source.axis().f || source.axis().r) : source.down(k)), dt);
  lendMouse();
  explain();
  showLaws(view.camera, (id) => { const p = shown.players.get(id); return p?.alive ? { ...pos(id, p), hidden: id !== me && hud.hides(id) } : null; });
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { splat: { room, state, view, controls, look, menu, touch, predict, reconciler: () => mine, lesson: () => lesson, content: () => content } });
