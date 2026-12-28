import * as THREE from "three";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { ModernBody } from "../../../core/client/models.ts";
import { CLOTH, DARK, EYE, GLASS, HAT, SHELL, weld, type Welded } from "../../../core/client/weld.ts";
import { TRAILER, type Country } from "../country.ts";
import { tame } from "../drive.ts";
import type { Car, Player, Trailer, TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { Loads } from "./loads.ts";
import { Many, Mold, glowing, paint } from "./shapes.ts";

/** Where a truck is drawn. */
export interface Spot { x: number; y: number; dir: number; tail: number; ox: number; oy: number; sway: number; v: number; steer: number; burn: boolean }
/** Radius of a wheel. */
const WHEEL = 0.56, MAX = 14;
interface Driver { key: string; body: ModernBody; suit: Welded; roll: number; tip: number; lean: number; pitch: number; seen: Spot }

function cab() {
  const own = new Mold(), rest = new Mold(), lamps = new Mold(), back = new Mold(), W = "#ffffff", D = "#262432", C = "#dfe4ee";
  // The part in your own colour: a snub nose, fenders, a cabin with a hatch in the roof, and a stripe
  own.box(W, 2.55, 2.05, 0, 2.1, 1.95, 2.36, 0.22); own.box(W, 3.9, 1.42, 0, 1.15, 0.95, 2.3, 0.2);
  for (const z of [1.02, -1.02]) { own.add(new THREE.CylinderGeometry(0.86, 0.86, 0.56, 16, 1, false, 0, Math.PI), W, [3.1, 0.62, z], [Math.PI / 2, 0, 0]); own.box(W, -0.05, 1.22, z, 1.9, 0.14, 0.66, 0.05); }
  own.box(W, 3.35, 2.82, 0, 1, 0.12, 2.42, 0.05);
  // Windows, bumper, tank, pipes, ladder frame, mirrors
  rest.box("#8fc6e8", 3.56, 2.35, 0, 0.14, 0.78, 2.02, 0.05, [0, 0, 0.12]); for (const z of [1.17, -1.17]) { rest.box("#8fc6e8", 2.75, 2.35, z, 1.15, 0.66, 0.06, 0.02); rest.box(D, 3.55, 2.3, z * 1.22, 0.12, 0.62, 0.22, 0.04); }
  rest.box(D, 0.9, 0.86, 0, 5.4, 0.3, 0.95, 0.05); rest.box(C, 4.55, 0.78, 0, 0.3, 0.42, 2.42, 0.1); rest.box(D, 4.48, 1.42, 0, 0.12, 0.52, 1.3, 0.03);
  for (let i = 0; i < 4; i++) rest.box(C, 4.55, 1.24 + i * 0.13, 0, 0.06, 0.05, 1.2, 0.015);
  rest.tube(C, 1.35, 0.72, 1, 0.36, 1.1, "x", 12); rest.tube(C, 1.35, 0.72, -1, 0.36, 1.1, "x", 12);
  for (const z of [0.98, -0.98]) { rest.tube(C, 1.35, 2.3, z, 0.12, 2.5, "y", 10); rest.tube(D, 1.35, 3.6, z, 0.14, 0.22, "y", 10); }
  // Around the hatch, and the plate that holds the trailer
  rest.box(D, 2.35, 3.06, 0, 1.24, 0.12, 1.3, 0.04); rest.tube("#4b4856", 0, 1.12, 0, 0.62, 0.14, "y", 14); rest.box("#4b4856", -0.55, 1.08, 0, 0.6, 0.1, 0.8, 0.03);
  for (const z of [0.86, -0.86]) { lamps.ball("#fff2c8", 4.5, 1.42, z, 0.22, [0.5, 1, 1], 10); back.box("#ff3b2f", -1.02, 1.02, z, 0.1, 0.2, 0.42, 0.03); }
  for (let i = 0; i < 5; i++) lamps.ball("#ffb347", 3.78, 2.95, -0.86 + i * 0.43, 0.08, [1, 1, 1], 6);
  return { own: own.make(), rest: rest.make(), lamps: lamps.make(), back: back.make() };
}
function flatbed() {
  const m = new Mold(), wood = "#a9713f", D = "#2c2a36", len = TRAILER.back + TRAILER.nose, mid = (TRAILER.nose - TRAILER.back) / 2;
  m.box(D, mid, 1.04, 0, len, 0.2, 1.1, 0.04); for (let i = 0; i < 6; i++) m.box(i % 2 ? wood : "#b67d48", mid, 1.24, -1.08 + i * 0.432, len, 0.13, 0.42, 0.03);
  m.box("#f1c232", mid, 1.2, 1.32, len, 0.16, 0.06, 0.02); m.box("#f1c232", mid, 1.2, -1.32, len, 0.16, 0.06, 0.02);
  m.box("#c33d33", TRAILER.nose - 0.08, 1.75, 0, 0.14, 1, 2.5, 0.05); m.box("#c33d33", -TRAILER.back + 0.07, 1.1, 0, 0.14, 0.34, 2.56, 0.05);
  for (const z of [1, -1]) { m.box(D, -6.9, 0.98, z, 2.9, 0.08, 0.62, 0.03); m.box(D, -9.35, 0.55, z * 0.86, 0.06, 0.5, 0.56, 0.02); }
  for (let i = 0; i < 6; i++) m.box(i % 2 ? "#ffffff" : "#ff4a3d", -TRAILER.back - 0.01, 1.1, -1.05 + i * 0.42, 0.04, 0.2, 0.42, 0.01);
  // Legs, for when nobody holds it up in front
  const legs = new Mold(); for (const z of [0.7, -0.7]) { legs.box(D, -1.7, 0.55, z, 0.16, 1.1, 0.16, 0.03); legs.box(D, -1.7, 0.06, z, 0.5, 0.1, 0.4, 0.03); }
  const tail = new Mold(); for (const z of [1.12, -1.12]) tail.box("#ff3b2f", -TRAILER.back - 0.03, 0.86, z, 0.06, 0.16, 0.36, 0.02);
  return { bed: m.make(), legs: legs.make(), tail: tail.make() };
}
function tyre() {
  const m = new Mold();
  m.tube("#1f1d28", 0, 0, 0, WHEEL, 0.44, "z", 18); m.tube("#c7ccd8", 0, 0, 0.02, 0.32, 0.46, "z", 12); m.tube("#6f7384", 0, 0, 0.02, 0.13, 0.52, "z", 8);
  for (let i = 0; i < 5; i++) m.ball("#5b5f70", Math.cos(i * 1.257) * 0.22, Math.sin(i * 1.257) * 0.22, 0.26, 0.04, [1, 1, 0.6], 5);
  return m.make();
}
function littleCar() {
  const own = new Mold(), rest = new Mold(), lamps = new Mold(), W = "#ffffff", D = "#23222d";
  own.box(W, 0, 0.62, 0, 3, 0.62, 1.5, 0.2); own.ball(W, -0.1, 0.95, 0, 0.82, [1.15, 0.78, 0.84], 12);
  rest.ball("#a9d8ee", -0.1, 0.99, 0, 0.83, [1.06, 0.66, 0.87], 10); rest.box(D, 1.52, 0.42, 0, 0.12, 0.2, 1.3, 0.04); rest.box(D, -1.52, 0.42, 0, 0.12, 0.2, 1.3, 0.04);
  for (const [x, z] of [[0.92, 0.72], [0.92, -0.72], [-0.92, 0.72], [-0.92, -0.72]]) { rest.tube(D, x, 0.33, z, 0.33, 0.22, "z", 12); rest.tube("#d6dae4", x, 0.33, z, 0.15, 0.25, "z", 8); }
  // Off on a holiday, with far too much on the roof
  rest.box("#b06a3c", -0.1, 1.72, -0.18, 1, 0.24, 0.6, 0.05).box("#4c7fb0", -0.02, 1.7, 0.4, 0.8, 0.2, 0.4, 0.05);
  for (const z of [0.5, -0.5]) { lamps.ball("#fff2c8", 1.48, 0.68, z, 0.14, [0.6, 1, 1], 7); lamps.ball("#ff3b2f", -1.48, 0.68, z, 0.1, [0.6, 1, 1], 6); }
  return { own: own.make(), rest: rest.make(), lamps: lamps.make() };
}

const M = new THREE.Matrix4(), T = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
/** Everything that drives: trucks with whoever sits in them, trailers with what is on them, and the small cars. */
export class Trucks {
  readonly obj = new THREE.Group();
  readonly loads = new Loads();
  readonly drivers = new Map<string, Driver>();
  private own: Many; private rest: Many; private lamps: Many; private back: Many; private bed: Many; private legs: Many; private tail: Many; private wheel: Many; private front: Many;
  private carOwn: Many; private carRest: Many; private carLamps: Many;
  private cars: { x: number; y: number; dir: number; hop: number }[] = [];
  private frame = new THREE.Matrix4(); private bedAt = new THREE.Matrix4();
  private t = 0;
  constructor() {
    const c = cab(), f = flatbed(), s = littleCar(), w = tyre(), gloss = paint({ roughness: 0.32, metalness: 0.1 }), plain = paint({ roughness: 0.5, metalness: 0.15 });
    this.own = new Many(c.own, gloss, MAX); this.rest = new Many(c.rest, plain, MAX); this.lamps = new Many(c.lamps, glowing(2.2), MAX, false); this.back = new Many(c.back, glowing(1.5), MAX, false);
    this.bed = new Many(f.bed, plain, 50); this.legs = new Many(f.legs, plain, 50); this.tail = new Many(f.tail, glowing(1.5), 50, false);
    this.wheel = new Many(w, plain, MAX * 4 + 50 * 4); this.front = new Many(w, plain, MAX * 2);
    this.carOwn = new Many(s.own, gloss, 40); this.carRest = new Many(s.rest, plain, 40); this.carLamps = new Many(s.lamps, glowing(1.8), 40, false);
    for (const m of this.all) this.obj.add(m.mesh);
    this.obj.add(this.loads.obj);
  }
  private get all(): Many[] { return [this.own, this.rest, this.lamps, this.back, this.bed, this.legs, this.tail, this.wheel, this.front, this.carOwn, this.carRest, this.carLamps]; }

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
  private trailer(C: Country, x: number, y: number, a: number, kind: string, sway: number, left: number, mood: number, roll: number, held: boolean): void {
    const at = this.stand(this.bedAt, C, x, y, a, 0, TRAILER.axle, -sway * 0.05, 0);
    this.bed.put(at); this.tail.put(at);
    if (!held) this.legs.put(at);
    for (const x of [-6.2, -7.6]) for (const z of [1.02, -1.02]) this.wheel.put(M.copy(at).multiply(T.makeTranslation(x, WHEEL, z)).multiply(T.makeRotationZ(-roll)).multiply(T.makeRotationY(z < 0 ? Math.PI : 0)));
    this.loads.put(kind, { at, sway, left, mood, t: this.t });
  }

  update(state: TruckState, content: Content, C: Country, pos: (id: string, p: Player) => Spot, dt: number, seen: (x: number, y: number, r: number) => boolean): void {
    this.t += dt;
    this.loads.set(content.loads);
    for (const [id, d] of this.drivers) if (!state.players.get(id)?.inGame) { this.drop(d); this.drivers.delete(id); }
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const s = pos(id, p), d = this.driver(id, p, content, s), b = d.body;
      d.roll += (s.v * dt) / WHEEL;
      d.seen = s;
      if (!seen(s.x, s.y, 16)) { b.obj.visible = false; continue; }
      // Heavy things lean outwards, dive when they brake and sit down when they pull up.
      const turn = Math.max(-1, Math.min(1, (p.yaw * s.v) / 16)), pull = Math.max(-1, Math.min(1, (s.v - d.tip) / Math.max(dt, 1e-3) / 18)); d.tip = s.v;
      d.lean += (-turn * 0.075 - d.lean) * Math.min(1, dt * 7); d.pitch += (pull * 0.035 - d.pitch) * Math.min(1, dt * 6);
      const shake = p.stun > 0 ? Math.sin(this.t * 40) * 0.03 : Math.sin(this.t * 31 + s.x) * 0.0035, at = this.stand(this.frame, C, s.x, s.y, s.dir, 3.1, 0.3, d.lean + shake, d.pitch), color = colorOf(p);
      this.own.put(at, color); this.rest.put(at); this.lamps.put(at); this.back.put(at);
      for (const z of [1, -1]) {
        for (const x of [0.62, -0.62]) this.wheel.put(M.copy(at).multiply(T.makeTranslation(x, WHEEL, z)).multiply(T.makeRotationZ(-d.roll)).multiply(T.makeRotationY(z < 0 ? Math.PI : 0)));
        this.front.put(M.copy(at).multiply(T.makeTranslation(3.1, WHEEL, z)).multiply(T.makeRotationY(-s.steer * 0.55)).multiply(T.makeRotationZ(-d.roll)).multiply(T.makeRotationY(z < 0 ? Math.PI : 0)));
      }
      // The driver stands in the hatch, with head, hat and arms outside.
      b.obj.visible = true;
      b.pose({ dt, vx: 0, vy: 0, aim: 0, dashing: false, dashDir: 0, fall: 0, flash: 0, kick: 0, reloading: false, bare: true, cheer: state.phase === "results" ? p.place === 1 : p.stun > 0 || (p.burn && s.v > 24), size: 1.5 });
      b.obj.matrixAutoUpdate = false; b.obj.matrix.copy(at).multiply(T.makeTranslation(2.3, 1.62, 0)); b.obj.matrixWorldNeedsUpdate = true;
      const t = p.trailer ? state.trailers.get(p.trailer) : undefined;
      if (p.tow) this.trailer(C, s.x + s.ox, s.y + s.oy, s.tail, p.tow, s.sway, t?.left ?? 1, t ? (t.awake > 0 ? 2 : t.mood) : 0, d.roll, true);
    }
    for (const t of state.trailers.values()) if (!t.by && seen(t.x, t.y, 12)) this.trailer(C, t.x, t.y, t.a, t.kind, 0, t.left, t.awake > 0 ? 2 : t.mood, 0, false);
    this.smallCars(state.cars, C, dt, seen);
    this.loads.end();
    for (const m of this.all) m.end();
  }
  private smallCars(cars: Iterable<Car>, C: Country, dt: number, seen: (x: number, y: number, r: number) => boolean): void {
    const COLORS = ["#f2c14e", "#e4572e", "#5fa8d3", "#8bc34a", "#f3efe4", "#b57edc", "#ff8fab"];
    let n = 0;
    for (const c of cars) {
      let s = this.cars[n];
      if (!s) this.cars[n] = s = { x: c.x, y: c.y, dir: c.dir, hop: 0 };
      const far = Math.hypot(c.x - s.x, c.y - s.y), k = far > 14 ? 1 : 1 - Math.exp(-dt * 14);
      s.x += (c.x - s.x) * k; s.y += (c.y - s.y) * k; s.dir += (c.dir - s.dir) * (far > 14 ? 1 : k);
      s.hop = c.dizzy > 1.3 ? Math.sin(((2.2 - c.dizzy) / 0.9) * Math.PI) * 1.9 : 0;
      if (seen(s.x, s.y, 4)) { const at = this.stand(M, C, s.x, s.y, s.dir, 1.1, 1.1, c.dizzy > 0 ? Math.sin(this.t * 14) * 0.2 : 0, s.hop * 0.25, Math.max(0, s.hop)); this.carOwn.put(at, COLORS[n % COLORS.length]); this.carRest.put(at); this.carLamps.put(at); }
      n++;
    }
    this.cars.length = n;
  }
  private driver(id: string, p: Player, content: Content, s: Spot): Driver {
    const skin = skinOf(content, p), key = colorOf(p) + JSON.stringify(skin), was = this.drivers.get(id);
    if (was?.key === key) return was;
    if (was) this.drop(was);
    const body = new ModernBody(colorOf(p), skin);
    const suit = weld(body.obj, (part) => {
      const m = part.material as THREE.MeshStandardMaterial, c = m.color.getHexString();
      if (part instanceof THREE.SkinnedMesh) return CLOTH;
      if (m.emissive?.getHexString() === "dff6ff") return EYE;
      return c === "0b0e1a" ? GLASS : c === "262d42" ? DARK : m.map || m.side === THREE.DoubleSide || c === "ffffff" ? HAT : SHELL;
    }, { own: colorOf(p) });
    const d: Driver = { key, body, suit, roll: 0, tip: 0, lean: 0, pitch: 0, seen: s };
    this.drivers.set(id, d); this.obj.add(body.obj);
    return d;
  }
  private drop(d: Driver): void { this.obj.remove(d.body.obj); d.suit.dispose(); d.body.dispose(); }
}
export { tame, type Trailer };
