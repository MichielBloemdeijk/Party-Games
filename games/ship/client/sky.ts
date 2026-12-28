import * as THREE from "three";
import { WIND } from "./nature.ts";
import { software } from "../../../core/client/device.ts";
import { Planet, planetTime, type World } from "../../../core/client/planet.ts";
import { Space } from "../../../core/client/space.ts";
import { C, partOf } from "../parts.ts";
import { ROOF } from "../pieces.ts";
import type { LevelDef } from "../spec.ts";
import { random } from "./kit.ts";

/** Where the sun is. Space keeps still and the ship turns, so its light moves through the rooms. */
export const SUN = new THREE.Vector3(0.78, 0.52, 0.34).normalize();
/** Planets that nobody can visit, only to look at: what, how big, how far, which way, how high, and with a ring. */
const VIEW: [World, number, number, number, number, boolean][] = [["ocean", 262, 420, 0.7, -0.74, false], ["gas", 40, 400, 0.3, 0.2, true], ["rock", 9, 330, -0.36, 0.3, false], ["desert", 26, 420, 2.6, 0.1, false], ["ice", 12, 400, -1.9, 0.2, true], ["lava", 6, 380, 1.6, 0.34, false]];
/** Behind everything that is really there, however close that comes, and still in the right order among each other. */
const behind = (o: THREE.Object3D): void => o.traverse((q) => { const m = (q as THREE.Mesh).material as THREE.ShaderMaterial | undefined; if (m?.isShaderMaterial) m.vertexShader = m.vertexShader.replace(/}\s*$/, "gl_Position.z = gl_Position.w * (.9999 + .00009 * min(1., gl_Position.w / 700.)); }"); });

const UP = new THREE.Vector3(0, 1, 0);
/** Everything around the ships. The race and the scrapyard borrow it. */
export class Sky {
  readonly obj = new THREE.Group();
  private space: Space | null = null;
  private planets: Planet[] = [];
  private renderer: THREE.WebGLRenderer;
  private key = "";
  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    for (const [world, r, far, yaw, up, ring] of software ? VIEW.slice(0, 2) : VIEW) {
      const p = new Planet(world, r, Math.round(far + r), SUN);
      if (r > 100) {
        // This one is so close that it is a world under your feet: rounder, and with much smaller land and clouds.
        const round = new THREE.SphereGeometry(1, software ? 64 : 160, software ? 40 : 110); for (const c of p.obj.children) (c as THREE.Mesh).geometry = round; p.obj.children[1].scale.setScalar(1.05);
        p.mat.fragmentShader = p.mat.fragmentShader.replace("fbm(q * 2.1 +", "fbm(q * 5.2 +").replace("fbm(q * 5.3 +", "fbm(q * 15. +").replace("float e = .02;", "float e = .008;").replace("k * 2.6 +", "k * 8. +").replace("fbm(k * 4. +", "fbm(k * 13. +");
      }
      if (ring) p.ring(1.45, 2.2, world === "gas" ? "#e9c9a0" : "#bfe0f2", 0.42);
      // Yaw 0 is straight ahead for a ship that has not turned yet.
      p.obj.position.set(Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up)).multiplyScalar(far);
      behind(p.obj); this.planets.push(p); this.obj.add(p.obj);
    }
  }
  /** Gives space the colours of a level. */
  colors(l: LevelDef): void {
    const key = `${l.skyColor}${l.dustColor}${l.glowColor}`;
    if (key === this.key) return;
    this.key = key;
    if (this.space) { this.space.obj.removeFromParent(); this.space.dispose(); }
    this.space = new Space(this.renderer, { colors: { a: l.dustColor, b: l.glowColor, sun: "#ffd9a0" }, seed: 4, near: 60, far: 260, clouds: 6, rocks: 46, sun: SUN });
    this.obj.add(this.space.obj);
  }
  update(dt: number, camera: THREE.PerspectiveCamera, scene: THREE.Scene, turn: number): void {
    planetTime.value += dt;
    if (!this.space) return;
    scene.background = this.space.background; scene.backgroundRotation.y = turn; scene.backgroundIntensity = 1.15;
    this.obj.position.copy(camera.position); this.obj.rotation.y = turn;
    this.space.update(dt, camera, innerHeight * this.renderer.getPixelRatio());
    // By day only the planet itself is seen, like a moon, not the light around it.
    const day = WIND.inside.value > 0;
    for (const p of this.planets) { p.obj.children[1].visible = !day; (p.mat.uniforms.sun.value as THREE.Vector3).copy(SUN).applyAxisAngle(UP, turn); }
  }
}

/** Sunlight that falls in through the windows and the domes, with dust floating in it. */
export class Beams {
  readonly obj = new THREE.Group();
  private sun = { value: new THREE.Vector3(0, 1, 0) };
  private time = { value: 0 };
  private mesh: THREE.Mesh | null = null;
  private motes: THREE.Points;
  constructor() {
    const n = software ? 0 : 170, r = random(77), g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), k = new Float32Array(n);
    for (let i = 0; i < n; i++) { p.set([r(), r(), r()], i * 3); k[i] = r(); }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("k", new THREE.BufferAttribute(k, 1));
    this.motes = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: this.time, eye: { value: new THREE.Vector3() } },
      vertexShader: `attribute float k; uniform float t; uniform vec3 eye; varying float a; void main() { vec3 s = vec3(4.4, 2.6, 4.4), p = position * s + vec3(sin(t * .13 + k * 40.), sin(t * .09 + k * 70.) * .6 + t * .02, cos(t * .11 + k * 50.)) * .35; p.xz = mod(p.xz - eye.xz, s.xz) - s.xz * .5 + eye.xz; p.y = mod(p.y, s.y);
        vec4 m = modelViewMatrix * vec4(p, 1.); a = smoothstep(.3, .9, -m.z) * smoothstep(2.6, 1.4, -m.z) * (.35 + .65 * pow(.5 + .5 * sin(t * (.4 + k) + k * 90.), 3.)); gl_PointSize = (2. + 5. * k * k) / max(.4, -m.z) * 1.4; gl_Position = projectionMatrix * m; }`,
      fragmentShader: "varying float a; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .86, .66) * a * .5 * smoothstep(1., .1, r), 1.); }",
    }));
    this.motes.frustumCulled = false; this.motes.renderOrder = 6;
    this.obj.add(this.motes);
  }
  /** The windows of a whole ship: outside walls and domes. */
  build(rooms: readonly { x: number; y: number; part: string }[], blind: (part: string) => boolean): void {
    if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh = null; }
    if (software) return;
    const has = (x: number, y: number) => rooms.some((r) => r.x === x && r.y === y), at: number[] = [], out: number[] = [], uv: number[] = [], ix: number[] = [], N = 18;
    /** A tube from an opening, that gets its length in the shader. */
    const tube = (mid: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, r: number, n: THREE.Vector3) => {
      for (const k of [1, 0.72, 0.44]) { const base = at.length / 3; for (let i = 0; i <= N; i++) for (const t of [0, 1]) { const q = (i / N) * Math.PI * 2, p = mid.clone().addScaledVector(a, Math.cos(q) * r * k).addScaledVector(b, Math.sin(q) * r * k); at.push(p.x, p.y, p.z); out.push(n.x, n.y, n.z); uv.push(t, q); } for (let i = 0; i < N; i++) { const o = base + i * 2; ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } }
    };
    const up = new THREE.Vector3(0, 1, 0);
    for (const r of rooms) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!has(r.x + dx, r.y + dy) && !blind(r.part)) tube(new THREE.Vector3((r.x + dx / 2) * C, 1.5, (r.y + dy / 2) * C), new THREE.Vector3(dy, 0, -dx), up, 0.53, new THREE.Vector3(dx, 0, dy));
      if (partOf(r.part).dome && r.part !== "bridge") tube(new THREE.Vector3(r.x * C, ROOF, r.y * C), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), 1.04, up);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(out, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { sun: this.sun, t: this.time },
      vertexShader: `uniform vec3 sun; varying vec2 u; varying float k; varying vec3 w; void main() { u = uv; float d = dot(sun, normal); k = smoothstep(.08, .5, d); float l = min(3.6, position.y / max(.12, sun.y)); w = position - sun * l * uv.x; vec4 m = modelViewMatrix * vec4(w, 1.); k *= smoothstep(.25, 1.6, -m.z); gl_Position = projectionMatrix * m; if (d < .08) gl_Position = vec4(2., 2., 2., 0.); }`,
      fragmentShader: "uniform float t; varying vec2 u; varying float k; varying vec3 w; void main() { float s = .75 + .25 * sin(u.y * 5. + t * .3) * sin(u.y * 11. - t * .2); gl_FragColor = vec4(vec3(1., .82, .58) * k * s * .05 * (1. - u.x * .8), 1.); }",
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    this.obj.add(this.mesh);
  }
  update(t: number, sun: THREE.Vector3, eye: THREE.Vector3): void { this.time.value = t; this.sun.value.copy(sun); ((this.motes.material as THREE.ShaderMaterial).uniforms.eye.value as THREE.Vector3).copy(eye); }
}
