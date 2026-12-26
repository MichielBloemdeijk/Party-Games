import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { ObstacleDef } from "../spec.ts";
import { solid } from "../../../core/client/device.ts";
import { fuse } from "../../../core/client/fuse.ts";
import type { WallLook } from "./look.ts";

/** Pushes corners in and out, the same way every time. */
function rough(g: THREE.BufferGeometry, amount: number): THREE.BufferGeometry {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + amount * Math.sin(x * 5.1 + y * 3.7) * Math.cos(z * 4.3 - y * 2.9);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Obstacles of the modern look. Every kind is modelled once and then copied, because a level can have dozens. */
export class ModernObstacles {
  private models = new Map<string, { root: THREE.Group; free(): void }>();

  private build(d: ObstacleDef): { root: THREE.Group; free(): void } {
    const root = new THREE.Group(), geos: THREE.BufferGeometry[] = [], mats: THREE.Material[] = [], r = d.size, h = d.height, base = new THREE.Color(d.color);
    const mat = (shade: number, o: THREE.MeshStandardMaterialParameters = {}) => {
      const c = base.clone().lerp(new THREE.Color(shade > 0 ? "#ffffff" : "#1a1c30"), Math.abs(shade)), m = solid({ color: c, roughness: 0.8, ...o });
      mats.push(m);
      return m;
    };
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { geos.push(g); const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); root.add(mesh); return mesh; };
    switch (d.look) {
      case "crate": {
        const s = r * 1.6, b = Math.min(s, h) * 0.13, wood = mat(-0.12), frame = mat(0.18);
        add(new THREE.BoxGeometry(s - b, h - b, s - b), wood, 0, h / 2, 0);
        for (const u of [-1, 1]) for (const v of [-1, 1]) {
          const a = (s - b) / 2;
          add(new THREE.BoxGeometry(b, h, b), frame, u * a, h / 2, v * a);
          add(new THREE.BoxGeometry(s - b * 2, b, b), frame, 0, h / 2 + u * (h - b) / 2, v * a);
          add(new THREE.BoxGeometry(b, b, s - b * 2), frame, v * a, h / 2 + u * (h - b) / 2, 0);
        }
        add(new THREE.BoxGeometry(s * 1.2, b * 0.8, b), frame, 0, h - b / 2, 0).rotation.y = Math.PI / 4;
        break;
      }
      case "barrel": {
        const body = mat(0, { roughness: 0.4, metalness: 0.25 }), band = mat(-0.55), light = mat(0.55, { emissive: new THREE.Color("#ffd166"), emissiveIntensity: 0.5 });
        add(new THREE.LatheGeometry([[0.001, h], [r * 0.8, h], [r * 0.88, h * 0.94], [r, h * 0.5], [r * 0.88, h * 0.04], [r * 0.8, 0]].reverse().map(([x, y]) => new THREE.Vector2(x, y)), 18), body, 0, 0, 0);
        for (const y of [0.2, 0.8]) add(new THREE.CylinderGeometry(r * 0.99, r * 0.99, h * 0.08, 18), band, 0, h * y, 0);
        add(new THREE.CylinderGeometry(r * 1.02, r * 1.02, h * 0.2, 18), light, 0, h * 0.5, 0);
        add(new THREE.CylinderGeometry(r * 0.42, r * 0.42, h * 0.05, 14), light, 0, h * 1.01, 0);
        break;
      }
      case "rock": {
        const m = mat(0, { flatShading: true, roughness: 0.95 });
        const a = add(rough(new THREE.IcosahedronGeometry(1, 1), 0.16), m, 0, h * 0.42, 0); a.scale.set(r * 1.02, h * 0.62, r * 0.98);
        const b = add(rough(new THREE.IcosahedronGeometry(1, 0), 0.1), mat(-0.15, { flatShading: true }), r * 0.55, h * 0.18, r * 0.45); b.scale.setScalar(r * 0.42);
        break;
      }
      case "pillar": {
        const stone = mat(0), dark = mat(-0.18), k = r / 0.93;
        add(new THREE.CylinderGeometry(k, k, h * 0.14, 6), dark, 0, h * 0.07, 0);
        add(new THREE.CylinderGeometry(k * 0.8, k * 0.86, h * 0.74, 12), stone, 0, h * 0.5, 0);
        add(new THREE.CylinderGeometry(k, k * 0.9, h * 0.14, 6), dark, 0, h * 0.91, 0);
        add(new THREE.CylinderGeometry(k * 0.8, k * 0.8, 0.04, 6), stone, 0, h + 0.01, 0);
        break;
      }
      case "hedge": {
        const leaf = mat(0, { flatShading: true }), light = mat(0.07, { flatShading: true });
        add(rough(new RoundedBoxGeometry(r * 1.62, h, r * 1.62, 4, Math.min(h, r) * 0.32), 0.05), leaf, 0, h * 0.5, 0);
        for (const [x, z, s, up] of [[-0.42, -0.3, 0.44, 0.8], [0.12, 0.38, 0.5, 0.74], [0.45, -0.32, 0.38, 0.84], [-0.5, 0.45, 0.32, 0.78], [0.02, -0.5, 0.3, 0.9], [0.62, 0.3, 0.3, 0.7], [-0.05, -0.02, 0.36, 0.88]]) { const b = add(rough(new THREE.IcosahedronGeometry(r * s, 1), 0.2), light, x * r, h * up, z * r); b.scale.y = 0.62; b.rotation.y = x * 9; }
        break;
      }
    }
    const done = fuse(root, () => true);
    root.traverse((o) => { if (o instanceof THREE.Mesh) { o.frustumCulled = true; o.receiveShadow = true; } });
    for (const g of geos) g.dispose();
    return { root, free: () => { done(); for (const m of mats) m.dispose(); } };
  }

  make(d: ObstacleDef): WallLook {
    const key = JSON.stringify([d.look, d.color, d.size, d.height]);
    let model = this.models.get(key);
    if (!model) this.models.set(key, (model = this.build(d)));
    const obj = new THREE.Group(), inner = model.root.clone();
    obj.add(inner);
    return {
      obj,
      set(grow, health, shake) {
        const s = Math.max(0.01, grow) * (0.84 + 0.16 * health);
        inner.scale.set(s, s, s);
        inner.position.set((Math.random() - 0.5) * 0.16 * shake, 0, (Math.random() - 0.5) * 0.16 * shake);
      },
      // The model is shared, so it is only freed together with the whole look.
      dispose() {},
    };
  }
  dispose(): void { for (const m of this.models.values()) m.free(); this.models.clear(); }
}
