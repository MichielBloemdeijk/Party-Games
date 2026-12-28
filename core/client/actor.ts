import * as THREE from "three";
import type { SkinDef } from "../shared/common.ts";
import { ModernBody } from "./models.ts";
import { still } from "./portraits.ts";
import { rim } from "./shade.ts";

/** What people in the menus can do. The first ones have a button in the lobby. */
export const EMOTES = ["wave", "dance", "jump", "spin", "cheer"] as const;
export type Emote = (typeof EMOTES)[number];
export type Doing = "" | "sit" | "groove" | Emote | "land" | "bump" | "look";
/** Seconds that it takes. The others go on until something else comes. */
const LONG: Partial<Record<Doing, number>> = { wave: 1.9, dance: 4.4, jump: 0.75, spin: 0.9, cheer: 1.8, land: 0.5, bump: 0.7, look: 1.6 };

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const soft = (k: number) => k * k * (3 - 2 * k), hump = (k: number) => Math.sin(Math.min(1, Math.max(0, k)) * Math.PI);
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
  private seed = Math.random() * 10; private vx = 0; private vz = 0; private drop = 0; private fallV = 0; private push = { x: 0, z: 0 };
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
    this.obj.add(this.body.obj);
    this.rest = new Map(["head", "spine", "upperlegl", "upperlegr", "lowerlegl", "lowerlegr", "upperarml", "upperarmr", "lowerarml", "lowerarmr"].flatMap((n) => (this.bones[n] ? [[this.bones[n], this.bones[n].quaternion.clone()] as const] : [])));
    // The first pose grows out of nothing. Not here.
    for (let i = 0; i < 4; i++) this.body.pose({ ...still, dt: 0.1, aim: Math.PI / 2 - this.facing });
    return true;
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
    const long = LONG[this.doing], t = this.time, b = this.body, at = b.obj.position;
    if (long && t > long) { this.doing = ""; this.time = 0; }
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
    this.squashV += (-this.squash * 210 - this.squashV * 15) * dt; this.squash += this.squashV * dt;
    let up = 0, turn = 0, side = 0, tip = 0, jump = 0, cheer = false; const bob = Math.abs(Math.sin(beat * Math.PI)), swing = Math.sin(beat * Math.PI + this.seed * 0.02), D = this.doing, k = long ? Math.min(1, t / long) : 0;
    if (D === "groove") { up = (1 - bob) * 0.09; side = swing * 0.11; turn = swing * 0.35; }
    if (D === "dance") {
      const part = Math.floor(beat / 2) % 3; up = (1 - bob) * 0.16; side = swing * 0.17;
      if (part === 0) turn = swing * 0.7; else if (part === 1) turn = (beat % 2) * Math.PI; else { turn = swing * 0.4; up += (1 - bob) * 0.22; }
      const ease = Math.min(1, t * 4, (long! - t) * 4); up *= ease; side *= ease; if (part !== 1) turn *= ease;
    }
    if (D === "jump") { const q1 = 0.18, h = (k - q1) / (1 - q1); if (k < q1) this.squash = -0.16 * hump(k / q1 / 2); else { jump = 4 * h * (1 - h) * 1.05; air = h < 0.96; } if (k > 0.97 && this.squashV > -3) this.squashV = -6; }
    if (D === "spin") { turn = soft(k) * Math.PI * 4; jump = hump(k) * 0.55; }
    if (D === "cheer") { cheer = true; up = Math.abs(Math.sin(t * 7)) * 0.16; }
    if (D === "bump") tip = Math.sin(k * Math.PI * 3) * 0.32 * (1 - k);
    if (D === "wave") { turn = 0; side = Math.sin(t * 9) * 0.035; }
    at.y = up + jump + this.drop; if (D === "sit") at.y -= 0.2;
    this.lean += ((this.roll ? Math.min(0.2, go * 0.02) : 0) - this.lean) * Math.min(1, dt * 8);
    const s = Math.max(-0.32, Math.min(0.3, this.squash)); b.obj.scale.set(1 - s * 0.5, 1 + s, 1 - s * 0.5); b.obj.rotation.set(tip * 0.4, 0, side + tip * 0.5);
    const aim = Math.PI / 2 - (this.facing + turn);
    // The animation only writes what changed, so what was added on top the last time has to come off first.
    for (const [o, was] of this.rest) o.quaternion.copy(was);
    // The body thinks in the world of the rules, where y is our z.
    b.pose({ ...still, dt, aim, vx: Math.sin(this.facing) * go, vy: Math.cos(this.facing) * go, cheer, air: air || undefined });
    for (const [o, was] of this.rest) was.copy(o.quaternion);
    this.limbs(D, t, k, beat);
  }
  /** Turns a bone on top of the animation. */
  private bend(name: string, axis: THREE.Vector3, a: number): void { const o = this.bones[name]; if (o) o.quaternion.multiply(q.setFromAxisAngle(axis, a)); }
  private limbs(D: Doing, t: number, k: number, beat: number): void {
    const s = Math.sin(beat * Math.PI);
    if (D === "sit") {
      for (const [n, side] of [["l", 1], ["r", -1]] as const) { this.bend(`upperleg${n}`, X, -1.45 + side * 0.04); this.bend(`lowerleg${n}`, X, 1.15 + Math.sin(t * 2.1 + side) * 0.28); }
      this.bend("spine", X, 0.05 + s * 0.04); this.bend("head", Z, s * 0.08);
    }
    if (D === "wave") {
      const on = Math.min(1, t * 6, (1.9 - t) * 5), w = Math.sin(t * 11) * 0.45;
      this.lift("r", on, w); this.bend("head", Z, 0.14 * on);
    }
    if (D === "groove") { this.bend("head", Z, s * 0.13); this.bend("spine", Y, s * 0.16); this.lift("l", 0.34 + s * 0.12, 0); this.lift("r", 0.34 - s * 0.12, 0); }
    if (D === "dance") {
      const part = Math.floor(beat / 2) % 3, on = Math.min(1, t * 5, (4.4 - t) * 5), up = Math.max(0, s), down = Math.max(0, -s);
      if (part === 0) { this.lift("r", up * on, 0); this.lift("l", down * on, 0); } else if (part === 1) { this.lift("r", 0.62 * on, 0); this.lift("l", 0.62 * on, 0); } else { this.lift("r", (0.75 + s * 0.2) * on, s * 0.3); this.lift("l", (0.75 - s * 0.2) * on, s * 0.3); }
      this.bend("head", Z, s * 0.16 * on);
    }
    if (D === "jump" || D === "spin") { const on = hump(k); this.lift("r", on * 0.85, 0); this.lift("l", on * 0.85, 0); }
    if (D === "look") this.bend("head", Y, Math.sin(k * Math.PI * 2) * 0.6);
    if (this.drop > 0.3) { const w = Math.sin(this.time * 22) * 0.3; this.lift("r", 0.85, w); this.lift("l", 0.85, -w); }
  }
  /** Raises an arm: 0 hangs down, 1 is straight up. */
  private lift(side: "l" | "r", k: number, wag: number): void {
    const arm = this.bones[`upperarm${side}`], low = this.bones[`lowerarm${side}`]; if (!arm || !low) return;
    const on = Math.max(0, Math.min(1, k)); arm.quaternion.slerp(UP[side], on);
    q.setFromAxisAngle(Z, (side === "l" ? -0.25 : 0.25) + wag); low.quaternion.slerp(q, on);
  }
  dispose(): void { this.body.dispose(); this.obj.removeFromParent(); }
}
/** An arm that points up and a bit out, in the space of its shoulder: the bone runs along y, and the elbow bends to the head. */
const UP = {
  l: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-0.86, 0.51, 0), new THREE.Vector3(0.51, 0.86, 0), new THREE.Vector3(0, 0, -1))),
  r: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-0.86, -0.51, 0), new THREE.Vector3(-0.51, 0.86, 0), new THREE.Vector3(0, 0, -1))),
};
