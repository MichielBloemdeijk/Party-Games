import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { Lamps } from "../../../core/client/light.ts";
import { noiseUniform } from "../../../core/client/shade.ts";
import { parts, rails, spot } from "../road.ts";
import type { World } from "../spec.ts";
import { POOLS, pools } from "./ground.ts";
import { luck, type Path } from "./path.ts";
import { G, mat, put, still } from "./shapes.ts";

const STEP = 26, MANY = 12, SPARE = 14;
const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

/** The lamps along the road. They come on one by one when it gets dark, each a bit unsure at first. */
export class Street {
  private lamps = new Lamps(MANY + SPARE);
  private poles: THREE.InstancedMesh[] = [];
  private on = new Map<number, number>(); private slots: number[] = []; private o = new THREE.Object3D(); private v = new THREE.Vector3(); private seed = -1; private n = 0;
  /** What shines on the ground this frame, and where you are. */
  private shine: { x: number; y: number; z: number; w: number; r: number; g: number; b: number; d: number }[] = Array.from({ length: MANY + SPARE }, () => ({ x: 0, y: 0, z: 0, w: 1, r: 0, g: 0, b: 0, d: 0 })); private shines = 0; private me = new THREE.Vector3(); private c = new THREE.Color();
  /** Two of them give real light to whoever walks below. */
  readonly real = [0, 1].map(() => new THREE.PointLight("#ffc27a", 0, 17, 1.3));
  constructor(scene: THREE.Object3D) {
    const g = new THREE.Group(), dark = mat("#2b2c3c"), y = 5.1;
    put(g, G.tube, dark, 0, 0.35, 0, [0.13, 0.7, 0.13]); put(g, G.tube, dark, 0, y / 2, 0, [0.065, y, 0.065]); put(g, G.box, dark, 0, y, 0.55, [0.07, 0.07, 1.2]); put(g, G.box, dark, 0, y - 0.35, 0.28, [0.05, 0.05, 0.72]).rotation.x = -0.75; put(g, G.cone, dark, 0, y - 0.02, 1.15, [0.36, 0.26, 0.36]);
    still(g);
    for (const m of g.children as THREE.Mesh[]) { const i = new THREE.InstancedMesh(m.geometry, m.material as THREE.Material, MANY); i.castShadow = true; i.frustumCulled = false; this.poles.push(i); scene.add(i); }
    const bulb = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 12, 8), new THREE.MeshBasicMaterial({ color: "#ffffff" }), MANY); bulb.frustumCulled = false; this.poles.push(bulb); scene.add(bulb);
    for (let i = 0; i < MANY + SPARE; i++) { this.lamps.add({ x: 0, y: -99, z: 0, color: "#000000", size: 0, pool: 0 }); if (i < MANY) bulb.setColorAt(i, new THREE.Color("#4a4a58")); }
    scene.add(this.lamps.obj); if (!software) scene.add(...this.real);
  }
  /** Where lamp `k` stands on the road, or null when there is no place for it. */
  private place(P: Path, W: World, k: number): { x: number; side: number } | null {
    const x = 14 + k * STEP, s = spot(P.route, W, x);
    if (x < 0 || s.kind === "tunnel" || P.river(x) > 0.01 || (s.kind === "crossing" && Math.abs(x - rails(s.part, W)) < 5)) return null;
    const right = k % 2 === 0 && s.kind !== "station" && s.kind !== "stop" && s.kind !== "gap" && s.kind !== "kebab";
    return { x, side: right ? 1 : -1 };
  }
  /** `glow` lamps are for whatever else shines: call `extra` after this, every frame. */
  update(P: Path, W: World, at: number, late: number, phase: string, dt: number, sound: (near: number) => void): void {
    if (P.seed !== this.seed) { this.seed = P.seed; this.on.clear(); }
    this.n = MANY; this.shines = 0; P.at(at + 6, 0, 0, this.me);
    const first = Math.floor((at - 40) / STEP), c = new THREE.Color(), bulb = this.poles[this.poles.length - 1], dusk = 0.27, last = (parts(P.route).length - 1) * W.part;
    for (const r of this.real) r.intensity = 0;
    let real = 0;
    for (let i = 0; i < MANY; i++) {
      const k = first + i, p = this.place(P, W, k), slot = ((k % MANY) + MANY) % MANY; this.slots[slot] = k;
      if (!p) { this.o.position.y = -99; this.o.scale.setScalar(0); this.o.updateMatrix(); for (const m of this.poles) m.setMatrixAt(slot, this.o.matrix); this.lamps.set(slot, { x: 0, y: -99, z: 0, color: "#000000", size: 0, pool: 0 }); continue; }
      let on = this.on.get(k) ?? 0;
      const dark = late > dusk + luck(k, 3) * 0.03 && (p.x < at + 26 + luck(k, 4) * 10 || late > dusk + 0.12 || p.x > last) && !(late > 0.965 && p.x < at + 90);
      if (dark && on === 0 && phase === "playing") sound(Math.max(0, 1 - Math.abs(p.x - at) / 40));
      on = Math.max(0, Math.min(1, on + (dark ? dt * 0.9 : -dt))); this.on.set(k, on);
      const life = on <= 0 ? 0 : on < 0.5 ? (Math.sin(on * 90 + k) > 0.1 ? 0.8 : 0.08) : smooth(on * 1.2) * (0.94 + 0.06 * Math.sin(performance.now() / 90 + k * 9)), y = p.side * (W.half + 1.15);
      P.at(p.x, y, P.land(p.x, y) - 0.05, this.o.position); this.o.scale.setScalar(1); this.o.rotation.set(0, -P.turn(p.x) + (p.side > 0 ? Math.PI : 0), 0); this.o.updateMatrix();
      for (const m of this.poles) if (m !== bulb) m.setMatrixAt(slot, this.o.matrix);
      const in_ = y - p.side * 1.15; P.at(p.x, in_, 4.92, this.v); this.o.position.copy(this.v); this.o.updateMatrix(); bulb.setMatrixAt(slot, this.o.matrix); bulb.setColorAt(slot, c.set("#4a4a58").lerp(LIT, life));
      this.lamps.set(slot, { x: this.v.x, y: this.v.y, z: this.v.z, color: "#ffb25e", size: 2.1 * life, pool: software ? 6.2 : 0, floor: this.v.y - 4.88, power: life * 0.9 });
      this.pool(this.v.x, this.v.y - 4.9, this.v.z, "#ffb25e", 9.5, life * 2.3);
      const near = 1 - Math.abs(p.x - at - 1.5) / 24; if (life > 0 && near > 0 && real < 2) { const r = this.real[real++]; r.position.copy(this.v); r.position.y -= 0.5; r.intensity = 34 * smooth(near) * life; }
    }
    for (const m of this.poles) m.instanceMatrix.needsUpdate = true; bulb.instanceColor!.needsUpdate = true;
    for (let i = MANY; i < MANY + SPARE; i++) this.lamps.set(i, NONE);
  }
  /** Light on the ground around a place. */
  private pool(x: number, y: number, z: number, color: THREE.ColorRepresentation, wide: number, power: number): void {
    if (software || power <= 0.002 || this.shines >= this.shine.length) return; const s = this.shine[this.shines++], d = Math.hypot(x - this.me.x, z - this.me.z), k = power * smooth((150 - d) / 40); this.c.set(color);
    s.x = x; s.y = y; s.z = z; s.w = wide; s.r = this.c.r * k; s.g = this.c.g * k; s.b = this.c.b * k; s.d = d;
  }
  /** After the last `extra` of a frame: the nearest ones light the ground. */
  done(): void {
    for (let i = 0; i < POOLS; i++) {
      let best = -1; for (let k = 0; k < this.shines; k++) if (this.shine[k].d >= 0 && (best < 0 || this.shine[k].d < this.shine[best].d)) best = k;
      if (best < 0) { pools.tint.value[i].set(0, 0, 0); continue; }
      const s = this.shine[best]; pools.at.value[i].set(s.x, s.y, s.z, s.w); pools.tint.value[i].set(s.r, s.g, s.b); s.d = -1;
    }
  }
  extra(x: number, y: number, z: number, color: THREE.ColorRepresentation, size: number, pool = 0, floor = 0, power = 1, flicker = 0): void { if (pool > 0 && !software) { this.pool(x, floor, z, color, pool * 1.55, power * 1.5); pool = 0; } if (this.n < MANY + SPARE) this.lamps.set(this.n++, { x, y, z, color, size, pool, floor, power, flicker }); }
}
const NONE = { x: 0, y: -99, z: 0, color: "#000000", size: 0, pool: 0 }, LIT = new THREE.Color(2.6, 2.1, 1.4);

const FOLK = 16, ROWS = 6;
/** The long shadows that the headlights of the bus throw ahead of everybody: legs first, then a body, then a head, all much too long. */
export class Beams {
  readonly mesh: THREE.Mesh;
  private at = new Float32Array(FOLK * 2 * ROWS * 2 * 3); private more = new Float32Array(FOLK * 2 * ROWS * 2 * 4); private n = 0; private v = new THREE.Vector3();
  constructor(scene: THREE.Object3D) {
    const g = new THREE.BufferGeometry(), uv = new Float32Array(FOLK * 2 * ROWS * 2 * 2), idx: number[] = [];
    for (let q = 0; q < FOLK * 2; q++) for (let r = 0; r < ROWS; r++) { const i = (q * ROWS + r) * 2; uv.set([r / (ROWS - 1), -1, r / (ROWS - 1), 1], i * 2); if (r) idx.push(i - 2, i, i - 1, i - 1, i, i + 1); }
    g.setAttribute("position", new THREE.BufferAttribute(this.at, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setAttribute("more", new THREE.BufferAttribute(this.more, 4)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { noise: noiseUniform },
      vertexShader: "attribute vec4 more; varying vec2 p; varying vec4 m; void main() { p = uv; m = more; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }",
      // x: how dark, y: where the legs are, z: arms up, w: metres
      fragmentShader: `varying vec2 p; varying vec4 m; float line(vec2 q, vec2 a, vec2 b, float r) { vec2 d = b - a; return length(q - a - d * clamp(dot(q - a, d) / dot(d, d), 0., 1.)) - r; }
        void main() { vec2 q = vec2(p.x * 3.6, p.y * 1.15); float s = m.y, d = line(q, vec2(0., -.26 - s * .22), vec2(1.45, -.2), .15); d = min(d, line(q, vec2(0., .26 - s * .22), vec2(1.45, .2), .15)); d = min(d, line(q, vec2(1.5, 0.), vec2(2.35, 0.), .4));
          float up = m.z; d = min(d, line(q, vec2(2.35, -.42), mix(vec2(1.5, -.72 - s * .1), vec2(3.2, -.85), up), .12)); d = min(d, line(q, vec2(2.35, .42), mix(vec2(1.5, .72 - s * .1), vec2(3.2, .85), up), .12)); d = min(d, length(q - vec2(3.02, 0.)) - .46);
          float soft = .05 + p.x * .22, k = smoothstep(soft, -soft, d) * m.x * (1. - p.x * .72); if (k < .004) discard; gl_FragColor = vec4(.015, .014, .05, k); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; scene.add(this.mesh);
  }
  clear(): void { this.n = 0; }
  /** Somebody at (x, y) on the road, in front of a bus at `bus`. */
  add(P: Path, bus: number, x: number, y: number, mid: number, power: number, legs: number, up: number, size: number): void {
    const d0 = x - bus; if (d0 < 0.8 || d0 > 30 || power <= 0.01) return;
    for (const lamp of [mid - 0.95, mid + 0.95]) {
      if (this.n >= FOLK * 2) return;
      const d = Math.hypot(d0, y - lamp), dx = d0 / d, dy = (y - lamp) / d, long = Math.min(13, 3.4 + d * 0.85) * size, dark = power * smooth((30 - d) / 20) * 0.8, i0 = this.n++ * ROWS * 2;
      for (let r = 0; r < ROWS; r++) { const u = r / (ROWS - 1), s = u * long - 0.15, w = 0.62 * size * (1 + (s / (d + 3)) * 0.9); for (const k of [-1, 1]) { const i = i0 + r * 2 + (k + 1) / 2; P.at(x + dx * s - dy * w * k, y + dy * s + dx * w * k, 0.06, this.v); this.at.set([this.v.x, this.v.y, this.v.z], i * 3); this.more.set([dark, legs, up, long], i * 4); } }
    }
  }
  done(): void { const g = this.mesh.geometry; g.setDrawRange(0, this.n * (ROWS - 1) * 6); g.attributes.position.needsUpdate = true; g.attributes.more.needsUpdate = true; this.mesh.visible = this.n > 0; }
}
