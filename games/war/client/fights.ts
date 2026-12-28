import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { Effects } from "../../../core/client/effects.ts";
import { Swarm, broken } from "./hulls.ts";

/** Everything of a battle in space: ships that dive at each other in pairs, bolts, shields that light up where they are hit, explosions and wrecks. */
export interface Bolt { p: THREE.Vector3; v: THREE.Vector3; life: number; c: THREE.Color; /** What it hits: a ship, or nothing when it misses. */ at: Target | null; size: number }
export interface Target { p: THREE.Vector3; way: THREE.Vector3; size: number; /** Not there any more. */ gone?: boolean }
interface Hit { at: Target; local: THREE.Vector3; t: number; c: THREE.Color }
interface Wreck { half: number; p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; axis: THREE.Vector3; spin: number; size: number; c: THREE.Color; age: number; smoke: number }
const UP = new THREE.Vector3(0, 1, 0), FIRE = new THREE.Color("#7fd0ff"), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const BOLTS = software ? 60 : 170, HITS = 26, WRECKS = 12, KEEP = 60;

/** Where a ship is in its attack: it dives at the others, fires, breaks away and comes back wide. Pairs go one after another. */
export function attack(n: number, base: THREE.Vector3, foe: THREE.Vector3, T: number, size: number, out: { p: THREE.Vector3; way: THREE.Vector3; bank: number; fires: boolean }): void {
  const pair = n >> 1, wing = n & 1 ? 1 : -1, long = 4.2 + (pair % 3) * 0.5, u = (T / long + pair * 0.37 + (n & 1) * 0.025) % 1, a = u * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), dx = foe.x - base.x, dy = foe.y - base.y, dz = foe.z - base.z, d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d, wide = (pair % 2 ? -1 : 1) * d * (0.3 + 0.07 * (pair % 3)), high = d * (0.24 + 0.06 * (pair % 2)) * (pair % 3 === 1 ? -1 : 1), go = (0.5 - 0.5 * c) * 0.84, side = s * wide + wing * size * 0.62;
  out.p.set(base.x + dx * go - fz * side, base.y + dy * go + (0.5 + 0.5 * Math.sin(a + 0.9)) * high, base.z + dz * go + fx * side);
  const vg = 0.42 * s * Math.PI * 2, vs = c * wide * Math.PI * 2, vy = 0.5 * Math.cos(a + 0.9) * high * Math.PI * 2;
  out.way.set(dx * vg - fz * vs, dy * vg + vy, dz * vg + fx * vs).normalize();
  // It leans into its turn.
  const ag = c, as = -s * wide / d; out.bank = clamp((ag * 0.42 * (c * wide / d) - as * 0.42 * s) * 7, -1.25, 1.25);
  out.fires = u > 0.16 && u < 0.36;
}

export class Fights {
  readonly obj = new THREE.Group();
  readonly fx: Effects;
  private bolts: Bolt[] = []; private hits: Hit[] = []; private wrecks: Wreck[] = [];
  private shots: THREE.InstancedMesh; private shields: THREE.InstancedMesh; private where: THREE.InstancedBufferAttribute;
  private halves: Swarm[];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private a = new THREE.Vector3(); private b = new THREE.Vector3(); private x = new THREE.Vector3(); private y = new THREE.Vector3(); private tint = new THREE.Color(); private z = new THREE.Vector3(0, 0, 1);
  constructor(scene: THREE.Scene) {
    this.fx = new Effects(scene); this.fx.floor = -1e4;
    this.shots = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.05, 1), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), BOLTS);
    const ball = new THREE.SphereGeometry(1, 24, 14); this.where = new THREE.InstancedBufferAttribute(new Float32Array(HITS * 4), 4); ball.setAttribute("hit", this.where);
    // A shield is close around the ship. Only the part that was hit lights up, and a ring runs away from there.
    this.shields = new THREE.InstancedMesh(ball, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: "attribute vec4 hit; varying vec3 n, v, c, p; varying vec4 h; void main() { c = instanceColor; h = hit; p = position; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); n = normalize(mat3(instanceMatrix) * normal); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: "varying vec3 n, v, c, p; varying vec4 h; void main() { float d = distance(normalize(p), h.xyz), e = 1. - abs(dot(normalize(n), v)), r = h.w * 1.5, a = smoothstep(.95, .0, d) * (1. - h.w) + smoothstep(.22, .0, abs(d - r)) * (1. - h.w) * .7; vec2 q = vec2(atan(p.z, p.x) * 3., p.y * 5.); q.x += step(.5, fract(q.y * .5)) * .5; vec2 g = abs(fract(q) - .5); a *= .6 + .55 * smoothstep(.36, .48, max(g.x, g.y)); gl_FragColor = vec4(c * a * (.5 + e * 1.3), 1.); }" }), HITS);
    for (const m of [this.shots, this.shields]) { m.setColorAt(0, new THREE.Color()); m.frustumCulled = false; m.count = 0; m.renderOrder = 3; this.obj.add(m); }
    this.halves = broken().map((h) => new Swarm(h, WRECKS, this.obj));
  }
  clear(): void { this.bolts.length = this.hits.length = this.wrecks.length = 0; }
  /** Somebody shoots. One in four misses and flies on. */
  shoot(from: THREE.Vector3, at: Target, c: THREE.Color, size: number): void {
    if (this.bolts.length >= BOLTS) return;
    const miss = Math.random() < 0.25, to = this.a.copy(at.p); to.x += (Math.random() - 0.5) * at.size * (miss ? 3 : 0.6); to.y += (Math.random() - 0.5) * at.size * (miss ? 2 : 0.3); to.z += (Math.random() - 0.5) * at.size * (miss ? 3 : 0.6);
    const v = to.sub(from), l = v.length() || 1, fast = 26; this.bolts.push({ p: from.clone(), v: v.clone().multiplyScalar(fast / l), life: (l + (miss ? 7 : 0)) / fast, c, at: miss ? null : at, size });
  }
  private hit(at: Target, from: THREE.Vector3, c: THREE.Color): void {
    if (this.hits.length >= HITS) this.hits.shift();
    this.q.setFromUnitVectors(this.z, at.way).invert(); this.hits.push({ at, local: this.b.subVectors(from, at.p).applyQuaternion(this.q).normalize().clone(), t: 0, c });
  }
  /** A ship is gone: a white flash, fire with dark smoke around it, hot pieces that draw lines, a ring, and its two halves. */
  boom(p: THREE.Vector3, size: number, c: THREE.Color, way?: THREE.Vector3): void {
    const { fx } = this, r = size, { x, y, z } = p;
    fx.glow(x, y, z, r * 2.1, "#ffffff", 0.1, 1.9); fx.glow(x, y, z, r * 2.4, "#ffc27a", 0.5, 1.6);
    fx.smoke(x, y, z, 12, "#3a3440", { speed: r * 1.5, up: r * 0.5, size: r * 0.85, life: 2.2, alpha: 0.7, gravity: 0 });
    fx.smoke(x, y, z, 10, "#ff7a2a", { speed: r * 1.7, up: r * 0.6, size: r * 0.7, life: 0.75, glow: 1.5, gravity: 0 }); fx.smoke(x, y, z, 7, "#ffd27a", { speed: r, up: r * 0.4, size: r * 0.55, life: 0.4, glow: 2, gravity: 0 });
    for (const up of [1, -1]) fx.sparks(x, y, z, 14, "#ffb35a", { speed: r * 5.5, up: r * 4 * up, gravity: 0, life: 1.1, size: 0.05 * r, glow: 3 });
    fx.burst(x, y, z, 10, c, { speed: r * 3, up: r * 2, gravity: 0, size: 0.12 * r, life: 1.4, kind: "stones" }); fx.ring(x, z, r * 3.6, "#ffd9a0", 0.55, y, 1.5);
    if (!way) return;
    if (this.wrecks.length >= WRECKS * 2) this.wrecks.splice(0, 2);
    const q = new THREE.Quaternion().setFromRotationMatrix(this.m.lookAt(way, this.a.set(0, 0, 0), UP)), right = this.b.crossVectors(UP, way).normalize();
    for (const half of [0, 1]) this.wrecks.push({ half, p: p.clone(), v: way.clone().multiplyScalar(half ? 0.42 : -0.3).addScaledVector(right, half ? 0.12 : -0.16).add(this.a.set(0, half ? 0.1 : -0.13, 0)).multiplyScalar(size), q: q.clone(), axis: new THREE.Vector3(half ? 0.9 : -0.7, half ? 0.3 : 0.6, 0.35).normalize(), spin: half ? 0.55 : 0.4, size, c: c.clone().multiplyScalar(0.42), age: 0, smoke: 0 });
  }
  update(dt: number, far: number): void {
    const { m, q, s } = this; let n = 0;
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const o = this.bolts[i]; o.life -= dt;
      if (o.life <= 0) { if (o.at && !o.at.gone) { this.hit(o.at, this.x.copy(o.p).addScaledVector(o.v, -0.06), o.c); if (Math.random() < 0.4) this.fx.sparks(o.p.x, o.p.y, o.p.z, 3, "#ffe2a8", { speed: 4, up: 1.5, gravity: 0, life: 0.3, size: 0.04 }); } this.bolts.splice(i, 1); continue; }
      o.p.addScaledVector(o.v, dt);
      const w = o.size * (1 + far * 1.6); this.shots.setMatrixAt(n, m.compose(o.p, q.setFromUnitVectors(this.z, this.x.copy(o.v).normalize()), s.set(w, w, 0.9 * w))); this.shots.setColorAt(n++, this.tint.copy(o.c).lerp(WHITE, 0.3).multiplyScalar(2.6));
    }
    this.show(this.shots, n); n = 0;
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i]; if ((h.t += dt * 3.6) > 1 || h.at.gone) { this.hits.splice(i, 1); continue; }
      const k = h.at.size; this.shields.setMatrixAt(n, m.compose(h.at.p, q.setFromUnitVectors(this.z, h.at.way), s.set(0.86 * k, 0.6 * k, 1.35 * k))); this.where.setXYZW(n, h.local.x, h.local.y, h.local.z, h.t); this.shields.setColorAt(n++, this.tint.copy(FIRE).lerp(h.c, 0.35).multiplyScalar(1.5));
    }
    this.show(this.shields, n); if (n) this.where.needsUpdate = true;
    for (const w of this.halves) w.begin();
    for (let i = this.wrecks.length - 1; i >= 0; i--) {
      const w = this.wrecks[i]; if ((w.age += dt) > KEEP) { this.wrecks.splice(i, 1); continue; }
      w.v.multiplyScalar(1 - Math.min(0.4, dt * 0.22)); w.p.addScaledVector(w.v, dt); w.q.premultiply(q.setFromAxisAngle(w.axis, w.spin * dt * (0.35 + 0.65 * Math.exp(-w.age * 0.12))));
      this.halves[w.half].put(m.compose(w.p, w.q, s.setScalar(w.size * clamp((KEEP - w.age) / 3, 0, 1))), w.c);
      // The place where it broke glows for a while, and smokes.
      if (w.age < 16 && (w.smoke -= dt) < 0) {
        w.smoke = 0.09 + Math.random() * 0.08; const hot = Math.exp(-w.age / 6), e = this.x.set(0, 0, w.half ? 0.04 : -0.1).applyQuaternion(w.q).multiplyScalar(w.size).add(w.p);
        this.fx.glow(e.x, e.y, e.z, w.size * (0.55 + 0.25 * Math.random()), "#ff8a3a", 0.3, 1.5 * hot); if (w.age < 7) this.fx.smoke(e.x, e.y, e.z, 1, "#2c2833", { speed: 0.2, up: 0.2, size: w.size * 0.4, life: 1.6, alpha: 0.5 * hot, gravity: 0 });
        if (w.age < 4 && Math.random() < 0.3) this.fx.sparks(e.x, e.y, e.z, 3, "#ffc070", { speed: 2.2, up: 1.4, gravity: 0, life: 0.6, size: 0.03 * w.size });
      }
    }
    for (const w of this.halves) w.end();
    this.fx.update(dt);
  }
  private show(m: THREE.InstancedMesh, n: number): void { m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true; }
}
const WHITE = new THREE.Color("#fff");
