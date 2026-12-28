import * as THREE from "three";
import type { Look } from "../../../core/client/light.ts";
import { water } from "../../../core/client/nature.ts";
import type { Country } from "../country.ts";
import type { LevelDef } from "../spec.ts";
import { PAST, landAt } from "./land.ts";

const tint = new THREE.Color();
/** Height of the sea and the river. */
export const SEA = -0.35;
const TILE = 8, FAR = 900;

/** The river and the sea. Only where there is water, because a sheet below the whole country costs far more. */
export class Sea {
  readonly obj: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(C: Country, level: LevelDef, look: Look) {
    const m = (this.obj = water(0, 0, 1, 1, SEA, look, () => 1, { shallow: level.waterColor, deep: "#1d5a78", parts: 1, waves: 1, flow: [0.12, 0.5] }) as typeof this.obj), at: number[] = [], deep: number[] = [];
    m.geometry.dispose();
    const depth = (x: number, y: number) => SEA - landAt(C, x, y), put = (x0: number, y0: number, x1: number, y1: number, d = depth) => { for (const [x, y] of [[x0, y0], [x0, y1], [x1, y1], [x0, y0], [x1, y1], [x1, y0]]) { at.push(x, 0, y); deep.push(d(x, y)); } };
    const x0 = -PAST + 2, y1 = C.d + PAST - 2, nx = Math.floor((C.w + PAST * 2 - 4) / TILE), ny = Math.floor((C.d + PAST * 2 - 4) / TILE);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x = x0 + i * TILE, y = y1 - (j + 1) * TILE, d = [depth(x, y), depth(x + TILE, y), depth(x, y + TILE), depth(x + TILE, y + TILE)];
      // A shore needs small pieces, and far out one big one would do.
      if (Math.max(...d) > -0.7) put(x, y, x + TILE, y + TILE);
    }
    const x1 = x0 + nx * TILE; for (const [a, b, c, d] of [[-FAR, y1, C.w + FAR, y1 + FAR], [-FAR, C.d - 70, x0, y1], [x1, C.d - 70, C.w + FAR, y1]]) put(a, b, c, d, () => 3);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("deep", new THREE.Float32BufferAttribute(deep, 1)); g.computeBoundingSphere();
    m.geometry = g; m.matrixAutoUpdate = false; m.updateMatrix();
  }
  /** Water has the colours of the sky above it. */
  set(look: Look, waves: number): void {
    const u = this.obj.material.uniforms;
    u.sky?.value.set(look.mid).lerp(tint.set(look.horizon), 0.45); u.high?.value.set(look.top); u.sun?.value.set(look.key); u.way?.value.set(...look.from).normalize(); if (u.waves) u.waves.value = waves;
  }
  dispose(): void { this.obj.geometry.dispose(); this.obj.material.dispose(); }
}
