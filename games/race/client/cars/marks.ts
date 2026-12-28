import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { clock } from "../../../../core/client/shade.ts";

// Black lines of rubber on the road. One mesh with room for so many pieces, and the oldest piece makes way for the newest.

const MOST = software ? 420 : 1300, LIFE = software ? 9 : 20;
interface End { x: number; y: number; z: number; i: number; far: number; k: number }

export class Marks {
  readonly mesh: THREE.Mesh; private at: THREE.BufferAttribute; private info: THREE.BufferAttribute; private next = 0; private ends = new Map<string, End>(); private from = -1; private count = 0;
  constructor(scene: THREE.Object3D) {
    const g = new THREE.BufferGeometry(), index: number[] = [], side = new Float32Array(MOST * 4);
    this.at = new THREE.BufferAttribute(new Float32Array(MOST * 12), 3); this.info = new THREE.BufferAttribute(new Float32Array(MOST * 8).fill(-99), 2); this.at.setUsage(THREE.DynamicDrawUsage); this.info.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MOST; i++) { const o = i * 4; index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); side.set([-1, 1, -1, 1], o); }
    g.setAttribute("position", this.at); g.setAttribute("info", this.info); g.setAttribute("side", new THREE.BufferAttribute(side, 1)); g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { time: clock },
      vertexShader: "attribute vec2 info; attribute float side; uniform float time; varying float s, k; void main() { s = side; vec4 m = modelViewMatrix * vec4(position, 1.); k = info.y * (1. - smoothstep(" + (LIFE * 0.6).toFixed(1) + ", " + LIFE.toFixed(1) + ", time - info.x)) * smoothstep(110., 60., -m.z); gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying float s, k; void main() { gl_FragColor = vec4(.012, .01, .025, k * smoothstep(1., .55, abs(s))); }" }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 0; this.mesh.visible = false; scene.add(this.mesh);
  }
  /** The wheel called `key` is here now, and `k` is how dark its line is. 0 lifts it. `ax, az` is half the tyre, to its side. */
  add(key: string, x: number, y: number, z: number, ax: number, ay: number, az: number, k: number): void {
    const e = this.ends.get(key); if (k < 0.04) { if (e) this.ends.delete(key); return; }
    const at = this.at.array as Float32Array, info = this.info.array as Float32Array, T = clock.value;
    if (!e || Math.hypot(e.x - x, e.z - z) > 5) { this.ends.set(key, { x, y, z, i: -1, far: 0, k: 0 }); return; }
    const d = Math.hypot(e.x - x, e.z - z); if (d < 0.02) return;
    // One piece grows until it is long enough. Then the next one begins where it ends.
    if (e.i < 0 || e.far > 1.1) {
      const i = this.next; this.next = (this.next + 1) % MOST; this.count = Math.min(MOST, this.count + 1); const o = i * 12;
      if (e.i >= 0) { at.copyWithin(o, e.i * 12 + 6, e.i * 12 + 12); } else at.set([e.x - ax, e.y - ay, e.z - az, e.x + ax, e.y + ay, e.z + az], o);
      info.set([T, e.k, T, e.k], i * 8); e.i = i; e.far = 0;
    }
    at.set([x - ax, y - ay, z - az, x + ax, y + ay, z + az], e.i * 12 + 6); info.set([T, k, T, k], e.i * 8 + 4); e.far += d; e.x = x; e.y = y; e.z = z; e.k = k; this.touch(e.i);
  }
  private touch(i: number): void { this.at.addUpdateRange(i * 12, 12); this.info.addUpdateRange(i * 8, 8); this.from = i; }
  draw(): void { if (this.from >= 0) { this.at.needsUpdate = this.info.needsUpdate = true; this.from = -1; } this.mesh.visible = this.count > 0; this.mesh.geometry.setDrawRange(0, this.count * 6); }
  clear(): void { this.ends.clear(); this.count = this.next = 0; }
}
