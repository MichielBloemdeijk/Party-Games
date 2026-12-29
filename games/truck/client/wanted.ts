import * as THREE from "three";
import { boxAt } from "../drive.ts";
import type { Country } from "../country.ts";
import type { TruckState } from "../schema.ts";
import type { Trucks } from "./trucks.ts";

/** What everybody wants stands in a column of light that you see from the other side of the river: the golden load, and one that a yard needs in a hurry. */
export class Wanted {
  readonly obj = new THREE.Group(); private all: Record<"gold" | "rush" | "rush2", { mesh: THREE.Mesh; big: number; at: THREE.Vector3; id: string }>; private time = { value: 0 }; private t = 0;
  constructor() {
    const g = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0), one = (color: string) => {
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, t: this.time, k: { value: 0 } },
        vertexShader: "varying vec2 p; varying float edge; void main() { p = uv; vec3 n = normalize(normalMatrix * normal); vec4 v = modelViewMatrix * vec4(position, 1.); edge = abs(dot(n, normalize(v.xyz))); gl_Position = projectionMatrix * v; }",
        fragmentShader: "uniform vec3 c; uniform float t, k; varying vec2 p; varying float edge; void main() { float up = 1. - p.y, ring = smoothstep(.86, 1., sin(p.y * 26. - t * 5.)); gl_FragColor = vec4(c * (up * up * .5 + ring * up * .35) * edge * k, 1.); }" });
      const mesh = new THREE.Mesh(g, m); mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 6; this.obj.add(mesh); return { mesh, big: 0, at: new THREE.Vector3(), id: "" };
    };
    this.all = { gold: one("#ffc62e"), rush: one("#ff4a3c"), rush2: one("#ff4a3c") };
  }
  update(state: TruckState, C: Country, trucks: Trucks, me: string, dt: number): void {
    this.time.value = this.t += dt; const rush = [...state.trailers].filter(([, t]) => t.rush).map(([id]) => id), at = rush.indexOf(this.all.rush2.id); if (at === 0 || (at < 0 && rush.indexOf(this.all.rush.id) === 1)) rush.reverse();
    for (const [k, id] of [["gold", state.gold], ["rush", rush[0] ?? ""], ["rush2", rush[1] ?? ""]] as const) {
      const w = this.all[k], t = id ? state.trailers.get(id) : undefined;
      if (t) { if (w.id !== id) { w.id = id; w.big = 0; } const d = t.by ? trucks.drivers.get(t.by)?.seen : null, q = d ? boxAt(d, -4.6) : { x: t.x - Math.cos(t.a) * 4.6, y: t.y - Math.sin(t.a) * 4.6 }; w.at.set(q.x, C.height(q.x, q.y) + 0.3, q.y); }
      // Your own would only be in your way.
      const want = t && t.by !== me ? 1 : 0; w.big += (want - w.big) * (1 - Math.exp(-dt * 5)); w.mesh.visible = w.big > 0.02;
      if (w.mesh.visible) { const s = 3.4 * (0.4 + 0.6 * w.big) * (1 + 0.05 * Math.sin(this.t * 4)); w.mesh.position.copy(w.at); w.mesh.scale.set(s, 46 * w.big, s); (w.mesh.material as THREE.ShaderMaterial).uniforms.k.value = w.big; }
    }
  }
}
