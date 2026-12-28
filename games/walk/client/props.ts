import * as THREE from "three";
import { solid } from "../../../core/client/device.ts";
import { G, mat, put, still } from "./shapes.ts";

const B = G.box, T = G.tube, S = G.ball;
function legs(g: THREE.Group, m: THREE.Material, at: [number, number][], h: number, r: number): void { at.forEach(([x, z], i) => { const l = new THREE.Group(); l.position.set(x, h, z); l.name = `leg${i}`; put(l, B, m, 0, -h / 2, 0, [r, h, r]); g.add(l); }); }
export function cow(g: THREE.Group, f: THREE.Group): void {
  const w = mat("#f3ece0"), b = mat("#3a2c33"), pink = mat("#e8a5a0");
  put(f, S, w, 0, 1.05, 0, [0.95, 0.5, 0.46]); put(f, S, b, 0.25, 1.2, 0.2, [0.4, 0.36, 0.32]); put(f, S, b, -0.45, 1.15, -0.2, [0.36, 0.36, 0.32]); put(f, S, pink, -0.35, 0.66, 0, [0.2, 0.16, 0.18]);
  put(f, S, w, 1.1, 1.35, 0, [0.34, 0.28, 0.24]); put(f, S, pink, 1.36, 1.27, 0, [0.16, 0.16, 0.2]); for (const s of [-1, 1]) { put(f, S, b, 1.0, 1.5, s * 0.3, [0.07, 0.08, 0.17]); put(f, G.cone, mat("#d8c79f"), 1.02, 1.66, s * 0.15, [0.05, 0.2, 0.05]); put(f, S, mat("#120d16"), 1.28, 1.43, s * 0.17, 0.045); }
  put(f, T, w, -0.98, 0.95, 0, [0.03, 0.6, 0.03]); put(f, S, b, -0.98, 0.62, 0, [0.07, 0.12, 0.07]); put(f, T, mat("#d9a13b", { metal: 0.6 }), 0.92, 0.98, 0, [0.1, 0.16, 0.1]);
  legs(g, b, [[0.55, 0.26], [0.55, -0.26], [-0.55, 0.26], [-0.55, -0.26]], 0.7, 0.17);
}

export class Crow {
  readonly obj = new THREE.Group(); private wings: THREE.Group[] = [];
  constructor(color: string) {
    const f = new THREE.Group(), c = mat("#2b2833", { rough: 0.5 }), s = solid({ color, roughness: 0.6 }); this.obj.add(f);
    put(f, S, c, 0, 0, 0, [0.42, 0.2, 0.2]); put(f, S, c, 0.42, 0.14, 0, 0.18); put(f, G.cone, mat("#f0a93a"), 0.66, 0.12, 0, [0.07, 0.24, 0.07]).rotation.z = -Math.PI / 2; for (const z of [-0.11, 0.11]) { put(f, S, mat("#ffffff"), 0.52, 0.2, z, 0.055, false); put(f, S, mat("#0d0a12"), 0.56, 0.21, z * 1.1, 0.03, false); }
    put(f, G.ring, s, 0.26, 0.06, 0, [0.17, 0.3, 0.17]).rotation.z = 1.2; put(f, B, c, -0.5, 0.03, 0, [0.34, 0.04, 0.24]); put(f, G.cone, s, 0.4, 0.38, 0, [0.12, 0.26, 0.12]);
    for (const z of [-1, 1]) { const w = new THREE.Group(); w.position.z = z * 0.12; put(w, B, c, -0.03, 0, z * 0.36, [0.36, 0.04, 0.7]); put(w, B, c, -0.1, 0, z * 0.8, [0.22, 0.03, 0.36]); this.wings.push(w); this.obj.add(w); }
    f.traverse((o) => { o.castShadow = true; });
  }
  update(now: number, up: number): void { this.wings.forEach((w, i) => { w.rotation.x = (i ? -1 : 1) * (Math.sin(now * (9 + up * 5)) * 0.7 - 0.05); }); this.obj.children[0].rotation.z = up * 0.2; }
}
