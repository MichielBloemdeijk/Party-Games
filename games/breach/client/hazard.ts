import * as THREE from "three";
import { solid } from "../../../core/client/device.ts";
import type { Effects } from "../../../core/client/effects.ts";
import { CELL, isBuilt } from "../cave.ts";
import type { Known } from "./view.ts";

/** What a hazard looks like: what flows, its brightest veins, what drifts on it, its edge, and its colour on a small map. */
export interface HazardLook { flow: string; hot: string; crust: string; edge: string; map: string; /** How often something jumps out of it. */ sparks: number }
export const LAVA: HazardLook = { flow: "#ff5a0a", hot: "#ffd34a", crust: "#5a1408", edge: "#1c0f0c", map: "#f0400a", sparks: 1 };

const vertex = "varying vec2 at; void main() { at = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }";
const fragment = `
  uniform sampler2D cells; uniform vec2 size; uniform float time; uniform vec3 flow, hot, crust, edge; varying vec2 at;
  float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + vec2(1, 1)), f.x), f.y); }
  float wet(vec2 cell) { return texture2D(cells, (floor(cell) + 0.5) / size).r; }
  void main() {
    if (wet(at) < 0.5) discard;
    // How far this is from the closest side that is dry.
    vec2 f = fract(at); float d = 1.0;
    if (wet(at - vec2(1, 0)) < 0.5) d = min(d, f.x);
    if (wet(at + vec2(1, 0)) < 0.5) d = min(d, 1.0 - f.x);
    if (wet(at - vec2(0, 1)) < 0.5) d = min(d, f.y);
    if (wet(at + vec2(0, 1)) < 0.5) d = min(d, 1.0 - f.y);
    for (int k = 0; k < 4; k++) { vec2 c = vec2(k == 0 || k == 2 ? 0.0 : 1.0, k < 2 ? 0.0 : 1.0); if (wet(at + c * 2.0 - 1.0) < 0.5) d = min(d, length(f - c)); }
    d += (noise(at * 5.0) - 0.5) * 0.12;
    vec2 drift = vec2(time * 0.13, time * 0.09), bend = vec2(noise(at * 0.9 + drift), noise(at * 0.9 - drift + 7.0));
    float n = noise(at * 1.7 + bend * 2.4 + drift), veins = 1.0 - abs(2.0 * noise(at * 2.3 - bend * 1.8 - drift) - 1.0);
    vec3 c = mix(flow, crust, smoothstep(0.52, 0.72, n));
    c = mix(c, hot, smoothstep(0.78, 1.0, veins) * (0.75 + 0.25 * sin(time * 1.7 + n * 9.0)));
    c = mix(mix(flow, hot, 0.45), c, smoothstep(0.1, 0.3, d));
    gl_FragColor = vec4(mix(edge, c, smoothstep(0.07, 0.13, d)), 1.0);
    #include <colorspace_fragment>
  }`;

/** Draws all hazards of the map as one surface, just above the floor. */
export class Hazard {
  readonly obj: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private spots: number[] = [];
  private w = 0;
  private look = LAVA;
  constructor(look = LAVA) {
    const color = () => ({ value: new THREE.Color() });
    this.obj = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { cells: { value: null }, size: { value: new THREE.Vector2() }, time: { value: 0 }, flow: color(), hot: color(), crust: color(), edge: color() } }));
    this.obj.frustumCulled = this.obj.visible = false;
    this.restyle(look);
  }
  restyle(look: HazardLook): void { this.look = look; for (const k of ["flow", "hot", "crust", "edge"] as const) this.obj.material.uniforms[k].value.set(look[k]); }
  /** The map changed. It also flows under the bridges. */
  set({ w, h, cells }: Known): void {
    const u = this.obj.material.uniforms, wet = Uint8Array.from(cells, (c) => (c === CELL.HAZARD || isBuilt(c, "bridge") ? 255 : 0));
    this.spots = [];
    wet.forEach((c, i) => { if (c) this.spots.push(i); });
    this.w = w;
    this.obj.visible = this.spots.length > 0;
    if (u.size.value.x !== w || u.size.value.y !== h) {
      u.size.value.set(w, h);
      this.obj.geometry.dispose();
      this.obj.geometry = new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2).translate(w / 2, 0.02, h / 2);
      u.cells.value?.dispose();
      u.cells.value = new THREE.DataTexture(wet, w, h, THREE.RedFormat);
      u.cells.value.unpackAlignment = 1;
    } else u.cells.value.image.data = wet;
    u.cells.value.needsUpdate = true;
  }
  update(dt: number, fx: Effects, near: { x: number; y: number }): void {
    this.obj.material.uniforms.time.value += dt;
    // A few sparks, only where somebody looks.
    for (let n = 0; n < 4 && this.spots.length; n++) {
      const i = this.spots[Math.floor(Math.random() * this.spots.length)], x = i % this.w + Math.random(), y = Math.floor(i / this.w) + Math.random();
      if (Math.random() < dt * 4 * this.look.sparks && Math.hypot(x - near.x, y - near.y) < 14) fx.burst(x, 0.1, y, 2, this.look.hot, { speed: 0.7, up: 3.5, size: 0.08, life: 0.6 });
    }
  }
}

/** Planks over a hazard, from one side to the other, with the colour of the clan on the ropes. */
export function bridge(to: THREE.Object3D, color: string, cells: Uint8Array, i: number, w: number): void {
  const wet = (at: number) => Number(cells[at] === CELL.HAZARD), across = wet(i - 1) + wet(i + 1) > wet(i - w) + wet(i + w), g = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1);
  const beam = (tint: string, at: [number, number, number], size: [number, number, number]) => { const m = new THREE.Mesh(box, solid({ color: tint, roughness: 0.85 })); m.position.set(...at); m.scale.set(...size); m.castShadow = m.receiveShadow = true; g.add(m); };
  for (let n = 0; n < 4; n++) beam(n % 2 ? "#8a5c33" : "#a8763f", [-0.375 + n * 0.25, 0.07, 0], [0.21, 0.06, 0.96]);
  for (const s of [-1, 1]) beam(color, [0, 0.13, s * 0.44], [1, 0.07, 0.07]);
  if (across) g.rotation.y = Math.PI / 2;
  to.add(g);
}
