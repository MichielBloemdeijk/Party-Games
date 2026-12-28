import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { dice } from "../../../../core/client/nature.ts";
import { clock, patch } from "../../../../core/client/shade.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { G, drawn, mat, put } from "../shapes.ts";
import { bake, calm } from "./snowtown.ts";

/** What stands in the haunted museum, and who lives there. */
const mesh = (to: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; to.add(o); return o; };
const once = <T extends THREE.Object3D>(o: T): T => { o.userData.once = true; return o; };
const GOLD = "#d9a441", BONE = "#e9dcc0";

/** The dark. Every lantern makes a hole in it, that knows where the floor and the wall are. It is one big rectangle, drawn over everything except ghosts and flames. */
export class Dark {
  static readonly MOST = 28;
  readonly obj: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private lamps = Array.from({ length: Dark.MOST }, () => new THREE.Vector4(0, 0, 0, 0)); private tints = Array.from({ length: Dark.MOST }, () => new THREE.Vector3(1, 1, 1)); private n = 0; private c = new THREE.Color();
  constructor(back: number) {
    this.obj = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { lamps: { value: this.lamps }, tints: { value: this.tints }, n: { value: 0 }, back: { value: back }, base: { value: new THREE.Vector3(0.4, 0.45, 0.7) }, fear: { value: 0 } },
      vertexShader: "varying vec3 far; varying vec2 u; void main() { u = position.xy; vec4 f = inverse(projectionMatrix * viewMatrix) * vec4(position.xy, 1., 1.); far = f.xyz / f.w; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: `varying vec3 far; varying vec2 u; uniform vec4 lamps[${Dark.MOST}]; uniform vec3 tints[${Dark.MOST}]; uniform int n; uniform float back, fear; uniform vec3 base;
        void main() { vec3 d = normalize(far - cameraPosition); float t = min(d.y < -.001 ? (cameraPosition.y - .45) / -d.y : 1e3, d.z < -.001 ? (cameraPosition.z - back) / -d.z : 1e3); vec3 at = cameraPosition + d * t; vec3 c = base;
          for (int i = 0; i < n; i++) { vec3 o = (at - lamps[i].xyz) / lamps[i].w; float k = max(0., 1. - dot(o, o)); c += tints[i] * k * k * (1.6 - .6 * k); }
          c = min(c, vec3(1.35)); float e = smoothstep(.45, 1.5, length(u)); c *= mix(vec3(1.), vec3(.55, .1, .16), e * fear); gl_FragColor = vec4(c, 1.); }` }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 4; this.obj.userData.free = () => { this.obj.geometry.dispose(); this.obj.material.dispose(); };
  }
  clear(): void { this.n = 0; }
  add(x: number, y: number, z: number, r: number, color: string, power: number): void { if (this.n >= Dark.MOST || r <= 0.1) return; this.c.set(color); this.tints[this.n].set(this.c.r, this.c.g, this.c.b).multiplyScalar(power); this.lamps[this.n++].set(x, y, z, r); }
  /** How light it is without any lamp, and how afraid you are, 0..1. */
  done(base: [number, number, number], fear: number): void { const u = this.obj.material.uniforms; u.n.value = this.n; u.base.value.set(...base); u.fear.value = fear; }
}

/** The moon through the windows: beams in the air, and the shape of the panes on the floor. */
export function moonbeams(windows: number[], back: number, o: { from?: [number, number]; low?: number; high?: number; half?: number; floor?: number; panes?: boolean } = {}): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const { from: [SX, SZ] = [-0.36, 1.1], low = 1.8, high = 5.2, half = 1, floor = 0.075, panes = true } = o, at: number[] = [], uv: number[] = [], power: number[] = [], index: number[] = [], quad = (p: number[][], u: number, a: number, b: number) => { const n = at.length / 3; p.forEach((q, i) => { at.push(...q); uv.push(i % 3 ? 1 : 0, i > 1 ? 1 : 0); power.push(i > 1 ? b : a); }); void u; index.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  const down = (x: number, y: number, k: number) => { const d = (y - floor) * k; return [x + SX * d, y - d, back + SZ * d]; };
  for (const x of windows) {
    if (panes) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x0 = x + (s < 0 ? -1 : 0.09), y0 = 1.8 + i * 0.9; quad([down(x0, y0, 1), down(x0 + 0.91, y0, 1), down(x0 + 0.91, y0 + 0.76, 1), down(x0, y0 + 0.76, 1)], 0, 1, 1); }
    for (const a of [-0.95, -0.4, 0.15].map((v) => v * half)) for (const y of [low + (high - low) * 0.25, low + (high - low) * 0.7]) quad([down(x + a, y, 0.02), down(x + a + 0.8 * half, y, 0.02), down(x + a + 0.8 * half, y, 1), down(x + a, y, 1)], 1, -0.2, -0.04);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("power", new THREE.Float32BufferAttribute(power, 1)); g.setIndex(index);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending, uniforms: { light: { value: 1 }, time: clock }, vertexShader: "attribute float power; varying float p; varying vec2 u; varying vec3 w; void main() { p = power; u = uv; w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying float p; varying vec2 u; varying vec3 w; uniform float light, time; void main() { vec2 e = min(u, 1. - u); float a = p > 0. ? p * .3 * smoothstep(0., .06, e.x) * smoothstep(0., .06, e.y) : -p * smoothstep(0., .5, e.x) * (.75 + .25 * sin(w.x * 3. + w.y * 2. + time * .4)); gl_FragColor = vec4(vec3(.42, .6, 1.) * a * light, 1.); }" });
  const beams = new THREE.Mesh(g, m); beams.renderOrder = 5; beams.frustumCulled = false; beams.userData.free = () => { g.dispose(); m.dispose(); }; return beams;
}

/** An old painting. Its eyes are holes: whoever draws the pupils decides where it looks. */
function portrait(kind: number): THREE.CanvasTexture {
  return drawn(256, (c, s) => {
    const bg = c.createRadialGradient(s / 2, s * 0.45, 20, s / 2, s / 2, s * 0.7), tones = [["#7a5a3a", "#2a1a18"], ["#3f6a6a", "#132026"], ["#7a3a4a", "#240f1c"], ["#5a5a86", "#181830"]][kind % 4]; bg.addColorStop(0, tones[0]); bg.addColorStop(1, tones[1]); c.fillStyle = bg; c.fillRect(0, 0, s, s);
    const skin = ["#e2b58c", "#c9d2b0", "#f0cba8", "#b98a68"][kind % 4], X = s / 2, coat = ["#3a2f5a", "#7a2f34", "#2f5a4a", "#8a6a2a"][kind % 4];
    c.fillStyle = coat; c.beginPath(); c.ellipse(X, s * 1.04, s * 0.42, s * 0.34, 0, 0, 7); c.fill(); c.fillStyle = "#f3ead6"; for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(X, s * (0.77 + i * 0.055), s * (0.12 - i * 0.018), s * 0.035, 0, 0, 7); c.fill(); }
    if (kind % 4 === 2) { c.fillStyle = "#f0ece2"; c.beginPath(); c.ellipse(X, s * 0.32, s * 0.27, s * 0.29, 0, 0, 7); c.fill(); for (const k of [-1, 1]) for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(X + k * s * 0.24, s * (0.42 + i * 0.1), s * 0.07, s * 0.06, 0, 0, 7); c.fill(); } }
    c.fillStyle = skin; c.beginPath(); c.ellipse(X, s * 0.45, s * (kind % 4 === 1 ? 0.17 : 0.2), s * (kind % 4 === 1 ? 0.27 : 0.24), 0, 0, 7); c.fill(); c.fillStyle = "rgba(60,20,30,.25)"; c.beginPath(); c.ellipse(X + s * 0.1, s * 0.47, s * 0.09, s * 0.2, 0, 0, 7); c.fill();
    c.fillStyle = "#2a1c20";
    if (kind % 4 === 0) { c.fillRect(X - s * 0.27, s * 0.23, s * 0.54, s * 0.05); c.fillRect(X - s * 0.17, s * 0.03, s * 0.34, s * 0.21); c.beginPath(); c.ellipse(X - s * 0.07, s * 0.565, s * 0.085, s * 0.03, -0.35, 0, 7); c.ellipse(X + s * 0.07, s * 0.565, s * 0.085, s * 0.03, 0.35, 0, 7); c.fill(); }
    if (kind % 4 === 1) { c.beginPath(); c.ellipse(X, s * 0.22, s * 0.18, s * 0.09, 0, 0, 7); c.fill(); c.lineWidth = 5; c.strokeStyle = GOLD; c.beginPath(); c.arc(X + s * 0.075, s * 0.42, s * 0.062, 0, 7); c.stroke(); }
    if (kind % 4 === 3) { c.fillStyle = "#c9b8a0"; c.beginPath(); c.ellipse(X, s * 0.63, s * 0.17, s * 0.15, 0, 0, 7); c.fill(); c.fillStyle = GOLD; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(X + (i - 2.5) * s * 0.075, s * 0.24); c.lineTo(X + (i - 2) * s * 0.075, s * 0.1); c.lineTo(X + (i - 1.5) * s * 0.075, s * 0.24); c.fill(); } }
    c.fillStyle = "#a8504a"; c.beginPath(); c.ellipse(X, s * 0.605, s * 0.055, s * 0.013, 0, 0, 7); c.fill(); c.fillStyle = "rgba(120,60,40,.6)"; c.beginPath(); c.ellipse(X, s * 0.5, s * 0.028, s * 0.045, 0, 0, 7); c.fill();
    c.fillStyle = "#fffbe8"; for (const k of [-1, 1]) { c.beginPath(); c.ellipse(X + k * s * 0.075, s * 0.42, s * 0.048, s * 0.034, 0, 0, 7); c.fill(); c.strokeStyle = "#2a1c20"; c.lineWidth = 6; c.beginPath(); c.moveTo(X + k * s * 0.13, s * 0.355); c.lineTo(X + k * s * 0.035, s * 0.365); c.stroke(); }
    // Cracks in the paint
    c.strokeStyle = "rgba(20,10,20,.25)"; c.lineWidth = 1.5; const r = dice(kind + 3); for (let i = 0; i < 26; i++) { let x = r() * s, y = r() * s; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 34; y += (r() - 0.5) * 34; c.lineTo(x, y); } c.stroke(); }
  });
}

export interface Museum { /** Where flames are. */ candles: [number, number, number, number][]; /** Middle of every painting: x, y, z, size. */ paintings: [number, number, number, number][]; windows: number[]; pendulum: THREE.Group; hour: THREE.Group; minute: THREE.Group; fire: [number, number, number]; free: () => void }
/** The hall, `hx` by `hy` from its middle. */
export function museum(root: THREE.Group, hx: number, hy: number): Museum {
  const g = new THREE.Group(), back = -hy - 0.55, X = hx + 0.55, H = 6.4, frees: (() => void)[] = [], candles: Museum["candles"] = [], paintings: Museum["paintings"] = [];
  const wood = surface("wood", { color: "#6a3f34", size: 0.5 }), dark = surface("wood", { color: "#4b2c2e", size: 0.3 }), paper = surface("carpet", { color: "#2f6a66", second: "#4f9a88", size: 0.95, relief: 0.4, wear: 0.4 }), gold = mat(GOLD, { rough: 0.35 }), trim = surface("paint", { color: "#7a4a3a" });
  // The floor: stone tiles, with a long carpet.
  const floor = mesh(root, bevel(X * 2 + 0.4, 0.3, hy * 2 + 21.4, 0.03), surface("tiles", { color: "#8b7fa6", second: "#4a4570", seam: "#2a2646", size: 1.25, rough: 0.42 }), 0, -0.15, 10.05, false); floor.castShadow = false;
  const run = surface("carpet", { color: "#8f2a42", second: "#d9a45a", size: 1.3 }), hem = surface("carpet", { color: "#c98f3f", second: "#8f5a2a", size: 0.4 });
  mesh(root, bevel(hx * 1.36, 0.05, hy * 1.12, 0.02), hem, 0, 0.005, 0, false); mesh(root, bevel(hx * 1.36 - 0.5, 0.06, hy * 1.12 - 0.5, 0.02), run, 0, 0.01, 0, false);
  // The walls, with holes for the moon.
  const win = [-hx * 0.5, hx * 0.5], half = 1.05, xs = [-X - 1, win[0] - half, win[0] + half, win[1] - half, win[1] + half, X + 1];
  for (let i = 0; i < 5; i++) { const a = xs[i], b = xs[i + 1], w = b - a, x = (a + b) / 2, part = (y0: number, y1: number) => once(mesh(g, new THREE.BoxGeometry(w, y1 - y0, 0.5), paper, x, (y0 + y1) / 2, back - 0.25)); if (i % 2) { part(0, 1.7); part(5.3, H); } else part(0, H); }
  for (const s of [-1, 1]) {
    // The hall goes on in front, past the rope, so that a picture that is higher than it is wide never ends in nothing.
    const long = hy * 2 + 20, z = 9.2; once(mesh(g, new THREE.BoxGeometry(0.5, H, long), paper, s * (X + 0.25), H / 2, z)); mesh(g, bevel(0.12, 1.25, long, 0.03), wood, s * (X - 0.04), 0.62, z); mesh(g, bevel(0.2, 0.12, long, 0.03), trim, s * (X - 0.06), 1.28, z); mesh(g, bevel(0.66, 0.2, long, 0.05), trim, s * (X + 0.22), H + 0.05, z);
    // Doors in the sides, with light below one of them.
    const dz = hy * 0.02, x = s * (X - 0.03); mesh(g, bevel(0.2, 3.3, 2.1, 0.05), dark, x, 1.65, dz); mesh(g, bevel(0.24, 3.05, 1.7, 0.04), wood, x, 1.55, dz); for (const y of [0.8, 2.2]) for (const k of [-0.42, 0.42]) mesh(g, bevel(0.28, 1.05, 0.6, 0.05), dark, x, y, dz + k); put(g, G.ball, gold, x - s * 0.18, 1.5, dz + 0.66, 0.08); if (s > 0) mesh(g, bevel(0.05, 0.07, 1.6, 0.01), mat("#ffb45e", { glow: 1.6 }), x - s * 0.13, 0.04, dz, false);
    // Something dark close by, between us and them.
    const px = s * (hx * 0.93), pz = hy + 1.75, leaf = mat("#1f3a34", { rough: 0.8 }); mesh(g, puck(0.42, 0.7, 0.06, 14, 0.12), mat("#3a2a44"), px, 0.35, pz); for (let i = 0; i < 11; i++) { const a = i * 2.4, l = put(g, G.ball, leaf, px + Math.cos(a) * 0.45, 1.15 + (i % 3) * 0.3, pz + Math.sin(a) * 0.4, [0.62, 0.05, 0.17]); l.rotation.set(0, -a, 0.75 - (i % 3) * 0.2, "YXZ"); }
  }
  // Above the wall is a gallery that nobody walks on any more.
  { const y0 = H + 0.3, up = surface("carpet", { color: "#2a3f58", second: "#36527a", size: 0.95, relief: 0.4, wear: 0.5 }); once(mesh(g, new THREE.BoxGeometry(X * 2 + 2, 9, 0.4), up, 0, y0 + 4.5, back - 2.2)); mesh(g, bevel(X * 2 + 1.4, 0.24, 2.4, 0.05), dark, 0, y0 - 0.1, back - 1.1); mesh(g, bevel(X * 2 + 1, 0.14, 0.2, 0.04), trim, 0, y0 + 1.15, back + 0.02); const n = Math.round(X * 2.6); for (let i = 0; i <= n; i++) mesh(g, puck(0.06, 1.1, 0.02, 7, 0.03), trim, -X + (i / n) * X * 2, y0 + 0.55, back + 0.02);
    for (const [i, x] of [-0.72, -0.36, 0, 0.36, 0.72].entries()) { const px = x * hx;
      // Two of them are doorways, and there is still a light on.
      if (i % 2) { mesh(g, bevel(2, 3.5, 0.2, 0.05), dark, px, y0 + 1.75, back - 1.97); mesh(g, bevel(1.6, 3.2, 0.22, 0.03), mat("#d8743a", { glow: 0.75 }), px, y0 + 1.6, back - 1.96, false); for (const s of [-1, 1]) mesh(g, bevel(0.5, 3.2, 0.12, 0.05), surface("fabric", { color: "#7a2748", second: "#5f1c3c", size: 0.06 }), px + s * 0.66, y0 + 1.6, back - 1.82); if (i === 3) { put(g, G.ball, mat("#1c1024"), px, y0 + 2.1, back - 1.84, [0.26, 0.3, 0.04]); put(g, G.ball, mat("#1c1024"), px, y0 + 1.05, back - 1.84, [0.4, 0.9, 0.05]); put(g, bevel(0.42, 0.4, 0.05, 0.02), mat("#1c1024"), px, y0 + 2.45, back - 1.84); } continue; }
      mesh(g, bevel(1.5, 2.5, 0.14, 0.05), gold, px, y0 + 3.1, back - 1.95); mesh(g, bevel(1.25, 2.2, 0.16, 0.04), mat(["#3a4a6a", "#5a3a4a", "#3f5a4a", "#4a3a6a", "#5a4a3a"][i]), px, y0 + 3.1, back - 1.94); put(g, G.ball, mat("#8a7a70"), px, y0 + 3.4, back - 1.86, [0.3, 0.38, 0.05]); put(g, G.ball, mat("#2a2440"), px, y0 + 2.5, back - 1.87, [0.5, 0.55, 0.05]); } }
  mesh(g, bevel(X * 2, 1.25, 0.12, 0.03), wood, 0, 0.62, back + 0.04); mesh(g, bevel(X * 2, 0.12, 0.2, 0.03), trim, 0, 1.28, back + 0.06); mesh(g, bevel(X * 2, 0.2, 0.22, 0.05), dark, 0, 0.1, back + 0.08); mesh(g, bevel(X * 2 + 1, 0.3, 0.7, 0.08), trim, 0, H, back - 0.1);
  for (let i = 0; i < Math.round(X * 1.1); i++) mesh(g, bevel(1.3, 0.72, 0.08, 0.04), dark, -X + 0.9 + (i * (X * 2 - 1.8)) / (Math.round(X * 1.1) - 1), 0.7, back + 0.09);
  // Windows: bars, a frame, heavy curtains, and the sky behind.
  const night = drawn(256, (c, s) => { const q = c.createLinearGradient(0, 0, 0, s); q.addColorStop(0, "#26327e"); q.addColorStop(1, "#8fa8f0"); c.fillStyle = q; c.fillRect(0, 0, s, s); c.fillStyle = "#fffbe0"; c.beginPath(); c.arc(s * 0.5, s * 0.3, 34, 0, 7); c.fill(); c.strokeStyle = "#141a3c"; c.lineCap = "round"; const b = (x: number, y: number, a: number, l: number, w: number): void => { if (w < 1) return; const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke(); b(x2, y2, a - 0.45, l * 0.74, w * 0.62); b(x2, y2, a + 0.38, l * 0.7, w * 0.6); }; b(s * 0.2, s, -1.4, 80, 15); });
  const skyMat = new THREE.MeshBasicMaterial({ map: night, color: new THREE.Color(1.3, 1.3, 1.35) }); frees.push(() => { night.dispose(); skyMat.dispose(); });
  for (const x of win) {
    const sky = mesh(g, new THREE.PlaneGeometry(5, 4.6), skyMat, x, 3.3, back - 2.2, false); once(sky); sky.castShadow = false;
    for (const s of [-1, 1]) { mesh(g, bevel(0.2, 3.9, 0.62, 0.05), trim, x + s * (half + 0.03), 3.5, back - 0.12); mesh(g, bevel(half * 2 + 0.7, 0.2, s < 0 ? 0.9 : 0.66, 0.05), trim, x, s < 0 ? 1.64 : 5.38, back - (s < 0 ? 0 : 0.12)); }
    mesh(g, bevel(0.09, 3.6, 0.1, 0.02), dark, x, 3.5, back - 0.25); for (const y of [2.6, 3.5, 4.4]) mesh(g, bevel(half * 2, 0.08, 0.1, 0.02), dark, x, y, back - 0.25);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const c = mesh(g, puck(0.15, 4.1, 0.02, 9, 0.2), surface("fabric", { color: "#7a2748", second: "#5f1c3c", size: 0.06 }), x + s * (half + 0.16 + i * 0.2), 3.35, back + 0.2 + (i % 2) * 0.08); c.scale.x = 0.85; }
    const rod = mesh(g, puck(0.06, half * 2 + 2, 0.02, 8), gold, x, 5.45, back + 0.25); rod.rotation.z = Math.PI / 2;
  }
  // Paintings between them.
  for (const [i, x, w] of [[0, -hx * 0.86, 1.25], [1, -hx * 0.21, 1.2], [2, hx * 0.21, 1.2], [3, hx * 0.86, 1.25]] as const) {
    const map = portrait(i), m = new THREE.MeshStandardMaterial({ map, roughness: 0.55 }), y = 3.05, z = back + 0.08; frees.push(() => { map.dispose(); m.dispose(); }); const p = once(mesh(g, new THREE.PlaneGeometry(w, w * 1.25), m, x, y, z)); p.castShadow = false;
    for (const s of [-1, 1]) { mesh(g, bevel(0.17, w * 1.25 + 0.34, 0.16, 0.05), gold, x + s * (w / 2 + 0.06), y, z + 0.02); mesh(g, bevel(w + 0.34, 0.17, 0.16, 0.05), gold, x, y + s * (w * 0.625 + 0.06), z + 0.02); for (const q of [-1, 1]) put(g, G.ball, gold, x + s * (w / 2 + 0.07), y + q * (w * 0.625 + 0.07), z + 0.05, [0.14, 0.14, 0.09]); }
    mesh(g, bevel(0.5, 0.13, 0.05, 0.02), gold, x, y - w * 0.625 - 0.34, z); paintings.push([x, y + w * 1.25 * 0.08, z + 0.02, w]);
  }
  // The fireplace, right in the middle.
  const stone = surface("bricks", { color: "#7d7590", second: "#645c80", size: 0.7 }), fz = back + 0.28;
  for (const s of [-1, 1]) mesh(g, bevel(0.5, 1.7, 0.7, 0.06), stone, s * 0.95, 0.85, fz); mesh(g, bevel(2.7, 0.34, 0.9, 0.07), trim, 0, 1.82, fz + 0.03); mesh(g, bevel(1.5, 1.6, 0.1, 0.02), mat("#120c14"), 0, 0.8, back + 0.12); for (const [x, t] of [[-0.2, 0.3], [0.22, -0.35], [0, 0.05]]) { const l = mesh(g, puck(0.1, 0.85, 0.03, 8), dark, x, 0.16 + Math.abs(t) * 0.2, fz + 0.02); l.rotation.set(Math.PI / 2, 0, 0); l.rotation.z = Math.PI / 2 + t; }
  for (const x of [-1, -0.62, 0.62, 1]) { const h = 0.2 + (Math.abs(x) > 0.9 ? 0.14 : 0); put(g, G.tube, mat("#f3ead6"), x, 1.99 + h / 2, fz, [0.055, h, 0.055]); candles.push([x, 1.99 + h, fz, 1]); }
  // A ship in a bottle? No: an urn, with somebody in it.
  mesh(g, puck(0.13, 0.34, 0.03, 14, 0.06), mat("#5a7f9a", { rough: 0.3 }), 0, 2.16, fz);

  // The clock, on the left of the fire. Its hands say how much time is left.
  const cx = -2.35, cz = back + 0.34; mesh(g, bevel(0.95, 0.5, 0.62, 0.05), dark, cx, 0.25, cz); mesh(g, bevel(0.7, 1.9, 0.5, 0.04), wood, cx, 1.4, cz); mesh(g, bevel(0.5, 1.45, 0.03, 0.01), mat("#1a1420"), cx, 1.38, cz + 0.25); mesh(g, bevel(1, 1, 0.6, 0.06), wood, cx, 2.8, cz); const roof = once(put(g, new THREE.CylinderGeometry(0.5, 0.5, 0.6, 3).rotateX(Math.PI / 2), dark, cx, 3.42, cz, [1.1, 0.7, 1])); roof.rotation.z = 0; for (const s of [-1, 1]) put(g, G.ball, gold, cx + s * 0.45, 3.42, cz, 0.08);
  const face = put(g, G.tube, mat("#f6e8c4", { glow: 0.5 }), cx, 2.8, cz + 0.3, [0.4, 0.04, 0.4], false); face.rotation.x = Math.PI / 2; const ring = put(g, G.ring, gold, cx, 2.8, cz + 0.32, 0.4); ring.rotation.x = Math.PI / 2; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, t = put(g, G.box, mat("#2a1c20"), cx + Math.sin(a) * 0.32, 2.8 + Math.cos(a) * 0.32, cz + 0.33, [0.03, i % 3 ? 0.05 : 0.09, 0.02], false); t.rotation.z = -a; }
  const hand = (l: number, w: number) => { const h = new THREE.Group(); put(h, G.box, mat("#2a1c20"), 0, l / 2 - 0.03, 0, [w, l, 0.02], false); h.position.set(cx, 2.8, cz + 0.35); root.add(h); return h; }, hour = hand(0.2, 0.045), minute = hand(0.3, 0.03), pendulum = new THREE.Group(); put(pendulum, G.box, gold, 0, -0.45, 0, [0.03, 0.9, 0.02], false); put(pendulum, G.tube, mat("#ffd46a", { metal: 0.3, rough: 0.3 }), 0, -0.95, 0, [0.15, 0.03, 0.15], false).rotation.x = Math.PI / 2; pendulum.position.set(cx, 2.08, cz + 0.29); root.add(pendulum);
  // Armchair and a tall plant on the right of the fire, chains with velvet at the front, and candles along the sides.
  const ax = 2.5, az = back + 0.75, plush = surface("fabric", { color: "#8f3a5a", second: "#7a2c4c", size: 0.07 }); mesh(g, bevel(1.1, 0.4, 0.95, 0.12), plush, ax, 0.42, az); mesh(g, bevel(1.1, 1.3, 0.28, 0.12), plush, ax, 1.0, az - 0.4); for (const s of [-1, 1]) mesh(g, bevel(0.24, 0.62, 0.95, 0.1), plush, ax + s * 0.52, 0.6, az);
  for (const s of [-1, 1]) for (const z of [-hy * 0.42, hy * 0.42]) { const x = s * (X - 0.24); put(g, G.ball, gold, x, 2.3, z, [0.1, 0.16, 0.16]); const arm = mesh(g, puck(0.03, 0.34, 0.01, 6), gold, x - s * 0.17, 2.24, z); arm.rotation.z = Math.PI / 2; put(g, G.tube, gold, x - s * 0.32, 2.3, z, [0.11, 0.04, 0.11]); put(g, G.tube, mat("#f3ead6"), x - s * 0.32, 2.44, z, [0.055, 0.26, 0.055]); candles.push([x - s * 0.32, 2.57, z, 2]); }
  for (const s of [-1, 1]) { const x = s * (hx - 0.05), z = back + 0.55; mesh(g, puck(0.26, 0.1, 0.03, 12), gold, x, 0.05, z); mesh(g, puck(0.05, 1.7, 0.01, 8), gold, x, 0.9, z); mesh(g, bevel(0.95, 0.06, 0.06, 0.02), gold, x, 1.62, z); for (const k of [-0.42, 0, 0.42]) { put(g, G.tube, mat("#f3ead6"), x + k, 1.85 + (k ? 0 : 0.16), z, [0.05, 0.32, 0.05]); candles.push([x + k, 2.02 + (k ? 0 : 0.16), z, k ? 0 : 2]); } }
  const posts = Math.round(hx * 0.9), rope = mat("#a8304a", { rough: 0.8 }); for (let i = 0; i <= posts; i++) { const x = -hx - 0.2 + (i / posts) * (hx * 2 + 0.4), z = hy + 0.45; mesh(g, puck(0.16, 0.06, 0.02, 12), gold, x, 0.03, z); mesh(g, puck(0.04, 0.72, 0.01, 8), gold, x, 0.4, z); put(g, G.ball, gold, x, 0.8, z, 0.075); if (i < posts) { const w = (hx * 2 + 0.4) / posts, pts = Array.from({ length: 7 }, (_, k) => new THREE.Vector3(x + (k / 6) * w, 0.72 - Math.sin((k / 6) * Math.PI) * 0.2, z)); once(mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.035, 5), rope, 0, 0, 0)); } }
  // A chandelier hangs in front of it, on a long chain.
  { const cy = H + 4.6, cz = back + 1.2; mesh(g, puck(0.04, 6, 0.01, 6), gold, 0, cy + 3.4, cz); put(g, G.ball, gold, 0, cy + 0.35, cz, 0.28); const big = once(mesh(g, new THREE.TorusGeometry(1.7, 0.07, 7, 30).rotateX(Math.PI / 2), gold, 0, cy, cz)); big.castShadow = false; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, x = Math.cos(a) * 1.7, z = cz + Math.sin(a) * 1.7, bar = mesh(g, puck(0.03, 1.72, 0.01, 5), gold, x / 2, cy + 0.15, cz + Math.sin(a) * 0.85, false); bar.rotation.set(0, -a, Math.PI / 2 - 0.17, "YXZ"); put(g, G.tube, gold, x, cy + 0.08, z, [0.13, 0.05, 0.13]); put(g, G.tube, mat("#f3ead6"), x, cy + 0.27, z, [0.07, 0.34, 0.07]); if (i % 2) candles.push([x, cy + 0.46, z, 0]); } }
  root.add(calm(bake(g), 1.6));
  // The ceiling. Nobody sees it, but it keeps the moon out, so that light only comes through the windows.
  const lid = new THREE.Mesh(new THREE.BoxGeometry(X * 2 + 2, 0.2, hy * 2 + 9), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); lid.position.set(0, H + 0.1, back + hy + 4); lid.castShadow = true; lid.renderOrder = -20; root.add(lid); frees.push(() => { lid.geometry.dispose(); (lid.material as THREE.Material).dispose(); });
  return { candles, paintings, windows: win, pendulum, hour, minute, fire: [0, 0.2, fz + 0.05], free: () => frees.forEach((f) => f()) };
}

/** Things to see. Everything is as wide as a circle of 1, and stands on zero. `parts` move. */
export function exhibit(n: number): THREE.Group & { userData: { candles: [number, number, number][]; part?: THREE.Object3D; free?: () => void } } {
  const root = new THREE.Group(), g = new THREE.Group(), base = surface("tiles", { color: "#7f7898", second: "#6d6688", seam: "#4a4468", size: 0.8, own: true }), gold = mat(GOLD, { rough: 0.35 }), candles: [number, number, number][] = []; let part: THREE.Group | undefined;
  const light = (x: number, y: number, z: number, h = 0.22) => { put(g, G.tube, gold, x, y + 0.02, z, [0.1, 0.04, 0.1]); put(g, G.tube, mat("#f3ead6"), x, y + h / 2, z, [0.055, h, 0.055]); candles.push([x, y + h, z]); };
  if (n === 0) {
    // The head of a dinosaur. Now and then it bites.
    mesh(g, puck(1.1, 0.22, 0.06, 40), base, 0, 0.11, 0); mesh(g, puck(0.95, 0.35, 0.06, 40), base, 0, 0.38, 0); mesh(g, bevel(0.7, 0.2, 0.06, 0.02), gold, 0, 0.4, 0.95); mesh(g, puck(0.07, 0.8, 0.01, 8), gold, -0.25, 0.9, 0);
    const bone = mat(BONE, { rough: 0.75 }), hole = mat("#1c1420"), head = new THREE.Group(), jaw = new THREE.Group(); part = new THREE.Group(); part.position.set(0, 1.25, 0); part.rotation.y = -0.5;
    put(head, G.ball, bone, -0.35, 0.3, 0, [0.5, 0.42, 0.42]); put(head, bevel(1.0, 0.36, 0.5, 0.12), bone, 0.42, 0.22, 0); put(head, G.ball, bone, 0.9, 0.25, 0, [0.22, 0.22, 0.27]);
    for (const s of [-1, 1]) { put(head, G.ball, hole, -0.08, 0.4, s * 0.31, [0.2, 0.19, 0.13]); put(head, G.ball, hole, 0.42, 0.32, s * 0.23, [0.16, 0.1, 0.06]); put(head, G.ball, hole, 1.0, 0.33, s * 0.13, [0.06, 0.05, 0.05]); put(head, G.ball, bone, -0.12, 0.62, s * 0.24, [0.24, 0.09, 0.09]); for (let i = 0; i < 8; i++) { const t = put(head, G.cone, mat("#fff8e6"), 0.06 + i * 0.125, 0.0, s * 0.21, [0.05, 0.2 + (i % 3) * 0.06, 0.05]); t.rotation.x = Math.PI; } for (let i = 0; i < 7; i++) put(jaw, G.cone, mat("#fff8e6"), 0.4 + i * 0.13, 0.12, s * 0.17, [0.04, 0.16 + (i % 2) * 0.05, 0.04]); put(jaw, bevel(1.3, 0.13, 0.1, 0.04), bone, 0.55, 0, s * 0.18); }
    put(jaw, G.ball, bone, 1.18, 0.01, 0, [0.14, 0.1, 0.22]); jaw.position.set(-0.35, -0.12, 0); const b1 = bake(head), b2 = bake(jaw); part.add(b1, b2); part.userData.jaw = b2; root.add(part);
    for (const a of [0.8, 2.35, 3.9, 5.5]) light(Math.cos(a) * 1.0, 0.22, Math.sin(a) * 1.0, 0.18);
  } else {
    mesh(g, bevel(1.12, 0.14, 1.12, 0.05), base, 0, 0.07, 0); mesh(g, bevel(0.92, n === 1 || n === 2 ? 0.2 : 0.72, 0.92, 0.04), base, 0, n === 1 || n === 2 ? 0.22 : 0.48, 0); mesh(g, bevel(0.34, 0.12, 0.04, 0.02), gold, 0, n === 1 || n === 2 ? 0.22 : 0.5, 0.48);
    light(0.46, 0.14, 0.46, 0.16); light(-0.46, 0.14, 0.46, 0.2);
    if (n === 1) { // A mummy's coffin that is not quite closed
      const blue = mat("#2f5fa8"), y = 0.32; put(g, G.ball, gold, 0, y + 0.85, 0, [0.46, 0.92, 0.3]); put(g, G.ball, gold, 0, y + 1.6, 0.05, [0.33, 0.36, 0.28]); put(g, G.ball, blue, 0, y + 1.62, -0.03, [0.44, 0.42, 0.24]); for (let i = 0; i < 5; i++) put(g, G.ring, i % 2 ? blue : mat("#c9503f"), 0, y + 0.35 + i * 0.2, 0.0, [0.42 + Math.sin(i * 0.7) * 0.05, 0.4, 0.29]);
      for (const s of [-1, 1]) { put(g, G.ball, mat("#fffbe8"), s * 0.12, y + 1.66, 0.31, [0.07, 0.045, 0.03]); put(g, G.ball, mat("#1c1420"), s * 0.12, y + 1.66, 0.335, 0.028); const a = put(g, G.tube, gold, s * 0.14, y + 1.02, 0.29, [0.07, 0.5, 0.07]); a.rotation.z = s * 1.0; put(g, G.ball, blue, s * 0.36, y + 1.35, 0.06, [0.1, 0.32, 0.12]); }
    } else if (n === 2) { // Armour. Its head turns.
      const steel = mat("#9aa6c4", { metal: 0.35, rough: 0.32 }), y = 0.32; for (const s of [-1, 1]) { put(g, G.tube, steel, s * 0.17, y + 0.36, 0, [0.12, 0.7, 0.13]); put(g, G.ball, steel, s * 0.17, y + 0.05, 0.08, [0.13, 0.08, 0.2]); put(g, G.ball, steel, s * 0.43, y + 1.32, 0, [0.19, 0.17, 0.19]); const a = put(g, G.tube, steel, s * 0.48, y + 1.02, 0.05, [0.09, 0.5, 0.09]); a.rotation.z = s * 0.12; } put(g, G.ball, steel, 0, y + 1.08, 0, [0.36, 0.42, 0.28]); put(g, G.tube, gold, 0, y + 0.76, 0, [0.31, 0.07, 0.25]);
      const pole = put(g, G.tube, surface("wood", { color: "#6a3f34", size: 0.2 }), 0.62, y + 1.05, 0.2, [0.035, 2.1, 0.035]); pole.rotation.z = -0.04; put(g, G.cone, steel, 0.66, y + 2.25, 0.2, [0.1, 0.4, 0.05]);
      part = new THREE.Group(); const h = new THREE.Group(); put(h, G.ball, steel, 0, 0.05, 0, [0.25, 0.29, 0.26]); put(h, bevel(0.34, 0.05, 0.1, 0.02), mat("#0c0a14"), 0, 0.08, 0.2); for (const s of [-1, 1]) put(h, G.ball, mat("#7dffd0", { glow: 2 }), s * 0.08, 0.08, 0.245, [0.028, 0.02, 0.02], false); put(h, G.ball, mat("#c9384a"), 0, 0.42, -0.08, [0.07, 0.24, 0.2]); part.add(bake(h)); part.position.set(0, y + 1.72, 0); root.add(part);
    } else if (n === 3) { // An old vase, below glass
      const y = 0.84, blue = mat("#3f6fd0", { rough: 0.2 }), white = mat("#f4f6ff", { rough: 0.15 }); once(mesh(g, new THREE.LatheGeometry([[0, 0], [0.18, 0], [0.2, 0.06], [0.36, 0.38], [0.34, 0.6], [0.14, 0.84], [0.13, 0.98], [0.24, 1.08], [0.2, 1.09], [0.1, 0.98], [0, 0.96]].map(([a, b]) => new THREE.Vector2(a, b)), 28), white, 0, y, 0)); for (const [h, r] of [[0.12, 0.25], [0.6, 0.345], [0.78, 0.2], [1.02, 0.19]]) put(g, G.ring, blue, 0, y + h, 0, [r, 0.5, r]); for (let i = 0; i < 7; i++) { const a = i * 0.9; put(g, G.ball, blue, Math.cos(a) * 0.335, y + 0.4, Math.sin(a) * 0.335, [0.09, 0.11, 0.09]); }
    } else { // A ball of glass, with weather in it
      const y = 0.84; put(g, G.tube, gold, 0, y + 0.08, 0, [0.28, 0.16, 0.28]); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78; put(g, G.ball, gold, Math.cos(a) * 0.24, y + 0.22, Math.sin(a) * 0.24, [0.05, 0.16, 0.05]); } part = new THREE.Group(); const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 28, 20), new THREE.ShaderMaterial({ uniforms: { time: clock }, vertexShader: "varying vec3 p, n; void main() { p = position; n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying vec3 p, n; uniform float time; void main() { vec3 q = p * 6.; float w = 0.; for (int i = 0; i < 4; i++) { q = q.yzx * 1.35 + sin(q.zxy + time * .55); w += abs(sin(q.x)) * .25; } vec3 c = mix(vec3(.12, .05, .4), vec3(.2, 1.1, 1.), w * w); c = mix(c, vec3(1.2, .4, 1.5), smoothstep(.55, .9, w) * .7); float e = pow(1. - max(0., n.z), 2.5); c += vec3(.5, .7, 1.3) * e; c += vec3(2.) * smoothstep(.96, .985, dot(n, normalize(vec3(-.5, .6, .7)))); gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" })); ball.userData.free = () => { ball.geometry.dispose(); (ball.material as THREE.Material).dispose(); }; part.add(ball); part.position.set(0, y + 0.62, 0); root.add(part);
    }
  }
  root.add(bake(g)); root.userData = { candles, part };
  return root as ReturnType<typeof exhibit>;
}

/** Everything in a group as one shape, that takes its colours along. A ghost has twenty parts, and there are eight. */
function flat(group: THREE.Group, m: THREE.Material): THREE.Group {
  const at: number[] = [], color: number[] = [], v = new THREE.Vector3(); group.updateMatrixWorld(true); const back = group.matrixWorld.clone().invert();
  group.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; const g = (o.geometry as THREE.BufferGeometry).index ? (o.geometry as THREE.BufferGeometry).toNonIndexed() : (o.geometry as THREE.BufferGeometry).clone(), p = g.getAttribute("position"), c = (o.material as THREE.MeshBasicMaterial).color, w = back.clone().multiply(o.matrixWorld); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(w); at.push(v.x, v.y, v.z); color.push(c.r, c.g, c.b); } g.dispose(); });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3)); const o = new THREE.Mesh(g, m); o.renderOrder = 6; o.userData.free = () => g.dispose(); group.clear(); group.add(o); return group;
}

export interface Spook { body: THREE.Group; face: THREE.Group; calm: THREE.Group; mean: THREE.Group; dizzy: THREE.Group; arms: THREE.Group[]; cloth: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial; hat: THREE.Object3D; free: () => void }
const cloths: THREE.BufferGeometry[] = [];
/** One of four ghosts. It looks at +x, and has the colour of the one it is after. */
export function spook(kind: number, color: string): THREE.Group & { userData: Spook } {
  const root = new THREE.Group(), body = new THREE.Group(), face = new THREE.Group(), k = kind % 4, tall = [1, 1.28, 0.8, 0.98][k], wide = [1, 0.82, 1, 1.3][k];
  if (!cloths.length) cloths.push(new THREE.LatheGeometry([[0.62, 0], [0.56, 0.2], [0.5, 0.45], [0.48, 0.75], [0.46, 1.0], [0.4, 1.2], [0.28, 1.35], [0.13, 1.43], [0, 1.45]].map(([x, y]) => new THREE.Vector2(x, y)), 36));
  const cloth = software ? new THREE.MeshLambertMaterial({ color: "#e6edff", emissive: color, emissiveIntensity: 0.4, transparent: true, opacity: 0.9 }) : patch(new THREE.MeshStandardMaterial({ color: "#cdd6fb", emissive: "#7f92f0", emissiveIntensity: 0.2, roughness: 0.55, transparent: true, opacity: 0.9 }), {
    key: "spook", uniforms: { time: clock, tone: { value: new THREE.Color(color) } }, head: "uniform float time; uniform vec3 tone; varying float vHigh;",
    move: "float low = 1. - clamp(position.y / 1.1, 0., 1.), a = atan(position.z, position.x); vec3 o = modelMatrix[3].xyz; float s = o.x * 1.3 + o.z; transformed.xz *= 1. + low * low * (.13 * sin(a * 7. + time * 3. + s) + .05 * sin(a * 4. - time * 5.)); transformed.y += low * low * .09 * sin(a * 7. + time * 3. + s + 1.); transformed.x -= low * low * (.18 + .06 * sin(time * 2.3 + s)); vHigh = position.y;",
    end: "float e = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.2); outgoingLight = mix(min(outgoingLight, vec3(.82)), tone * 1.5 + .1, e * .85) + tone * .1; diffuseColor.a *= smoothstep(-.02, .45, vHigh) * (.8 + .2 * e);",
  });
  const sheet = new THREE.Mesh(cloths[0], cloth); sheet.scale.set(wide, tall, wide); sheet.renderOrder = 5; sheet.castShadow = false; body.add(sheet);
  const black = new THREE.MeshBasicMaterial({ color: "#14102a", transparent: true }), glint = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.4, 1.5), transparent: true }), red = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.25, 0.2), transparent: true }), tongue = new THREE.MeshBasicMaterial({ color: "#ff6f8a", transparent: true }), own = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.05), transparent: true }), all = [black, glint, red, tongue, own];
  const spot = (to: THREE.Object3D, m: THREE.Material, y: number, z: number, h: number, w: number, tilt = 0, out = 0) => { const r = Math.sqrt(Math.max(0.02, 0.23 - z * z * 0.9)) * wide, o = new THREE.Mesh(G.ball, m); o.position.set(r - 0.02 + out, y * tall, z * wide); o.scale.set(0.05, h, w); o.rotation.set(tilt, -z * 1.5, 0); o.renderOrder = 6; to.add(o); return o; };
  const calm = new THREE.Group(), mean = new THREE.Group(), dizzy = new THREE.Group();
  for (const s of [-1, 1]) {
    const e = [[0.13, 0.085], [0.15, 0.06], [0.16, 0.12], [0.1, 0.1]][k]; spot(calm, black, 1.0, s * 0.18, e[0], e[1]); spot(calm, glint, 1.05, s * 0.18 - 0.03, 0.035, 0.026, 0, 0.035); if (k === 2) spot(calm, tongue, 0.86, s * 0.3, 0.035, 0.055);
    spot(mean, black, 1.02, s * 0.19, 0.16, 0.11, s * 0.5); spot(mean, red, 1.0, s * 0.17, 0.05, 0.045, 0, 0.035); const cut = spot(mean, k === 3 ? own : glint, 1.16, s * 0.19, 0.03, 0.15, s * 0.55, 0.03); cut.material = black;
    for (const q of [-1, 1]) spot(dizzy, black, 1.0, s * 0.18, 0.025, 0.11, q * 0.7);
  }
  // Smiling, screaming, and startled.
  if (k === 1) spot(calm, black, 0.78, 0, 0.022, 0.12); else { spot(calm, black, 0.76, 0, k === 3 ? 0.1 : 0.06, k === 3 ? 0.17 : 0.1); spot(calm, tongue, 0.72, 0, 0.04, 0.06, 0, 0.03); }
  spot(mean, black, 0.62, 0, 0.23, 0.2); spot(mean, tongue, 0.5, 0, 0.09, 0.12, 0, 0.03); for (const z of [-0.1, 0, 0.1]) spot(mean, glint, 0.79, z, 0.045, 0.03, 0, 0.035); spot(dizzy, black, 0.74, 0, 0.09, 0.07);
  const skin = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true }); flat(calm, skin); flat(mean, skin); flat(dizzy, skin);
  face.add(calm, mean, dizzy); body.add(face);
  const arms = [-1, 1].map((s) => { const a = new THREE.Group(), m = new THREE.Mesh(G.ball, cloth); m.scale.set(0.26, 0.11, 0.12); m.position.set(0.18, 0, 0); m.renderOrder = 5; a.add(m); a.position.set(0.12, 0.72 * tall, s * 0.44 * wide); body.add(a); return a; });
  // What they wore when they still lived.
  const hat = new THREE.Group(), h = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, s: number | [number, number, number]) => { const o = put(hat, geo, m, x, y, z, s, false); o.renderOrder = 6; return o; };
  if (k === 0) { h(G.tube, own, 0, 0, 0, [0.36, 0.05, 0.36]); h(G.tube, own, 0, 0.2, 0, [0.22, 0.38, 0.22]); h(G.tube, black, 0, 0.07, 0, [0.227, 0.07, 0.227]); hat.rotation.set(0.12, 0, 0.12); } else if (k === 1) { h(G.half, own, 0, -0.08, 0, [0.3, 0.2, 0.3]); h(G.tube, own, 0, -0.06, 0, [0.42, 0.04, 0.42]); }
  else if (k === 2) { h(G.cone, own, -0.05, 0.12, 0, [0.27, 0.45, 0.27]).rotation.z = 0.5; h(G.ball, glint, -0.2, 0.36, 0, 0.085); h(G.ring, glint, 0.03, -0.05, 0, [0.29, 0.6, 0.29]); } else { h(G.tube, own, 0, 0.02, 0, [0.26, 0.12, 0.26]); for (let i = 0; i < 6; i++) { const a = i * 1.047; h(G.cone, own, Math.cos(a) * 0.22, 0.14, Math.sin(a) * 0.22, [0.07, 0.18, 0.07]); h(G.ball, glint, Math.cos(a) * 0.22, 0.25, Math.sin(a) * 0.22, 0.03); } }
  for (const m of all) m.dispose(); flat(hat, skin);
  hat.position.y = 1.43 * tall; body.add(hat); root.add(body);
  root.userData = { body, face, calm, mean, dizzy, arms, cloth, hat, all: [skin], free: () => { cloth.dispose(); skin.dispose(); } };
  return root as unknown as ReturnType<typeof spook>;
}
