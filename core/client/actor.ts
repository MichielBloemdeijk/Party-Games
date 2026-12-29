import * as THREE from "three";
import type { SkinDef } from "../shared/common.ts";
import type { Expression } from "./face.ts";
import { ModernBody } from "./models.ts";
import { still } from "./portraits.ts";
import { rim } from "./shade.ts";

/** What people in the menus can do. The first ones have a button in the lobby. */
export const EMOTES = ["wave", "dance", "jump", "spin", "cheer"] as const;
export type Emote = (typeof EMOTES)[number];
export type Doing = "" | "sit" | "groove" | Emote | "land" | "bump" | "look" | "ready" | "launch" | "scratch" | /** Hands on a table, looking down. */ "lean";
/** Seconds that it takes. The others go on until something else comes. */
const LONG: Partial<Record<Doing, number>> = { wave: 1.9, dance: 5.4, jump: 0.75, spin: 0.9, cheer: 2.1, land: 0.5, bump: 0.7, look: 1.6, ready: 1.5, launch: 1.4, scratch: 2.2 };
/** How many ways there are to stand and listen to the music. */
export const STYLES = 5;

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const soft = (k: number) => k * k * (3 - 2 * k), hump = (k: number) => Math.sin(Math.min(1, Math.max(0, k)) * Math.PI);

/** Leave a beat for the eyes to react before the rest of the gesture catches up. */
function expression(doing: Doing, t: number, falling: boolean): Expression {
  if (falling) return "surprise";
  switch (doing) {
    case "wave": return t < 0.33 ? "joy" : t < 0.75 ? "wink" : "joy";
    case "bump": return t < 0.28 ? "surprise" : "sad";
    case "land": return t < 0.14 ? "blink" : "joy";
    case "jump": return t < 0.11 ? "focus" : t < 0.27 ? "surprise" : "joy";
    case "cheer": return t < 0.82 ? "victory" : "joy";
    case "dance": return t % 2.7 < 0.48 ? "wink" : "joy";
    case "ready": case "spin": return "wink";
    case "launch": return t < 0.3 ? "focus" : "surprise";
    case "scratch": return t > 0.48 && t < 1.28 ? "surprise" : "calm";
    default: return "calm";
  }
}
/**
 * One of the shared characters in a menu: it stands, sits, walks to a place, and shows what it feels with its whole body.
 * `obj` is where the feet are. Facing 0 looks at +z, which is where the camera is.
 */
export class Actor {
  readonly obj = new THREE.Group();
  body!: ModernBody;
  color = ""; private key = "";
  /** Where to walk to, or null. */
  goal: { x: number; z: number } | null = null;
  /** Which way it looks when it stands still. */
  face = 0;
  speed = 3.4;
  /** Walks on the spot in this direction, because the ground moves instead. */
  roll = 0;
  doing: Doing = "";
  private time = 0; private facing = 0; private lean = 0; private squash = 0; private squashV = 0; private bones: Record<string, THREE.Object3D> = {};
  private rest = new Map<THREE.Object3D, THREE.Quaternion>();
  /** Its own way to move while nothing happens: 0 to STYLES - 1. */
  style = Math.floor(Math.random() * STYLES);
  private seed = Math.random() * 10; private glasses: THREE.Object3D | null = null; private cool = 0; private wantCool = false; private vx = 0; private vz = 0; private drop = 0; private fallV = 0; private push = { x: 0, z: 0 };
  /** Calls back when its feet hit the ground, with how hard. */
  onLand: (hard: number) => void = () => {};

  constructor(color: string, skin: SkinDef) { this.wear(color, skin); this.facing = this.face; }
  /** Other clothes, on the spot. */
  wear(color: string, skin: SkinDef): boolean {
    const key = color + JSON.stringify(skin);
    if (key === this.key) return false;
    this.key = key; this.color = color;
    if (this.body) { this.obj.remove(this.body.obj); this.body.dispose(); }
    this.body = new ModernBody(color, skin);
    this.body.obj.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = true; for (const m of [o.material].flat() as THREE.Material[]) rim(m, 0.55); } this.bones[o.name] = o; });
    this.obj.add(this.body.obj); lighter(this.body, color);
    // The glasses go along to the new head.
    if (this.glasses) { this.glasses.position.z = GLASSES[skin.shape] ?? 0.6; this.bones.head?.add(this.glasses); }
    this.skin = skin; this.rest = new Map(["head", "spine", "upperlegl", "upperlegr", "lowerlegl", "lowerlegr", "upperarml", "upperarmr", "lowerarml", "lowerarmr"].flatMap((n) => (this.bones[n] ? [[this.bones[n], this.bones[n].quaternion.clone()] as const] : [])));
    // The first pose grows out of nothing. Not here.
    for (let i = 0; i < 4; i++) this.body.pose({ ...still, dt: 0.1, aim: Math.PI / 2 - this.facing });
    return true;
  }
  private skin!: SkinDef;
  /** Puts on glasses like stars, or takes them off. Whoever is ready wears them. */
  shades(on: boolean): void {
    if (on === this.wantCool) return; this.wantCool = on;
    if (on && !this.glasses) { this.glasses = stars(); this.glasses.position.z = GLASSES[this.skin.shape] ?? 0.6; this.bones.head?.add(this.glasses); }
  }
  do(what: Doing): void { this.doing = what; this.time = 0; }
  /** Lets it fall from this high. */
  fall(from: number): void { this.drop = from; this.fallV = 0; }
  get falling(): boolean { return this.drop > 0; }
  shove(x: number, z: number): void { this.push.x += x; this.push.z += z; this.squashV -= 4; if (this.doing !== "sit") this.do("bump"); }
  poke(power = 5): void { this.squashV -= power; }
  /** How high the head is, for a name above it. */
  get top(): number { return 1.72 + this.body.obj.position.y + this.drop; }

  /** `beat` counts the beats of the music. */
  update(dt: number, beat: number): void {
    this.time += dt;
    const duration = LONG[this.doing], b = this.body, at = b.obj.position;
    if (duration && this.time > duration) {
      const landed = this.doing === "jump" || this.doing === "spin";
      if (landed) this.squashV = this.doing === "jump" ? -5.2 : -3.4;
      this.do(landed ? "land" : "");
    }
    // ---- walking
    let go = 0, dir = this.facing;
    if (this.goal) {
      const dx = this.goal.x - this.obj.position.x, dz = this.goal.z - this.obj.position.z, d = Math.hypot(dx, dz);
      if (d < 0.06) { this.goal = null; this.vx = this.vz = 0; }
      else { const v = Math.min(this.speed, d * 5 + 0.4); this.vx = (dx / d) * v; this.vz = (dz / d) * v; this.obj.position.x += this.vx * dt; this.obj.position.z += this.vz * dt; go = v; dir = Math.atan2(dx, dz); }
    } else this.vx = this.vz = 0;
    if (this.roll) { go = Math.abs(this.roll); dir = Math.sign(this.roll) * Math.PI / 2; }
    this.obj.position.x += this.push.x * dt; this.obj.position.z += this.push.z * dt; const slow = Math.exp(-dt * 5); this.push.x *= slow; this.push.z *= slow;
    const want = go > 0.3 ? dir : this.face; this.facing += wrap(want - this.facing) * (1 - Math.exp(-dt * (go > 0.3 ? 12 : 7)));
    // ---- falling out of the sky
    let air = false;
    if (this.drop > 0) {
      this.fallV += 22 * dt; this.drop -= this.fallV * dt; air = true;
      if (this.drop <= 0) { this.drop = 0; this.squashV = -Math.min(13, this.fallV * 1.1); this.do("land"); this.onLand(Math.min(1, this.fallV / 14)); }
    }
    // ---- the whole body: a spring for squash, and what the emotes add
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const step = Math.min(left, 1 / 120);
      this.squashV -= (this.squash * 210 + this.squashV * 15) * step; this.squash += this.squashV * step;
    }
    let up = 0, turn = 0, side = 0, tip = 0, jump = 0; const D = this.doing, t = this.time, long = LONG[D], k = long ? Math.min(1, t / long) : 0;
    let slide = 0, crouch = 0; const S = this.style, own = beat + (S % 2) * 0.5, step = Math.sin(own * Math.PI), half = Math.sin(own * Math.PI * 0.5), down = 1 - Math.abs(step);
    if (D === "groove") {
      if (S === 0) { crouch = down * 0.42; side = step * 0.1; turn = step * 0.22; }
      else if (S === 1) { crouch = 0.12 + 0.1 * half; side = half * 0.12; turn = half * 0.4; slide = half * 0.05; }
      else if (S === 2) { crouch = down * 0.24; side = half * 0.07; turn = half * 0.25; }
      else if (S === 3) { slide = half * 0.2; side = -Math.cos(own * Math.PI * 0.5) * 0.09; crouch = down * 0.3; turn = half * 0.3; }
      else { crouch = 0.08 + 0.08 * Math.sin(t * 1.9 + this.seed); side = Math.sin(t * 0.7 + this.seed) * 0.05; turn = Math.sin(t * 0.55 + this.seed) * 0.5; }
    }
    if (D === "dance") {
      const part = this.part(beat), ease = Math.min(1, t * 4, (long! - t) * 4);
      if (part === 0) { crouch = 0.25 + down * 0.35; turn = step * 0.45; side = step * 0.12; } else if (part === 1) { crouch = 0.3 + down * 0.2; slide = -step * 0.2; side = step * 0.2; } else if (part === 2) { turn = (own % 2) * Math.PI; up = Math.abs(step) * 0.2; } else { up = Math.abs(step) * 0.42; crouch = down * 0.6; turn = half * 0.8; }
      up *= ease; side *= ease; slide *= ease; crouch *= ease; if (part !== 2) turn *= ease;
    }
    if (D === "ready") { crouch = hump(k * 5) * 0.8; up = hump((t - 0.24) * 2.6) * 0.5; turn = soft(Math.min(1, t * 1.7)) * Math.PI * 2; }
    if (D === "scratch") { side = -0.06 * hump(k); turn = 0.25 * hump(k); }
    if (D === "lean") { side = Math.sin(t * 0.6) * 0.03; turn = Math.sin(t * 0.42) * 0.22; }
    // Down, wait, and up like a rocket.
    if (D === "launch") { const q1 = 0.3, h = Math.max(0, t - q1); crouch = t < q1 ? soft(Math.min(1, t / 0.2)) * 1.25 : 0; jump = h * h * 46; air = h > 0; turn = h * h * 14; }
    if (D === "jump") {
      const h = (k - 0.18) / 0.82;
      if (h < 0) { crouch = hump(k / 0.36) * 0.55; this.squash = -0.12 * hump(k / 0.36); }
      else { jump = 4 * h * (1 - h) * 1.05; air = h < 0.96; }
    }
    if (D === "spin") { turn = soft(k) * Math.PI * 4; jump = hump(k) * 0.55; }
    if (D === "cheer") { up = Math.abs(Math.sin(t * 6)) * 0.45 * Math.min(1, (long! - t) * 3); crouch = (1 - Math.abs(Math.sin(t * 6))) * 0.6; }
    if (D === "bump") { tip = Math.sin(k * Math.PI * 3) * 0.32 * (1 - k); crouch = hump(k) * 0.46; }
    if (D === "land") crouch = hump(k * 1.6) * 0.68;
    if (D === "wave") { turn = 0; side = Math.sin(t * 9) * 0.035; }
    if (go > 0.3) { slide = crouch = 0; }
    at.x = slide; at.y = up + jump + this.drop - crouch * 0.12; if (D === "sit") at.y -= 0.2;
    this.lean += (Math.max(-0.4, Math.min(0.4, wrap(want - this.facing))) - this.lean) * (1 - Math.exp(-dt * 13));
    const s = Math.max(-0.32, Math.min(0.3, this.squash)); b.obj.scale.set(1 - s * 0.5, 1 + s, 1 - s * 0.5); b.obj.rotation.set(tip * 0.4, 0, side + tip * 0.5);
    const aim = Math.PI / 2 - (this.facing + turn);
    // The animation only writes what changed, so what was added on top the last time has to come off first.
    for (const [o, was] of this.rest) o.quaternion.copy(was);
    // The body thinks in the world of the rules, where y is our z.
    b.pose({ ...still, dt, aim, vx: Math.sin(this.facing) * go, vy: Math.cos(this.facing) * go, air: air || undefined, expression: expression(D, t, this.falling) });
    for (const [o, was] of this.rest) was.copy(o.quaternion);
    // Look into a turn before the feet follow. At rest only the shoulders breathe.
    this.bend("head", Y, this.lean * 0.82); this.bend("spine", Z, -this.lean * 0.35);
    if (!D && go < 0.3 && !air) {
      const breath = Math.sin(t * 2.4 + this.seed);
      this.bend("spine", X, breath * 0.026); this.bend("head", X, -0.035 - breath * 0.04);
    }
    if (crouch > 0.01) for (const n of ["l", "r"]) { this.bend(`upperleg${n}`, X, -0.62 * crouch); this.bend(`lowerleg${n}`, X, 1.1 * crouch); }
    this.limbs(D, t, k, own, S);
    // ---- glasses fall on the nose, and go up when they are not needed
    if (this.glasses) { this.cool += ((this.wantCool ? 1 : 0) - this.cool) * (1 - Math.exp(-dt * 9)); const c = this.cool; this.glasses.visible = c > 0.03; this.glasses.position.y = 0.45 + (1 - c) * 0.9; this.glasses.rotation.z = (1 - c) * 2.4; this.glasses.scale.setScalar(0.3 + 0.7 * c); }
  }
  /** Which figure of the dance: everybody who dances does the same one. */
  private part(beat: number): number { return Math.floor(beat / 2) % 4; }
  /** Turns a bone on top of the animation. */
  private bend(name: string, axis: THREE.Vector3, a: number): void { const o = this.bones[name]; if (o) o.quaternion.multiply(q.setFromAxisAngle(axis, a)); }
  private limbs(D: Doing, t: number, k: number, beat: number, S: number): void {
    const s = Math.sin(beat * Math.PI), h = Math.sin(beat * Math.PI * 0.5), hit = 1 - Math.abs(s);
    if (D === "sit") {
      for (const [n, side] of [["l", 1], ["r", -1]] as const) { this.bend(`upperleg${n}`, X, -1.45 + side * 0.04); this.bend(`lowerleg${n}`, X, 1.15 + Math.sin(t * 2.1 + side) * 0.28); }
      this.bend("spine", X, 0.05 + s * 0.04); this.bend("head", Z, s * 0.08);
    }
    if (D === "wave") {
      const on = Math.min(1, t * 6, (1.9 - t) * 5), w = Math.sin(t * 11);
      this.reach("r", 0.95, 0.46 - w * 0.14, 0.18, 0.67 + w * 0.64, 0.95, 0.26, on);
      this.reach("l", 0.7, -0.65, 0, -0.75, -0.5, 0.35, on * 0.8);
      this.bend("spine", Z, -0.1 * on); this.bend("head", Z, (0.18 + w * 0.045) * on);
    }
    if (D === "land" || D === "bump") {
      const brace = hump(k * 1.3), bump = D === "bump";
      for (const n of ["l", "r"] as const) this.reach(n, 0.75, bump ? -0.1 : -0.55, 0.26, 0.28, bump ? 0.8 : -0.25, 0.74, brace);
      this.bend("spine", X, brace * (bump ? -0.16 : 0.28)); this.bend("head", X, -0.13 * brace);
    }
    if (D === "groove") {
      if (S === 0) { this.bend("head", X, hit * 0.16); this.reach("l", 0.42, -0.85, 0.2 + s * 0.2, -0.1, 0.35 + s * 0.35, 0.9, 0.92); this.reach("r", 0.42, -0.85, 0.2 - s * 0.2, -0.1, 0.35 - s * 0.35, 0.9, 0.92); }
      else if (S === 1) { this.bend("head", Z, h * 0.16); this.reach("l", 0.78, -0.6, -0.1, -0.85, -0.42, 0.3, 0.95); this.reach("r", 0.78, -0.6, -0.1, -0.85, -0.42, 0.3, 0.95); this.bend("upperlegr", X, -0.16 * Math.max(0, s)); this.bend("lowerlegr", X, 0.25 * Math.max(0, s)); }
      else if (S === 2) { const c = 0.12 + Math.abs(s) * 0.75; for (const n of ["l", "r"] as const) this.reach(n, 0.42 + c * 0.2, -0.5, 0.7, -0.75 + c * 0.9, 0.5, 0.65, 0.95); this.bend("head", Z, h * 0.12); }
      else if (S === 3) { this.reach("l", 0.4 + h * 0.3, -0.85, 0.15, 0.2 + h * 0.4, -0.4, 0.6, 0.8); this.reach("r", 0.4 - h * 0.3, -0.85, 0.15, 0.2 - h * 0.4, -0.4, 0.6, 0.8); this.bend("head", Z, -h * 0.14); this.bend("spine", Y, h * 0.2); }
      else { this.bend("head", Y, Math.sin(t * 0.8 + this.seed) * 0.5); this.bend("head", X, -0.08 + Math.sin(t * 0.5) * 0.08); }
    }
    if (D === "dance") {
      const part = this.part(beat), on = Math.min(1, t * 5, (5.4 - t) * 5), up = s > 0;
      if (part === 0) { for (const [n, high] of [["r", up], ["l", !up]] as const) { if (high) this.reach(n, 0.72, 0.7, 0.1, 0.72, 0.72, 0.1, on); else this.reach(n, 0.75, -0.62, -0.1, -0.85, -0.4, 0.3, on); } }
      else if (part === 1) { const w = Math.max(-1, Math.min(1, s * 2)); this.reach("l", 0.25 + w * 0.7, -0.75, 0.45, 0.25 + w * 0.9, -0.7, 0.35, on); this.reach("r", 0.25 - w * 0.7, -0.75, 0.45, 0.25 - w * 0.9, -0.7, 0.35, on); }
      else if (part === 2) for (const n of ["l", "r"] as const) this.reach(n, 0.98, 0.2, 0, 0.95, 0.35, 0, on);
      else for (const n of ["l", "r"] as const) this.reach(n, 0.5, 0.45 + hit * -0.6, 0.2, 0.1, 0.98, 0.1, on);
      this.bend("head", Z, s * 0.2 * on);
    }
    if (D === "cheer") {
      const on = Math.min(1, t * 6, (2.1 - t) * 4), w = Math.sin(t * 6);
      for (const n of ["l", "r"] as const) {
        const pump = Math.max(0, n === "l" ? w : -w);
        this.reach(n, 0.85 - pump * 0.34, 0.22 + pump * 0.78, 0.18, 0.48 * pump, 1, 0.58 - pump * 0.53, on);
      }
      this.bend("spine", Z, 0.13 * w * on); this.bend("head", X, -0.08 * on);
    }
    if (D === "jump" || D === "spin") {
      const on = hump(k);
      for (const n of ["l", "r"] as const) this.reach(n, 0.6, 0.75, 0, 0.45, 0.9, 0, on * 0.95);
      const tuck = hump((k - 0.18) / 0.82);
      this.bend("upperlegl", X, -0.68 * tuck); this.bend("lowerlegl", X, 0.98 * tuck);
      this.bend("lowerlegr", X, 0.44 * tuck); this.bend("spine", Z, 0.12 * tuck);
    }
    if (D === "ready") { const on = Math.min(1, Math.max(0, t - 0.35) * 6, (1.5 - t) * 5); this.reach("r", 0.35, -0.3, 0.85, 0.05, 0.9, 0.45, on); this.reach("l", 0.78, -0.6, -0.1, -0.85, -0.42, 0.3, on); this.bend("head", Z, -0.12 * on); }
    if (D === "launch") { const go = t > 0.3 ? 1 : 0; for (const n of ["l", "r"] as const) if (go) this.reach(n, 0.16, 0.98, 0, 0.05, 1, 0, Math.min(1, (t - 0.3) * 12)); else this.reach(n, 0.5, -0.6, -0.6, 0.4, -0.7, -0.6, Math.min(1, t * 8)); }
    if (D === "scratch") { const on = Math.min(1, t * 5, (2.2 - t) * 5), w = Math.sin(t * 17) * 0.14; this.reach("r", 0.85, 0.42, 0.15, -0.62 + w, 0.78, 0, on); this.bend("head", Z, 0.16 * on); }
    if (D === "lean") { for (const n of ["l", "r"] as const) this.reach(n, 0.42, -0.62, 0.62, 0.22, -0.62, 0.75, 1); this.bend("spine", X, 0.36); this.bend("head", X, 0.05 + Math.sin(t * 0.9) * 0.06); this.bend("head", Y, Math.sin(t * 0.7) * 0.34); }
    if (D === "look") this.bend("head", Y, Math.sin(k * Math.PI * 2) * 0.6);
    if (this.drop > 0.3) { const w = Math.sin(this.time * 22) * 0.3; for (const n of ["l", "r"] as const) this.reach(n, 0.6, 0.72 + w * (n === "l" ? 1 : -1), 0.1, 0.4, 0.9, 0, 0.92); }
  }
  /** Points an arm: which way the upper part goes, and which way the lower part. x is away from the body, y is up and z is forward. `k` is how much of it, 0 to 1. */
  private reach(side: "l" | "r", ux: number, uy: number, uz: number, lx: number, ly: number, lz: number, k: number): void {
    const arm = this.bones[`upperarm${side}`], low = this.bones[`lowerarm${side}`]; if (!arm || !low || k <= 0) return;
    const m = side === "l" ? 1 : -1; along(ux * m, uy, uz, qa); along(lx * m, ly, lz, qb); qb.premultiply(qc.copy(qa).invert());
    arm.quaternion.slerp(qa, Math.min(1, k)); low.quaternion.slerp(qb, Math.min(1, k));
  }
  dispose(): void { this.body.dispose(); this.obj.removeFromParent(); }
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), m4 = new THREE.Matrix4(), ax = new THREE.Vector3(), ay = new THREE.Vector3(), az = new THREE.Vector3();
/** The way a bone has to turn to point there. Bones run along y, and the elbow is at the back. */
function along(x: number, y: number, z: number, out: THREE.Quaternion): void {
  ay.set(x, y, z).normalize(); az.set(0, Math.max(0, ay.z) * 2, -1); az.addScaledVector(ay, -az.dot(ay)).normalize(); ax.crossVectors(ay, az);
  out.setFromRotationMatrix(m4.makeBasis(ax, ay, az));
}
/** In the light of the menus the coat and the sleeves are the colour that you chose, and not a dark kind of it. */
export function lighter(body: ModernBody, color: string): void {
  body.obj.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return; const m = o.material as THREE.MeshStandardMaterial;
    if (/Body/.test(o.name)) m.color.set(color).multiplyScalar(1.32); else if (/_(Arm|Leg)/.test(o.name)) m.color.set(color).lerp(NAVY, 0.45).multiplyScalar(1.15);
  });
}
const NAVY = new THREE.Color("#232a4a");
/** Where the glasses sit, for every shape of head. */
const GLASSES: Record<string, number> = { capsule: 0.6, ball: 0.65, cone: 0.58, box: 0.56 };
let frames: THREE.BufferGeometry | null = null, gold: THREE.Material | null = null, pink: THREE.Material | null = null;
/** Glasses in the shape of two stars. */
function stars(): THREE.Object3D {
  gold ??= new THREE.MeshStandardMaterial({ color: "#ffc93d", roughness: 0.25, metalness: 0.35, emissive: "#7a4a00", emissiveIntensity: 0.5 }); pink ??= new THREE.MeshStandardMaterial({ color: "#ff4fa0", roughness: 0.08, metalness: 0.2, emissive: "#c0186a", emissiveIntensity: 0.55 });
  const outline = (r: number) => { const s = new THREE.Shape(); for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, k = i % 2 ? r * 0.58 : r; if (i) s.lineTo(Math.cos(a) * k, Math.sin(a) * k); else s.moveTo(Math.cos(a) * k, Math.sin(a) * k); } return s; };
  frames ??= new THREE.ExtrudeGeometry(outline(0.2), { depth: 0.03, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.02, bevelSegments: 2 }); const g = new THREE.Group(), glass = new THREE.ShapeGeometry(outline(0.155));
  for (const s of [-1, 1]) { const f = new THREE.Mesh(frames, gold), l = new THREE.Mesh(glass, pink); f.position.set(s * 0.22, 0, 0); l.position.set(s * 0.22, 0, 0.056); f.rotation.z = l.rotation.z = s * -0.12; g.add(f, l); }
  const bridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.1, 3, 8).rotateZ(Math.PI / 2), gold); bridge.position.set(0, 0.03, 0.01); g.add(bridge); g.visible = false; return g;
}
