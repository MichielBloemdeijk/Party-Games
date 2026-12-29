import * as THREE from "three";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { software } from "../../../core/client/device.ts";
import { Effects } from "../../../core/client/effects.ts";
import { buzz, Feel } from "../../../core/client/feel.ts";
import type { Look } from "../../../core/client/light.ts";
import { feet } from "../../../core/client/nature.ts";
import { Studio } from "../../../core/client/studio.ts";
import { braking, buttonAt, groundOf, halfOf, poleNear, polesOf, seatAt, type Mover } from "../move.ts";
import { HANDLE, LIT, STOP, type BusState, type Fx, type Player } from "../schema.ts";
import { caseNear, isFinal, rideLength, rulesOf } from "../sim.ts";
import type { Content } from "../spec.ts";
import { FLIGHTS, SLIDES, Scratches, angry, brace, fine, flat, flying, follow, laugh, panic, sliding, staggering, sulk, triumph, waiting, type Flight, type Slide } from "./acts.ts";
import { AIR, Air } from "./air.ts";
import { Bus, FLOOR } from "./bus.ts";
import { Crowd } from "./crowd.ts";
import { Hero, type HeroPose } from "./hero.ts";
import { Junk } from "./junk.ts";
import { Land } from "./land.ts";
import { Luggage } from "./luggage.ts";
import { Street } from "./night.ts";
import { Crow } from "./props.ts";
import { ROAD } from "./road.ts";
import { G, mat, paint, put, still } from "./shapes.ts";
import { tone } from "./sounds.ts";

export interface Place { x: number; y: number; z: number; aim: number }
interface Actor {
  id: string; key: string; root: THREE.Group; hero: Hero; crow: Crow; shadow: THREE.Mesh; mark: THREE.Mesh;
  x: number; y: number; h: number; aim: number; speed: number; flash: number; slack: number;
  /** Seconds since they flew out, from where, and how. */
  gone: number; from: THREE.Vector3; way: number; spin: number; hit: boolean; was: boolean; /** Not everybody moves at the same time. */ shy: number; /** Thrown out by the last stop: they stay where the crowd is. */ ended: boolean; /** Seconds that they fly out of the seat. */ toss: number; squash: number; squashV: number; /** Seconds of the slide, of a swing, and since the bell. */ slid: number; swung: number; /** How they slide and fly this time. */ slide: Slide; flight: Flight; clawed: number;
  /** Seconds that they are still proud, or not at all. */ proud: number; sorry: number; /** Their hands on the driver, from 0 to 1, and for a driver how far they lean over. */ tug: number; tilt: number; /** The wheel came along. */ wheel: THREE.Group | null; peel: number; /** Seconds that they are a pancake. */ flat: number; /** Knocked over by a suitcase: for how long already, or -1, and which way. */ ko: number; koA: number; /** Seconds since they threw something. */ threw: number; /** Seconds that they jump, before the bus leaves. */ eager: number; /** Seconds that they hang on the driver while the bus swings. */ /** Seconds since they stand up on the bus after the last stop. */ sunk: number; cling: number; clingWay: number; header: boolean; /** Where the bus was when they hit the road. */ road: number; /** What their face leaves on the road. */ skid: THREE.Mesh;
}
const near01 = (v: number) => Math.max(0, Math.min(1, v)), smooth = (v: number) => { const k = near01(v); return k * k * (3 - 2 * k); };
/** How high somebody hangs who is out. */
const HANG = 2.9;
const SKID = new THREE.PlaneGeometry(1, 0.42).rotateX(-Math.PI / 2);
/** On the road, in seconds after they hit it: flat, one bounce, and on their face. */
const FLAT = 0.11, BOUNCE = 0.27, FACE = 0.3;
/** The parts of the road in one ride. The last one is the village, and the bus stops in the middle of its square. */
const PARTS = 10, STRETCH = 75, START = (PARTS - 1) * ROAD.part, END = START + STRETCH - 24;
export const routeOf = (moments: string): string => { const m = moments.split(",").map((w) => w.trim()).filter(Boolean); return [...Array.from({ length: PARTS - 1 }, (_, i) => m[(i + 2) % m.length] ?? "road"), "last"].join(); };
/** What the sign on the bus says about a ride. */
const SIGNS: Record<string, string> = { ice: "ICY FLOOR", wheels: "TWO WHEELS", poles: "HARDLY ANY POLES", open: "NO SIDE WALLS" };
/** A way out: ahead, left or right. */
const WAY = [[1, 0], [0, -1], [0, 1]] as const;
const ease = (v: number, to: number, k: number, dt: number) => v + (to - v) * (1 - Math.exp(-k * dt));

/** Arrows on the floor from you to the wheel. */
class Guide {
  private list: THREE.Mesh[] = []; private k = 0;
  constructor(deck: THREE.Object3D) { const s = new THREE.Shape([[-0.3, -0.42], [0, -0.42], [0.34, 0], [0, 0.42], [-0.3, 0.42], [0.04, 0]].map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(g, paint("#fff04a")); m.userData.hero = true; m.renderOrder = 2; m.visible = false; deck.add(m); this.list.push(m); } }
  update(from: { x: number; y: number } | null, to: readonly [number, number] | null, dt: number, now: number): void {
    this.k = ease(this.k, from && to ? 1 : 0, 9, dt); if (!from || !to || this.k < 0.02) { for (const m of this.list) m.visible = false; return; }
    const [x, y] = to, dx = x - from.x, dy = y - from.y, d = Math.hypot(dx, dy), step = 0.85; this.list.forEach((m, i) => { const at = 0.9 + i * step + ((now * 2.2) % step), end = d - 0.95, on = at < end; m.visible = on; if (!on) return; m.position.set(from.x + (dx / d) * at, 0.07, from.y + (dy / d) * at); m.rotation.y = -Math.atan2(dy, dx); (m.material as THREE.MeshBasicMaterial).opacity = this.k * near01((at - 0.9) * 2) * near01((end - at) * 3) * 0.95; m.scale.setScalar(1.3 + Math.sin(now * 9 - i) * 0.1); });
  }
}

/** What the sign says while you practise. */
const LESSON = ["1 SWING THEM", "2 HOLD A POLE", "3 PRESS STOP"];
/** The bus from the side, on its way through the evening. It leans, and the camera never does. */
export class View {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(33, 1, 0.1, 400);
  readonly renderer: THREE.WebGLRenderer; readonly studio: Studio; readonly feel = new Feel();
  /** What flies around on the bus drives along with it. What lies on the road stays behind. */
  readonly fx = new Effects(this.scene); readonly out = new Effects(this.scene);
  readonly land = new Land(this.scene); private air = new Air(this.scene); private street = new Street(this.scene); private crowd = new Crowd(this.scene); private cap = new THREE.Group(); private crown = new THREE.Group();
  readonly bus = new Bus(); private luggage = new Luggage(this.bus.deck, this.scene); private junk = new Junk(this.bus.deck); private kicked = [0, 0]; /** What the sign on the bus says for a moment. */ private note = { text: "", left: 0, color: "" }; private scratches = new Scratches(this.bus.deck); /** The suitcase that you can pick up now, or -1. */ bag = -1; /** Where the crown is on the screen. */ top: { x: number; y: number } | null = null; /** Shows the way to an empty wheel, or in practice to a pole or a button. */ guide: readonly [number, number] | null = null; private guides = new Guide(this.bus.deck); private ride = 0;
  readonly spots = new Map<string, { x: number; y: number }>();
  private actors = new Map<string, Actor>(); mobile = false; private v = new THREE.Vector3(); private w = new THREE.Vector3(); private hand = new THREE.Vector3(); private q = new THREE.Quaternion(); private axis = new THREE.Vector3();
  /** How far the bus is and how fast it goes. */
  drive = 40; speed = 0; /** Seconds of this ride, without the jumps of the network. */ clock = 0;
  private seed = -1; private last = new THREE.Vector3(); private fresh = true; private far = 18; private over = 0; private won = -1; private lag = 0; private steers = [0, 0]; private ahead = 0; private ending = 0;
  /** The bus as a place: along, to the right, and its angle. */
  private mid = new THREE.Vector3(); private a = 0; private state!: BusState; private content!: Content; private me = "";
  /** The phone is upright: the bus drives up the screen. */
  upright = false; /** Only practice: the bus never arrives. */ practice = false; /** Which of its three steps. */ part = 0;
  /** The TV can reframe the live shot after the bus and riders have moved. */
  frameBus?: (state: BusState, content: Content, dt: number) => void;
  private wind: THREE.LineSegments; private lines = new Float32Array(24 * 6);

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: software, powerPreference: "high-performance" });
    this.studio = new Studio(this.renderer, this.scene, this.camera, "dusk", { grade: { tilt: 0.25 } }); this.studio.film.depth = 30;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.lines, 3));
    this.wind = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: "#fff4dc", transparent: true, opacity: 0, depthWrite: false })); this.wind.frustumCulled = false;
    this.scene.add(this.bus.obj, this.wind);
    // Whoever drives wears the cap, and whoever leads the crown.
    const blue = mat("#2c3f78"), dark = mat("#2a1f28"), gold = mat("#ffcf4a", { glow: 0.8, rough: 0.3 });
    put(this.cap, G.coin, blue, 0, 0, 0, [0.36, 0.14, 0.36]); put(this.cap, G.coin, blue, -0.02, 0.1, 0, [0.42, 0.09, 0.42]); put(this.cap, G.coin, dark, 0.27, -0.05, 0, [0.22, 0.04, 0.28]); put(this.cap, G.ball, gold, 0.36, 0.05, 0, 0.06); still(this.cap);
    put(this.crown, new THREE.CylinderGeometry(0.27, 0.23, 0.16, 20, 1, true), mat("#ffcf4a", { glow: 0.8, side: THREE.DoubleSide }), 0, 0, 0); for (let i = 0; i < 6; i++) put(this.crown, G.cone, gold, Math.cos(i * 1.047) * 0.25, 0.16, Math.sin(i * 1.047) * 0.25, [0.075, 0.22, 0.075]); still(this.crown);
    this.cap2 = this.cap.clone(); for (const o of [this.cap, this.cap2, this.crown]) { o.visible = false; this.scene.add(o); }
    addEventListener("resize", () => this.resize()); this.resize();
  }
  private cap2: THREE.Group; private drove = new Set<string>();
  setMobile(on: boolean): void { this.mobile = on; this.resize(); }
  get light(): boolean { return this.mobile || software || this.studio.film.step > 1; }
  private resize(): void { const w = innerWidth, h = Math.max(1, innerHeight); this.upright = w < h * 0.9; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.studio.resize(w, h, this.mobile); }
  pace(ms: number): void { this.studio.pace(ms); }
  /** The end of the last ride first gets a moment. */
  get busy(): boolean { return this.won >= 0 && this.won < 2.2; }
  toScreen(p: THREE.Vector3): { x: number; y: number; behind: boolean } { const v = this.w.copy(p).project(this.camera); return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight, behind: v.z > 1 }; }
  /** From the floor of the bus to the world, and to the screen. */
  place(x: number, y: number, h: number, out = this.v): THREE.Vector3 { return this.bus.deck.localToWorld(out.set(x, h, y)); }
  onScreen(x: number, y: number, h: number) { return this.toScreen(this.place(x, y, h)); }
  /** From the stick to the bus. */
  steer(x: number, y: number): { x: number; y: number } { return this.upright ? { x: -y, y: x } : { x, y }; }

  update(state: BusState, content: Content, me: string, pos: (id: string, p: Player) => Place, own: Mover | null, dt: number): void {
    this.state = state; this.content = content; this.me = me;
    const W = content.world.main, V = content.view.main, L = content.levels[state.level] ?? Object.values(content.levels)[0], mode = content.modes[state.mode] ?? Object.values(content.modes)[0], now = performance.now() / 1000, real = dt, length = this.practice ? 90 : rideLength(mode), R = rulesOf(content, state.twist), G = groundOf(state, R, me);
    this.fx.amount = this.out.amount = V.particles;
    const starts = state.phase === "countdown" ? -state.timer : state.pause > 0 && state.time === 0 ? -state.pause : state.phase === "lobby" ? -6 : state.time;
    if (state.seed !== this.seed) { this.seed = state.seed; this.clock = starts; this.speed = W.speed; this.lag = this.over = this.ending = 0; this.fresh = true; }
    if (state.phase === "results") { if (this.won < 0) { this.won = 0; this.party(); } this.won += dt; } else this.won = -1;
    dt = this.feel.step(dt);
    if (Math.abs(this.clock - starts) > 0.5) { this.clock = starts; this.fresh = true; } else this.clock += dt + (starts - this.clock) * Math.min(1, dt * 5);

    // ---- where the bus is. The brakes cost it a few metres, and it makes up for them.
    const riding = state.phase === "playing" && state.pause <= 0, T = this.clock, since = T - state.since, stop = state.what === STOP && riding, brake = riding && braking(G, T), lastAt = length - R.B.warn - (0.4 + state.long / R.B.fastest) - 0.3 + R.B.warn, arrived = Math.max(0, T - lastAt);
    this.ending = arrived > 0 || (state.pause > 0 && state.time > 0) || this.won >= 0 ? this.ending + real : 0;
    // It waits for whoever still lies on the road, as long as it can be on time for the last stop.
    if (!state.last) { const wait = brake || this.down > 0; this.lag = wait && this.lag < W.speed * Math.min(2.8, (lastAt - T) * 0.5) ? this.lag + W.speed * (brake ? 0.86 : 0.93) * dt : Math.max(0, this.lag - W.speed * 0.42 * dt); } this.down = Math.max(0, this.down - real);
    const was = this.drive, tau = 0.32; this.drive = END - this.lag - (this.ending ? -W.speed * tau * (1 - Math.exp(-(this.won >= 0 || state.pause > 0 ? 9 : arrived) / tau)) : W.speed * (lastAt - T));
    this.moved = this.drive - was; const v = this.fresh ? W.speed : Math.max(0, Math.min(30, (this.drive - was) / Math.max(dt, 0.004))); if (dt > 0.001) this.speed = ease(this.speed, v, 12, dt);
    const X = this.drive, late = near01((T / length) * 0.9 + 0.08);
    this.land.update(state.seed, routeOf(L.moments), L, ROAD, STRETCH, X + 14, this.light, dt);
    const P = this.land.path;
    this.air.update(L, 0.12 + late * 0.6, 0, 0, V.fog, this.camera.position, real); this.studio.rig.set(this.air.look as Look, false); this.studio.sky.set(this.air.look as Look);
    const grade = this.studio.film.grade, night = AIR.night.value; grade.bloom = 0.32 + night * 0.24; grade.glowFrom = 1.35 - night * 0.25; grade.exposure = 1.1 + night * 0.16; grade.vignette = 0.16 + night * 0.1;
    this.street.update(P, ROAD, X, this.air.time, state.phase, dt, () => {}); feet.clear();
    this.crowd.update(P, START, START + STRETCH, ROAD.half + ROAD.verge, ROAD.half, X, this.ending > 0, now, this.camera.position, this.light);

    // ---- the bus. A swing takes it to the other side of the road.
    if (state.ride !== this.ride) { if (state.pause > 0) this.bus.sprout(); this.ride = state.ride; }
    const poles = polesOf(state.poles), n = state.wheels.length; this.bus.build(state.long, state.wide, poles, n);
    const seats = [...state.wheels].map((w, i) => {
      const s = T - w.at, D = R.D, wind = riding && s >= 0 && s < D.warn, push = riding && s >= D.warn && s < D.warn + D.swingTime, who = state.players.get(w.driver); let pull = 0, puller = "";
      const [sx, sy] = seatAt(i, state.long); for (const p of state.players.values()) if (p.pull > pull && Math.hypot(p.x - sx, p.y - sy) < 2.5) { pull = p.pull; puller = colorOf(p); }
      this.steers[i] = ease(this.steers[i], wind || push ? w.way * 2.6 : 0, 14, dt);
      return { color: who ? colorOf(who) : "", charge: w.charge, safe: T - w.sat < D.belt, wind: wind ? w.way : 0, pull, puller, steer: this.steers[i], lean: wind ? w.way * 0.16 : push ? w.way * w.power : 0 };
    });
    [...state.wheels].forEach((w, i) => { const s = T - w.at; if (!riding || s < R.D.warn || s > R.D.warn + 0.2 || this.kicked[i] === w.at) return; this.kicked[i] = w.at; this.swung(w.way, w.power, i, state); });
    this.lean = seats.map((q) => q.lean); this.wound = [...state.wheels].map((w) => { const k = T - w.at; return riding && k >= 0 && k < R.D.warn ? w.way : 0; });
    const mean = seats.reduce((k, q) => k + (Math.abs(q.lean) > 0.2 ? q.lean : 0), 0) / Math.max(1, n); this.over = ease(this.over, -mean * 1.5, 5, dt);
    this.along = X; P.at(X, this.over, 0, this.mid); this.a = P.turn(X); this.bus.obj.position.copy(this.mid); this.bus.obj.rotation.set(0, -this.a + mean * 0.1, Math.atan2(P.h(X + 5) - P.h(X - 5), 10), "YZX");
    const ding = stop && !brake && since < R.B.warn + 0.1, force = ding ? 0.3 : brake || (state.last && brake) ? 1 : 0, holders = poles.map(() => "");
    this.brakes = brake ? 1 : 0; this.ding = ding ? Math.max(0.001, since) : 0; this.watch = brake ? 0.3 : Math.max(0, this.watch - real);
    for (const [id, p] of state.players) { const held = id === me && own ? own.held : p.held; if (p.inGame && p.alive && held && held <= HANDLE) holders[held - 1] = colorOf(p); }
    const heat = state.what === LIT ? near01(state.grown / Math.max(1, R.B.most - R.B.first)) : 0; this.bus.update({ heat, eye: this.camera.quaternion, speed: this.speed, lit: riding && state.what === LIT ? [state.lit, state.lit2] : [], pressed: stop ? state.pressed : -1, brake: force, seats, open: state.stage > 0, holders, alarm: ding, ice: state.twist === "ice" }, dt, now);
    const sign = this.bus.sign; /* Upright the clock hangs there, and before a ride the sign on the screen says it. */ sign.obj.visible = riding ? !this.upright || this.practice : !(state.phase === "playing" && state.time === 0); if (this.upright) { sign.obj.position.set(state.long / 2 + 1.1, 1.9, 0); sign.obj.rotation.set(0, -Math.PI / 2, 0); sign.obj.rotateX(-0.5); } else { sign.obj.position.set(-state.long * 0.3, 2.75, -state.wide / 2 - 0.5); sign.obj.rotation.set(-0.5, 0, 0); }
    const final = isFinal(state, mode.rides); this.note.left -= real; if (this.note.left > 0) sign.say(this.note.text, this.note.color); else if (this.practice && this.part < 4) sign.say(LESSON[this.part - 1], "#7dff9a"); else sign.say(state.phase === "lobby" ? "13  NOWHERE" : stop && !state.last ? "STOPPING" : state.last || this.ending > 0 ? "LAST STOP" : final ? "STOP COUNTS x2" : SIGNS[state.twist] ?? "13  NOWHERE", stop || final ? "#ff5a4a" : "#ffb63c");
    this.bus.obj.updateMatrixWorld(true);
    for (const z of [-1, 1]) { this.place(state.long / 2 + 1.8, z * state.wide * 0.33, -0.2); this.street.extra(this.v.x, this.v.y, this.v.z, "#ffd68a", 1 + night, 0, 0, 0.5 + night * 0.5); }
    this.street.done();

    // ---- what flies on the bus drives along
    const dx = this.mid.x - this.last.x, dz = this.mid.z - this.last.z; this.last.copy(this.mid);
    if (!this.fresh && Math.hypot(dx, dz) < 5) { const f = this.fx as unknown as Record<string, { x: number; z: number }[]>; for (const k of ["puffs", "bits", "flakes", "balls"]) for (const p of f[k]) { p.x += dx; p.z += dz; } }
    this.drawPeople(state, content, pos, own, dt, now);
    const self = state.players.get(me), m = own ?? self; this.bag = self && m && self.alive && riding && !self.seat && !self.bag && !m.held && poleNear(m, G) < 0 ? caseNear(state, m, W.reach, self.place > 1) : -1;
    this.guides.update(m ?? null, this.guide, dt, now); this.scratches.update(dt); this.luggage.update(state, this.bag, (id) => { const a = this.actors.get(id); return a ? { x: a.root.position.x + Math.cos(a.aim) * 0.6, y: a.root.position.z + Math.sin(a.aim) * 0.6, h: a.root.position.y + 0.52, aim: a.aim } : null; }, (id) => { const p = state.players.get(id); return p ? colorOf(p) : "#ffffff"; }, this.fx, (x, y, h) => this.place(x, y, h), dt, now); this.junk.update(dt, state.long, state.wide, this.bus.leaning, brake);
    if (this.speed > 3 && Math.random() < dt * 14) { this.v.set(-state.long / 2 - 0.2, -0.95, (Math.random() - 0.5) * state.wide); this.bus.obj.localToWorld(this.v); this.out.smoke(this.v.x, this.mid.y + 0.25, this.v.z, 1, "#b9a796", { speed: 0.5, up: 0.5, size: 0.5, life: 0.7, alpha: 0.22 }); }
    if (brake && this.speed > 1) for (const z of [-1, 1]) { this.v.set(this.bus.frontWheel.x, 0.1, z * this.bus.frontWheel.y); this.bus.obj.localToWorld(this.v); if (Math.random() < 0.6) this.out.smoke(this.v.x, this.v.y, this.v.z, 1, "#d8d2dc", { speed: 0.9, up: 0.7, size: 0.8, life: 0.8, alpha: 0.4 }); this.out.sparks(this.v.x, this.v.y, this.v.z, 1, "#ffb45a"); }
    if (this.ending > 0.2 && Math.random() < dt * 9) { this.place((Math.random() - 0.3) * state.long, (Math.random() - 0.5) * 9, 4.5); this.out.confetti(this.v.x, this.v.y, this.v.z, 5); }
    this.drawWind(this.speed > 6 ? 0.2 + late * 0.3 : 0, dt);
    this.fx.update(dt); this.out.update(dt);
    this.moveCamera(state, real);
    this.frameBus?.(state, content, real);
    this.studio.look(this.mid.x, this.mid.y + 0.8, this.mid.z, state.long * 0.75 + 3); this.renderer.setRenderTarget(null);
    this.studio.render(real); this.fresh = false;
  }
  private gloats = 0; /** You press something while the bus is not there yet. */ eager = false; private lean: number[] = []; private wound: number[] = []; private brakes = 0; private ding = 0;
  /** The camera is ahead of the bus, to see who comes out: from 0 to 1. And how far it is on its way in, while the bell rings. */
  shot = 0; private shotV = 0; private near = 0; private watch = 0; /** Somebody flies or lies in front of the bus. */ private down = 0; private calm = matchMedia("(prefers-reduced-motion: reduce)");

  private moveCamera(state: BusState, dt: number): void {
    const cam = this.camera, long = state.long + 5.4, wide = state.wide + 4.6, t = Math.tan((cam.fov * Math.PI) / 360), across = this.upright ? wide : long, down = this.upright ? long * (state.long > 15 ? 0.95 : state.long > 10 ? 0.88 : 0.8) : wide * 0.95;
    // Room for the buttons of a phone, and for the board.
    const want = Math.max(across / (2 * t * cam.aspect), down / (2 * t)) * (this.upright ? 1.12 : this.mobile ? 1.08 : 1.04) * 1; this.ahead = this.fresh ? 0 : ease(this.ahead, this.ending > 0.3 ? (this.upright ? 4.4 : 3 + state.long * 0.3) : 0, 3.2, dt); this.far = this.fresh ? want : this.far + (want - this.far) * Math.min(1, dt * 2.4);
    // Who flies out? The camera runs ahead of the bus, goes down and looks back at it. Then everybody comes to you.
    const over = this.ending > 0, self = state.players.get(this.me), steering = !!self && !self.alive && self.up < this.content.world.main.hang, goal = this.watch > 0 && !over && !steering ? 1 : 0, S = this.content.view.main.shot * (this.calm.matches ? 0.3 : 1), h = Math.min(dt, 0.03);
    this.shotV += ((goal - this.shot) * (goal ? 190 : 62) - this.shotV * (goal ? 19 : 15)) * h; this.shot += this.shotV * h; if (this.fresh) this.shot = this.shotV = 0; this.near = ease(this.near, this.ding ? 1 : 0, this.ding ? 5 : 12, dt);
    const shot = this.shot * S, tall = this.upright, dist = this.far * (1 - this.near * 0.07 - shot * (tall ? 0.1 : 0.06)), fwd = shot * (state.long * (tall ? 0.3 : 0.34) + (tall ? 4.8 : 3.7)), yaw = tall ? 0 : shot * 0.42;
    const steep = (tall ? 1.02 : 0.94) - shot * (tall ? 0.05 : 0.2), back = Math.cos(steep) * dist, up = Math.sin(steep) * dist, a = this.a, trauma = Math.max(this.fx.trauma, this.out.trauma), k = trauma * trauma * 0.5 * this.content.view.main.shake, n = performance.now() / 1000;
    const rear = state.long > 15 ? 1.5 : 0.8, board = (this.mobile ? 0.9 : 1.5) * (1 - near01(this.shot)) + this.ahead + fwd, low = (this.mobile ? 0.4 : -0.2) + shot * 1.2, lx = tall ? -back - rear + this.ahead * 0.6 + fwd : board + Math.sin(yaw) * back, lz = tall ? 0 : Math.cos(yaw) * back + low;
    cam.position.set(this.mid.x + Math.cos(a) * lx - Math.sin(a) * lz, this.mid.y + up + 1, this.mid.z + Math.sin(a) * lx + Math.cos(a) * lz);
    const tx = tall ? 0.4 - rear + this.ahead * 0.6 + fwd : board, tz = tall ? 0 : low + 0.1; cam.lookAt(this.mid.x + Math.cos(a) * tx - Math.sin(a) * tz, this.mid.y + 1.3, this.mid.z + Math.sin(a) * tx + Math.cos(a) * tz);
    if (this.upright) { cam.up.set(0, 1, 0); }
    cam.position.x += Math.sin(n * 61) * k; cam.position.y += Math.sin(n * 53 + 1) * k; cam.position.z += Math.sin(n * 47 + 2) * k;
    this.feel.aim(cam, this.far * 0.6); cam.updateMatrixWorld();
  }

  private actor(id: string, p: Player, content: Content): Actor {
    const color = colorOf(p), key = `${color} ${p.skin}`; let a = this.actors.get(id);
    if (a && a.key !== key) { this.drop(a); a = undefined; }
    if (!a) {
      const root = new THREE.Group(); root.userData.hero = true; const hero = new Hero(color, skinOf(content, p)); root.add(hero.obj, hero.gear); if (id === this.me) hero.edged(); hero.seen(false); hero.simple(this.light);
      const crow = new Crow(color); crow.obj.scale.setScalar(1.05); crow.obj.visible = false; crow.obj.userData.hero = true;
      const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24).rotateX(-Math.PI / 2), paint("#140a1e", 0.4)); shadow.userData.hero = true; shadow.renderOrder = 1;
      const mark = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false })); mark.userData.hero = true; mark.renderOrder = 2;
      this.bus.deck.add(root, crow.obj, shadow, mark);
      a = { id, key, root, hero, crow, shadow, mark, x: p.x, y: p.y, h: 0, aim: p.aim, speed: 0, flash: 0, slack: 0, gone: 0, from: new THREE.Vector3(), way: 0, spin: 0, hit: false, was: true, shy: Math.random() * 7, ended: false, toss: 0, squash: 0, squashV: 0, slid: 0, swung: 0, slide: "run", flight: "star", clawed: 0, proud: 0, sorry: 0, tug: 0, tilt: 0, wheel: null, peel: 0, flat: 0, ko: -1, koA: 0, threw: 9, eager: 0, sunk: 0, cling: 0, clingWay: 1, header: false, road: 0, skid: new THREE.Mesh(SKID, paint("#2b1c30", 0.55).clone()) }; a.skid.userData.hero = true; a.skid.visible = false; a.skid.renderOrder = 1; this.bus.obj.add(a.skid); this.actors.set(id, a);
    }
    return a;
  }
  private drop(a: Actor): void { a.wheel?.removeFromParent(); a.hero.dispose(); for (const o of [a.root, a.crow.obj, a.shadow, a.mark, a.skid]) o.removeFromParent(); (a.skid.material as THREE.Material).dispose(); this.actors.delete(a.id); }

  private drawPeople(state: BusState, content: Content, pos: (id: string, p: Player) => Place, own: Mover | null, dt: number, now: number): void {
    const W = content.world.main, brake = this.brakes > 0, done = this.won >= 0, n = state.wheels.length, poles = polesOf(state.poles), over = this.ending > 0;
    for (const a of [...this.actors.values()]) if (!state.players.get(a.id)?.inGame) this.drop(a);
    this.gloats = 0; const waits = state.phase === "countdown" ? state.timer : state.pause > 0 && state.time === 0 ? state.pause : 0; this.top = null; this.spots.clear(); this.cap.visible = this.cap2.visible = this.crown.visible = false;
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const a = this.actor(id, p, content), o = pos(id, p), mine = id === this.me, m = (mine && own ? own : p) as Mover, held = m.held, seat = p.seat;
      a.flash = Math.max(0, a.flash - dt * 5);
      // After the last stop: whoever is still on the bus, or hangs above it, runs to the front to see who is not.
      const fun = over && ((state.pause > 0 && state.time > 0) || done) && !a.ended && (p.alive || p.up <= W.hang || a.gone > W.fly);
      if (fun) this.gloat(a, p, o, this.gloats++, state, W, dt, now); else if ((a.sunk = 0), !p.alive) { if (p.way === 0 && !a.ended && p.up > W.hang + 0.12) this.down = this.watch = Math.max(this.watch, 0.08); this.drawOut(a, p, o, W, dt, now, mine); }
      else {
        if (!a.was) { a.hero.act("land"); a.was = true; a.ended = false; a.skid.visible = false; a.x = o.x; a.y = o.y; a.root.rotation.set(0, 0, 0); a.root.quaternion.identity(); }
        const v = Math.min(12, Math.hypot(o.x - a.x, o.y - a.y) / Math.max(dt, 0.004)); a.speed += (v - a.speed) * Math.min(1, dt * 16);
        a.x = o.x; a.y = o.y; const aim = seat ? (seat > 1 ? Math.PI : 0) : o.aim; let turn = aim - a.aim; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); a.aim += turn * Math.min(1, dt * 18);
        const half = halfOf(o.x, n), lean = this.lean[half] ?? 0, wound = this.wound[half] ?? 0, sway = Math.abs(lean) > 0.2 ? lean : 0, stuck = m.wall !== 0 && m.stun > 0, slide = !held && !seat && (brake || (Math.abs(sway) > 0.4 && !stuck)), dashing = m.dash > 0, stun = m.stun > 0;
        // Whoever holds on hangs like a flag.
        const flag = held ? Math.max(brake ? 1 : 0, Math.abs(sway) * 0.9) : 0; a.slack = ease(a.slack, flag, flag ? 14 : 8, dt);
        // Flat on the side like a pancake, for as long as they are stuck, and it wobbles when they come off.
        const h30 = Math.min(dt, 0.03); a.squashV += (((stuck ? 1 : 0) - a.squash) * (stuck ? 900 : 210) - a.squashV * (stuck ? 34 : 9)) * h30; a.squash = Math.max(-0.25, Math.min(1.15, a.squash + a.squashV * h30)); a.peel = ease(a.peel, stuck && m.stun < 0.24 ? 1 : 0, stuck ? 11 : 6, dt);
        a.proud = Math.max(0, a.proud - dt); a.sorry = Math.max(0, a.sorry - dt); a.slid = slide && brake ? a.slid + dt : 0; a.swung = slide && !brake ? a.swung + dt : 0;
        const root = a.root, pose: HeroPose = { dt, speed: slide || held || seat || stuck ? 0 : a.speed, aim: a.aim, size: 0.98 * W.size, flash: a.flash, body: done && p.place === 1 && !seat ? "cheer" : slide || a.slack > 0.5 ? "fall" : "stand", lean: dashing ? 0.75 : slide ? -0.15 : stun && !stuck ? -0.35 : Math.min(0.24, a.speed * 0.035), limp: stun ? 0.6 : a.slack * 0.35, spin: 0, hands: null, limbs: null };
        a.threw += dt; a.cling = Math.max(0, a.cling - dt); let hx = o.x, hy = o.y, h = 0, over2 = false; const upright = !held || a.slack < 0.02, now2 = now + a.shy;
        root.scale.setScalar(1);
        if (seat) {
          const dir = seat > 1 ? -1 : 1, w = this.steers[seat - 1] ?? 0; pose.body = "sit"; pose.arms = "hold"; pose.aim = aim; pose.lean = 0; pose.limp = 0; h = 0.6; hx -= dir * 0.05;
          // Both hands stay on the wheel, whatever the rest of them does: leaning into a swing, or stretched by everybody who wants to sit here.
          let pull = 0, px = 0, py = 0; for (const q of this.actors.values()) if (q.tug > 0.1) { const d = Math.hypot(q.x - o.x, q.y - o.y); if (d < 2.4) { pull = Math.max(pull, q.tug); px += (q.x - o.x) / d; py += (q.y - o.y) / d; } }
          const far = Math.hypot(px, py) || 1, rock = pull ? Math.sin(now * 13) * 0.07 : 0, throwing = wound * 0.42 - (Math.abs(lean) > 0.2 ? Math.sign(lean) * 0.3 : 0); a.tilt = ease(a.tilt, pull, 12, dt); const tip = a.tilt * (0.42 + rock);
          this.axis.set((py / far) * tip + throwing, 0, (-px / far) * tip); const angle = this.axis.length(); if (angle > 0.001) root.quaternion.slerp(this.q.setFromAxisAngle(this.axis.divideScalar(angle), angle), Math.min(1, dt * 18)); else root.quaternion.slerp(this.q.identity(), Math.min(1, dt * 18)); root.scale.y = 1 + a.tilt * 0.16 + (this.ding ? 0.1 : 0);
          const grab = (side: number) => { const u = side * 1.1 + w * 0.9; return this.place(o.x + dir * (0.5 + Math.cos(u) * 0.06), o.y + Math.sin(u) * 0.36 * dir, 1.36 - Math.cos(u) * 0.03, new THREE.Vector3()); }; pose.limbs = { grab: [grab(-1), grab(1)], wide: this.ding || pull > 0.4 ? 1 : 0, bend: throwing ? 0.15 : 0, head: this.ding ? -0.3 : 0 };
          const cap = seat > 1 ? this.cap2 : this.cap; cap.visible = true;
        } else if (m.air > 0) {
          // Out of the seat, in a high arc over everybody
          a.toss += dt; const k = near01(1 - m.air / content.wheel.main.toss); h = 4 * 2.3 * k * (1 - k) + 0.3; pose.body = "fall"; pose.limp = 0; pose.limbs = flying(a.header ? "super" : "star", now2); this.axis.set(0.2, 0, seat > 1 ? 1 : -1).normalize(); root.quaternion.setFromAxisAngle(this.axis, -k * 6.28);
        } else if (held) {
          const at = held > HANDLE ? buttonAt(held - HANDLE - 1, state.long, state.wide, n) : poles[held - 1];
          if (at) {
            pose.hands = this.place(at[0], at[1], held > HANDLE ? 1.05 : 1.35 + a.slack * 0.25, this.hand).clone(); pose.aim = Math.atan2(at[1] - o.y, at[0] - o.x);
            if (a.slack > 0.02) { const [dx, dy] = brake ? [1, 0] : [0, Math.sign(sway) || a.way || 1], tip = a.slack * (1.12 + Math.sin(now * 26 + a.x) * 0.1), arm = 1.25; if (!brake) a.way = dy; hx = at[0] + dx * (0.35 + arm * Math.sin(tip)) * a.slack + (o.x - at[0]) * (1 - a.slack); hy = at[1] + dy * (0.35 + arm * Math.sin(tip)) * a.slack + (o.y - at[1]) * (1 - a.slack); h = arm * (1 - Math.cos(tip)) + a.slack * 0.35; this.axis.set(-dy, 0, dx); this.q.setFromAxisAngle(this.axis, tip); root.quaternion.copy(this.q); pose.aim = Math.atan2(-dy, -dx); }
            // A hand on the red button: over it with everything they have, and an eye on the others.
            if (held > HANDLE && !brake) { const heat = near01(state.grown / 6); pose.lean = 0.32; pose.look = Math.sin(now2 * 3.2) * 1.1; hx += Math.sin(now * 47) * 0.03 * heat; pose.limbs = { crouch: 0.12, wide: 0.6, bend: 0.25 }; }
            if (this.ding || a.slack > 0.3) pose.limbs = { wide: 0.8 };
          }
          if (held <= HANDLE && m.grip < 0.35 && !brake) { hx += Math.sin(now * 60) * 0.025; if (Math.random() < dt * 14) { this.place(o.x, o.y, 1.7); this.fx.burst(this.v.x, this.v.y, this.v.z, 1, "#9adcff", { speed: 1.6, up: 2, size: 0.05, life: 0.4 }); } }
          if (a.proud && a.slack < 0.3) { pose.hands = null; pose.limbs = triumph(now2); h += Math.abs(Math.sin(now2 * 9)) * 0.3; pose.aim = 0; } else if (a.sorry && a.slack < 0.3) { pose.hands = null; pose.limbs = sulk(); }
        } else if (a.slid) {
          // The brakes: some run, some sit, some lie on their belly, and some scratch the floor.
          const act = sliding(a.slide, a.slid + a.shy); pose.aim = act.turn; pose.lean = act.lean; pose.lying = act.lying; pose.limbs = act.limbs; h += act.h; a.aim = act.turn;
          if (act.claws && (a.clawed -= dt) < 0) { a.clawed = 0.05; for (const z of [-0.3, -0.18, 0.18, 0.3]) this.scratches.add(o.x - 0.95, o.y + z, 0.62); this.place(o.x - 0.9, o.y, 0.1); this.fx.sparks(this.v.x, this.v.y, this.v.z, 2, "#ffe0a0"); }
        } else if (a.swung) {
          if (Math.abs(sway) > 0.7 && !stun) {
            // Head over heels, half a metre off the floor.
            const s = Math.sign(sway), turn = a.swung * 11, mid = 0.6; over2 = true; root.quaternion.setFromAxisAngle(this.axis.set(1, 0, 0), s * turn); this.w.set(0, mid, 0).applyQuaternion(root.quaternion); h = mid - this.w.y + 0.5 * Math.min(1, Math.sin(Math.min(1, a.swung / 0.34) * Math.PI) * 1.4); hy -= this.w.z; pose.limbs = flying("star", now2); pose.aim = 0; pose.body = "fall";
          } else { pose.limbs = staggering(now2, sway > 0 ? 0 : 1); pose.aim = 0; pose.lean = 0; pose.roll = Math.sign(sway) * 0.5; h += Math.abs(Math.sin(now2 * 14)) * 0.12; }
        } else if (stuck) {
          pose.body = "fall"; pose.lean = 0; pose.limp = 0; pose.aim = m.wall * Math.PI / 2; pose.limbs = flying("star", 0);
        } else if (this.ding && !p.bag) {
          const jump = near01((this.ding - (a.shy % 0.13)) / 0.3); pose.limbs = panic(now2); h += Math.sin(jump * Math.PI) * 0.55;
        } else if (wound) { pose.limbs = brace(1); if (a.speed > 1.5) pose.limbs.crouch = 0; pose.roll = -wound * 0.2; }
        else if (waits > 0 && !p.bag) {
          const w = waiting(Math.floor(a.shy * 10), now2, waits, state.twist, state.hat === id); pose.speed = 0; pose.limbs = w.limbs; pose.roll = w.roll; pose.lean = w.lean; pose.look = w.look; h += w.h; pose.aim = this.upright ? w.turn * 1.8 : w.turn;
          // There is one pole, and everybody looks at the same one.
          if (state.twist === "poles" && waits >= 1.15 && poles[0]) { pose.aim = Math.atan2(poles[0][1] - o.y, poles[0][0] - o.x); pose.look = 0; pose.roll = 0; }
          if (mine) { a.eager = this.eager && a.eager <= 0 ? 0.36 : Math.max(0, a.eager - dt); const k = a.eager / 0.36; if (k > 0) { h += Math.sin(k * Math.PI) * 0.6; pose.limbs = triumph(now2); } }
        }
        // Pulling at the driver: both hands on them, heels in the floor, and lean.
        const tug = !seat && !held && !stun && !slide && m.air <= 0 ? near01((p.pull - 0.04) * 6) : 0; a.tug = ease(a.tug, tug, 14, dt);
        if (a.tug > 0.05 && !slide && !stuck && !held && !seat) {
          let at: readonly [number, number] = seatAt(0, state.long); if (n > 1) { const other = seatAt(1, state.long); if (Math.hypot(other[0] - o.x, other[1] - o.y) < Math.hypot(at[0] - o.x, at[1] - o.y)) at = other; }
          const to = Math.atan2(at[1] - o.y, at[0] - o.x), d = Math.hypot(at[0] - o.x, at[1] - o.y), c = Math.cos(to), z = Math.sin(to); pose.aim = to; pose.speed = 0; pose.lean = -a.tug * (0.5 + Math.sin(now * 13) * 0.12);
          const grab = (side: number) => this.place(o.x + c * (d - 0.3) - z * side * 0.17, o.y + z * (d - 0.3) + c * side * 0.17, 1.15, new THREE.Vector3()); pose.limbs = { grab: [grab(-1), grab(1)], crouch: 0.1, wide: 0.4, head: -0.2, feet: [new THREE.Vector3(0.3, 0, -0.17), new THREE.Vector3(0.42, 0.02, 0.17)] };
        }
        // The driver swings while they pull: they hang on for a moment, like a flag.
        if (a.cling > 0 && !seat && !held) {
          let at: readonly [number, number] = seatAt(0, state.long); if (n > 1 && o.x < 0) at = seatAt(1, state.long); const k = smooth(a.cling / 0.1), s = a.clingWay, side = o.x - at[0] > 0 ? 0.5 : -0.5; over2 = true; hx += (at[0] + side - hx) * k; hy += (at[1] + s * 0.75 - hy) * k; h = 0.75 * k; root.quaternion.setFromAxisAngle(this.axis.set(1, 0, 0), s * 1.25 * k); pose.aim = -s * Math.PI / 2; pose.lean = 0; pose.roll = 0; const grab = (q: number) => this.place(at[0] + q * 0.16, at[1] + s * 0.12, 1.2, new THREE.Vector3()); pose.limbs = { grab: [grab(-1), grab(1)], wide: 1, feet: [new THREE.Vector3(Math.sin(now * 40) * 0.12, 0, -0.16), new THREE.Vector3(-Math.sin(now * 40) * 0.12, 0, 0.16)] };
        }
        if (Math.abs(a.squash) > 0.02) { const k = 1 - a.squash * 0.65, fat = 1 + a.squash * 0.3; root.scale.set(fat, fat, k); h += Math.max(0, a.squash) * 0.3; if (stuck) hy += m.wall * 0.24; }
        if (p.bag && !seat && !held && !slide) { pose.hands = this.place(hx + Math.cos(a.aim) * 0.62, hy + Math.sin(a.aim) * 0.62, 0.98, this.hand).clone(); pose.lean = -0.14; }
        // Whoever throws goes along with it, on one leg.
        if (a.threw < 0.34 && !seat && !held && !slide && !stun) { const k = 1 - a.threw / 0.34; pose.lean = 0.75 * k; pose.limbs = follow(k); }
        // A suitcase: off their feet and backwards, flat on the floor, and up again.
        if (a.ko >= 0) {
          a.ko += dt; const T2 = W.floor, k = near01(a.ko / 0.36), up = smooth((a.ko - T2 + 0.2) / 0.2), dx = Math.cos(a.koA), dy = Math.sin(a.koA), second = near01((a.ko - 0.36) / 0.16); if (a.ko > T2 || seat || held) a.ko = -1;
          else { over2 = true; h = 4 * 0.85 * k * (1 - k) + 4 * 0.14 * second * (1 - second) + 0.16 * (1 - up); root.quaternion.setFromAxisAngle(this.axis.set(dy, 0, -dx), 1.5 * smooth(a.ko / 0.2) * (1 - up)); pose.aim = Math.atan2(-dy, -dx); pose.lean = 0; pose.limp = 0; pose.body = "fall"; pose.limbs = k < 1 ? flying("star", now2) : flat(now2); }
        }
        // Somebody came down on them.
        if (a.flat > 0) { a.flat = Math.max(0, a.flat - dt); const k = a.flat > 0.16 ? 1 : Math.cos((1 - a.flat / 0.16) * 4.2) * (a.flat / 0.16); root.scale.set(1 + k * 0.55, 1 - k * 0.76, 1 + k * 0.55); pose.limbs = flying("star", 0); pose.lean = 0; pose.limp = 0; pose.aim = this.upright ? Math.PI : Math.PI / 2; }
        if (upright && !(m.air > 0) && !seat && !over2) root.quaternion.slerp(this.q.setFromAxisAngle(this.axis.set(1, 0, 0), a.peel * (a.way < 0 ? -1 : 1) * -0.7), Math.min(1, dt * 20));
        if (stuck) a.way = m.wall;
        if (m.air <= 0) { a.toss = 0; a.header = false; }
        root.position.set(hx, h + 0.03, hy); a.h = h; root.updateMatrixWorld(true);
        a.hero.pose(pose);
        if (slide && Math.random() < dt * 24) { this.place(hx, hy, 0.1); this.fx.dust(this.v.x, this.v.z, 1, { y: this.v.y, color: "#e8f0f4", alpha: 0.5 }); }
        a.crow.obj.visible = false; a.shadow.visible = !seat; a.shadow.position.set(o.x, 0.055, o.y); a.shadow.scale.setScalar(0.85); (a.shadow.material as THREE.MeshBasicMaterial).opacity = 0.32;
        a.mark.visible = mine && !done && !over && !seat;
        if (a.mark.visible) { a.mark.position.set(o.x, 0.065, o.y); a.mark.scale.setScalar(1 + Math.sin(now * 5) * 0.03); (a.mark.material as THREE.MeshBasicMaterial).color.set("#ffffff"); (a.mark.material as THREE.MeshBasicMaterial).opacity = 0.85; }
        if (seat) a.hero.crown(seat > 1 ? this.cap2 : this.cap, 0.8);
      }
      if (mine) a.hero.seen(p.alive && !done && !over);
      if (state.hat === id && !a.ended) { this.crown.visible = true; a.hero.crown(this.crown, seat ? 1.05 : 0.84); }
      const s = this.onScreen(a.root.position.x, a.root.position.z, a.root.position.y + 2.1); if (state.hat === id && p.alive && !s.behind) this.top = { x: s.x, y: s.y }; if (!s.behind && !a.ended && (p.alive || a.gone > W.fly)) this.spots.set(id, { x: s.x, y: s.y });
    }
    // While people fly only the ones that it is about have a name.
    if (this.shot > 0.3) for (const id of [...this.spots.keys()]) if (id !== this.me && id !== state.by) this.spots.delete(id);
    // Around a wheel it is full enough: only the driver and whoever pulls hardest have a name there.
    if (state.phase === "playing") for (let i = 0; i < n; i++) { const [sx, sy] = seatAt(i, state.long), who = [...state.players].filter(([id, p]) => this.spots.has(id) && p.alive && !p.seat && Math.hypot(p.x - sx, p.y - sy) < 3).sort((a, b) => b[1].pull - a[1].pull); for (const [k, [id, p]] of who.entries()) if (id !== this.me && !(k === 0 && p.pull > 0)) this.spots.delete(id); }
    // Names of others would lie on your own head in the crowd around the wheel.
    const you = state.phase === "playing" ? this.spots.get(this.me) : undefined; if (you) for (const [id, s] of this.spots) if (id !== this.me && Math.abs(s.x - you.x) < 80 && Math.abs(s.y - you.y) < 64) this.spots.delete(id);
  }
  /** Out: in a high arc over the edge, splat on the road, and back above the bus under a crow. After the last stop they stay with the crowd. */
  private drawOut(a: Actor, p: Player, o: Place, W: Content["world"]["main"], dt: number, now: number, mine: boolean): void {
    if (a.was) { a.was = false; a.gone = 0; a.hit = false; a.from.copy(a.root.position).applyMatrix4(this.bus.deck.matrix); a.way = p.way; a.spin = Math.random() < 0.5 ? -1 : 1; a.ended = this.ending > 0; a.root.scale.setScalar(1); a.slack = a.squash = a.squashV = a.tug = a.peel = 0;
      a.flight = this.drove.delete(a.id) ? "driver" : FLIGHTS[Math.floor(Math.random() * 3)]; if (a.flight === "driver" && !a.ended) { a.wheel = this.bus.spare(); a.hero.gear.add(a.wheel); a.wheel.position.set(0.42, 0.84, 0); a.wheel.scale.setScalar(0.85); } }
    a.gone += dt; const root = a.root, [dx, dy] = WAY[a.way] ?? WAY[0], k = near01(a.gone / W.fly);
    if (a.ended) {
      const luck = Math.abs(Math.sin(a.from.z * 91 + a.spin)), far = 2.6 + luck * 3.6, wide = (a.from.z / 2.4) * 0.9 + a.spin * 0.5, t = near01(a.gone / 0.8), up = smooth((a.gone - 1.1 - luck * 0.6) / 0.35);
      const x = a.from.x + far * t, low = 0.06 + this.rise(x) + 0.26 * (1 - up); this.flip.copy(this.bus.deck.matrix).invert(); root.position.set(x, a.from.y + 4 * 2.6 * t * (1 - t) + t * (low - a.from.y), a.from.z + wide * t).applyMatrix4(this.flip); this.axis.set(0.1, a.spin * 0.3, -1).normalize(); root.quaternion.setFromAxisAngle(this.axis, t < 1 ? -t * 7.9 : -Math.PI / 2 * (1 - up)); root.quaternion.premultiply(this.q.copy(this.bus.deck.quaternion).invert()); root.updateMatrixWorld(true);
      if (t >= 1 && !a.hit) { a.hit = true; root.getWorldPosition(this.v); this.out.dust(this.v.x, this.v.z, 12, { y: this.v.y }); this.out.ring(this.v.x, this.v.z, 2.4, "#ffffff", 0.32, this.v.y); this.fx.shake(0.12); tone("splat", mine ? 0.9 : 0.5); }
      a.hero.pose({ dt, speed: 0, aim: up > 0.5 ? Math.PI + (luck - 0.5) * 0.8 : 0, size: 0.98 * W.size, flash: 0, body: up > 0.5 ? (this.won >= 0 && p.place === 1 ? "cheer" : "stand") : "fall", limp: t < 1 ? 0.8 : up > 0.5 ? 0 : 0.2, limbs: up > 0.5 && !(this.won >= 0 && p.place === 1) ? angry(now + a.shy) : null });
      a.crow.obj.visible = a.shadow.visible = a.mark.visible = false; return;
    }
    if (p.up > W.hang) {
      // Up, a moment of silence, and down on the road ahead. Flat, one bounce, on their face, a thumb in the air, and then a crow has them by the collar.
      // The road does not lean with the floor, so this counts from the bus as a whole. What lies on the road stays where it is.
      const A = Math.min(0.78, W.fly * 0.5), t = near01(a.gone / A), e = t + 0.125 * Math.sin(t * 6.2832), front = a.way < 1, land = a.gone - A, up = land - FLAT, slide = up - BOUNCE, small = Math.min(1, this.state.long / 12.5) * (this.upright ? 0.66 : 1);
      const far = front ? (this.upright ? 3.2 : 3.7) + (a.shy % 1.5) : 4.2, side = front ? a.from.z * 0.4 + a.spin * 0.5 : 0, arc = 4 * (1.9 + (a.shy % 0.8)) * small * e * (1 - e), yank = smooth((a.gone - W.fly + 0.17) / 0.17), hop = near01(up / BOUNCE), face1 = near01(slide / FACE), glide = 1 - (1 - face1) ** 2;
      if (land > 0 && !a.hit) a.road = this.drive; const along = land > 0 ? hop * 1 + glide * 1.3 : 0, back = land > 0 ? this.drive - a.road : 0;
      const x = a.from.x + dx * (far * e + along) - (front ? 0 : e * e * 2) - back, z = a.from.z + dy * (far * e + along) + side * e, hill = this.rise(x), road = 0.1 + hill, h = land > 0 ? road + 4 * 0.8 * small * hop * (1 - hop) + yank * yank * 6 : a.from.y + (road - a.from.y) * e * e + arc;
      const size = 1 + Math.sin(e * Math.PI) * 0.35, flat = land > 0 ? Math.exp(-land * 11) * Math.cos(land * 24) : 0, q = this.q, mid = 0.62 * size; let aim = Math.atan2(dy, dx), lean = 0;
      if (land > 0) { q.setFromAxisAngle(this.axis.set(dy, 0, -dx), hop > 0 && hop < 1 ? -Math.sin(hop * 6.2832) * 0.4 : 0); lean = 1.5 * (1 - yank); } else if (a.flight === "super") { q.setFromAxisAngle(this.axis.set(dx, 0, dy), a.spin * a.gone * 5); lean = 1.35 + (e - 0.5) * 0.8; } else if (a.flight === "ball") q.setFromAxisAngle(this.axis.set(dy, 0, -dx), -a.gone * 15); else if (a.flight === "driver") q.setFromAxisAngle(this.axis.set(dy, 0, -dx), Math.sin(a.gone * 6) * 0.5 - 0.2); else { q.setFromAxisAngle(this.axis.set(0, 0, 1), -a.gone * 11); aim = this.upright ? Math.PI : Math.PI / 2 - this.shot * 0.4; }
      this.w.set(0, mid, 0).applyQuaternion(q); const deck = this.bus.deck, set = (o: THREE.Object3D, px: number, py: number, pz: number) => { o.position.set(px, py, pz).applyMatrix4(this.flip); };
      this.flip.copy(deck.matrix).invert(); root.scale.set(1 + flat * 0.5, 1 - flat * 0.66, 1 + flat * 0.5); set(root, x - this.w.x, h + (land > 0 ? 0 : mid - this.w.y), z - this.w.z); root.quaternion.copy(deck.quaternion).invert().multiply(q); root.updateMatrixWorld(true);
      let limbs = land > 0 ? sliding("belly", a.gone * (yank ? 1.6 : hop < 1 ? 1 : 0.15)).limbs : flying(a.flight, a.gone + a.shy); if (slide > FACE * 0.7 && !yank) limbs = fine(near01((slide - FACE * 0.7) / 0.12), a.gone); if (a.wheel) { a.wheel.visible = land < 0.05; a.wheel.rotation.x = Math.sin(a.gone * 17) * 1.4; }
      a.hero.pose({ dt, speed: 0, aim, size: 0.98 * W.size * size, flash: a.flash, body: "fall", limp: 0, lean, lying: land > 0 ? 0.6 : 0, limbs });
      if (land > 0 && !a.hit) { a.hit = true; this.spot(x, road + 0.12, z); this.out.dust(this.v.x, this.v.z, 18, { y: this.v.y }); this.out.ring(this.v.x, this.v.z, 2.6, "#ffffff", 0.32, this.v.y); this.out.burst(this.v.x, this.v.y + 0.2, this.v.z, 10, a.key.split(" ")[0], { speed: 5, up: 3 }); tone("splat", mine ? 0.95 : 0.55); this.fx.shake(0.16); if (mine) this.feel.punch(0.25); if (a.wheel) this.out.burst(this.v.x, this.v.y + 0.4, this.v.z, 9, "#2a1f28", { speed: 6, up: 6 }); }
      if (slide > 0) { const k = a.skid, long = glide * 1.3 + 0.1; k.visible = true; k.position.set(x - dx * long * 0.5, 0.07 + this.rise(x - dx * long * 0.5), z - dy * long * 0.5); k.rotation.y = -Math.atan2(dy, dx); k.scale.x = long; (k.material as THREE.MeshBasicMaterial).opacity = 0.5; if (face1 < 1 && Math.random() < dt * 40) { this.spot(x + dx, 0.2 + hill, z + dy); this.out.dust(this.v.x, this.v.z, 1, { y: this.v.y, alpha: 0.7 }); } }
      a.crow.obj.visible = yank > 0; if (yank) { set(a.crow.obj, x, h + 1.7, z); a.crow.obj.rotation.y = 0; a.crow.update(now, 1); }
      const over = front && land <= 0 && x < this.state.long / 2 + 1.6; a.shadow.visible = land <= 0 || yank > 0 || hop < 1; if (over) a.shadow.position.set(x, 0.055, z); else set(a.shadow, x, 0.06 + hill, z); a.shadow.scale.setScalar(0.7 + e * 0.5); (a.shadow.material as THREE.MeshBasicMaterial).opacity = (0.2 + e * 0.35) * (1 - yank); a.mark.visible = false; return;
    }
    // What their face did to the road stays behind for a moment.
    if (a.skid.visible) { const m = a.skid.material as THREE.MeshBasicMaterial; a.skid.position.x -= this.moved; m.opacity -= dt * 0.5; a.skid.visible = m.opacity > 0.02; }
    if (a.wheel) { a.wheel.removeFromParent(); a.wheel = null; } root.scale.setScalar(1);
    const drop = p.up < W.dive ? 1 - p.up / W.dive : 0, come = smooth((W.hang - p.up) / 0.28), h = HANG * (1 - drop * drop) + (1 - come) * 5, m = a.mark.material as THREE.MeshBasicMaterial;
    a.x = o.x; a.y = o.y; root.position.set(o.x, h, o.y); root.quaternion.identity(); root.rotation.set(Math.sin(now * 5 + a.from.x) * 0.12, 0, Math.sin(now * 4) * 0.14); root.updateMatrixWorld(true);
    a.hero.pose({ dt, speed: 0, aim: o.aim, size: 0.98 * W.size, flash: 0, body: "fall", limp: drop ? 0 : 0.35, arms: "up" });
    a.crow.obj.visible = !drop; a.crow.obj.position.set(o.x, h + 1.95, o.y); a.crow.obj.rotation.y = -o.aim; a.crow.update(now, 1);
    a.shadow.visible = a.mark.visible = come > 0.5; a.shadow.position.set(o.x, 0.055, o.y); a.shadow.scale.setScalar(1.3); (a.shadow.material as THREE.MeshBasicMaterial).opacity = 0.5; a.mark.position.set(o.x, 0.065, o.y); a.mark.scale.setScalar(W.drop / 0.8 + Math.sin(now * 10) * 0.05); m.color.set(mine ? "#ffffff" : a.key.split(" ")[0]); m.opacity = mine ? 0.95 : 0.7;
  }
  /** The wheel goes round. A small swing is a small thing, and a full one takes everything that is loose. */
  private swung(way: number, power: number, wheel: number, state: BusState): void {
    const c = Math.cos(this.a), s = Math.sin(this.a), big = power * power; this.bus.kick(way, power); this.feel.hit(0.012 + big * 0.05); this.feel.kick(-s * way, c * way, 0.08 + big * 0.42); this.fx.shake(0.06 + big * 0.4);
    tone("gust", 0.3 + power * 0.6, 1.25 - power * 0.35); if (power > 0.6) { tone("land", 0.7, 0.75); this.junk.rain(state.long, state.wide, way, power); }
    const [x, y] = seatAt(wheel, state.long); for (const a of this.actors.values()) if (a.tug > 0.25 && Math.hypot(a.x - x, a.y - y) < 2.6) { a.cling = 0.12 + power * 0.16; a.clingWay = way; }
  }
  /** How much higher the road is at so many metres ahead than where the bus points. On a hill nobody may sink into it. */
  private rise(x: number): number { const P = this.land.path, X = this.along; return P.h(X + x) - P.h(X) - (x * (P.h(X + 5) - P.h(X - 5))) / 10; }
  private along = 0; private flip = new THREE.Matrix4(); private moved = 0;
  /** From the bus as a whole, which does not lean, to the world. */
  private spot(x: number, h: number, z: number): THREE.Vector3 { return this.bus.obj.localToWorld(this.v.set(x, h, z)); }
  /** On the edge of the bus, to laugh at whoever lies on the road. Whoever still hangs from a crow comes down first. */
  private gloat(a: Actor, p: Player, o: Place, n: number, state: BusState, W: Content["world"]["main"], dt: number, now: number): void {
    a.sunk += dt; const up = !p.alive && a.gone > 0, down = up ? near01(a.sunk / 0.38) : 1, t = Math.max(0, a.sunk - (up ? 0.45 : 0) - (a.shy % 0.3)), tx = state.long / 2 - 1.5 - Math.floor(n / 4) * 1.15, ty = ((n % 4) - 1.5) * state.wide * 0.21 * (n % 8 > 3 ? -0.85 : 1), k = smooth(t / 0.9), first = this.won >= 0 && p.place === 1, x = o.x + (tx - o.x) * k, y = o.y + (ty - o.y) * k, runs = k > 0.01 && k < 0.97, now2 = now + a.shy;
    if (up && down >= 1 && !a.was) { a.was = true; a.hero.act("land"); this.place(o.x, o.y, 0.1); this.fx.dust(this.v.x, this.v.z, 8, { y: this.v.y }); }
    a.wheel?.removeFromParent(); a.wheel = null; a.root.scale.setScalar(1); a.root.quaternion.identity(); a.root.position.set(x, 0.03 + (1 - down * down) * HANG + (runs || down < 1 ? 0 : Math.abs(Math.sin(now2 * 6.5)) * (first ? 0.35 : 0.1)), y); a.root.updateMatrixWorld(true); a.x = x; a.y = y; a.aim = 0;
    a.hero.pose({ dt, speed: runs ? Math.hypot(tx - o.x, ty - o.y) * 1.1 : 0, aim: runs ? Math.atan2(ty - o.y, tx - o.x) : 0, size: 0.98 * W.size, flash: 0, body: down < 1 ? "fall" : first ? "cheer" : "stand", lean: runs ? 0.2 : 0, limbs: runs || down < 1 || first ? null : laugh(now2) });
    a.crow.obj.visible = up && a.sunk < 0.7; if (a.crow.obj.visible) { a.crow.obj.position.set(o.x, HANG + 1.95 + a.sunk * a.sunk * 14, o.y); a.crow.update(now, 1); }
    a.mark.visible = a.skid.visible = false; a.shadow.visible = true; a.shadow.position.set(x, 0.055, y); a.shadow.scale.setScalar(0.85); (a.shadow.material as THREE.MeshBasicMaterial).opacity = 0.32;
  }
  private drawWind(power: number, dt: number): void {
    const m = this.wind.material as THREE.LineBasicMaterial; m.opacity += (power * 0.4 - m.opacity) * Math.min(1, dt * 7); this.wind.visible = m.opacity > 0.03; if (!this.wind.visible) return;
    const p = this.lines, L = this.state.long; this.wind.position.copy(this.mid); this.wind.rotation.y = -this.a;
    for (let i = 0; i < 24; i++) { const k = i * 6, v = this.speed * 1.9 + 9; let x = p[k] - v * dt; if (x < -L - 4 || !p[k + 1]) { x = L * 0.7 + Math.random() * 8; p[k + 1] = p[k + 4] = 0.6 + Math.random() * 4; p[k + 2] = p[k + 5] = (Math.random() - 0.5) * 13; } p[k] = x; p[k + 3] = x + 1.2 + v * 0.03; }
    this.wind.geometry.attributes.position.needsUpdate = true;
  }
  private party(): void { if (this.ending > 3) return; this.place(2, 0, 2.4); this.fx.confetti(this.v.x, this.v.y, this.v.z, 160); tone("horn", 0.6); }

  /** What happened, for eyes, ears and hands. */
  event(f: Fx): void {
    const mine = (id: string) => id === this.me, at = (x: number, y: number, h: number) => this.place(x, y, h), F = this.fx, col = (id: string) => { const p = this.state?.players.get(id); return p ? colorOf(p) : "#ffffff"; };
    if (!this.state) return; const self = this.state.players.get(this.me);
    switch (f.k) {
      case "ding": {
        if (f.button >= 0) { const [x, y] = buttonAt(f.button, this.state.long, this.state.wide, this.state.wheels.length); at(x, y, 1.2); F.ring(this.v.x, this.v.z, 3.4, "#ff6a44", 0.45, this.v.y); F.star(this.v.x, this.v.y + 0.3, this.v.z, 1.1, "#ffd98a"); F.glow(this.v.x, this.v.y, this.v.z, 4, "#ff7a50", 0.35); this.actors.get(f.id)?.hero.act("throw"); }
        tone("bell", 0.85); if (f.id) this.bus.shout = 1.3; this.feel.hit(f.id ? 0.07 : 0); F.shake(0.2); if (mine(f.id)) buzz(40); break;
      }
      case "brake": { let i = Math.floor(Math.random() * 4); for (const a of this.actors.values()) { a.slide = SLIDES[i++ % 4]; a.clawed = 0; } this.feel.hit(0.12); }
        this.feel.kick(Math.cos(this.a), Math.sin(this.a), f.last ? 0.75 : 0.55); F.shake(f.last ? 0.75 : 0.55); tone("brake", 0.8); this.feel.punch(0.15); break;
      case "swing": { const c = Math.cos(this.a), s = Math.sin(this.a); this.feel.kick(s * f.way, -c * f.way, 0.08 * f.power); F.shake(0.1 * f.power); tone("creak", 0.35 + f.power * 0.4, 1.15 - f.power * 0.3); if (mine(f.id)) buzz(20); break; }
      case "honk": tone("toot", mine(f.id) ? 0.7 : 0.5); break;
      case "seat": {
        const [x, y] = seatAt(f.wheel, this.state.long), a = this.actors.get(f.id); at(x, y, 0.9); if (a) a.flash = 1; F.star(this.v.x, this.v.y + 0.4, this.v.z, mine(f.id) || mine(f.from) ? 1 : 0.55); F.burst(this.v.x, this.v.y, this.v.z, f.from ? 18 : 8, col(f.id), { speed: 5, up: 5 });
        tone(f.from ? "yank" : "sit", mine(f.id) || mine(f.from) ? 0.95 : 0.6); this.feel.hit(f.from ? 0.08 : 0.03); if (mine(f.id)) { F.confetti(this.v.x, this.v.y + 0.5, this.v.z, 16); this.feel.punch(0.3); } if (mine(f.from)) { F.shake(0.5); buzz(90); } break;
      }
      case "splat": { at(f.x, f.y, 1); const c = Math.cos(this.a), s = Math.sin(this.a), near = mine(f.id) || f.by === this.me; this.feel.kick(-s * f.way, c * f.way, mine(f.id) ? 0.3 : 0.08); if (near) this.feel.hit(0.05); F.star(this.v.x, this.v.y - 0.5, this.v.z - 0.5, near ? 0.75 : 0.45, "#ffffff"); F.burst(this.v.x, this.v.y, this.v.z, 8, col(f.id), { speed: 4, up: 3 }); tone("splat", mine(f.id) ? 0.9 : near ? 0.55 : 0.35); if (mine(f.id)) F.shake(0.35); break; }
      case "stop": { const a = this.actors.get(f.id); if (a) { if (f.n) a.proud = 1.1; else a.sorry = 1; } break; }
      case "out": if (f.drove) this.drove.add(f.id); at(f.x, f.y, 0.8); F.burst(this.v.x, this.v.y, this.v.z, 8, col(f.id), { speed: 5, up: 3 }); tone("out", 0.4 + Math.min(4, f.n) * 0.12); F.shake(mine(f.id) ? 0.6 : 0.16); if (mine(f.id)) { this.feel.hit(0.1); buzz(120); } else if (f.by === this.me) this.feel.hit(0.05); break;
      case "shove": { const a = this.actors.get(f.to); this.actors.get(f.id)?.hero.act("throw"); a?.hero.act("hit"); if (a) { a.flash = 1; if (f.how === "drop") a.flat = 0.5; } at(f.x, f.y, 1); F.star(this.v.x, this.v.y, this.v.z, mine(f.id) || mine(f.to) ? 1 : 0.5); F.dust(this.v.x, this.v.z, 5, { y: this.v.y - 0.8 }); tone(f.how === "drop" ? "bowl" : "shove", mine(f.id) || mine(f.to) ? 0.95 : 0.4); if (mine(f.id) || mine(f.to)) { this.feel.hit(f.how === "drop" ? 0.09 : 0.07); this.feel.kick(Math.cos(f.a + this.a), Math.sin(f.a + this.a), 0.22); F.shake(0.25); buzz(35); } break; }
      case "lift": at(f.x, f.y, 0.5); F.dust(this.v.x, this.v.z, 4, { y: this.v.y - 0.4 }); tone("grab", mine(f.id) ? 0.9 : 0.25); break;
      case "cover": { at(...buttonAt(f.button, this.state.long, this.state.wide, this.state.wheels.length), 1.1); F.ring(this.v.x, this.v.z, 1.8, col(f.id), 0.3, this.v.y); tone("grab", mine(f.id) ? 0.9 : 0.5); if (mine(f.id)) buzz(25); break; }
      case "off": at(f.x, f.y, 1.2); F.burst(this.v.x, this.v.y, this.v.z, 12, "#ff6a44", { speed: 4, up: 4 }); tone("slip", mine(f.id) ? 0.9 : 0.5); break;
      case "gold": { const p = this.state.players.get(f.id); this.note = { text: `GOLD FOR ${(p?.name ?? "").toUpperCase().slice(0, 9)}`, left: 2.4, color: "#ffd34d" }; tone("king", mine(f.id) ? 0.9 : 0.5); break; }
      case "throw": { const a = this.actors.get(f.id); if (a) a.threw = 0; } tone("whiff", mine(f.id) ? 1 : 0.4); if (mine(f.id)) this.feel.kick(Math.cos((self?.aim ?? 0) + this.a), Math.sin((self?.aim ?? 0) + this.a), 0.12); break;
      case "bump": {
        const a = this.actors.get(f.to), near = mine(f.id) || mine(f.to); if (!f.thrown) { if (a) a.hero.act("hit"); at(f.x, f.y, 0.4); F.dust(this.v.x, this.v.z, 5, { y: this.v.y }); tone("bowl", mine(f.to) ? 0.5 : 0.12); if (mine(f.to)) F.shake(0.15); break; }
        if (a) { a.flash = 0.6; if (f.seat) a.header = true; else { a.ko = 0; a.koA = f.a; } } this.junk.burst(f.x, f.y, f.a); tone("quack", near || f.seat ? 0.6 : 0.3); if (f.gold) tone("king", 0.7); at(f.x, f.y, 0.9); F.star(this.v.x, this.v.y + 0.3, this.v.z, f.seat ? 1.3 : near ? 0.9 : 0.5); F.burst(this.v.x, this.v.y, this.v.z, f.seat ? 20 : 9, a ? col(f.to) : "#ffffff", { speed: 5, up: 4 });
        tone(f.seat ? "yank" : "bowl", near ? 0.95 : 0.4); if (near || f.seat) { this.feel.hit(0.09); this.feel.kick(Math.cos(f.a + this.a), Math.sin(f.a + this.a), 0.25); F.shake(near ? 0.3 : 0.15); } if (near) buzz(45); break;
      }
      case "grab": at(f.x, f.y, 1.2); tone("grab", mine(f.id) ? 0.7 : 0.2); break;
      case "slip": at(f.x, f.y, 1.4); F.burst(this.v.x, this.v.y, this.v.z, 8, "#9adcff", { speed: 2.5, up: 3, size: 0.07 }); if (mine(f.id)) tone("slip", 0.8); break;
      case "whiff": if (mine(f.id)) tone("whiff", 0.7); break;
      case "land": { const a = this.actors.get(f.id); if (a) a.hero.act("land"); at(f.x, f.y, 0.1); F.ring(this.v.x, this.v.z, 2.3, col(f.id), 0.4, this.v.y); F.dust(this.v.x, this.v.z, 14, { y: this.v.y }); tone("land", mine(f.id) ? 0.9 : 0.4); if (mine(f.id)) this.feel.punch(0.12); break; }
      case "points": if (mine(f.id)) tone("point", 0.5); break;
      case "hat": tone("hat", 0.5); break;
      case "stage": if (f.n) { tone("crack", 1); tone("horn", 0.6); F.shake(0.8); for (const s of [-1, 1]) for (const x of [-4, 0, 4]) { at(x, s * this.state.wide / 2, 0.3); F.burst(this.v.x, this.v.y, this.v.z, 6, "#d2413a", { speed: 5, up: 4 }); } } break;
      case "over": this.party(); break;
      case "ride": tone("horn", 0.6); break;
    }
  }
}
