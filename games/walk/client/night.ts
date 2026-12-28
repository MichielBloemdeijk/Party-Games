import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { Lamps } from "../../../core/client/light.ts";
import { parts, rails, spot } from "./road.ts";
import type { World } from "./road.ts";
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
    if (x < 0 || P.river(x) > 0.01 || (s.kind === "crossing" && Math.abs(x - rails(s.part, W)) < 5)) return null;
    // Only on the far side: the camera hangs above the other one.
    return { x, side: -1 };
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
