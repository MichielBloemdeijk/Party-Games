import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import type { Country } from "../country.ts";
import type { LampSpot } from "./landmarks.ts";

const BLOCK = 170, N = 6;

/** The light of street lamps on the ground. It follows every slope, so a road that goes up never cuts it off. A few pieces, and only those in view are drawn. */
export class Pools {
  readonly obj = new THREE.Group();
  private power = { value: 0 }; private look: THREE.ShaderMaterial;
  constructor(C: Country, lamps: readonly LampSpot[]) {
    this.look = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { power: this.power }, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      // A bit towards the camera, so that the small differences between ground and light never show.
      vertexShader: "attribute vec2 p; attribute vec3 tint; varying vec2 q; varying vec3 c; uniform float power; void main() { q = p; c = tint * power; vec4 m = viewMatrix * vec4(position, 1.); float far = length(m.xyz); gl_Position = projectionMatrix * m; vec4 f = projectionMatrix * vec4(m.xyz * (1. - min(1.3, far * .035) / far), 1.); gl_Position.z = f.z / f.w * gl_Position.w; }",
      fragmentShader: `varying vec2 q; varying vec3 c; void main() { float r = dot(q, q); if (r > 1.) discard; float k = (1. - r) * (1. - r) / (1. + r * 5.); gl_FragColor = vec4(c * k * ${software ? "1.8" : "4.2"}, 1.); }` });
    const by = new Map<string, { at: number[]; p: number[]; tint: number[]; index: number[] }>(), c = new THREE.Color();
    for (const l of lamps) {
      if (!l.pool) continue;
      const key = `${Math.floor(l.x / BLOCK)} ${Math.floor(l.y / BLOCK)}`; let b = by.get(key); if (!b) by.set(key, (b = { at: [], p: [], tint: [], index: [] }));
      const from = b.at.length / 3; c.set(l.color).multiplyScalar(l.power);
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = (i / N) * 2 - 1, v = (j / N) * 2 - 1, x = l.x + u * l.pool, y = l.y + v * l.pool; b.at.push(x, C.height(x, y) + 0.12, y); b.p.push(u, v); b.tint.push(c.r, c.g, c.b); }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { if ((i === 0 || i === N - 1) && (j === 0 || j === N - 1)) continue; const o = from + j * (N + 1) + i; b.index.push(o, o + N + 1, o + 1, o + 1, o + N + 1, o + N + 2); }
    }
    for (const b of by.values()) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(b.at, 3)); g.setAttribute("p", new THREE.Float32BufferAttribute(b.p, 2)); g.setAttribute("tint", new THREE.Float32BufferAttribute(b.tint, 3)); g.setIndex(b.index); g.computeBoundingSphere(); const m = new THREE.Mesh(g, this.look); m.matrixAutoUpdate = false; m.renderOrder = 1; this.obj.add(m); }
  }
  set(on: number): void { this.power.value = on; this.obj.visible = on > 0.02; }
  dispose(): void { for (const m of this.obj.children as THREE.Mesh[]) m.geometry.dispose(); this.look.dispose(); }
}
