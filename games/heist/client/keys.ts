import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import type { Spot } from "../place.ts";
import { drop, G, mat, put, still, turned } from "./shapes.ts";

/** Two draws per visible stand. Only the key floats, keeping its ring and teeth facing the player. */
function stand(unlit: THREE.Material | null) {
  const base = new THREE.Group(), key = new THREE.Group();
  const gold = mat("#ffbd21", { metal: 0.36, rough: 0.24, glow: 0.8 });
  const rim = mat("#ffed87", { glow: 1.1 }), brass = mat("#a64d13", { metal: 0.4, rough: 0.28 });
  put(base, G.tube, mat("#251b43"), 0, 0.08, 0, [0.58, 0.16, 0.58]);
  put(base, G.tube, mat("#6349a6", { glow: 0.3 }), 0, 0.18, 0, [0.47, 0.06, 0.47]);
  put(base, G.thin, gold, 0, 0.17, 0, [0.52, 0.74, 0.52]);
  put(base, G.flat, rim, 0, 0.22, 0, 0.28);
  still(base, { shadow: false });

  // The hole is wide enough to stay open when the camera pulls back.
  const hoop = turned([[0.32, -0.07], [0.32, 0.07], [0.29, 0.1], [0.17, 0.1], [0.14, 0.07], [0.14, -0.07], [0.32, -0.07]]);
  put(key, hoop, brass, 0.4, 0, -0.08, 1.1, [Math.PI / 2, 0, 0]);
  put(key, hoop, gold, 0.4, 0, 0, 1, [Math.PI / 2, 0, 0]);
  put(key, G.thin, rim, 0.4, 0, 0.095, 0.28, [Math.PI / 2, 0, 0]);
  for (const [x, y, w, h] of [[-0.24, 0, 0.84, 0.18], [-0.57, -0.17, 0.17, 0.3], [-0.31, -0.14, 0.15, 0.19]]) {
    put(key, G.box, brass, x, y, -0.08, [w + 0.06, h + 0.06, 0.14]);
    put(key, G.box, gold, x, y, 0, [w, h, 0.16]);
  }
  still(key, { bright: true, shadow: false });
  if (unlit) key.traverse((m) => { if (m instanceof THREE.Mesh) m.material = unlit; });
  base.add(key);
  return { base, key };
}

export class KeyStands {
  private readonly models: ReturnType<typeof stand>[];
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // The lightweight lighting path does not apply the glowing gold finish.
  private readonly unlit = software ? new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) : null;

  constructor(scene: THREE.Object3D, spots: readonly Spot[]) {
    this.models = spots.map(({ x, y }) => {
      const model = stand(this.unlit);
      model.base.visible = false;
      model.base.position.set(x, 0, y);
      scene.add(model.base);
      return model;
    });
  }
  update(seconds: number, visible: (car: number) => boolean): void {
    const wave = this.calm ? 0 : Math.sin(seconds * 2.8);
    for (let i = 0; i < this.models.length; i++) {
      const { base, key } = this.models[i];
      base.visible = base.position.x >= 0 && visible(i);
      if (!base.visible) continue;
      key.position.y = 0.95 + wave * 0.085;
      key.rotation.set(-0.88, wave * 0.24, 0.65);
    }
  }
  dispose(): void {
    for (const { base } of this.models) drop(base);
    this.unlit?.dispose();
  }
}
