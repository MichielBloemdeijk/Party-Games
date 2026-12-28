import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { FLOOR, SHARED, shared } from "./look.ts";
import type { Skin } from "./skins/skin.ts";

/**
 * The nebula below the map. It is one plane, but it looks into the depth: every layer lies deeper than the one before,
 * so that everything shifts when the camera moves.
 */
export class Deep {
  readonly mesh: THREE.Mesh;
  private u = { warm: { value: new THREE.Color("#ff7a2e") }, cold: { value: new THREE.Color("#1b6f8c") }, mid: { value: new THREE.Color("#8a2f86") }, size: { value: 20 }, flash: { value: new THREE.Vector4(0, 0, 0, 0) } };
  constructor(skin: Skin | null = null) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      ...FLOOR, uniforms: { ...shared(), ...this.u }, defines: { LAYERS: software ? 2 : 5 },
      vertexShader: "varying vec3 w; void main() { vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
      fragmentShader: skin ? `varying vec3 w; uniform vec3 warm; uniform float size; uniform vec4 flash; ${SHARED} ${skin.ground}
        void main() { vec3 d = normalize(w - cameraPosition); vec3 col = max(vec3(0.), ground(w.xz, d.xz / max(.16, -d.y), length(w.xz) / size)); col += ${skin.water ? "vec3(.16, .5, .52)" : "vec3(1., .45, .15)"} * flash.z * exp(-length(w.xz - flash.xy) / max(1., flash.w)) * .5;
          float edge = smoothstep(3.6, 1.7, length(w.xz) / size) * smoothstep(.015, .17, -d.y); gl_FragColor = vec4(col * edge, edge); }` : `varying vec3 w; uniform vec3 warm, cold, mid; uniform float size; uniform vec4 flash; ${SHARED}
        void main() {
          vec3 d = normalize(w - cameraPosition); vec2 slope = d.xz / max(.16, -d.y); vec3 col = vec3(0.); float left = 1.;
          for (int i = 0; i < LAYERS; i++) {
            float k = float(i) / float(LAYERS), deep = 1.5 + 26. * k * k; vec2 p = w.xz + slope * deep; float r = length(p) / size, a = atan(p.y, p.x);
            // The gas turns around the black hole, in arms.
            float turn = log(r + .12) * 1.25 - t * .003 * (1. + k), s = sin(turn), c = cos(turn); vec2 q = mat2(c, s, -s, c) * p / size;
            vec4 one = n4(q * (.34 + .16 * k) + k * .37), two = n4(q * 1.05 + one.rg * .22 + k * .61 + t * .0012);
            float arm = .5 + .5 * cos((atan(q.y, q.x)) * 2. + one.g * 3.4 + k * 4.);
            float gas = smoothstep(.4, .86, one.r * .72 + two.g * .4 + arm * .2 - .06) * smoothstep(2.1, .5, r), vein = pow(two.b, 2.4);
            vec3 hue = mix(mix(mid, warm, smoothstep(.95, .15, r + (one.g - .5) * .9)), cold, smoothstep(.1, .85, k + (two.r - .5) * .8));
            // Lit from the middle, with dark dust in front.
            vec3 lit = hue * (gas * (.1 + .4 * vein) + pow(gas * two.r, 3.) * 1.1) * (.55 + .75 * exp(-r * 1.6));
            float dust = smoothstep(.52, .8, two.r * .6 + one.b * .5) * gas;
            col += left * lit; left *= 1. - .52 * gas - .3 * dust;
            // Stars on every layer.
            vec2 g = p * (.75 - .3 * k), cell = floor(g); float h = h1(dot(cell, vec2(7.13, 157.31)) + k * 31.);
            if (h > .9) { vec2 o = vec2(h1(h * 71.), h1(h * 37.)) * .7 + .15; float e = length(fract(g) - o); col += left * mix(vec3(.65, .8, 1.), vec3(1., .82, .6), h1(h * 11.)) * smoothstep(.055, 0., e) * (.25 + 2.2 * pow(h1(h * 53.), 6.)) * (.75 + .25 * sin(t * 2. + h * 90.)); }
          }
          col += vec3(.0035, .007, .017) * (1. + left);
          float near = length(w.xz - flash.xy); col += warm * flash.z * exp(-near / max(1., flash.w)) * .5;
          // Far away it becomes the sky, without a line where the one ends and the other begins.
          float edge = smoothstep(3.6, 1.7, length(w.xz) / size) * smoothstep(.015, .17, -d.y); gl_FragColor = vec4(col * edge * .72, edge);
        }`,
    }));
    this.mesh.position.y = -1.7; this.mesh.renderOrder = -10; this.mesh.frustumCulled = false;
  }
  set(size: number, warm: string, arms: string): void {
    this.u.size.value = size; this.mesh.scale.setScalar(size * 8);
    this.u.warm.value.set(warm).lerp(new THREE.Color("#ff5a1f"), 0.35); this.u.mid.value.set(arms).lerp(new THREE.Color("#8a2f86"), 0.45);
  }
  /** A flash of light below the map. */
  flash(x: number, z: number, power: number, wide: number): void { this.u.flash.value.set(x, z, power, wide); }
}
