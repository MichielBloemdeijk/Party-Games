import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import type { Effects } from "../../../core/client/effects.ts";
import type { Feel } from "../../../core/client/feel.ts";
import { TRAILER, type Country } from "../country.ts";
import { boxAt } from "../drive.ts";
import type { Fx, Player, TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { Arrivals } from "./arrive.ts";
import { Beams } from "./beams.ts";
import { BODIES } from "./bodies.ts";
import { Boosts, CROUCH } from "./boost.ts";
import { Debris } from "./debris.ts";
import { Many } from "./shapes.ts";
import { say } from "./sounds.ts";
import { Ropes } from "./rope.ts";
import { Splat } from "./splat.ts";
import { Wanted } from "./wanted.ts";
import { HITCH, type Spot, type Trucks } from "./trucks.ts";

const N = new THREE.Matrix4(), T = new THREE.Matrix4(), V = new THREE.Vector3(), W = new THREE.Vector3(), COLOR = new THREE.Color(), clamp = (v: number) => Math.max(0, Math.min(1, v));
const MARKS = software ? 160 : 520;
interface Mark { x: number; y: number; h: number; a: number; long: number; slope: number; life: number; dark: number }

/** With low graphics the ground cuts through a cloud, so clouds are smaller there and higher. */
const LIFT = software ? 0.45 : 0, SMALL = software ? 0.62 : 1;
/** Everything around the trucks that is gone in a moment: light on the road, smoke, dust, sparks, water, black lines from tyres, and what falls off. */
export class Show {
  private soon: { at: number; go: () => void }[] = []; private ropes = new Ropes(); private wanted = new Wanted(); private boosts = new Boosts(); private hot = new Set<string>();
  readonly beams = new Beams(); readonly debris: Debris; readonly arrivals: Arrivals; private splat = new Splat();
  private puff = 0; private smoke = new Map<string, number>(); private t = 0;
  /** 0 is day and 1 is dark, and how wet it is. Set by the view, because dark comes slowly. */ night = 0; wet = 0;
  private marks: Mark[] = []; private mark = 0; private last = new Map<string, { x: number; y: number }>();
  private lines = new Many(new THREE.PlaneGeometry(1, 0.36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), MARKS, false);
  /** One real lamp, for your own truck: it makes bumps, trees and trailers come out of the dark. Not with low graphics. */
  private spot: THREE.SpotLight | null = null;
  constructor(scene: THREE.Scene, private camera: THREE.Camera, private fx: Effects, private feel: Feel, readonly trucks: Trucks) {
    this.arrivals = new Arrivals(trucks); scene.add(this.arrivals.obj, this.ropes.obj, this.wanted.obj, this.boosts.obj); this.debris = new Debris(fx); this.lines.mesh.renderOrder = 1; scene.add(this.beams.obj, this.debris.obj, this.lines.mesh); trucks.camera = camera;
    if (!software) { this.spot = new THREE.SpotLight("#fff0c8", 0, 75, 0.52, 0.75, 1.1); scene.add(this.spot, this.spot.target); }
    trucks.loads.onLoss = (looks, color, n, at, m) => this.loss(looks, color, n, at, m.v);
  }

  update(state: TruckState, content: Content, C: Country, pos: (id: string, p: Player) => Spot, me: string, dt: number): void {
    void content; void pos; this.t += dt; for (let i = this.soon.length - 1; i >= 0; i--) if (this.t >= this.soon[i].at) this.soon.splice(i, 1)[0].go(); this.ropes.update(state, C, this.trucks, me, dt); this.wanted.update(state, C, this.trucks, me, dt); this.boost(state, C, me); this.boosts.update(state, this.trucks, this.camera, me, dt); this.beam(state, C, me); this.dust(state, C, me, dt); this.tyres(state, C, dt); this.debris.update(C, dt);
    if (state.phase === "lobby") { this.debris.clear(); this.arrivals.clear(); }
  }

  /** This one won: horn, jumps and paper, right where the truck stands. */
  crown(id: string): void {
    for (const at of [0.25, 0.75, 1.25, 1.75]) this.soon.push({ at: this.t + at, go: () => { const d = this.trucks.drivers.get(id), q = this.on(id, 0, 3, 0); if (!d || !q) return; this.trucks.cheer(id, 3); d.rise.v += 3.4; d.lean.v += (Math.random() - 0.5) * 2; this.trucks.jolt(id, 4); this.fx.confetti(q.x, q.y + 2, q.z, software ? 16 : 46); if (at < 1) this.trucks.hoot(id); } });
  }

  /** The moment somebody pushes the button: down first, and then the nose goes up and everything behind it flies away. */
  private boost(state: TruckState, C: Country, me: string): void {
    for (const [id, p] of state.players) {
      if (!p.burn || !p.inGame) { this.hot.delete(id); continue; } if (this.hot.has(id)) continue; this.hot.add(id);
      const d = this.trucks.drivers.get(id); if (!d || d.far > 130) continue; d.dive.v -= 1.5; d.rise.v -= 1.6;
      this.soon.push({ at: this.t + CROUCH, go: () => {
        const s = d.seen, h = C.height(s.x, s.y); d.dive.v += 3.4; d.rise.v += 2.6; this.trucks.jolt(id, 2.4);
        this.fx.ring(s.x, s.y, 6, "#fff1d6", 0.35, h + 0.25); this.fx.dust(s.x - Math.cos(s.dir), s.y - Math.sin(s.dir), software ? 3 : 8, { y: h + LIFT, size: 1.3 * SMALL, a: s.dir + Math.PI, cone: 1.2, speed: 6 }); if (id === me) this.fx.shake(0.16);
      } });
    }
  }

  /** The light of the headlamps on the road, for everybody, and red light behind whoever brakes. */
  private beam(state: TruckState, C: Country, me: string): void {
    const L = this.beams, k = clamp((this.night - 0.25) / 0.6), dark = Math.max(0.22 + 0.78 * k * k * (3 - 2 * k), Math.min(1, this.wet * 1.2) * 0.85);
    // Low graphics have no film to catch what is too bright. And many trucks together are not many times as bright.
    let near = 0; for (const d of this.trucks.drivers.values()) if (d.far < 45) near++;
    const plain = (software ? 0.5 : 1), crowd = 1 / (1 + Math.max(0, near - 2) * 0.16);
    for (const [id, p] of state.players) {
      const d = this.trucks.drivers.get(id); if (!p.inGame || !d || d.far > 260) continue;
      const s = d.seen, c = Math.cos(s.dir), z = Math.sin(s.dir), B = BODIES[d.kind], hot = s.burn ? 1.35 : 1, mine = id === me, fade = clamp((260 - d.far) / 80);
      L.onRoad(C, s.x + c * 4.4, s.y + z * 4.4, s.dir, 40, 8.5, "#ffe9b8", dark * 11 * hot * plain * fade * (mine ? 1 : 0.8 * crowd));
      if (d.brake > 0.25 && Math.abs(s.v) > 0.4) { const a = p.tow ? s.tail : s.dir, q = p.tow ? boxAt(s, -TRAILER.back + 0.6) : { x: s.x - c * 1.2, y: s.y - z * 1.2 }; L.onRoad(C, q.x, q.y, a + Math.PI, 6.5, 3.4, "#ff2a1a", (0.6 + dark * 2.6) * d.brake * plain * fade, 1); }
      if (dark > 0.45 && d.far < 120) { const h = C.height(s.x + c * 5, s.y + z * 5); for (const side of [1, -1]) { V.set(B.lamp[0] + 0.05, B.lamp[1], B.lamp[2] * side).applyMatrix4(d.cab); W.set(1, -0.02, side * 0.03).transformDirection(d.cab); L.inAir(V, W, h, "#ffe9b8", 0.75 * clamp((dark - 0.45) * 2.4) * hot * (mine ? 1 : crowd)); } }
      if (mine && this.spot) {
        const l = this.spot; V.set(B.lamp[0] - 0.4, B.lamp[1] + 1.2, 0).applyMatrix4(d.cab); W.set(B.lamp[0] + 24, B.lamp[1] - 1.6, 0).applyMatrix4(d.cab); l.position.copy(V); l.target.position.copy(W); l.target.updateMatrixWorld(); l.intensity = 46 * clamp((dark - 0.35) * 1.6) * hot;
      }
    }
    L.end();
  }

  /** Is this in the way when you look at your own trailer? */
  private hides(x: number, y: number, z: number, own: { x: number; y: number } | null): boolean {
    if (!own) return false;
    const c = this.camera.position, dx = own.x - c.x, dz = own.y - c.z, l = Math.hypot(dx, dz) || 1, k = ((x - c.x) * dx + (z - c.z) * dz) / l; void y;
    return k > 0 && k < l + 2 && Math.abs((x - c.x) * dz - (z - c.z) * dx) / l < (software ? 2.2 : 1.5);
  }
  private dust(state: TruckState, C: Country, me: string, dt: number): void {
    const self = this.trucks.drivers.get(me)?.seen, own = self ? boxAt(self, -TRAILER.axle + 1) : null;
    const F = this.fx, wet = state.weather === "storm"; this.puff += dt; const tick = this.puff > 0.06; if (tick) this.puff = 0;
    for (const [id, d] of this.trucks.drivers) {
      const p = state.players.get(id); if (!p?.inGame || d.far > 130) continue;
      const s = d.seen, fast = Math.abs(s.v), c = Math.cos(s.dir), z = Math.sin(s.dir), B = BODIES[d.kind], big = p.gear === "engine" ? 1.6 : 1, mine = id === me, a = s.dir + Math.PI;
      // The motor breathes: slow when it stands, and black clouds when it pulls
      let wait = (this.smoke.get(id) ?? 0) - dt * (1 + Math.max(0, d.pull) * 1.1 + (s.burn ? 8 : 0));
      if (wait < 0) {
        wait = 0.42; const both = d.kind !== "tusk" && d.kind !== "loaf", hard = d.pull > 1.2;
        for (const side of both ? [1, -1] : [1]) {
          V.set(B.pipe[0], B.pipe[1], B.pipe[2] * side).applyMatrix4(d.cab);
          if (s.burn) F.sparks(V.x - c * 2, V.y + 0.8, V.z - z * 2, 2, "#ffb347", { speed: 4, up: 4, size: 0.07 });
          // Your own is thin and goes backwards, because the road is behind it. With low graphics a cloud is a disc, so it has to be small.
          else F.smoke(V.x, V.y + 0.2, V.z, 1, d.kind === "loaf" ? "#f2eef8" : hard ? (mine ? "#6a6274" : "#4d4656") : "#b9b2c2", { speed: mine ? 3.5 : 0.8, a, cone: 0.7, up: hard ? (mine ? 2.6 : 4) : 2, size: (hard ? 0.62 : 0.36) * big * (mine ? 0.6 : 1) * SMALL, life: mine ? 0.45 : hard ? 0.9 : 0.7, alpha: (hard ? (mine ? 0.3 : 0.55) : mine ? 0.2 : 0.34) * (software ? 0.5 : 1), gravity: -1 });
        }
      }
      this.smoke.set(id, wait);
      if (!tick) continue;
      const g = C.ground(s.x, s.y), h = g.h, wheel = p.tow ? boxAt(s, -TRAILER.axle) : { x: s.x, y: s.y };
      if (g.ford && fast > 2) for (const side of [1, -1]) F.burst(s.x + c * 3 - z * side * 1.3, h + 0.4, s.y + z * 3 + c * side * 1.3, 4, "#cdeef8", { speed: 5 + fast * 0.25, up: 4 + fast * 0.25, size: 0.32, a: s.dir + side * 1.3, cone: 1 });
      else if ((!g.hard || (g.road >= 0 && g.depot < 0 && C.roads[g.road].kind === "dirt")) && fast > 4) {
        // Beside the wheels and outwards. Behind your own trailer it would only hide it.
        for (const side of mine ? [1, -1] : [Math.random() < 0.5 ? 1 : -1]) { const w = mine ? 1.75 : 0.8, tc = Math.cos(p.tow ? s.tail : s.dir), ts = Math.sin(p.tow ? s.tail : s.dir), x = wheel.x - ts * side * w, y = wheel.y + tc * side * w; if (!mine && this.hides(x, 0, y, own)) continue; F.dust(x, y, 1, { color: wet ? "#8f7a63" : "#e0bf92", y: C.height(x, y) + LIFT, size: (1 + fast * 0.05) * SMALL * (mine ? 0.62 : 1), alpha: (mine ? 0.3 : 0.5) * (software ? 0.45 : 1), life: mine ? 0.6 : 0.8, ...(mine ? { a: s.dir + side * 1.75, cone: 0.5, speed: 4 + fast * 0.16 } : {}) }); } if (d.far < 50 && Math.random() < 0.3) F.burst(s.x, h + 0.3, s.y, 1, g.hard ? "#8a6a48" : "#6fa04a", { speed: 4, up: 4, size: 0.2, a: s.dir + Math.PI, cone: 1 }); }
      else if (Math.abs(p.u) > 1.3 || (p.slip > 0 && fast > 4) || (d.pull < -9 && fast > 5)) for (const side of [1, -1]) F.smoke(s.x - z * side * 1.2, h + 0.25 + LIFT * 0.6, s.y + c * side * 1.2, 1, "#efeaf2", { speed: 1.6, a: s.dir + side * 1.9, cone: 0.6, up: 0.8, size: (mine ? 0.55 : 0.85) * SMALL, alpha: (mine ? 0.34 : 0.45) * (software ? 0.5 : 1), life: 0.7 });
      else if (wet && fast > 9) for (const side of [1, -1]) F.smoke(wheel.x - z * side, C.height(wheel.x, wheel.y) + 0.3 + LIFT, wheel.y + c * side, 1, "#c8d8ea", { speed: 1.2, up: 1.6, a: s.dir + side * 1.9, cone: 0.5, size: (0.7 + fast * 0.02) * SMALL * (mine ? 0.75 : 1), alpha: (mine ? 0.16 : 0.24) * (software ? 0.5 : 1), life: 0.5 });
      if (p.gear === "leak" && fast > 2 && Math.random() < 0.12) { V.set(0, 1.2, 0).applyMatrix4(d.cab); this.debris.add("drop", V.x, V.y, V.z, { color: "#f08a3c", up: 0.5, wild: 0.4, size: 0.5 }); }
      // Who drags somebody else's trailer away makes sparks
      if (p.tug > 0 && p.what && !p.trailer) for (const side of [1, -1]) F.smoke(s.x - c * 1.2 - z * side * 1.2, h + 0.3 + LIFT * 0.6, s.y - z * 1.2 + c * side * 1.2, 1, "#f4eef4", { speed: 2.4, a: a, cone: 0.9, up: 1, size: (0.5 + p.tug * 0.5) * SMALL, alpha: 0.4 * (software ? 0.5 : 1), life: 0.6 });
      if (p.tug > 0 && p.what && Math.random() < 0.6) { const q = boxAt(s, 0); F.sparks(q.x, h + 1.1, q.y, 2, "#ffd27a", { speed: 5, up: 3 }); }
      if (p.stun > 0 && Math.random() < 0.5) { V.set(B.seat, B.roof + 1.9, 0).applyMatrix4(d.cab); F.star(V.x + Math.cos(this.t * 9) * 0.8, V.y, V.z + Math.sin(this.t * 9) * 0.8, 0.7, "#ffe27a", 0.16); }
    }
    if (tick) for (const q of state.spills.values()) if (Math.random() < 0.05) F.smoke(q.x, C.height(q.x, q.y) + 0.2, q.y, 1, "#f7d8b0", { speed: 0.4, up: 1.4, size: 0.7, alpha: 0.35 });
    // What boils, steams
    if (tick) for (const m of this.trucks.mems.values()) if (m.hot && m.seen > this.trucks.time - 0.1 && Math.random() < (software ? 0.18 : 0.3)) { V.set(-4.6, 3.5, 0).applyMatrix4(m.at); if (V.distanceTo(this.camera.position) < 90) F.smoke(V.x, V.y, V.z, 1, "#fff4e6", { speed: 0.5, up: 1.7, size: 0.75 * SMALL, alpha: software ? 0.12 : 0.22, life: 1.1, gravity: -0.6 }); }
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
  /** Nothing is left of a load. It goes in all directions, and whoever is close gets it on the windscreen. */
  private burst(f: { id: string; by: string; x: number; y: number }, me: string, h: number): void {
    const F = this.fx, L = this.trucks.loads, looks = L.looks(f.by), color = L.tint(f.by), s = this.trucks.drivers.get(f.id)?.seen, self = this.trucks.drivers.get(me)?.seen, wet = looks === "jelly" || looks === "soup", many = (k: string, n: number, o: object) => { for (let i = 0; i < n; i++) this.debris.add(k, f.x, h + 2.6, f.y, { color, ...o }); };
    N.makeRotationY(-(s?.tail ?? 0)).setPosition(f.x + Math.cos(s?.tail ?? 0) * 4.6, h, f.y + Math.sin(s?.tail ?? 0) * 4.6); this.loss(looks, color, software ? 3 : 6, N.clone(), s?.v ?? 0);
    if (wet) { many("drop", software ? 10 : 24, { up: 13, wild: 11, size: 1.2 }); for (let i = 0; i < 3; i++) F.burst(f.x, h + 1.5 + i, f.y, 12, color, { speed: 8 + i * 3, up: 9, size: 0.5 }); }
    if (looks === "jelly") many("jelly", 5, { up: 13, wild: 9, life: 9, size: 1.3 }); else if (looks === "piano") many("black", 8, { up: 13, wild: 9 }); else if (looks === "wheel") many("tread", 8, { up: 13, wild: 10 }); else if (looks === "giraffe") many("pillow", 3, { up: 11, wild: 5 });
    F.ring(f.x, f.y, 11, color, 0.55, h + 0.25); F.star(f.x, h + 3, f.y, 4.5); F.smoke(f.x, h + 2, f.y, software ? 3 : 9, "#fff4e6", { speed: 6, up: 4, size: software ? 0.7 : 1.3, alpha: software ? 0.3 : 0.7, life: 0.7 });
    const far = self ? Math.hypot(self.x - f.x, self.y - f.y) : 99, close = f.id === me ? 1 : clamp((26 - far) / 20); if (wet && close > 0) this.splat.throw(color, close);
    if (f.id === me) { F.shake(0.45); this.feel.hit(0.09); this.feel.punch(0.4); }
  }
  /** A place on somebody's truck. */
  private on(id: string, x: number, y: number, z: number): THREE.Vector3 | null { const d = this.trucks.drivers.get(id); return d && d.far < 160 ? V.set(x, y, z).applyMatrix4(d.cab) : null; }

  event(f: Fx, me: string, C: Country): void {
    const h = C.height(f.x, f.y), mine = f.id === me || ("by" in f && f.by === me), F = this.fx, K = this.trucks, D = this.debris;
    if (f.k === "bump" || f.k === "crash") {
      const s = K.drivers.get(f.id)?.seen, side = s ? Math.sign((f.y - s.y) * Math.cos(s.dir) - (f.x - s.x) * Math.sin(s.dir)) : 0; K.knock(f.id, f.n, -side); if ("by" in f && f.by) K.knock(f.by, f.n, side);
      F.star(f.x, h + 1.6, f.y, 1 + f.n * 0.14); F.sparks(f.x, h + 1.2, f.y, Math.min(26, 6 + f.n * 1.5), "#ffc861", { size: 0.08 });
      if (f.n > 8) { F.smoke(f.x, h + 1, f.y, 5, "#cfc8d6", { speed: 4, up: 2, size: 0.8, alpha: 0.6 }); D.add(["lamp", "bumper", "nut"][Math.floor(Math.random() * 3)], f.x, h + 1.4, f.y, { vx: s ? Math.cos(s.dir) * s.v * 0.4 : 0, vz: s ? Math.sin(s.dir) * s.v * 0.4 : 0, up: 7 }); D.add("nut", f.x, h + 1.4, f.y, { up: 6 }); }
      if (mine) { const m = K.drivers.get(me)?.seen, l = m ? Math.hypot(m.x - f.x, m.y - f.y) || 1 : 1; if (m) this.feel.kick((m.x - f.x) / l, (m.y - f.y) / l, Math.min(0.5, 0.12 + f.n * 0.025)); F.shake(Math.min(0.4, 0.08 + f.n * 0.02)); if (f.n > 7) this.feel.hit(0.05); }
    }
    else if (f.k === "boink") { K.knock(f.id, 4); F.star(f.x, h + 1.2, f.y, 2); F.burst(f.x, h + 1.6, f.y, 7, "#b06a3c", { speed: 6, up: 6, size: 0.4 }); if (mine) F.shake(0.2); }
    else if (f.k === "hitch") {
      // First it rolls towards you, and then it falls into the lock.
      F.dust(f.x, f.y, 3, { y: h, size: 0.9 });
      this.soon.push({ at: this.t + HITCH, go: () => {
        const q = this.on(f.id, -0.6, 1.2, 0); if (!q) return; const { x, y, z } = q, d = K.drivers.get(f.id)!; K.knock(f.id, 14); d.dive.v += 2.2; K.jolt(f.id, 2.6); K.thumb(f.id);
        F.ring(x, z, 5, "#ffffff", 0.35, y - 1); F.star(x, y + 0.4, z, 2.4, "#fff3c0", 0.14); F.sparks(x, y, z, 16, "#ffc861", { speed: 7, up: 5 }); F.dust(x, z, 6, { y: y - 1, size: 1.4 }); if (mine) { F.shake(0.26); this.feel.hit(0.055); this.feel.punch(0.16); }
      } });
    }
    else if (f.k === "drop" || f.k === "unhook") F.dust(f.x, f.y, 6, { y: h, size: 1.5 });
    else if (f.k === "steal") { this.ropes.end(f.by, true); K.cheer(f.by, 1.8); K.fist(f.id); K.knock(f.id, 14); K.knock(f.by, 12); this.soon.push({ at: this.t + 0.3, go: () => { K.jolt(f.by, 3); K.knock(f.by, 9); const q = this.on(f.by, -0.6, 1.2, 0); if (q) { F.sparks(q.x, q.y, q.z, 12); F.ring(q.x, q.z, 4, "#ffffff", 0.3, q.y - 1); } } }); F.ring(f.x, f.y, 7, "#ff5a4f", 0.5, h + 0.2); F.star(f.x, h + 2.5, f.y, 3); F.sparks(f.x, h + 1.1, f.y, 18); if (mine) { F.shake(0.4); this.feel.hit(0.09); } }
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
    else if (f.k === "paid") { const top = f.grade >= 90; this.arrivals.start(f, me, C); K.cheer(f.id, top ? 3 : 1.4); F.ring(f.x, f.y, top ? 9 : 5, top ? "#ffd34d" : "#7dff8f", 0.6, h + 0.2); F.confetti(f.x, h + 3, f.y, top ? 90 : f.grade >= 62 ? 40 : 14); if (top) for (let i = 0; i < 8; i++) D.add("star", f.x, h + 3, f.y, { up: 11, wild: 5, life: 2.2 }); if (mine) { F.shake(0.18); this.feel.punch(0.4); } }
    else if (f.k === "burst") this.burst(f, me, h);
    // It holds, only just: everything on it jumps, and so do you.
    else if (f.k === "fright") { const L = K.loads, at = N.makeRotationY(-(K.drivers.get(f.id)?.seen.tail ?? 0)).setPosition(f.x + Math.cos(K.drivers.get(f.id)?.seen.tail ?? 0) * 4.6, h, f.y + Math.sin(K.drivers.get(f.id)?.seen.tail ?? 0) * 4.6), kind = f.by; if (kind) this.loss(L.looks(kind), L.tint(kind), software ? 1 : 3, at.clone(), K.drivers.get(f.id)?.seen.v ?? 0); K.jolt(f.id, 6); K.knock(f.id, 10); F.ring(f.x, f.y, 6, "#ffffff", 0.35, h + 0.3); F.star(f.x, h + 4.6, f.y, 3, "#fff3c0", 0.16); if (mine) { F.shake(0.25); this.feel.hit(0.06); } }
    // It falls on the truck out of nowhere, and the truck feels that.
    else if (f.k === "buy") { const d = K.drivers.get(f.id), q = this.on(f.id, 1, 3.6, 0); if (d && q) { d.rise.v -= 3.2; d.dive.v -= 1.2; K.thumb(f.id); F.star(q.x, q.y, q.z, 3.2, "#fff3c0", 0.16); F.sparks(q.x, q.y, q.z, software ? 10 : 26, "#ffc861", { speed: 8, up: 6 }); F.ring(q.x, q.z, 5, "#ffd34d", 0.4, C.height(q.x, q.z) + 0.3); F.dust(q.x, q.z, software ? 3 : 7, { y: C.height(q.x, q.z), size: 1.2 }); if (mine) F.shake(0.12); } }
    else if (f.k === "rope") { F.ring(f.x, f.y, 5, "#ffd34d", 0.4, h + 0.3); if (mine) this.feel.punch(0.12); }
    else if (f.k === "coin") { F.star(f.x, h + 1.4, f.y, 1.1, "#ffe27a", 0.14); F.sparks(f.x, h + 1.2, f.y, 5, "#ffd34d", { speed: 4, up: 6, size: 0.07 }); }
    else if (f.k === "cash" || f.k === "block") { K.cheer(f.id, 1); const q = this.on(f.id, 1, 3.4, 0); if (q) for (let i = 0; i < 6; i++) D.add("star", q.x, q.y, q.z, { up: 9, wild: 4, size: 0.75, life: 1.3 }); }
    // The victim got loose: the thief is thrown off, and shakes his head about it.
    else if (f.k === "shake") { this.ropes.end(f.by, false); K.fist(f.by); K.daze(f.by); this.soon.push({ at: this.t + 0.2, go: () => { const q = this.on(f.by, 2.4, 4, 0); if (q) { F.burst(q.x, q.y, q.z, 8, "#ffe9c4", { speed: 4, up: 4, size: 0.25 }); K.knock(f.by, 10, -1); } } }); K.cheer(f.id, 1.2); K.knock(f.by, 12, 1); const q = this.on(f.by, 2.4, 4.6, 0); if (q) F.star(q.x, q.y, q.z, 2.6, "#8fe0ff"); F.sparks(f.x, h + 1.2, f.y, 16, "#8fe0ff"); F.ring(f.x, f.y, 6, "#8fe0ff", 0.4, h + 0.2); if (mine) this.feel.punch(0.25); }
    else if (f.k === "order") { F.boom(f.x, h + 2, f.y, 2.4, "#ff6a4a"); F.ring(f.x, f.y, 12, "#ff6a4a", 0.7, h + 0.3); }
    else if (f.k === "shine") { const q = this.on(f.id, -4.6, 5, 0); if (q) { F.star(q.x, q.y, q.z, 1.6, "#ffe27a", 0.2); for (let i = 0; i < 2; i++) this.debris.add("star", q.x, q.y, q.z, { up: 8, wild: 4 }); } }
    else if (f.k === "out") { K.cheer(f.id, 1.2); F.ring(f.x, f.y, 5, "#ffffff", 0.35, h + 0.3); F.burst(f.x, h + 3.4, f.y, 10, "#ffffff", { speed: 6, up: 6, size: 0.3 }); }
    else if (f.k === "gold") { F.boom(f.x, h + 2, f.y, 3, "#ffd34d"); }
  }
}
const state = (s: Show, id: string): string => s.trucks.gears.get(id) ?? "";
