import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { Many, SHARED, VEIL, shared } from "./look.ts";

/** The front of a sun that bursts: a torn wall of fire that stands on the map, with black smoke behind it. */
export class Wall {
  readonly obj = new THREE.Group();
  private fire: Many<"at" | "look">;
  constructor() {
    const g = new THREE.CylinderGeometry(1, 1, 1, software ? 40 : 110, 6, true).translate(0, 0.5, 0);
    this.fire = new Many(g, new THREE.ShaderMaterial({
      ...VEIL, side: THREE.DoubleSide, uniforms: shared(),
      // look: height, how much of it is left, a number of its own, and 1 for the smoke.
      vertexShader: `uniform float t; uniform sampler2D nz; attribute vec4 at, look; varying vec2 p; varying vec4 k; varying float side; varying vec3 q;
        void main() { float a = atan(position.z, position.x), v = position.y; vec4 n = textureLod(nz, vec2(a * .4775 + look.z, t * .05), 0.), m = textureLod(nz, vec2(a * 1.2732 - look.z, t * .09 + v * .1), 0.);
          float r = at.w * (1. + (n.r - .5) * .16) + v * (m.g - .3) * .7 - v * v * .25 * look.w; vec3 w = vec3(cos(a) * r, v * look.x * (.45 + n.g * 1.1), sin(a) * r) + at.xyz; p = vec2(a, v); k = look; q = w; vec3 e = cameraPosition - w; side = dot(normalize(e.xz), vec2(cos(a), sin(a))); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: `varying vec2 p; varying vec4 k; varying float side; varying vec3 q; ${SHARED}
        void main() {
          // It is made of the same clouds everywhere, so there is no seam where the ring closes.
          vec4 a = n4(q.xz * .21 + vec2(k.z, q.y * .3 - t * .34)), b = n4(q.zx * .55 + vec2(q.y * .5 - t * .7, k.z)); float n = a.r * .62 + b.g * .5, v = p.y, foot = smoothstep(0., mix(.3, .06, smoothstep(-.1, .3, side)), v);
          float body = smoothstep(v - .12, v + .22, n * 1.25 - .12 - (1. - k.y) * .5) * foot, heat = clamp(n * 1.5 - v * 1.25 + .18, 0., 1.);
          // Smoke that you see from its side would be a dark line.
          if (k.w > .5) { float s = smoothstep(v * .8, v * .8 + .4, n * 1.2) * smoothstep(1., .6, v) * k.y * .8 * foot * smoothstep(.05, .5, abs(side)); gl_FragColor = vec4((vec3(.03, .02, .028) + vec3(.8, .16, .03) * pow(heat, 4.) * .5) * s, s); return; }
          vec3 col = mix(vec3(.24, .02, .01), vec3(1., .22, .02), smoothstep(.05, .38, heat)); col = mix(col, vec3(1.25, .62, .1), smoothstep(.35, .66, heat)); col = mix(col, vec3(1.6, 1.4, .95), smoothstep(.68, .98, heat));
          float al = body * k.y; gl_FragColor = vec4(col * al * (1.05 + .5 * b.b), al * (.35 + .6 * smoothstep(.1, .5, heat)));
        }`,
    }), 12, { at: 4, look: 4 }, 6);
    this.obj.add(this.fire.mesh);
  }
  clear(): void { this.fire.clear(); }
  /** A ring of fire around x, z. `left` is 1 for a fresh one and 0 when it is gone. */
  add(x: number, z: number, radius: number, high: number, left: number, seed: number): void {
    if (left <= 0.01 || radius <= 0.05 || this.fire.n > 9) return;
    const f = this.fire;
    f.set("at", x, 0, z, radius * 0.9); f.set("look", high * 1.5, left, seed + 0.4, 1); f.next();
    f.set("at", x, 0, z, radius * 0.95); f.set("look", high * 0.8, left * 0.9, seed + 0.7, 0); f.next();
    f.set("at", x, 0, z, radius); f.set("look", high, left, seed, 0); f.next();
  }
  done(): void { this.fire.done(); }
}
