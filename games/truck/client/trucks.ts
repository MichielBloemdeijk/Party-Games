import * as THREE from "three";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { graphics, software } from "../../../core/client/device.ts";
import { TRAILER, type Country } from "../country.ts";
import { rough, tame } from "../drive.ts";
import type { Car, Player, Trailer, TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import type { Tow } from "./arrive.ts";
import { BODIES, BODY_NAMES, FRONT, GEAR, WHEEL, bodyOf, chassis, cushion, flatbed, helm, legs, littleCar, pennant, tyre, type Body, type BodyName } from "./bodies.ts";
import { Company } from "./company.ts";
import { Loads, MID, tallOf, type Mem } from "./loads.ts";
import { Person } from "./people.ts";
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
  key: string; who: Person;
  /** What the truck looks like, and how its cabin stands on its springs. */
  kind: BodyName; roll: number; was: number; pull: number; lean: Spring; dive: Spring; rise: Spring; hop: number; turned: number; look: number;
  /** Seconds left of being happy, of pulling the horn, of a thumb up and of a fist. */
  happy: number; hoot: number; thumb: number; fist: number;
  /** Pulled aside by a rope, -1 to 1. */ pulled: number; /** One pull on the rope after the other, 0 to 1. */ yank: number; /** Seconds that somebody who was shaken off still swings. */ daze: number; brake: number; seen: Spot; far: number;
  /** Where the cabin is, for smoke, lamps and names. */ cab: THREE.Matrix4;
}
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), T = new THREE.Matrix4(), U = new THREE.Matrix4();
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
  /** How dark and how wet it is, 0 to 1. */ night = 0; wet = 0;
  /** Where trailers stand that nobody pulls. */ readonly parked: { x: number; y: number; a: number }[] = [];
  private bodies = {} as Record<BodyName, Fleet>; private parts: Record<string, Fleet> = {};
  private under = new Fleet(chassis, MAX); private helm = new Fleet(helm, MAX, { shadow: false, low: -9, high: -8 }); private bed = new Fleet(flatbed, 60); private legs = new Fleet(legs, 60, { shadow: false }); private wheel = new Fleet(tyre, MAX * 6 + 60 * 4, { low: -9, high: -8, far: 0.7 }); private car = new Fleet(littleCar, 40); private pillow = new Fleet(cushion, MAX); private flag = new Fleet(pennant, 60, { low: -9, high: -8, shadow: false, look: { side: THREE.DoubleSide } }); private white = new Fleet((m) => m.of([0.7, 0, 0, 0]).hoop("#fffaf0", 0, 0, 0.225, 0.44, 0.055, [0, 0, 0], 18), MAX * 10, { shadow: false, low: -9, high: -8, far: 0.6 });
  private cars: { x: number; y: number; dir: number; hop: number }[] = [];
  private t = 0;
  get time(): number { return this.t; }
  /** Who pulled what, and where it was in the last picture. */ readonly tows = new Map<string, Tow>();
  /** More to draw before everything is sent to the screen: what stays for a moment after it is gone. */ after: (dt: number, seen: (x: number, y: number, r: number) => boolean) => void = () => {};
  farOf(x: number, y: number): number { return Math.hypot(x - Fleet.eye.x, y - Fleet.eye.z); }
  /** A trailer that is not in the game any more. `kind` is what is still on it, if anything, and `roll` how far its wheels went. */
  loose(C: Country, x: number, y: number, a: number, id: string, color: string, roll: number, dt: number, kind = "", size = 1, left = 0): void {
    const m = this.mem(id), at = this.stand(this.bedAt, C, x, y, a, 0, TRAILER.axle, m.lean.x, 0, Math.max(-0.12, m.bounce.x)); if (size !== 1) at.multiply(T.makeTranslation(MID, 0, 0)).multiply(T.makeScale(size, size, size)).multiply(T.makeTranslation(-MID, 0, 0));
    m.seen = this.t; this.bed.put(at, color, PARKED, color); this.legs.put(at);
    for (const x of [-6.2, -7.6]) for (const z of [1.02, -1.02]) this.wheelAt(at, x, z, roll / WHEEL, 0, color, -m.bounce.x);
    if (kind) { m.left = left; this.loads.put(kind, { at, sway: 0, left, mood: 0, awake: 0, t: this.t, dt, held: false, mem: m, far: this.farOf(x, y) }); }
  }
  /** What everybody has from the shop. */ readonly gears = new Map<string, string>();
  private company = new Company();
  constructor() {
    for (const k of BODY_NAMES) this.bodies[k] = new Fleet((m) => BODIES[k].build(m), MAX);
    for (const f of [...Object.values(this.bodies), this.under, this.helm, this.bed, this.legs, this.wheel, this.car, this.pillow, this.flag, this.white]) this.obj.add(...f.meshes);
    this.obj.add(this.loads.obj, this.company.obj);
  }
  private get all(): Fleet[] { return [...Object.values(this.bodies), ...Object.values(this.parts), this.under, this.helm, this.bed, this.legs, this.wheel, this.car, this.pillow, this.flag, this.white]; }

  /** Stands on the land: a place, a direction, and how far apart the wheels are. */
  stand(out: THREE.Matrix4, C: Country, x: number, y: number, a: number, ahead: number, behind: number, lean: number, pitch: number, up = 0): THREE.Matrix4 {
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
  private wheelAt(at: THREE.Matrix4, x: number, z: number, roll: number, steer: number, color: string, up = 0, white = false): void {
    M.copy(at).multiply(T.makeTranslation(x, WHEEL + up, z)); if (steer) M.multiply(T.makeRotationY(-steer)); M.multiply(T.makeRotationZ(-roll)); if (z < 0) M.multiply(T.makeRotationY(Math.PI)); this.wheel.put(M, color); if (white) this.white.put(M);
  }
  private trailer(C: Country, x: number, y: number, a: number, id: string, kind: string, sway: number, t: Trailer | undefined, d: Driver | null, v: number, color: string, lit: Lit, dt: number, gear = ""): void {
    const m = this.mem(id), bad = d && rough(C.ground(x - Math.cos(a) * 6, y - Math.sin(a) * 6), C) ? Math.min(1, Math.abs(v) / 14) : 0;
    // Taken by somebody: it does not jump over, it is pulled. A parked one lifts its nose and rolls, a stolen one swings too far and comes back.
    const who = d ? d.key + d.kind : ""; if (d && who !== m.who && this.t - m.seen < 0.15) { let da = m.dir - a; x = d.seen.x; y = d.seen.y; da = Math.atan2(Math.sin(da), Math.cos(da)); m.over = { x: m.x - x, y: m.y - y, a: da, t: 0, long: m.who ? 0.42 : HITCH, back: !!m.who }; } m.who = who;
    let nose = 0;
    if (m.over) {
      const o = m.over; o.t += dt; if (d) { x = d.seen.x; y = d.seen.y; } const k = Math.min(1, o.t / o.long), s = k - 1, f = o.back ? 1 + 2.7 * s * s * s + 1.7 * s * s : k * k * (0.4 + 0.6 * k), g = 1 - f; if (Math.hypot(o.x, o.y) > 12 || k >= 1) m.over = null; else { x += o.x * g; y += o.y * g; a += o.a * g; nose = Math.sin(Math.min(1, k * 1.25) * Math.PI) * (o.back ? 0.05 : 0.075); }
    }
    m.x = x; m.y = y; m.dir = a;
    const tugged = d?.pulled ?? 0; sway += tugged * 0.5 + Math.sin(this.t * 47) * 0.16 * Math.abs(tugged);
    m.pitch.to(d ? Math.max(-0.05, Math.min(0.055, d.pull * 0.0042)) : 0, dt); nose += m.pitch.x;
    m.lean.to(sway * 0.085, dt); m.bounce.to(bad ? Math.sin(this.t * 23) * 0.09 * bad : 0, dt); m.seen = this.t; m.v = v; m.pull = d?.pull ?? 0;
    const at = this.stand(this.bedAt, C, x, y, a, 0, TRAILER.axle, m.lean.x + m.bounce.x * 0.4, 0, Math.max(-0.12, m.bounce.x)), to = t ? yardColor(t.to) : "#ffffff";
    if (nose) at.multiply(T.makeTranslation(-TRAILER.axle, 0, 0)).multiply(T.makeRotationZ(nose)).multiply(T.makeTranslation(TRAILER.axle, 0, 0));
    this.bed.put(at, color, lit, to);
    if (!d) this.legs.put(at);
    for (const x of [-6.2, -7.6]) for (const z of [1.02, -1.02]) this.wheelAt(at, x, z, d ? d.roll : 0, 0, color, -m.bounce.x, gear === "tyres");
    if (gear === "pillow") this.pillow.put(at);
    for (let i = 0; t && i < Math.min(5, t.steals); i++) this.flag.put(M.copy(at).multiply(T.makeTranslation(TRAILER.nose - 0.1, 2.72 + i * 0.46, 1.2)).multiply(T.makeRotationY(Math.sin(this.t * 9 + i) * 0.35)));
    this.loads.put(kind, { at, sway, left: t?.left ?? 1, mood: t?.mood ?? 0, awake: t?.awake ?? 0, t: this.t, dt, held: !!d, mem: m, far: Math.hypot(at.elements[12] - Fleet.eye.x, at.elements[14] - Fleet.eye.z) });
  }
  mem(id: string): Mem {
    let m = this.mems.get(id);
    if (!m) this.mems.set(id, (m = { lean: new Spring(60, 5), bounce: new Spring(240, 12), a: new Spring(26, 3.2), b: new Spring(60, 5), c: new Spring(120, 9), spin: 0, up: 0, left: 1, hot: false, seen: this.t, v: 0, pull: 0, seed: Math.abs(Math.sin(this.mems.size * 12.9 + id.length)) * 10, at: new THREE.Matrix4(), who: "", x: 0, y: 0, dir: 0, pitch: new Spring(70, 6), over: null }));
    return m;
  }

  update(state: TruckState, content: Content, C: Country, pos: (id: string, p: Player) => Spot, dt: number, seen: (x: number, y: number, r: number) => boolean): void {
    this.t += dt;
    if (this.camera) Fleet.eye.setFromMatrixPosition(this.camera.matrixWorld);
    Fleet.far = graphics === "low" || software ? 17 : this.touch ? 27 : 34;
    this.loads.set(content.loads);
    for (const [id, d] of this.drivers) if (!state.players.get(id)?.inGame) { this.drop(d); this.drivers.delete(id); }
    for (const [id, m] of this.mems) if (this.t - m.seen > 6 && !state.trailers.has(id)) this.mems.delete(id);
    const head = 0.6 + 0.5 * Math.max(this.night, this.wet), blink = this.t % 0.7 < 0.38 ? 1 : 0;
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      // What you choose in the break is on your truck at once.
      const gear = (state.stage === "rest" && p.picked ? state.shop[p.picked - 1] : "") || p.gear; this.gears.set(id, gear); const s = pos(id, p), d = this.driver(id, p, content, s), B = BODIES[d.kind], soft = B.soft;
      d.roll += (s.v * dt) / WHEEL; d.seen = s; d.happy = Math.max(0, d.happy - dt); d.hoot = Math.max(0, d.hoot - dt); d.thumb = Math.max(0, d.thumb - dt); d.fist = Math.max(0, d.fist - dt);
      // A rope between two trucks pulls both of them over.
      const other = p.thief ? p.thief : p.tug > 0 && !p.trailer ? p.what : "", o = other ? this.drivers.get(other)?.seen : undefined, hard = p.thief ? state.players.get(p.thief)?.tug ?? 0 : p.tug, aside = o ? Math.sign((o.y - s.y) * Math.cos(s.dir) - (o.x - s.x) * Math.sin(s.dir)) * (0.35 + 0.65 * hard) : 0;
      d.pulled += (aside - d.pulled) * (1 - Math.exp(-dt * 9)); d.daze = Math.max(0, d.daze - dt);
      // The thief pulls and the other one pulls back, turn by turn, faster and faster.
      const beat = Math.sin(this.t * (9 + 6 * hard) + (p.thief ? Math.PI : 0)); d.yank = o ? Math.max(0, beat) ** 2 : d.yank * Math.exp(-dt * 12); 
      const pull = Math.max(-30, Math.min(30, (s.v - d.was) / Math.max(dt, 1e-3))); d.was = s.v; d.pull += (pull - d.pull) * (1 - Math.exp(-dt * 12));
      d.brake += ((d.pull < -3.5 && s.v > 0.3) || Math.abs(s.v) < 0.25 ? 1 - d.brake : -d.brake) * Math.min(1, dt * 16);
      d.far = Math.hypot(s.x - Fleet.eye.x, s.y - Fleet.eye.z);
      if (!seen(s.x, s.y, 16)) { d.who.body.obj.visible = false; continue; }
      // Heavy things lean outwards, dive when they brake and sit down when they pull up. The cabin does it later and more than the frame.
      const G = C.ground(s.x, s.y), bad = rough(G, C) ? Math.min(1, Math.abs(s.v) / 12) : 0, turn = Math.max(-1.3, Math.min(1.3, (p.yaw * s.v) / 15)), stun = p.stun > 0 ? Math.sin(this.t * 38) * 0.05 : 0, idle = Math.sin(this.t * 34 + s.x) * (Math.abs(s.v) < 1 ? 0.006 : 0.002);
      d.lean.to(-turn * 0.24 * soft + d.pulled * (0.1 + d.yank * 0.13) + Math.sin(d.daze * 21) * 0.2 * Math.min(1, d.daze * 1.6) + bad * Math.sin(d.roll * 1.7) * 0.05 * soft, dt); d.dive.to(Math.max(-0.13, Math.min(0.17, d.pull * 0.0112 * soft + (p.burn ? 0.075 : 0))) + bad * Math.sin(d.roll * 2.3 + 1) * 0.02, dt); d.rise.to(bad * Math.sin(d.roll * 3.1) * 0.09, dt);
      const at = this.stand(M, C, s.x, s.y, s.dir, FRONT, 0.3, d.lean.x * 0.35 + stun, d.dive.x * 0.4, 0), color = colorOf(p), hazard = p.thief || p.stun > 0 ? blink : 0, slow = Math.abs(s.v) < 14 && Math.abs(s.steer) > 0.5 ? blink : 0;
      const lit: Lit = [0.3 + d.brake * 1.1, Math.max(hazard, s.steer < 0 ? slow : 0), Math.max(hazard, s.steer > 0 ? slow : 0), head * (p.burn ? 1.6 : 1), s.v < -0.3 ? 1.2 : 0];
      U.copy(at); this.under.put(U, color, lit);
      for (const z of [1, -1]) { for (const x of [0.62, -0.62]) this.wheelAt(U, x, z, d.roll, 0, color, 0, gear === "tyres"); this.wheelAt(U, FRONT, z, d.roll, s.steer * 0.55, color, 0, gear === "tyres"); }
      // The cabin turns around a point low between the wheels
      const cab = d.cab.copy(U).multiply(T.makeTranslation(2.4, 0.9 + Math.max(-0.1, d.rise.x) + idle, 0)).multiply(T.makeRotationX(d.lean.x)).multiply(T.makeRotationZ(d.dive.x)).multiply(T.makeTranslation(-2.4, -0.9, 0)), trim = trimOf(color);
      this.bodies[d.kind].put(cab, color, lit, trim);
      const g = this.gear(gear, B, d.kind); if (g) g.put(cab, color, lit, trim);
      const hx = B.seat + 0.84, hy = B.roof + 0.5; this.helm.put(U.copy(cab).multiply(T.makeTranslation(hx, hy, 0)).multiply(T.makeRotationZ(0.62)).multiply(T.makeRotationY(-s.steer * 2.1)), color, lit, trim);
      this.drive(id, p, s, d, B, state, dt);
      const t = p.trailer ? state.trailers.get(p.trailer) : undefined;
      if (p.tow) this.trailer(C, s.x + s.ox, s.y + s.oy, s.tail, p.trailer || id, p.tow, s.sway, t, d, s.v, color, lit, dt, gear);
      if (p.tow && p.trailer) { let w = this.tows.get(id); if (!w) this.tows.set(id, (w = { x: 0, y: 0, a: 0, id: "", kind: "", left: 1, seen: 0 })); w.x = s.x + s.ox; w.y = s.y + s.oy; w.a = s.tail; w.id = p.trailer; w.kind = p.tow; w.left = t?.left ?? 1; w.seen = this.t; }
    }
    this.parked.length = 0; for (const t of state.trailers.values()) if (!t.by) this.parked.push(t);
    for (const [id, t] of state.trailers) if (!t.by && seen(t.x, t.y, 12)) this.trailer(C, t.x, t.y, t.a, id, t.kind, 0, t, null, 0, "#9aa0b2", PARKED, dt);
    this.smallCars(state.cars, C, dt, seen); this.company.update(state, content, C, this.drivers, dt, seen);
    this.after(dt, seen);
    this.loads.end();
    for (const f of this.all) f.end();
  }

  /** The driver stands in the hatch with both hands on the wheel, turns around to back up, and shows what happens. */
  private drive(id: string, p: Player, s: Spot, d: Driver, B: Body, state: TruckState, dt: number): void {
    const { body: b, suit } = d.who, rope = p.tug > 0 && !!p.what && !p.trailer, near0 = d.pulled > 0 ? -1 : 1, back = s.v < -0.35 && !!p.tow, won = state.phase === "results" && p.place === 1, flail = p.stun > 0 || d.daze > 0, happy = d.happy > 0 || won, near = d.far < 60;
    b.obj.visible = d.far < 150; if (!b.obj.visible) return;
    suit.simple(d.far > (software ? 0 : this.touch ? 14 : 22));
    d.turned += ((back ? 1 : 0) - d.turned) * (1 - Math.exp(-dt * 7));
    const face = d.turned * (Math.PI - 0.35);
    d.who.stand(dt, face, happy);
    // Looks into the bend, at a thief, or at what it carries when that wakes up.
    const thief = p.thief ? state.players.get(p.thief) : undefined, t = p.trailer ? state.trailers.get(p.trailer) : undefined, want = thief ? tame(Math.atan2(thief.y - s.y, thief.x - s.x) - s.dir) : t && t.awake > 0 && !back ? 2.2 * Math.sign(Math.sin(this.t * 1.3)) : back ? Math.sin(this.t * 1.7) * 0.4 : s.steer * 0.7;
    d.look += (Math.max(-1.5, Math.min(1.5, want)) - d.look) * (1 - Math.exp(-dt * 9));
    if (near && !happy) {
      d.who.turn("spine", 1, 0, 0, Math.max(-0.3, Math.min(0.45, -d.dive.x * 2.6)) * (1 - d.turned));
      d.who.turn("spine", 0, 0, 1, (rope ? d.pulled * (0.35 - d.yank * 0.75) : Math.max(-0.3, Math.min(0.3, d.lean.x * 1.4 - s.steer * 0.12))) * (1 - d.turned)); d.who.turn("head", 0, 1, 0, -d.look);
      for (const k of [1, -1] as const) {
        const w = Math.sin(this.t * 11 + k), beck = Math.sin(this.t * 7), wave = Math.sin(this.t * 21);
        if (flail) d.who.arm(k, [1, 0.3 + w * 0.4, 0.1], [1, 0.8 + w * 0.9, 0.1]);
        // Hanging out of the window with both hands on the rope. Whoever is robbed hits the wheel and shakes a fist.
        else if (rope) d.who.arm(k, k === near0 ? [1, 0.25 + d.yank * 0.25, -0.15 - d.yank * 0.3] : [-0.55, 0.3, 0.75 - d.yank * 0.5], k === near0 ? [1 - d.yank * 1.3, 0.3 + d.yank * 0.5, -0.2] : [-1, 0.2 + d.yank * 0.5, 0.3]);
        else if (p.thief) d.who.arm(k, k === near0 ? [1, 0.75, 0] : [0.5, 0.2 + d.yank * 0.6, 0.8], k === near0 ? [0.35 + wave * 0.6, 1, -0.1] : [-0.2, -0.3 + d.yank * 1.2, 0.95]);
        // A goose on your head: both hands up, and it does not help
        else if (p.goose > 0) d.who.arm(k, [1, 0.6 + w * 0.2, 0.1], [0.5 + w * 0.5, 1, 0.1]);
        else if (d.fist > 0 && k > 0) d.who.arm(k, [0.8, 0.7, 0.3], [0.2 + Math.sin(this.t * 19) * 0.5, 1, 0.4]);
        else if (d.thumb > 0 && k > 0) d.who.arm(k, [1, 0.35, -0.1], [0.25, 1, -0.2]);
        else if (d.turned > 0.5) d.who.arm(k, [0.45, -0.05, 0.8], [0.05, 0.75 + beck * 0.5, 0.55 - beck * 0.5]);
        else if (d.hoot > 0 && k < 0) d.who.arm(k, [1, 0.6, 0.2], [0.5, 1, 0.2 + Math.sin(d.hoot * 16) * 0.3]);
        else if (p.burn && k > 0) d.who.arm(k, [1, 0.5, 0.1], [0.7 + w * 0.5, 1, 0]);
        else { const tip = s.steer * k * 0.42; d.who.arm(k, [0.5, -0.12 + tip, 0.85], [-0.3, 0.12 + tip * 0.8, 0.95]); }
      }
    }
    // Halfway out of the cab, towards what they want.
    const out = d.pulled * (rope ? 0.95 - d.yank * 0.6 : 0.35), swing = Math.sin(d.daze * 21) * 0.5 * Math.min(1, d.daze * 1.6);
    d.who.at(M.copy(d.cab).multiply(T.makeTranslation(B.seat, B.roof - LIFT + (happy ? 0.25 + Math.abs(Math.sin(this.t * 9)) * 0.3 : 0) + Math.abs(out) * 0.35, out * 0.8)).multiply(T.makeRotationX(out * 0.75 + swing))); void id;
  }
  /** Parts from the shop are only made when somebody has them. Some look different on another cabin. */
  private gear(id: string, B: Body, kind: BodyName): Fleet | null {
    const make = GEAR[id]; if (!make) return null;
    const key = `${id} ${id === "luck" || id === "engine" ? kind : ""}`; let f = this.parts[key];
    if (!f) { f = this.parts[key] = new Fleet((m) => make(m, B), MAX); this.obj.add(...f.meshes); }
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
  /** How much of the cab somebody's load hides. */
  tall(state: TruckState, p: Player): number { const t = p.trailer ? state.trailers.get(p.trailer) : undefined; return p.tow ? tallOf(this.loads.looks(p.tow), t?.left ?? 1, t?.awake ?? 0) : 0; }
  /** Something nice happened to somebody, or somebody pulls the horn. */
  cheer(id: string, seconds: number): void { const d = this.drivers.get(id); if (d) d.happy = Math.max(d.happy, seconds); }
  /** A thumb up, because it holds. */ thumb(id: string): void { const d = this.drivers.get(id); if (d) d.thumb = 0.9; }
  /** Shaken off: the whole cab swings, and both arms with it. */ daze(id: string): void { const d = this.drivers.get(id); if (d) d.daze = 0.75; }
  /** Somebody took it. */ fist(id: string): void { const d = this.drivers.get(id); if (d) d.fist = 1.5; }
  /** What it carries feels the blow too. */ jolt(id: string, hard: number): void { const w = this.tows.get(id), m = w && this.mems.get(w.id); if (m) { m.bounce.v += hard; m.a.v += hard * 2.2; m.b.v += hard * 2.6; m.c.v += hard * 1.2; m.pitch.v -= hard * 0.35; } }
  hoot(id: string): void { const d = this.drivers.get(id); if (d) { d.hoot = 0.6; d.rise.v += 1.6; } }
  /** A blow: the cabin jumps on its springs. `side` is where it comes from, -1 to 1. */
  knock(id: string, hard: number, side = 0): void { const d = this.drivers.get(id); if (d) { d.rise.v += Math.min(2.6, 0.6 + hard * 0.12); d.lean.v += side * Math.min(2, hard * 0.12); d.dive.v -= Math.min(1.6, hard * 0.08); } }

  private driver(id: string, p: Player, content: Content, s: Spot): Driver {
    const skin = skinOf(content, p), kind = bodyOf(p), key = colorOf(p) + JSON.stringify(skin), was = this.drivers.get(id);
    if (was?.key === key) { was.kind = kind; return was; }
    if (was) this.drop(was);
    const who = new Person(colorOf(p), skin);
    const d: Driver = { key, who, kind, roll: was?.roll ?? 0, was: s.v, pull: 0, lean: new Spring(62, 5.6), dive: new Spring(56, 5), rise: new Spring(190, 11), hop: 0, turned: 0, look: 0, happy: 0, hoot: 0, thumb: 0, fist: 0, pulled: 0, yank: 0, daze: 0, brake: 1, seen: s, far: 0, cab: new THREE.Matrix4() };
    this.drivers.set(id, d); this.obj.add(who.body.obj);
    return d;
  }
  private drop(d: Driver): void { d.who.dispose(); }
}
/** Seconds that a trailer takes to roll under your hook. */
export const HITCH = 0.32;
const PARKED: Lit = [0.35, 0, 0, 0, 0], DRIVING: Lit = [0.5, 0, 0, 0.9, 0], DIZZY: Lit = [1.2, 1, 1, 0.9, 0], CAR_COLORS = ["#f2c14e", "#e4572e", "#5fa8d3", "#8bc34a", "#f3efe4", "#b57edc", "#ff8fab"];
const trims = new Map<string, string>();
/** The second colour of a truck: cream, or dark on a truck that is light itself. */
function trimOf(color: string): string { let t = trims.get(color); if (!t) { const c = new THREE.Color(color), l = c.r * 0.3 + c.g * 0.6 + c.b * 0.1; trims.set(color, (t = l > 0.62 ? "#3b4a7a" : "#fff1dc")); } return t; }
export { tame, type Trailer };
