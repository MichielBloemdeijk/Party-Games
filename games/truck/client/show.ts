import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import type { Effects } from "../../../core/client/effects.ts";
import type { Feel } from "../../../core/client/feel.ts";
import { Lamps } from "../../../core/client/light.ts";
import { TRAILER, type Country } from "../country.ts";
import { boxAt } from "../drive.ts";
import type { Fx, Player, TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { BODIES } from "./bodies.ts";
import { Debris } from "./debris.ts";
import { Many } from "./shapes.ts";
import type { Spot, Trucks } from "./trucks.ts";

const M = new THREE.Matrix4(), N = new THREE.Matrix4(), T = new THREE.Matrix4(), V = new THREE.Vector3(), W = new THREE.Vector3(), COLOR = new THREE.Color();
/** Light in the air in front of a lamp: a cone that fades out. It adds to what is behind it. */
function cone(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1.5, 0.16, 11, 12, 3, true).rotateZ(-Math.PI / 2).translate(5.5, 0, 0), at = g.getAttribute("position"), rgb = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) rgb.fill((1 - at.getX(i) / 11) ** 1.7, i * 3, i * 3 + 3);
  g.setAttribute("color", new THREE.BufferAttribute(rgb, 3)); return g;
}
const adds = () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
const MARKS = software ? 160 : 520;
interface Mark { x: number; y: number; h: number; a: number; long: number; slope: number; life: number; dark: number }

/** With low graphics the ground cuts through a cloud, so clouds are smaller there and higher. */
const LIFT = software ? 0.45 : 0, SMALL = software ? 0.62 : 1;
/** Everything around the trucks that is gone in a moment: light on the road, smoke, dust, sparks, water, black lines from tyres, and what falls off. */
export class Show {
  readonly lamps = new Lamps(64); readonly debris: Debris;
  private puff = 0; private lit = 0; private first = true; private smoke = new Map<string, number>(); private t = 0;
  private cones = new Many(cone(), adds(), 28, false);
  private marks: Mark[] = []; private mark = 0; private last = new Map<string, { x: number; y: number }>();
  private lines = new Many(new THREE.PlaneGeometry(1, 0.36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), MARKS, false);
  /** One real lamp, for your own truck: it makes bumps, trees and trailers come out of the dark. Not with low graphics. */
  private spot: THREE.SpotLight | null = null;
  constructor(scene: THREE.Scene, private camera: THREE.Camera, private fx: Effects, private feel: Feel, readonly trucks: Trucks) {
    this.debris = new Debris(fx); this.cones.mesh.renderOrder = 5; this.lines.mesh.renderOrder = 1; scene.add(this.lamps.obj, this.debris.obj, this.cones.mesh, this.lines.mesh); trucks.camera = camera;
    if (!software) { this.spot = new THREE.SpotLight("#fff0c8", 0, 75, 0.52, 0.75, 1.1); scene.add(this.spot, this.spot.target); }
    trucks.loads.onLoss = (looks, color, n, at, m) => this.loss(looks, color, n, at, m.v);
  }

  update(state: TruckState, content: Content, C: Country, pos: (id: string, p: Player) => Spot, me: string, dt: number): void {
    void content; void pos; this.t += dt; this.beam(state, C, me); this.dust(state, C, dt); this.tyres(state, C, dt); this.debris.update(C, dt);
    if (state.phase === "lobby") this.debris.clear();
  }

  /** The light of the headlamps on the road, for everybody, and red light behind whoever brakes. */
  private beam(state: TruckState, C: Country, me: string): void {
    const L = this.lamps;
    if (this.first) { this.first = false; for (let i = 0; i < 60; i++) L.add({ x: 0, y: -90, z: 0, color: "#000000", size: 0 }); }
    const dark = state.weather === "night" ? 1 : state.weather === "storm" ? 0.85 : 0.3, was = this.lit;
    // Low graphics have no film to catch what is too bright.
    const plain = software ? 0.36 : 1; let n = 0;
    const put = (x: number, y: number, up: number, color: string, size: number, pool: number, power: number) => { const h = C.height(x, y); if (n < 60) L.set(n++, { x, y: h + up, z: y, color, size, pool, floor: h + 0.18, power }); };
    for (const [id, p] of state.players) {
      const d = this.trucks.drivers.get(id); if (!p.inGame || !d || d.far > 260) continue;
      const s = d.seen, c = Math.cos(s.dir), z = Math.sin(s.dir), B = BODIES[d.kind], hot = s.burn ? 1.35 : 1;
      put(s.x + c * 11, s.y + z * 11, 1, "#ffedbe", 0, 7.5, dark * 1.5 * hot * plain); put(s.x + c * 21, s.y + z * 21, 1, "#ffedbe", 0, 12, dark * hot * plain);
      if (d.brake > 0.25 && Math.abs(s.v) > 0.4) { const q = p.tow ? boxAt(s, -TRAILER.back - 1) : { x: s.x - c * 2.4, y: s.y - z * 2.4 }; put(q.x, q.y, 1, "#ff2a1a", 0, 4.4, (0.25 + dark * 0.5) * d.brake); }
      if (dark > 0.5 && d.far < 120) for (const side of [1, -1]) { M.copy(d.cab).multiply(T.makeTranslation(B.lamp[0] + 0.1, B.lamp[1], B.lamp[2] * side)).multiply(T.makeRotationZ(-0.075)); this.cones.put(M, COLOR.set("#ffe9b8").multiplyScalar((software ? 0.06 : 0.115) * dark * hot)); }
      if (id === me && this.spot) {
        const l = this.spot; V.set(B.lamp[0] - 0.4, B.lamp[1] + 1.2, 0).applyMatrix4(d.cab); W.set(B.lamp[0] + 24, B.lamp[1] - 1.6, 0).applyMatrix4(d.cab); l.position.copy(V); l.target.position.copy(W); l.target.updateMatrixWorld(); l.intensity = (dark > 0.5 ? 46 : 0) * dark * hot;
      }
    }
    this.lit = n; for (let i = n; i < was; i++) L.set(i, { x: 0, y: -90, z: 0, color: "#000000", size: 0 });
    this.cones.end();
  }

  private dust(state: TruckState, C: Country, dt: number): void {
    const F = this.fx, wet = state.weather === "storm"; this.puff += dt; const tick = this.puff > 0.06; if (tick) this.puff = 0;
    for (const [id, d] of this.trucks.drivers) {
      const p = state.players.get(id); if (!p?.inGame || d.far > 130) continue;
      const s = d.seen, fast = Math.abs(s.v), c = Math.cos(s.dir), z = Math.sin(s.dir), B = BODIES[d.kind], big = p.gear === "engine" ? 1.6 : 1;
      // The motor breathes: slow when it stands, and black clouds when it pulls
      let wait = (this.smoke.get(id) ?? 0) - dt * (1 + Math.max(0, d.pull) * 1.1 + (s.burn ? 8 : 0));
      if (wait < 0) {
        wait = 0.42; const both = d.kind !== "tusk" && d.kind !== "loaf", hard = d.pull > 1.2;
        for (const side of both ? [1, -1] : [1]) {
          V.set(B.pipe[0], B.pipe[1], B.pipe[2] * side).applyMatrix4(d.cab);
          if (s.burn) { F.smoke(V.x, V.y + 0.3, V.z, 1, "#ff8a2a", { speed: 1.5, up: 7, size: 0.55 * big, life: 0.28, glow: 2 }); F.sparks(V.x, V.y, V.z, 2, "#ffb347", { speed: 3, up: 7, size: 0.07 }); }
          else F.smoke(V.x, V.y + 0.2, V.z, 1, d.kind === "loaf" ? "#f2eef8" : hard ? "#4d4656" : "#b9b2c2", { speed: 0.5, up: hard ? 4 : 2, size: (hard ? 0.62 : 0.36) * big, life: hard ? 0.9 : 0.7, alpha: hard ? 0.6 : 0.34, gravity: -1 });
        }
      }
      this.smoke.set(id, wait);
      if (!tick) continue;
      const g = C.ground(s.x, s.y), h = g.h, wheel = p.tow ? boxAt(s, -TRAILER.axle) : { x: s.x, y: s.y };
      if (g.ford && fast > 2) for (const side of [1, -1]) F.burst(s.x + c * 3 - z * side * 1.3, h + 0.4, s.y + z * 3 + c * side * 1.3, 4, "#cdeef8", { speed: 5 + fast * 0.25, up: 4 + fast * 0.25, size: 0.32, a: s.dir + side * 1.3, cone: 1 });
      else if ((!g.hard || (g.road >= 0 && g.depot < 0 && C.roads[g.road].kind === "dirt")) && fast > 4) { F.dust(wheel.x, wheel.y, 1, { color: wet ? "#8f7a63" : "#e0bf92", y: C.height(wheel.x, wheel.y) + LIFT, size: (1 + fast * 0.05) * SMALL, alpha: software ? 0.3 : 0.5, life: 0.8 }); if (d.far < 50 && Math.random() < 0.3) F.burst(s.x, h + 0.3, s.y, 1, g.hard ? "#8a6a48" : "#6fa04a", { speed: 4, up: 4, size: 0.2, a: s.dir + Math.PI, cone: 1 }); }
      else if (Math.abs(p.u) > 1.3 || (p.slip > 0 && fast > 4) || (d.pull < -9 && fast > 5)) F.smoke(s.x, h + 0.2, s.y, 1, "#efeaf2", { speed: 1, up: 0.9, size: 0.95, alpha: 0.5, life: 0.9 });
      else if (wet && fast > 9) for (const side of [1, -1]) F.smoke(wheel.x - z * side, C.height(wheel.x, wheel.y) + 0.3 + LIFT, wheel.y + c * side, 1, "#c8d8ea", { speed: 1.2, up: 1.6, size: (0.7 + fast * 0.02) * SMALL, alpha: software ? 0.12 : 0.24, life: 0.55 });
      if (p.gear === "leak" && fast > 2 && Math.random() < 0.12) { V.set(0, 1.2, 0).applyMatrix4(d.cab); this.debris.add("drop", V.x, V.y, V.z, { color: "#f08a3c", up: 0.5, wild: 0.4, size: 0.5 }); }
      // Who drags somebody else's trailer away makes sparks
      if (p.tug > 0 && p.what && Math.random() < 0.6) { const q = boxAt(s, 0); F.sparks(q.x, h + 1.1, q.y, 2, "#ffd27a", { speed: 5, up: 3 }); }
      if (p.stun > 0 && Math.random() < 0.5) { V.set(B.seat, B.roof + 1.9, 0).applyMatrix4(d.cab); F.star(V.x + Math.cos(this.t * 9) * 0.8, V.y, V.z + Math.sin(this.t * 9) * 0.8, 0.7, "#ffe27a", 0.16); }
    }
    if (tick) for (const q of state.spills.values()) if (Math.random() < 0.05) F.smoke(q.x, C.height(q.x, q.y) + 0.2, q.y, 1, "#f7d8b0", { speed: 0.4, up: 1.4, size: 0.7, alpha: 0.35 });
    // What boils, steams
    if (tick) for (const m of this.trucks.mems.values()) if (m.hot && m.seen > this.trucks.time - 0.1 && Math.random() < 0.3) { V.set(-4.6, 3.5, 0).applyMatrix4(m.at); if (V.distanceTo(this.camera.position) < 90) F.smoke(V.x, V.y, V.z, 1, "#fff4e6", { speed: 0.5, up: 1.7, size: 0.75, alpha: 0.3, life: 1.2, gravity: -0.6 }); }
  }

  /** Black lines where tyres did not roll. */
  private tyres(state: TruckState, C: Country, dt: number): void {
    for (const [id, d] of this.trucks.drivers) {
      const p = state.players.get(id), s = d.seen; if (!p?.inGame || d.far > 110) continue;
      const slides = (Math.abs(p.u) > 1.2 || (d.pull < -8 && s.v > 4) || (d.pull > 7 && s.v < 8)) && p.slip <= 0, g = C.ground(s.x, s.y), was = this.last.get(id);
      if (!slides || !g.hard) { this.last.delete(id); continue; }
      const long = was ? Math.hypot(s.x - was.x, s.y - was.y) : 0; if (was && long < 0.6) continue;
      this.last.set(id, { x: s.x, y: s.y }); if (!was || long > 4) continue;
      const a = Math.atan2(s.y - was.y, s.x - was.x), put = (x: number, y: number) => { const h = C.height(x, y), slope = Math.atan2(C.height(x + Math.cos(a), y + Math.sin(a)) - h, 1); this.marks[this.mark++ % MARKS] = { x, y, h, a, long: long * 1.15, slope, life: 11, dark: 0.5 }; };
      for (const side of [1, -1]) { put(s.x - Math.sin(s.dir) * side, s.y + Math.cos(s.dir) * side); if (p.tow && d.pull < -8) { const q = boxAt(s, -6.9); put(q.x - Math.sin(s.tail) * side, q.y + Math.cos(s.tail) * side); } }
    }
    for (const m of this.marks) { if ((m.life -= dt) <= 0) continue; const k = 1 - m.dark * Math.min(1, m.life / 5); this.lines.put(N.makeTranslation(m.x, m.h + 0.06, m.y).multiply(T.makeRotationY(-m.a)).multiply(T.makeRotationZ(m.slope)).multiply(T.makeScale(m.long, 1, 1)), COLOR.setRGB(k, k, k)); }
    this.lines.end();
  }

  /** A piece of the load is gone, so there it goes. */
  private loss(looks: string, color: string, n: number, at: THREE.Matrix4, v: number): void {
    V.set(-4.6, 3, 0).applyMatrix4(at); if (V.distanceTo(this.camera.position) > 140) return;
    const e = at.elements, o = { vx: e[0] * v * 0.75, vz: e[2] * v * 0.75, color }, D = this.debris, { x, y, z } = V, many = (k: string, n: number, more: object = {}) => { for (let i = 0; i < n; i++) D.add(k, x, y, z, { ...o, ...more }); };
    if (looks === "jelly") { many("jelly", n, { life: 8, up: 6 }); many("drop", 5, { size: 0.7 }); }
    else if (looks === "piano") { many("key", 3 + n * 2, { up: 7, wild: 5 }); many("black", 2 + n, { up: 7, wild: 5 }); if (n > 1) many("plank", 1, { color: "#26222e" }); }
    else if (looks === "soup") { many("drop", 6 + n * 3, { up: 6, wild: 5 }); if (Math.random() < 0.5) many("carrot", 1, { up: 7 }); }
    else if (looks === "wheel") { many("tread", 1 + n, { up: 6, wild: 5 }); many("bolt", 2, { wild: 5 }); this.fx.smoke(x, y + 1, z, 5, "#efe6dc", { speed: 4, up: 3, size: 0.8 }); }
    else if (looks === "rockets") for (let i = 0; i < n; i++) D.add("rocket", x, y, z, { ...o, wild: 9, up: 13, life: 1.15, color: ["#ff5a4f", "#ffd34d", "#4ea3ff", "#7bd957"][Math.floor(Math.random() * 4)] });
    else if (looks === "gold") many("star", 3 + n * 2, { up: 8, wild: 6 });
    else if (looks === "giraffe") many("slipper", 1, { up: 7 });
  }
  /** A place on somebody's truck. */
  private on(id: string, x: number, y: number, z: number): THREE.Vector3 | null { const d = this.trucks.drivers.get(id); return d && d.far < 160 ? V.set(x, y, z).applyMatrix4(d.cab) : null; }

  event(f: Fx, me: string, C: Country): void {
    const h = C.height(f.x, f.y), mine = f.id === me || ("by" in f && f.by === me), F = this.fx, K = this.trucks, D = this.debris;
    if (f.k === "bump" || f.k === "crash") {
      const s = K.drivers.get(f.id)?.seen, side = s ? Math.sign((f.y - s.y) * Math.cos(s.dir) - (f.x - s.x) * Math.sin(s.dir)) : 0; K.knock(f.id, f.n, -side); if ("by" in f && f.by) K.knock(f.by, f.n, side);
      F.star(f.x, h + 1.6, f.y, 1 + f.n * 0.14); F.sparks(f.x, h + 1.2, f.y, Math.min(26, 6 + f.n * 1.5), "#ffc861", { size: 0.08 });
      if (f.n > 8) { F.smoke(f.x, h + 1, f.y, 5, "#cfc8d6", { speed: 4, up: 2, size: 0.8, alpha: 0.6 }); D.add(["lamp", "bumper", "nut"][Math.floor(Math.random() * 3)], f.x, h + 1.4, f.y, { vx: s ? Math.cos(s.dir) * s.v * 0.4 : 0, vz: s ? Math.sin(s.dir) * s.v * 0.4 : 0, up: 7 }); D.add("nut", f.x, h + 1.4, f.y, { up: 6 }); }
      if (mine) { F.shake(Math.min(0.55, 0.15 + f.n * 0.03)); if (f.n > 7) this.feel.hit(0.05); }
    }
    else if (f.k === "boink") { K.knock(f.id, 4); F.star(f.x, h + 1.2, f.y, 2); F.burst(f.x, h + 1.6, f.y, 7, "#b06a3c", { speed: 6, up: 6, size: 0.4 }); if (mine) F.shake(0.2); }
    else if (f.k === "hitch") { K.knock(f.id, 6); F.ring(f.x, f.y, 4, "#ffffff", 0.4, h + 0.2); F.dust(f.x, f.y, 6, { y: h, size: 1.4 }); F.sparks(f.x, h + 1.1, f.y, 8); if (mine) F.shake(0.2); }
    else if (f.k === "drop" || f.k === "unhook") F.dust(f.x, f.y, 6, { y: h, size: 1.5 });
    else if (f.k === "steal") { K.cheer(f.by, 1.8); K.knock(f.id, 8); F.ring(f.x, f.y, 7, "#ff5a4f", 0.5, h + 0.2); F.star(f.x, h + 2.5, f.y, 3); F.sparks(f.x, h + 1.1, f.y, 18); if (mine) { F.shake(0.4); this.feel.hit(0.09); } }
    else if (f.k === "honk") { K.hoot(f.id); const q = f.n === 1 ? null : this.on(f.id, 3.1, 3.4, 0); if (q) { F.ring(q.x, q.z, state(this, f.id) === "horn" ? 9 : 3.4, "#fff4c8", 0.3, q.y, 0.7); } }
    else if (f.k === "wake") { F.burst(f.x, h + 4, f.y, 12, "#ffffff", { speed: 6, up: 6, size: 0.4 }); F.star(f.x, h + 5, f.y, 2.4); D.add("slipper", f.x, h + 3, f.y, { up: 9, wild: 5 }); D.add("slipper", f.x, h + 3, f.y, { up: 9, wild: 5 }); D.add("pillow", f.x, h + 3, f.y, { up: 7, wild: 5 }); }
    else if (f.k === "tumble") F.burst(f.x, h + 3, f.y, 5, "#ffffff", { speed: 4, up: 4, size: 0.35 });
    else if (f.k === "bang") { K.knock(f.id, 14); F.boom(f.x, h + 3, f.y, 3.2); F.confetti(f.x, h + 4, f.y, 26); if (mine) F.shake(0.4); }
    else if (f.k === "splash") { for (let i = 0; i < 3; i++) F.burst(f.x, 0.4 + i * 0.6, f.y, 20, ["#bfe6f2", "#ffffff", "#8fd0e8"][i], { speed: 7 + i * 3, up: 12 - i * 2, size: 0.55 }); F.ring(f.x, f.y, 8, "#ffffff", 0.7, 0.1); F.ring(f.x, f.y, 4, "#ffffff", 0.45, 0.12); if (mine) F.shake(0.4); }
    else if (f.k === "back") F.ring(f.x, f.y, 5, "#8fe0ff", 0.5, h + 0.3);
    else if (f.k === "geese") { for (let i = 0; i < Math.min(7, f.n); i++) F.burst(f.x + (Math.random() - 0.5) * 6, h + 1.2, f.y + (Math.random() - 0.5) * 6, 7, "#ffffff", { kind: "feathers", speed: 7, up: 7, size: 0.3, life: 1.4 }); if (mine) F.shake(0.15); }
    else if (f.k === "goose") { const q = this.on(f.id, 2.1, 4.8, 0); if (q) { F.burst(q.x, q.y, q.z, 12, "#ffffff", { kind: "feathers", speed: 4, up: 4, size: 0.28, life: 1.6 }); F.star(q.x, q.y, q.z, 2.4); } }
    else if (f.k === "guest") { K.cheer(f.id, 0.9); F.ring(f.x, f.y, 3.5, "#8dffb0", 0.5, h + 0.2); F.confetti(f.x, h + 2, f.y, 10); }
    else if (f.k === "tip" || f.k === "record") { K.cheer(f.id, 1.2); const q = this.on(f.id, 2, 4, 0); if (q) for (let i = 0; i < 5; i++) D.add("star", q.x, q.y, q.z, { up: 8, size: 0.7, life: 1.4 }); }
    else if (f.k === "flash") { F.glow(f.x, h + 4.4, f.y, 14, "#ffffff", 0.22, 3); F.star(f.x, h + 4.4, f.y, 5, "#ffffff", 0.12); }
    else if (f.k === "paid") { const top = f.grade >= 90; K.cheer(f.id, top ? 3 : 1.4); F.ring(f.x, f.y, top ? 9 : 5, top ? "#ffd34d" : "#7dff8f", 0.6, h + 0.2); F.confetti(f.x, h + 3, f.y, top ? 90 : f.grade >= 62 ? 40 : 14); if (top) for (let i = 0; i < 8; i++) D.add("star", f.x, h + 3, f.y, { up: 11, wild: 5, life: 2.2 }); if (mine) { F.shake(0.18); this.feel.punch(0.4); } }
    else if (f.k === "gold") { F.boom(f.x, h + 2, f.y, 3, "#ffd34d"); }
  }
}
const state = (s: Show, id: string): string => s.trucks.gears.get(id) ?? "";
