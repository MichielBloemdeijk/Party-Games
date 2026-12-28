import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { Many, SHARED, VEIL, clamp, clock, shared } from "./look.ts";
import { SURGE } from "./water.ts";

const FIRES = software ? 26 : 74, SMOKE = software ? 0 : 54, TONGUES = software ? 0 : 30, MOST = 3 * (FIRES * 2 + SMOKE + TONGUES);
/** The same number every time for the same flame. */
const h = (n: number): number => { const v = Math.sin(n * 91.345) * 47453.545; return v - Math.floor(v); };
export interface Holds { x: number; z: number; r: number }

/**
 * The front of a sun that bursts. It is no surface but a few hundred flames that all look at you: smoke that rolls behind it, two rows of fire,
 * and tongues that lick ahead over the ground. So there is no edge to see from any side, and it can flow around whatever holds.
 */
export class Wall {
  readonly obj = new THREE.Group();
  private fire: Many<"at" | "look" | "way">;
  constructor() {
    const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    this.fire = new Many(g, new THREE.ShaderMaterial({
      ...VEIL, side: THREE.DoubleSide, uniforms: shared(),
      // look: height, how much of it is left, a number of its own, and 1 for smoke. way: how it leans, and how old it is.
      vertexShader: `attribute vec4 at, look, way; varying vec2 p; varying vec4 k; varying float age;
        void main() {
          vec3 V = normalize(cameraPosition - at.xyz), R = normalize(cross(vec3(0., 1., 0.), V)), U = normalize(mix(vec3(0., 1., 0.), cross(V, R), .45) + vec3(way.x, 0., way.y));
          vec3 w = at.xyz + R * position.x * at.w + U * (position.y - .5 * look.w) * look.x; p = vec2(position.x, position.y); k = look; age = way.z;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
          // It counts as a bit closer than it is, so stars and planets never cut a straight piece out of it.
          vec4 near = projectionMatrix * viewMatrix * vec4(w + V * mix(1.5, .6, look.w), 1.); gl_Position.z = near.z / near.w * gl_Position.w;
        }`,
      fragmentShader: `varying vec2 p; varying vec4 k; varying float age; ${SHARED}
        void main() {
          float s = k.z * 13.7;
          if (k.w > .5) {
            // Smoke: a ball of clouds that turns, lit by the fire under it.
            vec2 c = vec2(p.x, p.y - .5) * 2.; vec4 a = n4(c * .17 + vec2(s, s * .37 - t * .05)), b = n4(c * .4 + vec2(-s, t * .09)); float n = a.r * .7 + b.g * .4, d = length(c), v = smoothstep(1., .25, d + (.55 - n) * .9) * smoothstep(1., .8, d);
            float al = v * k.y * smoothstep(0., .2, age) * smoothstep(1., .45, age) * .78, glow = smoothstep(.7, .0, age) * smoothstep(.3, -.9, c.y + (n - .5) * 1.4);
            gl_FragColor = vec4((vec3(.045, .032, .042) * (.6 + n) + vec3(.85, .17, .03) * glow * .8) * al, al); return;
          }
          vec4 a = n4(vec2(p.x * .2 + s, p.y * .24 - t * .5 + s)), b = n4(vec2(p.x * .47 - s, p.y * .5 - t * .95)); float v = p.y;
          float x = abs(p.x * 2. + (a.g - .5) * 1.7 * v + (b.r - .5) * .8 * v), wide = (1. - v) * (.45 + .55 * sqrt(max(0., v * 3.4 + .1)) * step(v, .27) + .55 * step(.27, v));
          float body = smoothstep(-.12, .5, min(1., wide) - x * .95 + (a.r - .5) * .9 + (b.g - .5) * .5) * smoothstep(1., .72, abs(p.x) * 2.) * smoothstep(1., .75, v), heat = clamp(body * (1.22 - v * 1.1) + (b.g - .5) * .35 * body, 0., 1.);
          vec3 col = mix(vec3(.16, .012, .01), vec3(.78, .12, .012), smoothstep(.12, .46, heat)); col = mix(col, vec3(1.1, .44, .05), smoothstep(.42, .7, heat)); col = mix(col, vec3(1.4, 1.02, .5), smoothstep(.76, 1., heat));
          float al = smoothstep(.04, .52, body) * k.y * smoothstep(0., .1, v + .03) * smoothstep(0., .15, age) * smoothstep(1., .6, age);
          gl_FragColor = vec4(col * al, al * (.42 + .42 * smoothstep(.15, .6, heat)));
        }`,
    }), MOST, { at: 4, look: 4, way: 4 }, 6);
    this.obj.add(this.fire.mesh);
  }
  private water = false; private dry = "";
  /** Under water it is a wall of foam. */
  wear(water: boolean): void {
    if (water === this.water) return;
    const m = this.fire.mesh.material as THREE.ShaderMaterial; this.dry ||= m.fragmentShader; this.water = water; m.fragmentShader = water ? SURGE : this.dry; m.needsUpdate = true;
  }
  clear(): void { this.fire.clear(); }
  /**
   * A ring of fire around x, z, that flows around what holds it. `left` is 1 for a fresh one and 0 when it is gone.
   * The smoke of all of them has to be added before their fire, so it comes in two rounds.
   */
  add(x: number, z: number, radius: number, high: number, left: number, seed: number, holds: readonly Holds[], smoke: boolean): void {
    if (left <= 0.01 || radius <= 0.05) return;
    const T = clock.value, round = Math.min(1, 0.4 + radius * 0.14);
    const put = (k: number, n: number, a: number, far: number, up: number, w: number, tall: number, lean: number, age: number, kind: number) => {
      if (!this.fire.room) return;
      const ca = Math.cos(a), sa = Math.sin(a); let X = x + ca * far, Z = z + sa * far, lx = ca * lean, lz = sa * lean;
      for (const d of holds) { const dx = X - d.x, dz = Z - d.z, l = Math.hypot(dx, dz) || 1; if (l < d.r) { X = d.x + (dx / l) * d.r; Z = d.z + (dz / l) * d.r; lx = (dx / l) * 0.5; lz = (dz / l) * 0.5; } }
      this.fire.set("at", X, up, Z, w); this.fire.set("look", tall, left, h(k * 1.7 + n + seed * 31), kind); this.fire.set("way", lx, lz, age, 0); this.fire.next();
    };
    if (smoke) {
      for (let i = 0; i < SMOKE; i++) { const own = h(i + seed * 17), speed = 0.42 + 0.5 * h(i * 3.1), u = (T * speed + own) % 1, a = ((i + own) / SMOKE) * Math.PI * 2 + Math.floor(T * speed + own) * 2.4; put(i, 5, a, radius * (0.93 - 0.2 * u) - 0.25 * h(i * 7.7), 0.35 + u * high * 0.75, (1.3 + 1.5 * u) * (0.6 + 0.5 * round), (1.3 + 1.5 * u) * (0.6 + 0.5 * round), 0, u, 1); }
      return;
    }
    for (let row = 0; row < 2; row++) {
      // A small ring needs fewer of them.
      const n = Math.round(FIRES * clamp(0.35 + radius * 0.12));
      for (let i = 0; i < n; i++) { const own = h(i * 2.3 + row * 50 + seed * 9), speed = 1.1 + own * 0.9, u = (T * speed + own * 5) % 1, a = ((i + own * 0.9 + row * 0.5) / n) * Math.PI * 2, out = radius + (row ? 0.12 : -0.22) + (own - 0.5) * 0.4 + 0.18 * Math.sin(a * 5 + T * 2.1 + seed); put(i, row * 100, a, out, 0, (row ? 1.15 : 1.75) * round * (0.8 + 0.5 * own), high * (row ? 0.55 : 1) * (0.55 + 0.75 * h(i * 5.9 + row)) * (0.8 + 0.2 * Math.sin(u * 3.1)), row ? 0.45 : 0.12, 0.16 + 0.42 * u, 0); }
    }
    // Tongues that jump ahead, low over the ground.
    for (let i = 0; i < TONGUES; i++) { const own = h(i * 4.7 + seed * 3), speed = 1.3 + own, u = (T * speed + own * 3) % 1, a = h(i * 9.1 + Math.floor(T * speed + own * 3) * 1.37 + seed) * Math.PI * 2; put(i, 300, a, radius + 0.1 + u * 0.75, 0.02, (0.75 + 0.5 * own) * round, high * (0.35 + 0.35 * Math.sin(u * Math.PI)), 1.5, u, 0); }
  }
  done(): void { this.fire.done(); }
}
