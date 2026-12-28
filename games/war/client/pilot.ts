import * as THREE from "three";
import { FLIGHT } from "../helm.ts";

/** What the hands do: from -1 to 1. */
export interface Hands { turn: number; go: number; boost: boolean }
export interface World { /** Round things that you go around. Homes are below zero. */ places: { i: number; x: number; y: number; z: number; r: number }[]; ways: { a: THREE.Vector3; b: THREE.Vector3 }[]; hole: number }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), ease = (k: number, dt: number) => 1 - Math.exp(-k * dt);
export const near = (a: number, b: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

/** How your own small ship moves. It stays near the plane of the map by itself, goes over planets in a nice curve, and drifts a little. */
export class Pilot {
  readonly p = new THREE.Vector3(); readonly v = new THREE.Vector3();
  yaw = 0; pitch = 0; bank = 0; speed = 0;
  /** How far a barrel roll is, from 0 to 1, and which way. */
  roll = 1; rollWay = 1;
  boosting = false; lane = false;
  /** Seconds that something else pushes you. */ gift = 0;
  private rate = 0; private up = 0;
  /** Goes there by itself until you steer. */
  auto: { x: number; z: number; stop: number } | null = null;
  /** Circles this slowly while nobody steers. */
  orbit: { x: number; z: number; r: number } | null = null; private idle = 0;
  readonly q = new THREE.Quaternion(); readonly ahead = new THREE.Vector3(0, 0, 1);
  private a = new THREE.Vector3(); private e = new THREE.Euler();
  /** Calls back when something happens that you hear. */
  constructor(private tell: (what: "hole" | "lane" | "bump") => void) {}
  place(x: number, y: number, z: number, yaw: number): void { this.p.set(x, y, z); this.v.set(0, 0, 0); this.yaw = yaw; this.speed = this.rate = this.bank = this.up = 0; this.auto = null; this.roll = 1; }
  spin(way: number): void { if (this.roll >= 1) { this.roll = 0; this.rollWay = way; } }
  update(dt: number, h: Hands, w: World): void {
    let { turn, go, boost } = h; const gift = this.gift > 0; this.gift = Math.max(0, this.gift - dt);
    if (this.auto) {
      if (Math.abs(turn) > 0.2 || Math.abs(go) > 0.3 || boost) this.auto = null;
      else {
        const dx = this.auto.x - this.p.x, dz = this.auto.z - this.p.z, d = Math.hypot(dx, dz), off = near(this.yaw, Math.atan2(dx, dz));
        turn = clamp(-off * 2.2, -1, 1); boost = d > 38 && Math.abs(off) < 0.25; go = d < this.auto.stop ? 0 : Math.abs(off) > 1 ? 0.35 : clamp((d - this.auto.stop) / 9 + 0.25, 0.25, 1);
        if (d < this.auto.stop) this.auto = null;
      }
    }
    this.idle = this.auto || Math.abs(turn) > 0.08 || Math.abs(go) > 0.08 || boost ? 0 : this.idle + dt;
    const round = this.idle > 0.3 ? this.orbit : null;
    if (round) {
      const dx = this.p.x - round.x, dz = this.p.z - round.z, d = Math.hypot(dx, dz) || 1, way = Math.sign(this.ahead.x * dz - this.ahead.z * dx) || 1, want = round.r * FLIGHT.orbit, off = clamp((d - want) / want * 1.6, -0.9, 0.9), out = Math.atan2(dx, dz);
      turn = clamp(-near(this.yaw, out + way * (Math.PI / 2 + off)) * 1.1, -0.75, 0.75); go = 0;
    }
    // Along a lane everything goes faster.
    let lane = false;
    if (go > 0.3) for (const l of w.ways) {
      const bx = l.b.x - l.a.x, bz = l.b.z - l.a.z, long = Math.hypot(bx, bz), t = clamp(((this.p.x - l.a.x) * bx + (this.p.z - l.a.z) * bz) / (long * long), 0, 1), x = l.a.x + bx * t, z = l.a.z + bz * t, dx = x - this.p.x, dz = z - this.p.z, off = Math.hypot(dx, dz), along = Math.abs(this.ahead.x * bx + this.ahead.z * bz) / long;
      if (off < 1.9 && along > 0.86 && t > 0.01 && t < 0.99) { lane = true; if (Math.abs(turn) < 0.35) { this.p.x += dx * dt * 2.2; this.p.z += dz * dt * 2.2; } break; }
    }
    if (lane && !this.lane) this.tell("lane");
    this.lane = lane; this.boosting = boost ||= gift;
    const most = boost ? FLIGHT.boost : FLIGHT.speed * (lane ? FLIGHT.lane : 1), want = boost ? most : round ? FLIGHT.circle : Math.max(0, go) * most, k = go < -0.2 ? FLIGHT.brake : want > this.speed ? FLIGHT.go : round ? 1.7 : FLIGHT.glide * (this.speed > FLIGHT.speed * 1.3 ? 2.2 : 1);
    this.speed += (want - this.speed) * ease(k, dt);
    const fast = clamp((this.speed - FLIGHT.speed) / (FLIGHT.boost - FLIGHT.speed), 0, 1);
    this.rate += (-turn * (FLIGHT.turn + (FLIGHT.fast - FLIGHT.turn) * fast) - this.rate) * ease(6.5, dt);
    this.yaw += this.rate * dt;
    this.ahead.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.v.lerp(this.a.copy(this.ahead).multiplyScalar(this.speed), ease(FLIGHT.grip, dt));
    // The edge of the map turns you around softly.
    const far = Math.hypot(this.p.x, this.p.z), rim = Math.hypot(this.p.x / FLIGHT.wide, this.p.z);
    if (rim > FLIGHT.edge) { const home = Math.atan2(-this.p.x, -this.p.z), off = near(this.yaw, home); this.yaw += off * dt * 1.8; this.v.addScaledVector(this.a.set(-this.p.x / far, 0, -this.p.z / far), (rim - FLIGHT.edge) * dt * 4); }
    // The black hole pulls, and whoever comes too close comes out somewhere else.
    if (far < 16 * w.hole && far > 0.1) { const pull = (1 - far / (16 * w.hole)) ** 2 * 40; this.v.x -= this.p.x / far * pull * dt; this.v.z -= this.p.z / far * pull * dt; }
    if (far < 2.4 * w.hole) { const a = Math.random() * 6.283; this.tell("hole"); this.place(Math.cos(a) * 62, 6, Math.sin(a) * 62, Math.atan2(-Math.cos(a), -Math.sin(a)) + 0.5); this.speed = FLIGHT.boost; this.v.copy(this.ahead).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(FLIGHT.boost); return; }
    // How high: over the map, and over a planet when one is in the way.
    let high = 1.3;
    for (const o of w.places) { const d = Math.hypot(o.x - this.p.x, o.z - this.p.z), r = o.i < 0 ? o.r * 1.35 : o.r * 1.42; if (d < r * 1.75) { const c = clamp(d / (r * 1.75), 0, 1), arc = Math.sqrt(1 - c * c); high = Math.max(high, o.y + (o.i < 0 ? 5.4 : r * 1.12) * arc + 1.3 * (1 - arc)); } else if (d < r * 3) high += (o.y * 0.6) * (1 - (d - r * 1.75) / (r * 1.25)); }
    this.up += ((high - this.p.y) * 7 - this.up * 4.6) * dt * 1.6; this.p.y += this.up * dt;
    this.p.x += this.v.x * dt; this.p.z += this.v.z * dt;
    for (const o of w.places) {
      // Never through a planet.
      this.a.set(this.p.x - o.x, this.p.y - o.y, this.p.z - o.z); const d = this.a.length(), r = o.i < 0 ? o.r * 1.12 : o.r * 1.2;
      if (d < r && d > 0.01) { this.p.addScaledVector(this.a, (r - d) / d * Math.min(1, dt * 14)); this.up = Math.max(this.up, 2); }
    }
    const flat = Math.hypot(this.v.x, this.v.z);
    this.pitch += (clamp(-Math.atan2(this.up, Math.max(6, flat)) * 0.9, -0.8, 0.8) - this.pitch) * ease(6, dt);
    this.bank += (clamp(-this.rate * 0.44, -FLIGHT.bank, FLIGHT.bank) - this.bank) * ease(5.5, dt);
    if (this.roll < 1) this.roll = Math.min(1, this.roll + dt / 0.62);
    const r = this.roll < 1 ? this.roll * this.roll * (3 - 2 * this.roll) * Math.PI * 2 * this.rollWay : 0;
    this.q.setFromEuler(this.e.set(this.pitch, this.yaw, this.bank + r, "YXZ"));
  }
  /** Something soft that you flew into. */
  push(x: number, z: number, hard: number): void { this.v.x += x * hard; this.v.z += z * hard; this.speed *= 0.8; this.tell("bump"); }
  get turning(): number { return this.rate; }
}
