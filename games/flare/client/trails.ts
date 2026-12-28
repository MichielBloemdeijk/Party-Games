import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { ADD } from "./look.ts";

const MOST = 36, LONG = software ? 6 : 14, DUST = software ? 0 : 70;
type V = { x: number; y: number; z: number };

/** What fast things leave behind in a battle: a ribbon of light after every engine, and dust that flies by. All of it is one shape. */
export class Trails {
  readonly obj = new THREE.Group();
  private geo = new THREE.BufferGeometry(); private n = 0; private at: Float32Array; private way: Float32Array; private tint: Float32Array; private edge: Float32Array; private mesh: THREE.Mesh;
  private dust = Array.from({ length: DUST }, () => ({ x: Math.random(), y: Math.random(), z: Math.random(), k: Math.random() }));
  constructor() {
    const points = (MOST + Math.ceil(DUST / LONG) * 8) * LONG * 2; this.at = new Float32Array(points * 3); this.way = new Float32Array(points * 3); this.tint = new Float32Array(points * 4); this.edge = new Float32Array(points * 2);
    for (const [k, a, n] of [["position", this.at, 3], ["way", this.way, 3], ["tint", this.tint, 4], ["edge", this.edge, 2]] as const) this.geo.setAttribute(k, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
    this.index = new Uint16Array(points * 3); this.geo.setIndex(new THREE.BufferAttribute(this.index, 1).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      ...ADD, side: THREE.DoubleSide,
      vertexShader: "attribute vec3 way; attribute vec4 tint; attribute vec2 edge; varying vec4 c; varying float s; void main() { c = tint; s = sign(edge.x); vec3 v = cameraPosition - position, o = normalize(cross(way, v)); gl_Position = projectionMatrix * viewMatrix * vec4(position + o * edge.x, 1.); }",
      fragmentShader: "varying vec4 c; varying float s; void main() { float w = abs(s), k = exp(-w * w * 4.) * (1. - w * w); gl_FragColor = vec4((c.rgb * k + vec3(1., .97, .9) * pow(k, 6.) * .7) * c.a, 1.); }",
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.obj.add(this.mesh);
  }
  private index: Uint16Array; private tris = 0;
  clear(): void { this.n = this.tris = 0; }
  /** A ribbon through these places, the newest one first. It gets thinner and darker. */
  add(p: readonly V[], c: THREE.Color, wide: number, light: number, taper = 1): void {
    const N = Math.min(p.length, LONG), { at, way, tint, edge, index } = this; if (N < 2 || (this.n + N * 2) * 3 > at.length) return;
    // Something that hardly moves leaves no band of light behind.
    if (taper) { let long = 0; for (let i = 1; i < N; i++) long += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y, p[i].z - p[i - 1].z); const k = Math.min(1, long / (wide * 22)); light *= k * k; wide *= 0.5 + 0.5 * k; }
    for (let i = 0; i < N; i++) {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(N - 1, i + 1)], q = p[i], u = i / (N - 1), w = Math.max(0.002, wide * (1 - u * taper * 0.85)), l = light * (taper ? (1 - u) ** 1.5 : Math.sin(u * Math.PI));
      for (const s of [-1, 1]) { const k = this.n++; at.set([q.x, q.y, q.z], k * 3); way.set([a.x - b.x, a.y - b.y, a.z - b.z], k * 3); tint.set([c.r, c.g, c.b, l], k * 4); edge.set([w * s, u], k * 2); }
      if (i) { const k = this.n - 4; index.set([k, k + 1, k + 2, k + 1, k + 3, k + 2], this.tris); this.tris += 6; }
    }
  }
  /** Dust in the way: `flow` is how it goes by, seen from the camera at `eye`. */
  fly(eye: V, flow: V, t: number): void {
    const v = Math.hypot(flow.x, flow.y, flow.z); if (v < 2) return;
    const R = 9, wrap = (x: number) => ((x % 1) + 1) % 1;
    for (const d of this.dust) {
      const x = (wrap(d.x + (flow.x * t - eye.x) / (2 * R)) - 0.5) * 2 * R, y = (wrap(d.y + (flow.y * t - eye.y) / (2 * R)) - 0.5) * 2 * R, z = (wrap(d.z + (flow.z * t - eye.z) / (2 * R)) - 0.5) * 2 * R, far = Math.hypot(x, y, z), k = Math.min(1, Math.max(0, (far - 1.2) / 2)) * Math.min(1, (R - far) / 2);
      if (k <= 0) continue;
      const long = 0.035 + 0.02 * d.k, p = [0, 1, 2].map((n) => ({ x: eye.x + x - flow.x * long * n, y: eye.y + y - flow.y * long * n, z: eye.z + z - flow.z * long * n })); this.add(p, DUSTY, 0.012 + 0.008 * d.k, 0.5 * k, 0);
    }
  }
  done(): void {
    this.mesh.visible = this.tris > 0; this.geo.setDrawRange(0, this.tris); if (!this.tris) return;
    for (const k of ["position", "way", "tint", "edge"]) { const a = this.geo.attributes[k] as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; } this.geo.index!.needsUpdate = true;
  }
}
const DUSTY = new THREE.Color("#aebfe8");
