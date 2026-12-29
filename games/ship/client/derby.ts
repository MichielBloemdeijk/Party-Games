import * as THREE from "three";
import { play } from "../../../core/client/audio.ts";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { software } from "../../../core/client/device.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { Effects } from "../../../core/client/effects.ts";
import { pointed } from "../../../core/client/frame.ts";
import type { Action, Card } from "../../../core/client/game-bits.ts";
import { sign } from "../../../core/client/game-signs.ts";
import { buzz } from "../../../core/client/feel.ts";
import { GAMES } from "../../../core/client/games.ts";
import type { Help, HelpPart } from "../../../core/client/help.ts";
import { ModernBody } from "../../../core/client/models.ts";
import { hint, hintsNow, padOn, stick, walkHint } from "../../../core/client/pad.ts";
import { showPractice } from "../../../core/client/practice.ts";
import { roundMusic } from "../../../core/client/round-music.ts";
import { askPractice, lightAt, mirror } from "../../../core/client/session.ts";
import { COUNT, PRACTICE } from "../../../core/shared/match.ts";
import type { Lesson } from "../../../core/shared/practice.ts";
import { TALENTS, middle, seatRoom, type Talent } from "../derby.ts";
import { ON, type DerbyFx, type Pilot } from "../derbySchema.ts";
import { RIVALS, type PracticeSim } from "../practice.ts";
import { C } from "../parts.ts";
import { NOSE } from "../scrap.ts";
import { ITEMS, type Item } from "../race.ts";
import { NARROW, follow, pointAt, within } from "../course.ts";
import type { Fx, Order, Ship, ShipState } from "../schema.ts";
import { PRACTICE as LESSON, type Content } from "../spec.ts";
import { FIRE, clear, cone, dot, flame, free, fuse, group, mat, mesh } from "./kit.ts";
import { GloveView } from "./glove.ts";
import { part as model } from "./models.ts";
import { RaceWorld } from "./race.ts";
import { ScrapWorld, part } from "./scrap.ts";
import { FarShip } from "./ship.ts";
import { Stage } from "./stage.ts";
import { engines, note, tune } from "./sounds.ts";
import type { ShipView } from "./view.ts";

export interface World { readonly obj: THREE.Group; update(state: ShipState, t: number, dt: number): void; dispose(): void }

/** Little pictures for the button, all in one stroke. */
const ICONS: Record<Item | "ram" | "throw" | "none", string> = {
  soda: '<path d="M8 8h8v12.500H8zM8 8l1-3h6l1 3M8 12h8M14 5l2-3.500"/>',
  paper: '<ellipse cx="9" cy="8" rx="5" ry="4"/><ellipse cx="9" cy="8" rx="1.500" ry="1.200"/><path d="M4 8v8c0 2.200 2.200 4 5 4s5-1.800 5-4V8M14 14h6.500v7L18 19.500 16 21v-5"/>',
  duck: '<path d="M4 13c0 5 3.500 7 8 7s8-2.500 8-7c-2 1.500-4 1.500-5.500.5C17 12 17 10.500 17 8.500a4.500 4.500 0 0 0-9 0c0 1.500.500 2.500 1.500 3.500C8 13.500 6 13.500 4 13ZM17 8h3.500L17 10.300M12.800 7.500v.100"/>',
  horn: '<path d="M4 10v4l3 .500L17 19V5L7 9.500ZM7 14.500 8.500 20H11l-1-4M20 9c1 2 1 4 0 6"/>',
  sheep: '<path d="M7 9a3.500 3.500 0 0 1 6-2 3 3 0 0 1 5 2.500 3 3 0 0 1-1 6 4 4 0 0 1-7 .500A3.500 3.500 0 0 1 7 9ZM7 9.500c-2-1-3.500 0-4 2s1.500 3.500 3.500 3M9.500 17v3.500M15.500 17v3.500"/>',
  plunger: '<path d="M12 2v11M6 20c0-5 2.500-7 6-7s6 2 6 7ZM5 20h14"/>',
  swap: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>',
  flush: '<path d="M12 12a1.500 1.500 0 1 1 1.500 1.500c-3 0-4.500-2-4.500-4C9 7 11 5.500 13.500 5.500 17 5.500 19 8 19 11.500c0 4.500-3.500 7-7.500 7C7 18.500 4 15 4 11"/>',
  ram: '<path d="M3 12h11M9 6l6 6-6 6M19 4v16"/>', throw: '<path d="M4 18c1-8 6-12 14-12M13 2.500 18.500 6 14 10.500"/>', none: '<rect x="2" y="2" width="20" height="20" rx="4"/><path d="M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 17.5v.1"/>',
};
const icon = (k: keyof typeof ICONS) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${ICONS[k]}</svg>`;
const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

const LIFT = 0.75, FROM = new THREE.Vector3(), TO = new THREE.Vector3(), UP = new THREE.Vector3(0, 0, 1);
interface Flyer {
  far: FarShip; obj: THREE.Group; hull: THREE.Group; circle: THREE.Mesh; body: ModernBody; seat: THREE.Vector3; plate: HTMLElement;
  key: string; ship: Ship; mid: [number, number]; x: number; y: number; a: number; roll: number; gone: number; look: string; extra: Partial<Record<"sheep" | "duck" | "paper", THREE.Object3D>>; rope: THREE.Mesh | null; flame: THREE.Group; reach: number; /** The glove carries them from here. */ lift?: { x: number; y: number; a: number; t: number } | null; glove?: GloveView; from: [number, number]; pin: HTMLElement;
}
export type CameraShip = Pick<Flyer, "obj" | "reach" | "circle">;
type Needs = { view: ShipView; state: ShipState } & (
  | { watch: (camera: THREE.PerspectiveCamera, ships: ReadonlyMap<string, CameraShip>, dt: number) => THREE.Vector3; me: "" }
  | { watch?: never; me: string; order: (o: Order) => void; menu: () => void; help: Help; touch: () => boolean; visiting: boolean; round: boolean }
);

const GUARD = new THREE.Color("#ffffff"), ARMOUR = new THREE.Color("#5c6f86");
/** The race and the scrapyard on the screen: the picture, the thumb and everything around it. Off while people walk around on their ships. */
export class DerbyView {
  private n: Needs;
  private scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, 1, 900);
  private fx = new Effects(this.scene);
  private world: World | null = null;
  private worldKey = "";
  private flyers = new Map<string, Flyer>();
  /** Dark spots under the ships, so you see how high they fly. */
  private under = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: dot(), color: "#05050f", transparent: true, opacity: 0.62, depthWrite: false }), 16);
  private guards = new THREE.InstancedMesh(new THREE.RingGeometry(0.9, 1, 32, 1, -Math.PI / 2 - Math.acos(NOSE), 2 * Math.acos(NOSE)).rotateX(-Math.PI / 2), clear("#63ffef", 0.96), 16);
  private spot = new THREE.Object3D();
  private cam = new THREE.Vector3();
  private ahead = new THREE.Vector2();
  private fresh = true;
  private t = 0; private still = 0;
  private keys = new Set<string>();
  private mouse: { x: number; y: number } | null = null;
  private stick: { id: number; ox: number; oy: number; x: number; y: number; at: number; moved: boolean } | null = null;
  private last = { x: 0, y: 0, until: 0 };
  private act = 0;
  private was = { phase: "", count: 0, place: 0, hits: 0, on: 0, has: "", pest: false, burn: 0 };
  private says: { text: string; until: number; big: boolean }[] = [];
  private boo = 0;
  // Everything over the picture.
  private root = el("div", { id: "derby", hidden: true });
  private pins = el("div", { className: "pins" });
  private knob = el("div", { className: "stick" }, el("i"));
  private wrap = el("div", { className: "wrap" }, ...Array.from({ length: 5 }, () => el("i")));
  private place = el("div", { className: "place" });
  private top = el("div", { className: "top" });
  private bar = el("div", { className: "way" });
  private dots = new Map<string, HTMLElement>();
  private note = el("div", { className: "status" });
  private big = el("div", { className: "big" });
  private say = el("div", { className: "say" });
  private recharge = 0;
  private button = el("button", { className: "do" }, el("span"), el("b"));
  private plan = el("div", { className: "plan" });
  private planKey = "";
  private home = el("div", { className: "home", hidden: true });
  /** For somebody who knows it already, and wants to try it again. */
  private first = el("button", { type: "button", className: "gh-try", hidden: true, onpointerdown: (e: Event) => e.stopPropagation(), onclick: () => askPractice() }, "Practise first");
  /** In practice: what to do now, with an arrow to where. */
  private hint = el("div", { className: "hint", hidden: true }, el("b"), el("i"));
  /** They used what was in a box. */
  private knows = false;
  private end = el("div", { className: "end", hidden: true });
  private endKey = "";
  /** After the end the best three stand on a stage. `over` counts the seconds since. */
  private stage: Stage | null = null; private over = 0;

  /** Practice before the match: everything on the screen comes from there then. */
  lesson: Lesson<PracticeSim, DerbyFx> | null = null;
  private readonly live: ShipState;

  constructor(needs: Needs) {
    this.n = needs; this.live = needs.state;
    this.guards.renderOrder = 1;
    this.under.frustumCulled = this.guards.frustumCulled = false; this.scene.add(this.under, this.guards);
    this.scene.environmentIntensity = 0.5;
    const sun = new THREE.DirectionalLight("#ffeccc", software ? 2.1 : 2.7);
    sun.position.set(0.5, 1, -0.45);
    this.scene.add(new THREE.HemisphereLight("#cfd8ff", "#7a5a9c", software ? 2.6 : 1.05), sun);
    // A spectator gets the scene and effects without a game controller or a menu.
    if (needs.watch) return;
    const menu = el("button", { className: "gh-menu", tip: { name: "Menu", key: "Esc" }, onclick: () => { needs.menu(); menu.blur(); } }, sign("menu"));
    menu.setAttribute("aria-label", "Menu");
    this.home.innerHTML = '<svg viewBox="0 0 60 44"><path d="M4 4l21 18L4 40V29l8-7-8-7Z" fill="#fff" stroke="#161b29" stroke-width="4" stroke-linejoin="round"/><path d="M23 3l33 19-33 19 9-19Z" fill="#ffd166" stroke="#161b29" stroke-width="4" stroke-linejoin="round"/></svg>';
    this.root.append(this.wrap, this.pins, this.home, this.knob, this.top, this.place, this.plan, this.big, this.say, this.button, this.hint, this.end, menu);
    document.getElementById("menu")!.before(this.root);
    this.button.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); this.press(); });
    this.end.addEventListener("pointerdown", (e) => e.stopPropagation());
    menu.addEventListener("pointerdown", (e) => e.stopPropagation());
    this.root.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur();
      const { x, y } = pointed(e);
      if (e.pointerType === "mouse") { this.mouse = { x, y }; this.press(); return; }
      this.mouse = null;
      // A second finger is the button.
      if (this.stick) { this.press(); return; }
      this.stick = { id: e.pointerId, ox: x, oy: y, x: 0, y: 0, at: performance.now(), moved: false };
    });
    addEventListener("pointermove", (e) => {
      const at = pointed(e);
      if (e.pointerType === "mouse") { this.mouse = at; return; }
      const s = this.stick;
      if (!s || s.id !== e.pointerId) return;
      let dx = at.x - s.ox, dy = at.y - s.oy;
      const d = Math.hypot(dx, dy);
      if (d > 10) s.moved = true;
      // The stick comes along with a thumb that goes far.
      if (d > 62) { s.ox += dx * (1 - 62 / d); s.oy += dy * (1 - 62 / d); dx *= 62 / d; dy *= 62 / d; }
      s.x = dx / 62; s.y = dy / 62;
    });
    const up = (e: PointerEvent) => {
      const s = this.stick;
      if (!s || s.id !== e.pointerId) return;
      this.stick = null;
      if (!s.moved && performance.now() - s.at < 320) this.press();
      // So a thumb can leave for a tap without losing speed.
      if (s.moved) this.last = { x: s.x, y: s.y, until: performance.now() + 700 };
    };
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
    // The button on a controller for practice, while the card asks.
    addEventListener("pad-practise", (e) => { if (this.on && this.first.isConnected && !this.first.hidden && !this.root.hidden) { e.preventDefault(); askPractice(); } });
    addEventListener("keydown", (e) => { if (!this.on || (e.target as HTMLElement).matches?.("input, textarea, select")) return; if (e.code === "Space" || (e.code === "KeyF" && padOn())) { e.preventDefault(); if (!e.repeat) this.press(); } this.keys.add(e.code); });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => { this.keys.clear(); this.stick = null; });
  }
  get on(): boolean { return this.n.state.derby !== ""; }
  /** Shows a practice game instead of the match, or with null the match again. */
  practise<L extends Lesson<PracticeSim, DerbyFx> | null>(lesson: L): L {
    this.lesson = lesson; this.n.state = lesson?.sim.state ?? this.live;
    // A mouse that nobody moved yet does not steer.
    this.keys.clear(); this.mouse = this.stick = null; this.last.until = 0; this.act = 0;
    this.says = []; this.shouted.until = 0; this.fresh = true; this.was.phase = ""; this.planKey = ""; this.knows = false; this.hint.hidden = true;
    return lesson;
  }
  private press(): void { this.act = 2; }
  /** The buttons at the end, while they are there. */
  get choices(): HTMLElement | null { return this.on && !this.end.hidden && !this.root.hidden && this.end.querySelector("button") ? this.end : null; }
  /** What somebody plays with, for words and pictures. */
  private get hand(): "touch" | "pad" | "mouse" { return this.n.watch ? "mouse" : this.n.touch() ? "touch" : padOn() ? "pad" : "mouse"; }
  private get self(): Pilot | undefined { return this.n.state.pilots.get(this.n.me); }
  private shipOf(id: string): Ship | undefined { return this.n.state.loaners.get(id) ?? this.n.state.ships.get(id); }
  private color = (id: string): string => colorOf(this.n.state.players.get(id));
  private name(id: string): string { return id === this.n.me ? "you" : (this.n.state.players.get(id)?.name ?? "somebody"); }

  // ---------------------------------------------------------------- steering

  /** Fills in what this person wants, for the server. */
  input(d: { mx: number; my: number; aim: number; pitch: number; jump: boolean }, busy: boolean): void {
    let x = 0, y = 0;
    const k = (...c: string[]) => (c.some((q) => this.keys.has(q)) ? 1 : 0), kx = k("KeyD", "ArrowRight") - k("KeyA", "ArrowLeft"), ky = k("KeyS", "ArrowDown") - k("KeyW", "ArrowUp");
    if (!busy) {
      const pad = stick();
      if (padOn()) this.mouse = null;
      if (pad) { x = pad.x; y = pad.y; }
      else if (kx || ky) { x = kx; y = ky; this.mouse = null; }
      else if (this.stick) { x = this.stick.x; y = this.stick.y; }
      else if (this.last.until > performance.now()) { x = this.last.x; y = this.last.y; }
      else if (this.mouse) {
        const f = this.flyers.get(this.n.me);
        if (f) { const p = this.toScreen(f.x, 0, f.y); x = this.mouse.x - p.x; y = this.mouse.y - p.y; const l = Math.hypot(x, y); if (l < 26) x = y = 0; else { x /= l; y /= l; } }
      }
    }
    const l = Math.max(1, Math.hypot(x, y));
    // The camera looks along +y from behind, so the right side of the screen is -x.
    d.mx = Math.fround((-x / l) * mirror); d.my = Math.fround(-y / l); d.aim = d.pitch = 0;
    d.jump = !busy && this.act > 0;
    if (this.act > 0) this.act--;
  }
  private v = new THREE.Vector3();
  private toScreen(x: number, h: number, y: number): { x: number; y: number; front: boolean } {
    const v = this.v.set(x, h, y).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight, front: v.z < 1 };
  }

  // ---------------------------------------------------------------- every frame

  /** Returns false when nobody races now, so the ships are drawn as always. */
  frame(content: Content, now: number, dt: number, busy: boolean): boolean {
    const { state, view, me } = this.n;
    if ((view.space.parent === this.scene) !== this.on) {
      if (!this.n.watch) document.body.classList.toggle("derby", this.on);
      (this.on ? this.scene : view.scene).add(view.space);
      view.space.position.set(0, 0, 0);
      this.fresh = true; this.was.phase = "";
      if (!this.on) { roundMusic.update(null); this.clear(); this.root.hidden = true; engines(0); }
    }
    if (!this.on) return false;
    this.t += dt; FIRE.value = this.t;
    const lobby = state.phase === "lobby", key = `${state.derby}${state.course}`;
    if (key !== this.worldKey) {
      this.worldKey = key;
      this.world?.dispose();
      this.world = state.derby === "race" ? new RaceWorld(state) : new ScrapWorld(state, this.color);
      this.scene.add(this.world.obj);
      this.fresh = true;
    }
    if (this.was.phase !== state.phase) this.phase(state.phase);
    view.sky(content.levels[state.level] ?? Object.values(content.levels)[0]);
    this.world!.update(state, this.t, dt);
    const was = this.staged; this.over = state.phase === "results" ? this.over + dt : 0;
    if (this.staged !== was) { this.fresh = true; if (this.staged) { if (!this.stage) { this.stage = new Stage(); this.scene.add(this.stage.obj); } this.stage.start(); tune([392, 523, 659, 784, 0, 659, 784, 1047], 0.13); } }
    if (this.stage) this.stage.obj.visible = this.staged; this.world!.obj.visible = this.under.visible = !this.staged;
    if (this.staged) this.stage!.update(dt);
    this.ships(content, dt); this.shades();
    if (this.staged) this.stage!.aim(this.camera, dt, !!this.n.watch);
    else if (this.n.watch) this.cam.copy(this.n.watch(this.camera, this.flyers, dt));
    else this.look(dt, lobby);
    if (!this.staged && this.world instanceof RaceWorld) this.world.cull(this.camera);
    this.fx.update(dt);
    if (!this.n.watch) {
      this.sound();
      this.root.hidden = busy;
      if (busy) roundMusic.update(null);
      else { this.hud(now, content.modes[state.mode]?.timeLimit || Infinity); this.guide(); if (this.lesson) this.teach(this.lesson); }
      this.n.help.set(this.rules());
    }
    this.scene.environment = view.scene.environment;
    view.heavens(dt, this.camera, this.scene);
    view.renderer.render(this.scene, this.camera);
    if (this.self) { const f = this.flyers.get(me); if (f) lightAt(this.toScreen(f.x, 0, f.y)); }
    return true;
  }
  private get staged(): boolean { return this.over > 1.1; }
  private phase(to: string): void {
    const s = this.n.state, loan = s.loaners.has(this.n.me);
    this.was = { phase: to, count: 99, place: 0, hits: 0, on: 0, has: "", pest: false, burn: 0 };
    // The big text says it in one line, and nobody wants to miss the start for the long version.
    if (to === "countdown") { if (!this.n.watch) this.n.help.toggle(false); this.says = []; this.fresh = true; this.boo = 0; const p = this.self; this.lent = !p ? "" : loan ? "You borrow this ship. Build your own in Hang Out." : `${TALENTS[p.talent as Talent]?.[0] ?? "Your ship"}: ${TALENTS[p.talent as Talent]?.[1] ?? ""}`; if (s.practice === PRACTICE.over) this.tell(this.lent, 3.6); }
    if (to === "playing" && !this.lesson) { this.shout("GO!"); tune([523, 784, 1047], 0.07); }
  }
  private clear(): void {
    for (const f of this.flyers.values()) this.drop(f);
    this.flyers.clear();
    this.world?.dispose(); this.world?.obj.removeFromParent();
    this.world = null; this.worldKey = "";
    for (const d of this.dots.values()) d.remove();
    this.dots.clear();
  }
  private drop(f: Flyer): void { f.far.dispose(); f.body.dispose(); free(f.flame); free(f.circle); f.obj.removeFromParent(); f.rope?.removeFromParent(); if (f.glove) { f.glove.obj.removeFromParent(); f.glove.dispose(); } f.plate.remove(); f.pin.remove(); }

  private ships(content: Content, dt: number): void {
    const { state, me } = this.n;
    this.guards.count = 0;
    let may = true;
    for (const [id, f] of this.flyers) if (!state.pilots.has(id)) { this.drop(f); this.flyers.delete(id); this.dots.get(id)?.remove(); this.dots.delete(id); }
    for (const [id, p] of state.pilots) {
      const whole = this.shipOf(id), who = state.players.get(id);
      if (!whole || !who || !whole.rooms.size) continue;
      let f = this.flyers.get(id);
      const look = `${who.skin}${this.color(id)}`;
      if (f && f.look !== look) { this.drop(f); this.flyers.delete(id); f = undefined; }
      if (!f) {
        const far = new FarShip(), hull = new THREE.Group(), obj = new THREE.Group(), color = this.color(id), body = new ModernBody(color, skinOf(content, who));
        const circle = mesh(new THREE.RingGeometry(0.9, 1, 48), clear(color, id === me ? 0.95 : 0.5, { side: THREE.DoubleSide }), [0, -2, 0], [-Math.PI / 2, 0, 0]);
        const jet = flame();
        body.obj.scale.setScalar(2.1);
        hull.add(far.obj, body.obj, jet); obj.add(hull, circle);
        this.scene.add(obj);
        const plate = el("div", { className: id === me ? "plate self" : "plate" }, id === me ? "YOU" : who.name), pin = el("i", { className: "pin" });
        plate.style.color = pin.style.color = color;
        this.pins.append(plate, pin);
        f = { far, obj, hull, circle, body, plate, pin, flame: jet, seat: new THREE.Vector3(), key: "", ship: whole, mid: [0, 0], x: p.x, y: p.y, a: p.a, roll: 0, gone: 0, look, extra: {}, rope: null, reach: 6, from: [p.x, p.y] };
        this.flyers.set(id, f);
      }
      // What is left of the ship, seen from its middle.
      const over = this.staged, key = `${over}${p.lost.length}${p.pest}${state.loaners.has(id)}${whole.rooms.size}`;
      if (key !== f.key) {
        const seat = seatRoom(whole), lost = new Set(over ? [] : [...p.lost].map(String)), left = [...whole.rooms].filter(([k]) => (p.pest && !over ? k === seat : !lost.has(k))), mid = middle(left.map(([, r]) => r)), first = !f.key;
        f.ship = (p.pest && !over) || lost.size ? part(whole, (k) => left.some(([q]) => q === k)) : whole;
        if (!first) { const dx = mid[0] - f.mid[0], dy = mid[1] - f.mid[1], c = Math.cos(f.a), s = Math.sin(f.a); f.x += dx * c + dy * s; f.y += -dx * s + dy * c; }
        f.key = key; f.mid = mid; f.far.check = 0;
        f.far.obj.position.set(-mid[0], -1.6, -mid[1]);
        const r = whole.rooms.get(seat) ?? { x: 0, y: 0 };
        f.seat.set(r.x * C - mid[0], 1.5, r.y * C - mid[1]);
        f.reach = left.reduce((n, [, q]) => Math.max(n, Math.hypot(q.x * C - mid[0], q.y * C - mid[1])), 0) + 2.4;
        // Attach the jet to a real room even on a ship with a gap in its tail.
        const tail = left.reduce((a, b) => b[1].y < a[1].y || (b[1].y === a[1].y && Math.abs(b[1].x * C - mid[0]) < Math.abs(a[1].x * C - mid[0])) ? b : a)[1];
        f.flame.position.set(tail.x * C - mid[0], 0, tail.y * C - mid[1] - 1);
      }
      // Drawn a bit ahead of what the server said last, and never with a jerk.
      const k = 1 - Math.exp(-dt * 13);
      f.x += p.vx * dt; f.y += p.vy * dt;
      const ex = p.x + p.vx * 0.03 - f.x, ey = p.y + p.vy * 0.03 - f.y, da = Math.atan2(Math.sin(p.a - f.a), Math.cos(p.a - f.a));
      if (Math.hypot(ex, ey) > 22) { f.x = p.x; f.y = p.y; f.a = p.a; } else { f.x += ex * k; f.y += ey * k; f.a += da * k; }
      f.roll += (Math.max(-0.4, Math.min(0.4, da * 6)) - f.roll) * Math.min(1, dt * 6);
      if (p.done && state.derby === "race") f.gone += dt; else { f.gone = 0; f.from = [f.x, f.y]; }
      if (over) {
        // On the stage, whole again and washed. The others clap from far away.
        let n = 0; for (const [q, o] of state.pilots) if (o.place < p.place || (o.place === p.place && q < id)) n++; const up = n < 3; f.obj.visible = up; f.lift = null; if (f.glove) f.glove.obj.visible = false; if (f.rope) f.rope.visible = false; for (const e of Object.values(f.extra)) if (e) e.visible = false;
        if (up) { f.obj.scale.setScalar(this.stage!.spot(n, f.reach, f.obj.position)); f.hull.rotation.set(-0.16, Math.PI + 0.55 + Math.sin(this.t * 0.8 + n * 2) * 0.35, 0); f.far.obj.rotation.z = 0; }
      } else if (f.lift) {
        // Up, over, and down on the road again, in the hand of the glove.
        const l = f.lift, u = Math.min(1, (l.t += dt) / LIFT), k = u * u * (3 - 2 * u), up = Math.sin(u * Math.PI) * 17, x = l.x + (f.x - l.x) * k, y = l.y + (f.y - l.y) * k; f.obj.position.set(x, up, y); f.obj.scale.setScalar(1); f.obj.visible = true; f.hull.rotation.set(0, l.a + Math.atan2(Math.sin(f.a - l.a), Math.cos(f.a - l.a)) * k, 0);
        if (!f.glove) { f.glove = new GloveView(this.color(id)); this.scene.add(f.glove.obj); f.glove.shoot(null); }
        f.glove.obj.visible = true; f.glove.update(FROM.set(x - 6, 74, y + 34), TO.set(x, up + 2.6 + (u > 0.86 ? (u - 0.86) * 260 : 0), y + 1), UP, f.reach * 0.62, 1);
        if (u >= 1) { f.lift = null; f.glove.obj.visible = false; this.fx.burst(f.x, -1, f.y, 14, "#ffd9a0", { speed: 12, size: 1.1, life: 0.5, gravity: 0, up: 2 }); }
      } else if (f.gone && this.world instanceof RaceWorld) {
        // Round and round, and down.
        const T = this.world.course.toilet, u = Math.min(1, f.gone / 2.6), a0 = Math.atan2(f.from[0] - T.x, f.from[1] - T.y), d0 = Math.min(26, Math.hypot(f.from[0] - T.x, f.from[1] - T.y)), a = a0 + u * u * 17, d = d0 * (1 - u) ** 1.2;
        f.obj.position.set(T.x + Math.sin(a) * d, -u * u * 7, T.y + Math.cos(a) * d);
        f.hull.rotation.set(0, a + Math.PI / 2, 0);
        f.obj.scale.setScalar(Math.max(0.001, 1 - u * 0.95));
        f.obj.visible = u < 1;
      } else {
        f.obj.position.set(f.x, 0, f.y); f.obj.scale.setScalar(1); f.obj.visible = true;
        f.hull.rotation.set(0, f.a, 0);
        f.far.obj.rotation.z = f.roll;
      }
      f.circle.scale.setScalar(f.reach); f.circle.visible = !over;
      const boost = (p.on & ON.boost) !== 0;
      // The nose is armour, and it blocks more during a ram. Then the arc is bright.
      const block = boost ? content.scrap.main.guard : content.scrap.main.armour;
      if (block > 0 && !p.pest && state.derby === "scrap" && state.phase === "playing") {
        const o = this.spot;
        o.position.set(f.x, -2, f.y); o.rotation.y = f.a; o.scale.setScalar(f.reach + 1.5);
        o.updateMatrix(); this.guards.setColorAt(this.guards.count, boost ? GUARD : ARMOUR); this.guards.setMatrixAt(this.guards.count++, o.matrix);
      }
      f.flame.visible = p.burn && (!p.done || p.pest) && !over && !f.lift;
      f.flame.scale.set(boost ? 8 : 4, boost ? 8 : 4, boost ? 12 : 5);
      if (boost && f.flame.visible) {
        const c = Math.cos(f.a), s = Math.sin(f.a), tail = f.flame.position;
        const x = f.x + c * tail.x + s * tail.z, y = f.y - s * tail.x + c * tail.z;
        this.fx.glow(x - s * 3, 0, y - c * 3, 5, "#ff8e35", 0.1, 0.32);
        this.fx.sparks(x, 0, y, 2, "#ffd166", { a: -Math.PI / 2 - f.a, cone: 0.48, speed: 32, life: 0.55, size: 0.25, gravity: 0, up: 1 });
      }
      f.body.obj.position.copy(f.seat);
      f.body.obj.visible = !p.done || p.pest || over;
      f.body.pose({ dt, vx: 0, vy: 0, aim: p.pest ? 0 : 0, dashing: false, dashDir: 0, fall: 0, flash: 0, kick: 0, reloading: false, cheer: state.phase === "results" && p.place <= (over ? 3 : 1), size: 1 } as Parameters<ModernBody["pose"]>[0]);
      f.body.obj.rotation.y = 0;
      if (!over) this.extras(id, f, p);
      if (f.far.update(f.ship, this.color(id), this.t, dt, may, state.names)) may = false;
    }
  }
  private shades(): void {
    if (this.guards.count) { this.guards.instanceMatrix.needsUpdate = true; if (this.guards.instanceColor) this.guards.instanceColor.needsUpdate = true; }
    let n = 0; const o = this.spot; o.rotation.y = 0;
    for (const f of this.flyers.values()) { if (n > 15 || !f.obj.visible) continue; o.position.set(f.x - 2.6, this.world instanceof RaceWorld ? -6.7 : -5.8, f.y + 2.3); o.scale.setScalar(f.reach * 1.5 * f.obj.scale.x); o.updateMatrix(); this.under.setMatrixAt(n++, o.matrix); }
    this.under.count = n; this.under.instanceMatrix.needsUpdate = true;
  }
  /** What sits on or around somebody. */
  private extras(id: string, f: Flyer, p: Pilot): void {
    const has = (k: "sheep" | "duck" | "paper", bit: number, make: () => THREE.Object3D) => {
      const on = (p.on & bit) !== 0;
      if (on && !f.extra[k]) { f.extra[k] = make(); f.hull.add(f.extra[k]!); }
      if (f.extra[k]) f.extra[k]!.visible = on;
      return on ? f.extra[k] : undefined;
    };
    const s = has("sheep", ON.sheep, () => { const g = group(model("sheep")); fuse(g); g.scale.setScalar(6.5); return g; });
    if (s) { s.position.set(f.seat.x, 2 + Math.abs(Math.sin(this.t * 7)) * 1.3, f.seat.z); s.rotation.y = Math.sin(this.t * 4.4) * 0.9; }
    const d = has("duck", ON.duck, () => { const y = mat("#ffd23f", { roughness: 0.3 }), g = group(mesh(new THREE.SphereGeometry(1, 18, 12), y, [0, 0, 0], [0, 0, 0], [0.9, 0.7, 1.2]), mesh(new THREE.SphereGeometry(0.62, 16, 12), y, [0, 0.9, 0.55]), mesh(cone(0.26, 0.6, 10), "#ff8c42", [0, 0.85, 1.25], [Math.PI / 2, 0, 0], [1.4, 1, 0.6])); fuse(g); g.scale.setScalar(1.7); return g; });
    if (d) { const a = this.t * 2.4; d.position.set(Math.cos(a) * (f.reach + 1.5), 1.5, Math.sin(a) * (f.reach + 1.5)); d.rotation.y = -a; }
    const w = has("paper", ON.paper, () => group(...[0, 1, 2].map((i) => mesh(new THREE.CylinderGeometry(1, 1, 0.16, 28, 1, true), new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide }), [0, i * 1.5 - 1, 0], [0.25 * (i - 1), 0, 0.2 * (1 - i)]))));
    if (w) { w.scale.set(f.reach * 0.9, 1.7, f.reach * 0.9); w.rotation.y = this.t * 3; }
    const to = this.flyers.get(p.hook);
    if (to && !f.rope) { f.rope = mesh(new THREE.CylinderGeometry(0.28, 0.28, 1, 8).rotateX(Math.PI / 2), "#ff8f6b"); this.scene.add(f.rope); }
    if (f.rope) {
      f.rope.visible = !!to;
      if (to) { f.rope.position.set((f.x + to.x) / 2, 1, (f.y + to.y) / 2); f.rope.scale.z = Math.hypot(to.x - f.x, to.y - f.y); f.rope.rotation.y = Math.atan2(to.x - f.x, to.y - f.y); }
    }
    void id;
  }

  /** Always from the same side, high above, so nobody gets sick. */
  private look(dt: number, lobby: boolean): void {
    const { state, me } = this.n, cam = this.camera, self = this.self, f = this.flyers.get(me), tall = innerHeight > innerWidth, race = this.world instanceof RaceWorld ? this.world.course : null;
    let x = 0, y = 0, far = (race ? 116 : 108) * (tall ? 1.1 : 1), ax = 0, ay = 0;
    const lead = [...state.pilots].filter(([, p]) => !p.done || p.pest).sort((a, b) => a[1].place - b[1].place)[0]?.[0], eye = self ? f : this.flyers.get(lead ?? "");
    if (lobby) { const at = race ? race.line[2] : { x: 0, y: 0 }; x = at.x; y = at.y; far *= race ? 1 : 1.7; }
    else if (race && ((self?.done && f && f.gone > 1.2) || state.phase === "results")) { x = race.toilet.x; y = race.toilet.y; far *= 1.05; }
    else if (state.phase === "results") { const w = this.flyers.get([...state.pilots].find(([, p]) => p.place === 1)?.[0] ?? ""); if (w) { x = w.x; y = w.y; } }
    else if (eye) {
      const p = state.pilots.get(self ? me : lead!)!;
      x = eye.x; y = eye.y; ax = p.vx * 0.5; ay = p.vy * 0.5;
      const l = Math.hypot(ax, ay), most = tall ? 24 : 26;
      if (l > most) { ax *= most / l; ay *= most / l; }
      // In practice you see everything that it is about, a bit closer.
      const first = this.lesson && !this.lesson.got ? (race ? this.lesson.sim.ring : this.flyers.get(RIVALS[0])) : null;
      if (this.lesson) far *= race ? 0.92 : 0.86;
      if (first) { ax = (first.x - x) * 0.5; ay = (first.y - y) * 0.5; }
      if (race && state.phase === "countdown") { const a = race.line[0].a; ax = Math.sin(a) * most; ay = Math.cos(a) * most; }
    }
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * 2.2), q = this.fresh ? 1 : 1 - Math.exp(-dt * (eye && !lobby && !(self?.done && race) && state.phase !== "results" ? 14 : 2.4));
    this.ahead.x += (ax - this.ahead.x) * k; this.ahead.y += (ay - this.ahead.y) * k;
    this.cam.x += (x - this.cam.x) * q; this.cam.y += (far - this.cam.y) * k; this.cam.z += (y - this.cam.z) * q;
    this.fresh = false;
    const cx = this.cam.x + this.ahead.x, cz = this.cam.z + this.ahead.y, pitch = 1.03;
    cam.aspect = innerWidth / Math.max(1, innerHeight);
    cam.fov = tall ? 52 : 42;
    cam.position.set(cx, Math.sin(pitch) * this.cam.y, cz - Math.cos(pitch) * this.cam.y);
    cam.lookAt(cx, 0, cz);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  private sound(): void {
    const p = this.self, live = p && this.n.state.phase === "playing" && (!p.done || p.pest);
    engines(live && p.burn ? (p.on & ON.boost ? 1 : 0.45) : 0);
  }
  private near(x: number, y: number): number { return Math.max(0, 1 - Math.hypot(x - this.cam.x, y - this.cam.z) / 95); }

  // ---------------------------------------------------------------- what happens

  event(e: Fx): void {
    if (!this.on) return;
    const { state, me } = this.n, at = (id: string) => this.flyers.get(id), mine = "id" in e && e.id === me;
    if (padOn()) this.shake(e, mine);
    switch (e.k) {
      case "crash": {
        const n = this.near(e.x, e.y), own = e.a === me || e.b === me;
        if (n <= 0) return;
        this.fx.burst(e.x, 1, e.y, Math.min(16, 3 + e.hard * 0.5), "#ffe2a8", { speed: 6 + e.hard * 0.5, size: 0.9, life: 0.5, gravity: 6, up: 9 });
        if (e.hard > 16) {
          this.fx.star(e.x, 2, e.y, 5 + e.hard * 0.1);
          this.fx.sparks(e.x, 2, e.y, 14, "#ffbc54", { speed: 34, size: 0.32 });
          if (own) this.fx.ring(e.x, e.y, 16, "#ffb94b", 0.32, 1);
        }
        play(e.hard > 20 ? "smash" : "hit", n * (own ? 0.9 : 0.35), Math.min(1.4, e.hard / 22));
        return;
      }
      case "ring": { const f = at(e.id); if (f && this.world instanceof RaceWorld) this.world.through(f.x, f.y); } if (mine) { note(880, 0.09); note(1320, 0.14, "triangle"); } return;
      case "got": if (mine) tune([660, 880], 0.06); return;
      case "saved": if (at(e.id)) this.fx.burst(at(e.id)!.x, 2, at(e.id)!.y, 12, "#ffd23f", { speed: 12, size: 1, life: 0.6 }); if (mine) { this.tell("Your duck took it"); note(700, 0.12, "square", 1200); } return;
      case "wrap": if (mine) { this.tell("Toilet paper!"); note(300, 0.4, "sawtooth", 120); } return;
      case "tow": { const f = at(e.id); if (f) { f.lift = { x: f.x, y: f.y, a: f.a, t: 0 }; play("throw", mine ? 0.7 : this.near(f.x, f.y) * 0.3); } if (mine) { this.tell("The glove put you back"); note(200, 0.25, "square", 600); } return; }
      case "pipe": if (mine) { this.tell("Down the sewer!"); note(700, 0.9, "sine", 140); } return;
      case "item": {
        const f = at(e.id), hit = e.to.includes(me), name = this.name(e.id);
        if (f && e.what === "horn") { this.fx.flash(f.x, f.y, 44, "#ffd166", 0.35, 1); note(190, 0.7, "sawtooth", 175, Math.max(this.near(f.x, f.y), hit ? 1 : 0)); }
        if (mine) { this.knows = true; const what = ITEMS[e.what as Item]?.name ?? ""; if (e.what === "sheep" && e.to[0]) this.tell(`A sheep for ${this.name(e.to[0])}`); else if (e.what === "swap" && e.to[0]) this.tell(`You took the place of ${this.name(e.to[0])}`); else this.tell(what); note(e.what === "soda" ? 260 : 440, 0.3, "triangle", e.what === "soda" ? 1000 : 620); }
        if (e.what === "flush") { for (const id of e.to) { const q = at(id); if (q) this.fx.burst(q.x, 1, q.y, 10, "#54c6ff", { speed: 10, size: 1.2, life: 0.7 }); } if (hit || mine) note(500, 1, "sawtooth", 70); }
        if (hit && !mine) this.tell({ horn: `${name} honks at you`, sheep: `${name} sends you a sheep`, plunger: `${name} hangs on to you`, swap: `${name} took your place`, flush: `${name} flushed` }[e.what] ?? "");
        return;
      }
      case "flushed": {
        const f = at(e.id);
        if (f) note(420, 1.2, "sine", 60, Math.max(mine ? 1 : 0, this.near(f.x, f.y)));
        if (mine) { this.shout(`${nth(e.place)}!`); if (e.place < 4) tune([523, 659, 784, 1047]); } else if (e.place === 1) this.tell(`${this.name(e.id)} made it first`, 3);
        return;
      }
      case "ram": { const f = at(e.id), n = f ? this.near(f.x, f.y) : 0; if (n) note(130, 0.35, "sawtooth", 330, n * (mine ? 1 : 0.4)); return; }
      case "off": {
        const n = this.near(e.x, e.y);
        this.fx.burst(e.x, 1, e.y, 22, this.color(e.id), { speed: 17, size: 1.5, life: 0.9, gravity: 5, up: 14 });
        this.fx.flash(e.x, e.y, 7, "#ffd9a0", 0.25, 1);
        play("break", Math.max(n, mine || e.by === me ? 0.8 : 0));
        if (mine) this.planKey = "";
        if (e.by === me && !mine) this.tell(`You broke a room of ${this.name(e.id)}`);
        return;
      }
      case "bare": {
        const f = at(e.id);
        if (f) this.fx.flash(f.x, f.y, 14, "#ff6b6b", 0.4, 1);
        play("boom", mine ? 0.8 : 0.4);
        if (mine) { this.shout("Only a seat left!"); this.tell("Now you are a pest: grab scrap and throw it at them", 5); } else this.tell(e.by === me ? `${this.name(e.id)} only has a seat left. Well done` : `${this.name(e.id)} only has a seat left`, 2.5);
        return;
      }
      case "clamp": if (mine) note(520, 0.08, "square"); return;
      case "sling": { const f = at(e.id); play("throw", mine ? 0.8 : f ? this.near(f.x, f.y) * 0.4 : 0); return; }
    }
    void state;
  }
  /** A controller shakes when something happens to you. */
  private shake(e: Fx, mine: boolean): void {
    if (e.k === "crash") { if ((e.a === this.n.me || e.b === this.n.me) && e.hard > 6) buzz(Math.min(110, 15 + e.hard * 3)); }
    else if (e.k === "item") { if (!mine && e.to.includes(this.n.me)) buzz(70); }
    else if (mine) { const ms = { bare: 160, off: 100, tow: 60, wrap: 50, saved: 40, pipe: 40, ring: 15 }[e.k as string]; if (ms) buzz(ms); }
  }
  private tell(text: string, seconds = 1.9): void { if (text) this.says = [{ text: text[0].toUpperCase() + text.slice(1), until: performance.now() + seconds * 1000, big: false }]; }
  private shouted = { text: "", until: 0 };
  private shout(text: string): void { this.shouted = { text, until: performance.now() + 1500 }; this.big.classList.remove("go"); void this.big.offsetWidth; this.big.classList.add("go"); }

  // ---------------------------------------------------------------- words and buttons

  private lent = ""; private howKey = "";
  /** How to fly, as two little pictures: what your hand does, and what the ship does then. */
  private card(race: boolean): HTMLElement {
    const by = this.hand, touch = by === "touch", pad = by === "pad", round = '<circle cx="94" cy="32" r="21" fill="#ffffff30" stroke="#161b29" stroke-width="3"/><circle cx="100" cy="25" r="12" fill="#fff" stroke="#161b29" stroke-width="3"/>', knob = `<circle cx="36" cy="44" r="23" fill="#fff" stroke="#161b29" stroke-width="3"/><text x="36" y="52" text-anchor="middle" font-size="${hint("Space").length > 1 ? 17 : 24}" font-weight="900" fill="#161b29">${hint("Space")}</text>`;
    const ship = '<path d="M-13 9 0-15 13 9 7 7-7 7Z" fill="currentColor" stroke="#161b29" stroke-width="3"/>', way = '<path class="way" d="M44 62Q62 34 92 28" fill="none" stroke="#ffd166" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 10"/>';
    const hand = touch ? '<g transform="translate(94 26)"><circle r="17" fill="#ffffff30"/><circle r="8" fill="#ffffff"/><path d="M-5 5c-1 10 0 20 6 26 7 5 16 3 19-5l3-14c0-6-7-7-9-2l-6-7-6-6c-4-3-9 2-7 8Z" fill="#ffe2c4" stroke="#161b29" stroke-width="3" stroke-linejoin="round"/></g>' : '<path d="m90 16 0 30 7-7 6 13 7-3-6-13 10-1Z" fill="#fff" stroke="#161b29" stroke-width="3" stroke-linejoin="round"/>';
    const press = touch ? '<circle class="tap" cx="34" cy="38" r="15" fill="none" stroke="#ffd166" stroke-width="4"/><path d="M28 40c-1 12 0 24 7 30 7 5 16 3 19-5l4-14c0-6-7-7-9-2l-6-7-7-8c-4-3-9 2-8 6Z" fill="#ffe2c4" stroke="#161b29" stroke-width="3" stroke-linejoin="round"/>' : '<rect x="18" y="18" width="36" height="54" rx="18" fill="#fff" stroke="#161b29" stroke-width="3"/><path d="M36 18a18 18 0 0 0-18 18v6h18Z" fill="#ffd166" stroke="#161b29" stroke-width="3"/><path class="tap" d="M10 22 3 17M14 13l-4-8" stroke="#ffd166" stroke-width="4" stroke-linecap="round"/>';
    const what = race ? '<g transform="translate(72 24) scale(1.75)" fill="none" stroke="#ffd166" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><rect x="2" y="2" width="20" height="20" rx="4"/><path d="M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 17.500v.100"/></g>' : '<g transform="translate(70 24) scale(1.75)" fill="none" stroke="#ffd166" stroke-width="2.400" stroke-linejoin="round" stroke-linecap="round"><path d="M1 12h11M8 6l6 6-6 6M20 3l-2 6 4 2-4 4 2 6"/></g>';
    const box = (art: string, text: string) => { const d = el("div"); d.innerHTML = `<svg viewBox="0 0 124 88">${art}</svg>`; d.append(el("span", {}, text)); return d; };
    const card = el("div", { className: "card" }, box(`${way}<g transform="translate(34 68) rotate(35)">${ship}</g>${pad ? round : hand}`, pad ? "Point the left stick" : touch ? "Point with your thumb" : "Fly to your mouse"), box((pad ? knob : press) + what, `${touch ? "Tap" : pad ? hint("Space") : "Click"} ${race ? "to use a box" : "to ram"}`)); card.style.setProperty("--ship", this.color(this.n.me)); return card;
  }
  /** What to do, in a few words. The card before the match and the one next to practice say the same. */
  private goal(race: boolean): string { return race ? "Fly to the toilet!" : "Ram them to pieces!"; }
  /** Practice: what is on the card next to the window, and the one thing to do now, right where it is. */
  private teach({ sim, got }: Lesson<PracticeSim, DerbyFx>): void {
    if (this.n.watch) return;
    const { state, me } = this.n, race = state.derby === "race", touch = this.n.touch(), pad = this.hand === "pad", p = this.self!, f = this.flyers.get(me), press = touch ? "Tap" : pad ? hint("Space") : "Click";
    const card: Card = { name: race ? "Toilet Race" : "Scrapyard", icon: GAMES.ship?.rounds?.[state.derby]?.icon ?? "", goal: this.goal(race), about: "", colors: race ? ["#3b4bb8", "#1d1b4f", "#ffd166"] : ["#7a4a2c", "#2a1d33", "#ffb13d"],
      tip: `${touch ? "Hold your thumb down and point where to fly." : pad ? "Point the left stick where to fly." : "Your ship flies to your mouse."} ${race ? "Rings push you." : `${press}${touch ? " Ram" : ""} to hit hard.`}` };
    const actions: Action[] = [...(pad ? [] : [{ label: "", key: "Mouse", how: "Fly there", sign: "aim" } as Action]), { label: "", key: pad ? "Space" : "Click", how: race ? "Use your box" : "Ram", sign: race ? "star" : "hit" }];
    showPractice({ phase: "practice", timer: this.live.timer, me, touch, card, people: [], heads: new Map(), actions: touch ? [] : actions });
    // One thing at a time, and only as long as it is new.
    let text = "", at: { x: number; y: number } | null = null, button = false;
    const place = (x: number, y: number, up: number) => { at = this.toScreen(x, up, y); };
    if (!f) return;
    if (race) {
      const ring = sim.ring, box = got && !this.knows && !p.has ? [...state.loose.values()].filter((b) => b.kind === "box" && !b.off && Math.hypot(b.x - f.x, b.y - f.y) < 75).sort((a, b) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(b.x - f.x, b.y - f.y))[0] : null;
      if (!got) { if (Math.hypot(ring.x - f.x, ring.y - f.y) > 16) text = "Fly through the ring"; place(ring.x, ring.y + 11, 2); }
      else if (p.has && !this.knows) { text = `${press} to use it`; button = true; }
      else if (box) { text = "Grab a box"; place(box.x, box.y, 5); }
    } else if (!got) {
      const q = this.flyers.get(RIVALS[0]), near = q && Math.hypot(q.x - f.x, q.y - f.y) < LESSON.scrap.near;
      if (near && p.rest === 0) { text = touch ? "Now tap Ram!" : pad ? `Now ${hint("Space")}!` : "Now click!"; button = touch; }
      else if (!(p.on & ON.boost)) text = `Fly at ${this.name(RIVALS[0])}`;
      if (q && !button) place(q.x, q.y, q.reach);
    }
    if (button) { const r = this.button.getBoundingClientRect(), q = pointed({ clientX: r.left + r.width / 2, clientY: r.top }); at = q; }
    // Rings and rivals are worth looking for over the edge, a box is not.
    const spot = at as { x: number; y: number } | null;
    if (got && !button && spot && (spot.x < 0 || spot.x > innerWidth || spot.y < 0 || spot.y > innerHeight)) text = "";
    this.button.classList.toggle("now", button);
    this.hint.hidden = !text || !at;
    if (!at) return;
    setText(this.hint.firstChild as HTMLElement, text);
    const { x, y } = at as { x: number; y: number }, half = this.hint.offsetWidth / 2 + 6, left = Math.max(half, Math.min(innerWidth - half, x)), top = Math.max(this.hint.offsetHeight + 16, Math.min(innerHeight - 10, y - 6));
    this.hint.style.transform = `translate(${left}px, ${top}px) translate(-50%, -100%)`; this.hint.style.setProperty("--to", `${x - left}px`);
  }
  /** The arrow gives a bearing before launch, when going backwards and when off the road.
   * In the yard it marks the nose so the pilot can line up a ram. */
  private guide(): void {
    const { state, me } = this.n, p = this.self, f = this.flyers.get(me);
    this.home.hidden = true;
    if (!p || !f || f.lift || (p.done && !p.pest) || !(state.phase === "playing" || (state.phase === "countdown" && state.timer <= 3))) return;
    let x = f.x + Math.sin(f.a) * f.reach, y = f.y + Math.cos(f.a) * f.reach;
    const c = this.world instanceof RaceWorld ? this.world.course : null;
    if (c) {
      const ring = this.lesson && !this.lesson.got ? this.lesson.sim.ring : null, k = follow(c, f.x, f.y, p.far), q = pointAt(c, k.at + 32);
      if (ring) { x = ring.x; y = ring.y; }
      else if (c.cuts.some((cut) => { const g = within(cut, f.x, f.y); return g.along > -10 && g.along < cut.long + 10 && Math.abs(g.side) < NARROW + 9; })) return;
      else if (k.at > 55 && k.off < this.rust.wide && (q.x - f.x) * p.vx + (q.y - f.y) * p.vy >= 0) return;
      else { x = q.x; y = q.y; }
    }
    const a = this.toScreen(f.x, 0, f.y), b = this.toScreen(x, 0, y);
    const radius = Math.max(26, Math.abs(this.toScreen(f.x + f.reach, 0, f.y).x - a.x));
    this.home.hidden = false;
    this.home.classList.toggle("nose", !c);
    // Keep the launch tag on the other side when the arrow points up.
    if (!f.plate.hidden && b.y < a.y && Math.abs(b.x - a.x) < a.y - b.y) {
      f.plate.style.transform = `translate(${a.x}px, ${a.y + radius + 16}px) translate(-50%, -50%)`;
    }
    this.home.style.transform = `translate(${a.x}px, ${a.y}px) rotate(${Math.atan2(b.y - a.y, b.x - a.x)}rad) translateX(${radius + 4}px)`;
  }

  private hud(now: number, limit: number): void {
    if (this.n.watch) return;
    const { state, me } = this.n, p = this.self, race = state.derby === "race", live = state.phase === "playing", all = state.pilots.size, over = state.phase === "results";
    // Names, and at the edge where the others are.
    const shown: { x: number; y: number }[] = [];
    for (const [id, f] of [...this.flyers].sort((a) => (a[0] === me ? -1 : 0))) {
      const q = state.pilots.get(id)!, s = this.toScreen(f.x, 0, f.y), off = s.x < 0 || s.y < 0 || s.x > innerWidth || s.y > innerHeight, h = this.toScreen(f.x, 0, f.y + f.reach + 1.5), away = race && q.done > 0;
      f.plate.hidden = off || away || over || (id === me && (state.phase !== "playing" || state.timer > 4));
      if (!f.plate.hidden) {
        let y = h.y - (id === me ? 5 : 16);
        while (shown.some((b) => Math.abs(b.x - s.x) < 84 && Math.abs(b.y - y) < 20)) y -= 20;
        if (y < 12 || (y < 58 && Math.abs(s.x - innerWidth / 2) < 125)) f.plate.hidden = true;
        else shown.push({ x: s.x, y });
        f.plate.style.transform = `translate(${s.x}px, ${y}px) translate(-50%, -50%)`;
        f.plate.classList.toggle("weak", q.pest);
      }
      const show = off && !away && id !== me && !over && !q.pest && (!race || (p !== undefined && Math.abs(q.far - p.far) < 260));
      f.pin.hidden = !show;
      if (show) { const cx = innerWidth / 2, cy = innerHeight / 2, dx = s.x - cx, dy = s.y - cy, k = Math.min((cx - 16) / Math.max(1, Math.abs(dx)), (cy - 16) / Math.max(1, Math.abs(dy))); f.pin.style.transform = `translate(${cx + dx * k}px, ${cy + dy * k}px) translate(-50%, -50%) rotate(${Math.atan2(dy, dx)}rad)`; }
    }
    // How far everybody is, on a strip of paper.
    if (race && this.world instanceof RaceWorld) {
      if (this.bar.parentElement !== this.top) this.top.replaceChildren(this.bar, this.note);
      for (const [id, q] of state.pilots) {
        let d = this.dots.get(id);
        if (!d) { d = el("i"); this.dots.set(id, d); this.bar.append(d); }
        d.style.left = `${(q.far / this.world.course.long) * 100}%`; d.style.background = this.color(id); d.classList.toggle("me", id === me);
      }
    } else if (this.note.parentElement !== this.top || this.top.childElementCount !== 1) this.top.replaceChildren(this.note);
    const whole = [...state.pilots.values()].filter((q) => !q.pest).length, first = [...state.pilots].find(([, q]) => q.done && q.place === 1), R = this.rust;
    const until = first ? Math.min(limit, first[1].done + R.late) : limit;
    roundMusic.update(live && !this.lesson ? until - state.timer : null, race ? "bounce" : "drive");
    const left = Math.max(0, Math.ceil(until - state.timer));
    setText(this.note, over ? "" : !live ? (race && this.world instanceof RaceWorld ? this.world.course.name : "Scrapyard")
      : race ? (first || left < 30 ? `${left} ${left === 1 ? "second" : "seconds"} left` : "")
      : `${whole} ${whole === 1 ? "ship" : "ships"} left${state.timer > R.rust ? ", and everything rusts" : state.timer > R.shrinkFrom && state.timer < R.shrinkTo ? ", the press closes" : ""}`);
    this.place.hidden = !p || over || !live;
    if (p && !this.place.hidden) {
      if (this.was.place !== p.place || this.was.hits !== p.hits) { this.was.hits = p.hits; this.place.replaceChildren(el("b", {}, String(p.place)), el("span", {}, nth(p.place).replace(/\d+/, "")), el("small", {}, race ? `of ${all}` : `${p.hits} ${p.hits === 1 ? "point" : "points"}`)); this.place.classList.remove("go"); void this.place.offsetWidth; this.place.classList.add("go"); this.was.place = p.place; }
    }
    // The countdown.
    const count = Math.ceil(state.timer);
    if (state.phase === "countdown") {
      if (count !== this.was.count) { this.was.count = count; if (count <= 3 && count > 0) { this.shouted = { text: String(count), until: now + 950 }; this.big.classList.remove("go"); void this.big.offsetWidth; this.big.classList.add("go"); note(count === 3 ? 440 : 440, 0.14, "triangle"); } }
      this.first.hidden = state.practice !== PRACTICE.offer || state.timer <= COUNT + 0.5;
      const how = count > 3 && state.practice !== PRACTICE.over;
      this.big.classList.toggle("how", how);
      if (how) { const key = `${race}${this.hand}${hintsNow()}${this.lent}`; if (this.howKey !== key) { this.howKey = key; this.first.replaceChildren("Practise first", ...(this.hand === "pad" ? [" ", el("kbd", { className: "gh-key" }, hint("P"))] : [])); this.big.replaceChildren(el("b", {}, this.goal(race)), this.card(race), ...(this.lent ? [el("small", {}, this.lent)] : []), this.first); } this.shouted.text = ""; }
      else { this.howKey = ""; setText(this.big, this.shouted.text); }
    } else { this.big.classList.remove("how"); this.howKey = ""; setText(this.big, this.shouted.until > now ? this.shouted.text : ""); }
    this.says = this.says.filter((s) => s.until > now);
    setText(this.say, over ? "" : !p && live ? "You fly in the next one. This is who is in front" : (this.says[0]?.text ?? ""));
    this.do(p, race, live);
    const wrap = !!p && live && (p.on & ON.paper) !== 0;
    this.wrap.classList.toggle("on", wrap);
    this.planOf(p, race || over);
    this.results(over, race);
    // The stick is only there while a finger is.
    this.knob.hidden = !this.stick;
    if (this.stick) { this.knob.style.transform = `translate(${this.stick.ox}px, ${this.stick.oy}px) translate(-50%, -50%)`; (this.knob.firstChild as HTMLElement).style.transform = `translate(${this.stick.x * 40}px, ${this.stick.y * 40}px)`; }
  }
  private rust = { wide: 34, late: 24, rust: 135, shrinkFrom: 35, shrinkTo: 120 };
  settings(c: Content): void { this.rust = { wide: c.race.main.wide, late: c.race.main.late, rust: c.scrap.main.rust, shrinkFrom: c.scrap.main.shrinkFrom, shrinkTo: c.scrap.main.shrinkTo }; }
  private do(p: Pilot | undefined, race: boolean, live: boolean): void {
    this.button.hidden = !p || !live || (race && (p.done > 0 || (!!this.lesson && !p.has && !this.knows)));
    if (!p || this.button.hidden) return;
    const what = (race ? p.has || "none" : p.pest && p.has ? "throw" : "ram") as keyof typeof ICONS, text = race ? (ITEMS[p.has as Item]?.name ?? "") : p.pest ? (p.has ? "Throw" : "Push") : "Ram";
    if (what !== this.was.has) { this.was.has = what; this.button.firstElementChild!.innerHTML = icon(what); this.button.lastElementChild!.textContent = text; this.button.classList.toggle("full", race && what !== "none"); }
    const waiting = !race && p.rest > 0;
    this.button.classList.toggle("empty", race ? what === "none" : waiting);
    this.button.classList.toggle("waiting", waiting);
    this.recharge = waiting ? Math.max(this.recharge, p.rest) : 0;
    if (waiting) this.button.style.setProperty("--charge", `${100 - 100 * p.rest / this.recharge}%`);
  }
  /** Your own ship from above: what is still on it. */
  private planOf(p: Pilot | undefined, hide: boolean): void {
    this.plan.hidden = hide || !p || p.pest;
    if (this.plan.hidden || !p) return;
    const ship = this.shipOf(this.n.me), key = `${p.lost.length},${Math.round(p.worn / 10)}`;
    if (!ship || key === this.planKey) return;
    this.planKey = key;
    const lost = new Set([...p.lost].map(String)), seat = seatRoom(ship), all = [...ship.rooms], xs = all.map(([, r]) => r.x), ys = all.map(([, r]) => r.y), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 + 1, h = Math.max(...ys) - y0 + 1, c = this.color(this.n.me);
    // Only the seat does not count, so it looks different.
    this.plan.innerHTML = `<svg viewBox="0 0 ${w * 10} ${h * 10}" width="${w * 15}" height="${h * 15}">${all.map(([k, r]) => { const x = (w - 1 - (r.x - x0)) * 10 + 0.8, y = (h - 1 - (r.y - y0)) * 10 + 0.8; return `<rect x="${x}" y="${y}" width="8.4" height="8.4" rx="2" fill="${lost.has(k) ? "none" : k === seat ? "#ffffff" : c}" stroke="${lost.has(k) ? "#ffffff40" : "none"}" stroke-width="1"/>`; }).join("")}</svg><u style="width:${100 - p.worn}%"></u>`;
  }
  private results(over: boolean, race: boolean): void {
    if (this.n.watch) return;
    over &&= this.staged; this.end.hidden = !over; this.top.hidden = over;
    if (!over) { this.endKey = ""; return; }
    const { state, me, order } = this.n, rows = [...state.pilots].sort((a, b) => a[1].place - b[1].place), votes = rows.filter(([, q]) => q.again).length, self = state.players.get(me), host = !!self?.host || state.openAdmin;
    const key = `${rows.map(([id, q]) => `${id}${q.place}${q.prize}`).join()}|${votes}|${host}|${this.self?.again}`;
    if (key === this.endKey) return;
    this.endKey = key;
    const best = rows.filter(([, q]) => q.place === 1), time = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
    const score = (q: Pilot) => (race ? (q.done ? time(q.done) : `${Math.round((q.far / (this.world instanceof RaceWorld ? this.world.course.long : 1)) * 100)}%`) : `${q.points} ${q.points === 1 ? "point" : "points"}, ${q.hits} broken`);
    const again = el("button", { className: "again", disabled: !!this.self?.again && !host, onclick: () => order({ k: "again" }) }, this.self?.again && !host ? `Again (${votes})` : votes && !host ? `Again (${votes})` : "Again"), back = el("button", { onclick: () => order({ k: "ships" }) }, "Back to the ships");
    this.end.replaceChildren(
      el("h2", {}, best.length === 1 ? (best[0][0] === me ? "You win!" : `${state.players.get(best[0][0])?.name ?? "Somebody"} wins!`) : "Nobody wins"),
      el("ol", {}, ...rows.map(([id, q]) => { const li = el("li", { className: id === me ? "me" : "" }, el("b", {}, String(q.place)), el("i"), el("span", {}, state.players.get(id)?.name ?? "", ...(q.prize ? [el("em", {}, q.prize)] : [])), el("small", {}, score(q))); (li.children[1] as HTMLElement).style.background = this.color(id); return li; })),
      ...(this.n.round ? [] : [el("div", { className: "row" }, ...(this.self ? [again] : []), ...(host ? [back] : []))]),
    );
  }

  private rules(): HelpPart[] {
    if (this.n.watch) return [];
    const by = this.hand, steer = by === "touch" ? "Put your thumb anywhere and point where you want to fly." : by === "pad" ? "Point the left stick where you want to fly." : `Your ship flies to the mouse. <b>${walkHint()}</b> also works.`, tap = by === "touch" ? "Tap" : by === "pad" ? `Use <b>${hint("Space")}</b>` : `Click or press <b>${hint("Space")}</b>`;
    return this.n.state.derby === "race" ? [
      ["Toilet Race", [steer, `Boxes give you something. ${tap} to use it, or wait and it goes off by itself.`, "Rings give you a push. Stay on the road. Next to it you are slow, and after a while the glove puts you back.", "Whoever is behind flies a bit faster and finds better things."]],
      ["Shortcuts", ["The <b>sewer</b> only opens when its lamp is green.", "The narrow way between the rocks is for small ships."]],
      ["What is in the boxes", Object.values(ITEMS).map((i) => `<b>${i.name}</b>: ${i.about}.`)],
      ["Your ship", ["It flies the way you built it. Small ones turn fast, heavy ones are fast and push others away. An uneven ship turns faster one way but can still fly straight.", ...Object.values(TALENTS).map(([a, b]) => `<b>${a}</b>: ${b}.`)]],
    ] : [
      ["Scrapyard", [steer, `${tap} for a run-up. The blue arc on your nose is armour, and while you ram nothing gets through it. So turn it to whoever comes at you, and go around theirs: hits on the side or the back break the most.`, "Every room you break is a point. The ships that last longest get a few more. Most points wins.", "Breaking a room of somebody repairs most of the damage on yours.", "The press gets smaller, and in the end everything rusts."]],
      ["Only a seat left?", ["Then you are a <b>pest</b>. Nobody can hurt you. Fly over scrap to grab it, and throw it at whoever is still whole."]],
      ["Your ship", ["Nothing happens to your real ship. After this it is whole again.", ...Object.values(TALENTS).map(([a, b]) => `<b>${a}</b>: ${b}.`)]],
    ];
  }
}
