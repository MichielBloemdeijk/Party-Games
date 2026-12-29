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
    // Bluer than the light makes it, light towards the horizon, a path of sun on it, calm far away, and foam that rolls in.
    m.material.uniforms.rim = { value: new THREE.Color() };
    m.material.fragmentShader = m.material.fragmentShader.replace("uniform float time,", "uniform vec3 rim; uniform float time,").replace("mix(shallow, dark, k) * air", "mix(shallow, dark, k) * mix(vec3(dot(air, vec3(.34))), air, .3)")
      .replace("n = normalize(vec3(-g.x * 2.2 * waves, 1., -g.y * 2.2 * waves))", "n = normalize(vec3(-g.x, 1. / (2.2 * waves * mix(1., .16, smoothstep(30., 230., length(cameraPosition - w)))), -g.y))")
      .replace("c *= .9 + .25 * n.z + .2 * (n.x + n.z);", "c *= .94 + .16 * n.z + .13 * (n.x + n.z);")
      .replace("// Two thin lines", `{ vec3 to = normalize(cameraPosition - w); float far = length(cameraPosition - w), flat_ = pow(1. - clamp(to.y, 0., 1.), 5.);
          c = mix(c, rim, .62 * flat_ * smoothstep(20., 260., far));
          float path = max(0., dot(normalize(-to.xz), normalize(way.xz))), glint = texture2D(noise, w.xz * vec2(.21, .33) + time * vec2(.02, .03)).r * texture2D(noise, w.xz * vec2(.37, .19) - time * vec2(.03, .012)).g;
          c += sun * (pow(path, 26.) * .16 + pow(path, 60.) * smoothstep(.2, .42, glint) * .75) * (1. - .5 * smoothstep(300., 900., far)) * smoothstep(.2, 1., flat_);
          float roll = .2 + .11 * sin(time * .75 + na.r * 11.), lace = smoothstep(.34, .52, texture2D(noise, w.xz * .5 + time * .02).r + .12), surf = (smoothstep(.07, .0, abs(d - roll)) + smoothstep(.1, .0, d)) * lace + smoothstep(.6, .1, d) * lace * .22; c = mix(c, foam * mix(air, vec3(1.), .4), clamp(surf, 0., .9)); alpha = max(alpha, clamp(surf, 0., .9)); }
        // Two thin lines`);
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
    u.sky?.value.set(look.mid).lerp(tint.set(look.horizon), 0.45); u.high?.value.set(look.top); u.rim?.value.set(look.horizon).lerp(tint.set(look.mid), 0.45); u.sun?.value.set(look.key); u.way?.value.set(...look.from).normalize(); if (u.waves) u.waves.value = waves;
  }
  dispose(): void { this.obj.geometry.dispose(); this.obj.material.dispose(); }
}
