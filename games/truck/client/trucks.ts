import * as THREE from "three";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { graphics, software } from "../../../core/client/device.ts";
import { ModernBody } from "../../../core/client/models.ts";
import { CLOTH, DARK, EYE, GLASS, HAT, SHELL, weld, type Welded } from "../../../core/client/weld.ts";
import { TRAILER, type Country } from "../country.ts";
import { rough, tame } from "../drive.ts";
import type { Car, Player, Trailer, TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { BODIES, BODY_NAMES, FRONT, GEAR, WHEEL, bodyOf, chassis, flatbed, helm, legs, littleCar, tyre, type Body, type BodyName } from "./bodies.ts";
import { Loads, type Mem } from "./loads.ts";
import { Fleet, type Lit } from "./shapes.ts";
import { yardColor } from "./world.ts";

/** Where a truck is drawn. */
export interface Spot { x: number; y: number; dir: number; tail: number; ox: number; oy: number; sway: number; v: number; steer: number; burn: boolean }
const MAX = 14, LIFT = 0.86;
/** Something heavy on something soft. */
export class Spring {
  x = 0; v = 0;
  constructor(private stiff: number, private calm: number) {}
  /** Steps of at most a sixtieth, so that a slow picture does not make it explode. */
  to(goal: number, dt: number): number { for (let left = Math.min(0.1, dt); left > 1e-6; left -= 1 / 60) { const h = Math.min(left, 1 / 60); this.v += ((goal - this.x) * this.stiff - this.v * this.calm) * h; this.x += this.v * h; } return this.x; }
}
export interface Driver {
  key: string; body: ModernBody; suit: Welded; bones: Record<string, THREE.Object3D>;
  /** What the truck looks like, and how its cabin stands on its springs. */
  kind: BodyName; roll: number; was: number; pull: number; lean: Spring; dive: Spring; rise: Spring; hop: number; turned: number; look: number;
  /** Seconds left of being happy, and of pulling the horn. */
  happy: number; hoot: number; brake: number; seen: Spot; far: number;
  /** Where the cabin is, for smoke, lamps and names. */ cab: THREE.Matrix4;
}
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), T = new THREE.Matrix4(), U = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), ax = new THREE.Vector3(), ay = new THREE.Vector3(), az = new THREE.Vector3(), am = new THREE.Matrix4();
/** Points an arm that way: x away from the body, y up, z forward. The elbow stays behind. */
function way(side: number, x: number, y: number, z: number, out: THREE.Quaternion): THREE.Quaternion {
  ay.set(x * side, y, z).normalize(); az.set(0, Math.max(0, ay.z) * 2, -1); az.addScaledVector(ay, -az.dot(ay)).normalize(); ax.crossVectors(ay, az);
  return out.setFromRotationMatrix(am.makeBasis(ax, ay, az));
}
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();

/** Everything that drives: trucks with whoever stands in them, trailers with what is on them, and the small cars. */
export class Trucks {
  readonly obj = new THREE.Group();
  readonly loads = new Loads();
  readonly drivers = new Map<string, Driver>();
  /** The last picture that a trailer was in, and what its load remembers. */
  readonly mems = new Map<string, Mem>();
  /** Looks from here. Close by everything has all its corners. */
  camera: THREE.Camera | null = null;
  touch = false;
  private bodies = {} as Record<BodyName, Fleet>; private gears: Record<string, Fleet> = {};
  private under = new Fleet(chassis, MAX); private helm = new Fleet(helm, MAX, { shadow: false, low: -9, high: -8 }); private bed = new Fleet(flatbed, 60); private legs = new Fleet(legs, 60, { shadow: false }); private wheel = new Fleet(tyre, MAX * 6 + 60 * 4, { low: -9, high: -8, far: 0.7 }); private car = new Fleet(littleCar, 40);
  private cars: { x: number; y: number; dir: number; hop: number }[] = [];
  private t = 0;
  constructor() {
    for (const k of BODY_NAMES) this.bodies[k] = new Fleet((m) => BODIES[k].build(m), MAX);
    for (const f of [...Object.values(this.bodies), this.under, this.helm, this.bed, this.legs, this.wheel, this.car]) this.obj.add(...f.meshes);
    this.obj.add(this.loads.obj);
  }
  private get all(): Fleet[] { return [...Object.values(this.bodies), ...Object.values(this.gears), this.under, this.helm, this.bed, this.legs, this.wheel, this.car]; }

  /** Stands on the land: a place, a direction, and how far apart the wheels are. */
  private stand(out: THREE.Matrix4, C: Country, x: number, y: number, a: number, ahead: number, behind: number, lean: number, pitch: number, up = 0): THREE.Matrix4 {
    const c = Math.cos(a), s = Math.sin(a), hf = C.height(x + c * ahead, y + s * ahead), hb = C.height(x - c * behind, y - s * behind), hr = C.height(x - s * 1.2, y + c * 1.2), hl = C.height(x + s * 1.2, y - c * 1.2), k = behind / (ahead + behind);
    X.set(c * (ahead + behind), hf - hb, s * (ahead + behind)).normalize();
    Z.set(-s * 2.4, (hr - hl) * 0.6, c * 2.4).normalize();
    Y.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y);
    out.makeBasis(X, Y, Z).setPosition(x, hb + (hf - hb) * k + up, y);
    if (lean) out.multiply(T.makeRotationX(lean));
    if (pitch) out.multiply(T.makeRotationZ(pitch));
    return out;
  }
  private bedAt = new THREE.Matrix4();
  private wheelAt(at: THREE.Matrix4, x: number, z: number, roll: number, steer: number, color: string, up = 0): void {
    M.copy(at).multiply(T.makeTranslation(x, WHEEL + up, z)); if (steer) M.multiply(T.makeRotationY(-steer)); M.multiply(T.makeRotationZ(-roll)); if (z < 0) M.multiply(T.makeRotationY(Math.PI)); this.wheel.put(M, color);
  }
  private trailer(C: Country, x: number, y: number, a: number, id: string, kind: string, sway: number, t: Trailer | undefined, d: Driver | null, v: number, color: string, lit: Lit, dt: number): void {
    const m = this.mem(id), bad = d && rough(C.ground(x - Math.cos(a) * 6, y - Math.sin(a) * 6), C) ? Math.min(1, Math.abs(v) / 14) : 0;
    m.lean.to(sway * 0.085, dt); m.bounce.to(bad ? Math.sin(this.t * 23) * 0.09 * bad : 0, dt); m.seen = this.t; m.v = v; m.pull = d?.pull ?? 0;
    const at = this.stand(this.bedAt, C, x, y, a, 0, TRAILER.axle, m.lean.x + m.bounce.x * 0.4, 0, Math.max(-0.12, m.bounce.x)), to = t ? yardColor(t.to) : "#ffffff";
    this.bed.put(at, color, lit, to);
    if (!d) this.legs.put(at);
    for (const x of [-6.2, -7.6]) for (const z of [1.02, -1.02]) this.wheelAt(at, x, z, d ? d.roll : 0, 0, color, -m.bounce.x);
    this.loads.put(kind, { at, sway, left: t?.left ?? 1, mood: t?.mood ?? 0, awake: t?.awake ?? 0, t: this.t, dt, held: !!d, mem: m, far: Math.hypot(at.elements[12] - Fleet.eye.x, at.elements[14] - Fleet.eye.z) });
  }
  mem(id: string): Mem {
    let m = this.mems.get(id);
    if (!m) this.mems.set(id, (m = { lean: new Spring(60, 5), bounce: new Spring(240, 12), a: new Spring(26, 3.2), b: new Spring(60, 5), c: new Spring(120, 9), spin: 0, up: 0, left: 1, seen: this.t, v: 0, pull: 0, seed: Math.abs(Math.sin(this.mems.size * 12.9 + id.length)) * 10, at: new THREE.Matrix4() }));
    return m;
  }

  update(state: TruckState, content: Content, C: Country, pos: (id: string, p: Player) => Spot, dt: number, seen: (x: number, y: number, r: number) => boolean): void {
    this.t += dt;
    if (this.camera) Fleet.eye.setFromMatrixPosition(this.camera.matrixWorld);
    Fleet.far = graphics === "low" || software ? 17 : this.touch ? 27 : 42;
    this.loads.set(content.loads);
    for (const [id, d] of this.drivers) if (!state.players.get(id)?.inGame) { this.drop(d); this.drivers.delete(id); }
    for (const [id, m] of this.mems) if (this.t - m.seen > 6 && !state.trailers.has(id)) this.mems.delete(id);
    const head = { night: 1.1, storm: 1, rush: 0.55 }[state.weather] ?? 0.7, blink = this.t % 0.7 < 0.38 ? 1 : 0;
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const s = pos(id, p), d = this.driver(id, p, content, s), b = d.body, B = BODIES[d.kind], soft = B.soft;
      d.roll += (s.v * dt) / WHEEL; d.seen = s; d.happy = Math.max(0, d.happy - dt); d.hoot = Math.max(0, d.hoot - dt);
      const pull = Math.max(-30, Math.min(30, (s.v - d.was) / Math.max(dt, 1e-3))); d.was = s.v; d.pull += (pull - d.pull) * (1 - Math.exp(-dt * 12));
      d.brake += ((d.pull < -3.5 && s.v > 0.3) || Math.abs(s.v) < 0.25 ? 1 - d.brake : -d.brake) * Math.min(1, dt * 16);
      d.far = Math.hypot(s.x - Fleet.eye.x, s.y - Fleet.eye.z);
      if (!seen(s.x, s.y, 16)) { b.obj.visible = false; continue; }
      // Heavy things lean outwards, dive when they brake and sit down when they pull up. The cabin does it later and more than the frame.
      const G = C.ground(s.x, s.y), bad = rough(G, C) ? Math.min(1, Math.abs(s.v) / 12) : 0, turn = Math.max(-1.3, Math.min(1.3, (p.yaw * s.v) / 15)), stun = p.stun > 0 ? Math.sin(this.t * 38) * 0.05 : 0, idle = Math.sin(this.t * 34 + s.x) * (Math.abs(s.v) < 1 ? 0.006 : 0.002);
      d.lean.to(-turn * 0.085 * soft + bad * Math.sin(d.roll * 1.7) * 0.05 * soft, dt); d.dive.to(d.pull * 0.0052 * soft + bad * Math.sin(d.roll * 2.3 + 1) * 0.02, dt); d.rise.to(bad * Math.sin(d.roll * 3.1) * 0.09, dt);
      const at = this.stand(M, C, s.x, s.y, s.dir, FRONT, 0.3, d.lean.x * 0.35 + stun, d.dive.x * 0.4, 0), color = colorOf(p), hazard = p.thief || p.stun > 0 ? blink : 0, slow = Math.abs(s.v) < 14 && Math.abs(s.steer) > 0.5 ? blink : 0;
      const lit: Lit = [0.3 + d.brake * 1.1, Math.max(hazard, s.steer < 0 ? slow : 0), Math.max(hazard, s.steer > 0 ? slow : 0), head * (p.burn ? 1.6 : 1), s.v < -0.3 ? 1.2 : 0];
      U.copy(at); this.under.put(U, color, lit);
      for (const z of [1, -1]) { for (const x of [0.62, -0.62]) this.wheelAt(U, x, z, d.roll, 0, color); this.wheelAt(U, FRONT, z, d.roll, s.steer * 0.55, color); }
      // The cabin turns around a point low between the wheels
      const cab = d.cab.copy(U).multiply(T.makeTranslation(2.4, 0.9 + Math.max(-0.1, d.rise.x) + idle, 0)).multiply(T.makeRotationX(d.lean.x)).multiply(T.makeRotationZ(d.dive.x)).multiply(T.makeTranslation(-2.4, -0.9, 0)), trim = trimOf(color);
      this.bodies[d.kind].put(cab, color, lit, trim);
      const g = this.gear(p.gear, B, d.kind); if (g) g.put(cab, color, lit, trim);
      const hx = B.seat + 0.92, hy = B.roof + 0.5; this.helm.put(U.copy(cab).multiply(T.makeTranslation(hx, hy, 0)).multiply(T.makeRotationZ(0.62)).multiply(T.makeRotationY(-s.steer * 2.1)), color, lit, trim);
      this.drive(id, p, s, d, B, state, dt);
      const t = p.trailer ? state.trailers.get(p.trailer) : undefined;
      if (p.tow) this.trailer(C, s.x + s.ox, s.y + s.oy, s.tail, p.trailer || id, p.tow, s.sway, t, d, s.v, color, lit, dt);
    }
    for (const [id, t] of state.trailers) if (!t.by && seen(t.x, t.y, 12)) this.trailer(C, t.x, t.y, t.a, id, t.kind, 0, t, null, 0, "#9aa0b2", PARKED, dt);
    this.smallCars(state.cars, C, dt, seen);
    this.loads.end();
    for (const f of this.all) f.end();
  }

  /** The driver stands in the hatch with both hands on the wheel, turns around to back up, and shows what happens. */
  private drive(id: string, p: Player, s: Spot, d: Driver, B: Body, state: TruckState, dt: number): void {
    const b = d.body, back = s.v < -0.35 && !!p.tow, won = state.phase === "results" && p.place === 1, flail = p.stun > 0, happy = d.happy > 0 || won, near = d.far < 60;
    b.obj.visible = d.far < 150; if (!b.obj.visible) return;
    d.suit.simple(d.far > (software ? 0 : this.touch ? 14 : 22));
    d.turned += ((back ? 1 : 0) - d.turned) * (1 - Math.exp(-dt * 7));
    const face = d.turned * (Math.PI - 0.35);
    b.pose({ dt: near ? dt : dt * 0.99, vx: 0, vy: 0, aim: face, dashing: false, dashDir: 0, fall: 0, flash: 0, kick: 0, reloading: false, bare: true, cheer: happy, size: 1.5 });
    // Looks into the bend, at a thief, or at what it carries when that wakes up.
    const thief = p.thief ? state.players.get(p.thief) : undefined, t = p.trailer ? state.trailers.get(p.trailer) : undefined, want = thief ? tame(Math.atan2(thief.y - s.y, thief.x - s.x) - s.dir) : t && t.awake > 0 && !back ? 2.2 * Math.sign(Math.sin(this.t * 1.3)) : back ? Math.sin(this.t * 1.7) * 0.4 : s.steer * 0.7;
    d.look += (Math.max(-1.5, Math.min(1.5, want)) - d.look) * (1 - Math.exp(-dt * 9));
    const { bones } = d;
    if (near && !happy) {
      if (bones.head) bones.head.quaternion.premultiply(Q.setFromAxisAngle(UP, -d.look));
      if (bones.spine) bones.spine.quaternion.premultiply(Q.setFromAxisAngle(Z.set(0, 0, 1), Math.max(-0.3, Math.min(0.3, d.lean.x * -1.2)) * (1 - d.turned)));
      for (const [n, k] of [["l", 1], ["r", -1]] as const) {
        const up = bones[`upperarm${n}`], low = bones[`lowerarm${n}`]; if (!up || !low) continue;
        const w = Math.sin(this.t * 11 + k), beck = Math.sin(this.t * 7);
        if (flail) { way(k, 0.7, 0.7 + w * 0.5, 0.2, q1); way(k, 0.3 + w * 0.6, 0.9, 0.2, q2); }
        else if (d.turned > 0.5) { way(k, 0.45, -0.05, 0.8, q1); way(k, 0.05, 0.75 + beck * 0.5, 0.55 - beck * 0.5, q2); }
        else if (d.hoot > 0 && k < 0) { const pull = Math.sin(d.hoot * 16) * 0.2; way(k, 0.35, 1, 0.1, q1); way(k, 0.1, 1, 0.2 + pull, q2); }
        else if (p.burn && k > 0) { way(k, 0.5, 0.9, 0.1, q1); way(k, 0.3 + w * 0.5, 1, 0, q2); }
        else { const tip = s.steer * k * 0.42; way(k, 0.5, -0.12 + tip, 0.85, q1); way(k, -0.3, 0.12 + tip * 0.8, 0.95, q2); }
        up.quaternion.copy(q1); low.quaternion.copy(q1.invert().multiply(q2));
      }
    }
    b.obj.matrixAutoUpdate = false; b.obj.matrix.copy(d.cab).multiply(T.makeTranslation(B.seat, B.roof - LIFT + (happy ? 0.25 + Math.abs(Math.sin(this.t * 9)) * 0.3 : 0), 0)); b.obj.matrixWorldNeedsUpdate = true; void id;
  }
  /** Parts from the shop are only made when somebody has them. Some look different on another cabin. */
  private gear(id: string, B: Body, kind: BodyName): Fleet | null {
    const make = GEAR[id]; if (!make) return null;
    const key = `${id} ${id === "luck" || id === "engine" ? kind : ""}`; let f = this.gears[key];
    if (!f) { f = this.gears[key] = new Fleet((m) => make(m, B), MAX); this.obj.add(...f.meshes); }
    return f;
  }
  private smallCars(cars: Iterable<Car>, C: Country, dt: number, seen: (x: number, y: number, r: number) => boolean): void {
    let n = 0;
    for (const c of cars) {
      let s = this.cars[n];
      if (!s) this.cars[n] = s = { x: c.x, y: c.y, dir: c.dir, hop: 0 };
      const far = Math.hypot(c.x - s.x, c.y - s.y), k = far > 14 ? 1 : 1 - Math.exp(-dt * 14);
      s.x += (c.x - s.x) * k; s.y += (c.y - s.y) * k; s.dir += (c.dir - s.dir) * (far > 14 ? 1 : k);
      s.hop = c.dizzy > 1.3 ? Math.sin(((2.2 - c.dizzy) / 0.9) * Math.PI) * 1.9 : 0;
      if (seen(s.x, s.y, 4)) this.car.put(this.stand(M, C, s.x, s.y, s.dir, 1.1, 1.1, c.dizzy > 0 ? Math.sin(this.t * 14) * 0.2 : 0, s.hop * 0.25, Math.max(0, s.hop)), CAR_COLORS[n % CAR_COLORS.length], c.dizzy > 0 ? DIZZY : DRIVING);
      n++;
    }
    this.cars.length = n;
  }
  /** Something nice happened to somebody, or somebody pulls the horn. */
  cheer(id: string, seconds: number): void { const d = this.drivers.get(id); if (d) d.happy = Math.max(d.happy, seconds); }
  hoot(id: string): void { const d = this.drivers.get(id); if (d) { d.hoot = 0.6; d.rise.v += 1.6; } }
  /** A blow: the cabin jumps on its springs. `side` is where it comes from, -1 to 1. */
  knock(id: string, hard: number, side = 0): void { const d = this.drivers.get(id); if (d) { d.rise.v += Math.min(2.6, 0.6 + hard * 0.12); d.lean.v += side * Math.min(2, hard * 0.12); d.dive.v -= Math.min(1.6, hard * 0.08); } }

  private driver(id: string, p: Player, content: Content, s: Spot): Driver {
    const skin = skinOf(content, p), kind = bodyOf(p), key = colorOf(p) + JSON.stringify(skin), was = this.drivers.get(id);
    if (was?.key === key) { was.kind = kind; return was; }
    if (was) this.drop(was);
    const body = new ModernBody(colorOf(p), skin), bones: Record<string, THREE.Object3D> = {};
    body.obj.traverse((o) => { bones[o.name] = o; });
    const suit = weld(body.obj, (part) => {
      const m = part.material as THREE.MeshStandardMaterial, c = m.color.getHexString();
      if (part instanceof THREE.SkinnedMesh) return CLOTH;
      if (m.emissive?.getHexString() === "dff6ff") return EYE;
      return c === "0b0e1a" ? GLASS : c === "262d42" ? DARK : m.map || m.side === THREE.DoubleSide || c === "ffffff" ? HAT : SHELL;
    }, { own: colorOf(p) });
    const d: Driver = { key, body, suit, bones, kind, roll: was?.roll ?? 0, was: s.v, pull: 0, lean: new Spring(70, 7), dive: new Spring(80, 7.5), rise: new Spring(190, 11), hop: 0, turned: 0, look: 0, happy: 0, hoot: 0, brake: 1, seen: s, far: 0, cab: new THREE.Matrix4() };
    this.drivers.set(id, d); this.obj.add(body.obj);
    return d;
  }
  private drop(d: Driver): void { this.obj.remove(d.body.obj); d.suit.dispose(); d.body.dispose(); }
}
const PARKED: Lit = [0.35, 0, 0, 0, 0], DRIVING: Lit = [0.5, 0, 0, 0.9, 0], DIZZY: Lit = [1.2, 1, 1, 0.9, 0], CAR_COLORS = ["#f2c14e", "#e4572e", "#5fa8d3", "#8bc34a", "#f3efe4", "#b57edc", "#ff8fab"];
const trims = new Map<string, string>();
/** The second colour of a truck: cream, or dark on a truck that is light itself. */
function trimOf(color: string): string { let t = trims.get(color); if (!t) { const c = new THREE.Color(color), l = c.r * 0.3 + c.g * 0.6 + c.b * 0.1; trims.set(color, (t = l > 0.62 ? "#3b4a7a" : "#fff1dc")); } return t; }
export { tame, type Trailer };
