import * as THREE from "three";
import { solid } from "../../../core/client/device.ts";
import type { Effects } from "../../../core/client/effects.ts";
import { CELL, isBuilt } from "../cave.ts";
import type { Skin } from "./skins.ts";
import type { Known } from "./view.ts";

type HazardLook = Skin["hazard"];

const vertex = "varying vec2 at; void main() { at = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }";
const fragment = `
  uniform sampler2D cells; uniform vec2 size; uniform float time; uniform vec3 flow, hot, crust, edge; varying vec2 at;
  float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + vec2(1, 1)), f.x), f.y); }
  /** How far inside this is, in blocks: 0 at the bank. The bank follows the blocks, but no bank is straight. */
  float inside(vec2 p) { return texture2D(cells, p / size).r - 0.5 + (noise(p * 2.6) - 0.5) * 0.22 + (noise(p * 7.0) - 0.5) * 0.07; }
  /** Plates that drift: how far it is to the gap between them, and a number of its own. */
  vec2 plates(vec2 p) { vec2 g = floor(p), f = p - g; float a = 9.0, b = 9.0, id = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)); float r = dice(g + o), q = dice(g + o + 31.7); vec2 to = o + 0.5 + 0.36 * vec2(sin(time * 0.35 + r * 40.0), cos(time * 0.3 + q * 40.0)) - f; float l = dot(to, to); if (l < a) { b = a; a = l; id = r; } else if (l < b) b = l; }
    return vec2(sqrt(b) - sqrt(a), id); }
  void main() {
    float d = inside(at);
    if (d < -0.34) discard;
    // The burnt ground around it, that glows close to the bank.
    if (d < 0.0) { float k = smoothstep(-0.34, 0.0, d); gl_FragColor = vec4(edge * 0.5 + flow * pow(k, 5.0) * 0.9, k * 0.85); }
    else {
      // It lies lower than the floor, so you see the bank at the back.
      float back = inside(at - vec2(0.0, 0.2)), bank = smoothstep(0.02, -0.02, back);
      vec2 drift = vec2(time * 0.11, time * 0.07), bend = vec2(noise(at * 0.8 + drift), noise(at * 0.8 - drift + 7.0)) - 0.5;
      float n = noise(at * 0.55 + bend * 1.6 + drift * 0.6), fine = noise(at * 4.0 + bend * 3.0 - drift);
      vec2 big = plates(at * 1.25 + bend * 0.7 + drift * 0.4);
      // Where it is cooler, plates of crust swim on it. The gaps between them are the hottest.
      float cool = smoothstep(0.36, 0.56, n + (fine - 0.5) * 0.14 - smoothstep(0.35, 0.0, min(d, back)) * 0.12), plate = smoothstep(0.05, 0.16, big.x) * cool, beat = 0.85 + 0.15 * sin(time * 1.6 + n * 12.0);
      vec3 open_ = mix(flow * 0.85, hot * 1.15, smoothstep(0.55, 1.0, fine * 0.55 + (1.0 - abs(2.0 * noise(at * 1.6 - bend * 2.4 - drift) - 1.0)) * 0.6) * beat);
      vec3 gap = mix(flow * 1.4, hot * 1.5, smoothstep(0.12, 0.0, big.x)) * beat;
      vec3 c = mix(mix(open_, gap, cool), crust * (0.35 + 0.5 * big.y + 0.45 * fine) + flow * 0.1, plate);
      c += flow * 0.5 * smoothstep(0.12, 0.0, min(d, back));
      vec3 wall = edge * (0.8 + 0.7 * fine) + flow * 0.55 * smoothstep(-0.16, 0.0, back);
      gl_FragColor = vec4(mix(c, wall, bank), 1.0);
    }
    #include <colorspace_fragment>
  }`;

/** Draws all hazards of the map as one surface, just above the floor. */
export class Hazard {
  readonly obj: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private spots: number[] = [];
  private w = 0;
  private look: HazardLook | null = null;
  constructor() {
    const color = () => ({ value: new THREE.Color() });
    this.obj = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, uniforms: { cells: { value: null }, size: { value: new THREE.Vector2() }, time: { value: 0 }, flow: color(), hot: color(), crust: color(), edge: color() } }));
    this.obj.frustumCulled = this.obj.visible = false;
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
      u.cells.value.unpackAlignment = 1; u.cells.value.minFilter = u.cells.value.magFilter = THREE.LinearFilter;
    } else u.cells.value.image.data = wet;
    u.cells.value.needsUpdate = true;
  }
  update(dt: number, fx: Effects, near: { x: number; y: number }): void {
    this.obj.material.uniforms.time.value += dt;
    const look = this.look;
    if (!look) return;
    // A few sparks, only where somebody looks.
    for (let n = 0; n < 4 && this.spots.length; n++) {
      const i = this.spots[Math.floor(Math.random() * this.spots.length)], x = i % this.w + Math.random(), y = Math.floor(i / this.w) + Math.random();
      if (Math.random() < dt * 4 * look.sparks && Math.hypot(x - near.x, y - near.y) < 14) fx.burst(x, 0.1, y, 2, look.hot, { speed: 0.7, up: 3.5, size: 0.08, life: 0.6 });
    }
  }
}

/** Planks over a hazard, from one side to the other, with the colour of the clan on the ropes. */
export function bridge(to: THREE.Object3D, color: string, planks: [string, string], cells: Uint8Array, i: number, w: number): void {
  const wet = (at: number) => Number(cells[at] === CELL.HAZARD), across = wet(i - 1) + wet(i + 1) > wet(i - w) + wet(i + w), g = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1);
  const beam = (tint: string, at: [number, number, number], size: [number, number, number]) => { const m = new THREE.Mesh(box, solid({ color: tint, roughness: 0.85 })); m.position.set(...at); m.scale.set(...size); m.castShadow = m.receiveShadow = true; g.add(m); };
  for (let n = 0; n < 4; n++) beam(planks[n % 2], [-0.375 + n * 0.25, 0.07, 0], [0.21, 0.06, 0.96]);
  for (const s of [-1, 1]) beam(color, [0, 0.13, s * 0.44], [1, 0.07, 0.07]);
  if (across) g.rotation.y = Math.PI / 2;
  to.add(g);
}
