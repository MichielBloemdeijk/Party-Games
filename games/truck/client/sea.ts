import * as THREE from "three";
import type { Look } from "../../../core/client/light.ts";
import { software } from "../../../core/client/device.ts";
import { water } from "../../../core/client/nature.ts";
import type { Country } from "../country.ts";
import type { LevelDef } from "../spec.ts";
import { PAST, landAt } from "./land.ts";

const tint = new THREE.Color();
/** Height of the sea and the river. */
export const SEA = -0.35;
const TILE = 8, BIG = 4, FAR = 900;

/** The river and the sea. Only where there is water, because a sheet below the whole country costs far more. */
export class Sea {
  readonly obj: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(C: Country, level: LevelDef, look: Look) {
    const m = (this.obj = water(0, 0, 1, 1, SEA, look, () => 1, { shallow: level.waterColor, deep: "#1d5a78", parts: 1, waves: 1, flow: [0.12, 0.5] }) as typeof this.obj), at: number[] = [], deep: number[] = [];
    m.geometry.dispose();
    // Low graphics have no waves in this shader. The sky in it and a slow ripple cost next to nothing, and without them it is a blue sheet.
    if (software) m.material.fragmentShader = m.material.fragmentShader.replace("#ifndef SOFT", `#ifdef SOFT
        { float rip = (na.r - .5) * 1.1 + (nb.g - .5) * .9, look = pow(1. - max(0., normalize(cameraPosition - w).y), 2.5); c *= 1. + rip * .5; c = mix(c, mix(high, sky, look), clamp((.16 + .6 * look) * (1. + rip * 1.5), 0., .85)); alpha = max(alpha, look); }
        #endif
        #ifndef SOFT`);
    const depth = (x: number, y: number) => SEA - landAt(C, x, y), put = (x0: number, y0: number, x1: number, y1: number, d = depth) => { for (const [x, y] of [[x0, y0], [x0, y1], [x1, y1], [x0, y0], [x1, y1], [x1, y0]]) { at.push(x, 0, y); deep.push(d(x, y)); } };
    const x0 = -PAST + 2, y1 = C.d + PAST - 2, nx = Math.floor((C.w + PAST * 2 - 4) / TILE), ny = Math.floor((C.d + PAST * 2 - 4) / TILE);
    const tile = (i: number, j: number, n: number) => { const x = x0 + i * TILE, y = y1 - (j + n) * TILE; return [x, y, x + TILE * n, y + TILE * n] as const; };
    for (let i = 0; i < nx; i += BIG) for (let j = 0; j < ny; j += BIG) {
      let open = i + BIG <= nx && j + BIG <= ny; const [a, b] = tile(i, j, BIG);
      for (let p = 0; p <= BIG && open; p++) for (let q = 0; q <= BIG && open; q++) open = depth(a + p * TILE, b + q * TILE) > 2.4;
      // A shore needs small pieces, and far out one big one will do.
      if (open) { put(...tile(i, j, BIG)); continue; }
      for (let p = i; p < Math.min(nx, i + BIG); p++) for (let q = j; q < Math.min(ny, j + BIG); q++) { const [x, y, z, w] = tile(p, q, 1); if (Math.max(depth(x, y), depth(z, y), depth(x, w), depth(z, w)) > -0.7) put(x, y, z, w); }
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
