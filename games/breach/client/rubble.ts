import * as THREE from "three";
import { small, some } from "./looks/shapes.ts";
import { software } from "../../../core/client/device.ts";
import { noiseUniform, patch } from "../../../core/client/shade.ts";

/** Rough stone, with cracks that are still hot when it comes out of the wall. */
export function brokenStone(m: THREE.MeshStandardMaterial, hot: { value: number }, light: { value: THREE.Color }): THREE.MeshStandardMaterial {
  return patch(m, { key: "rubble", uniforms: { noise: noiseUniform, hot, hotLight: light }, head: "uniform sampler2D noise; uniform float hot; uniform vec3 hotLight; varying vec3 vBit; varying vec3 vFace; varying float vBig; float bitCrack;",
    vertex: `vBit = position; vFace = normal; vBig = 1.;
#ifdef USE_INSTANCING
      vec3 big_ = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vBit = position * big_ + vec3(float(gl_InstanceID) * .37, float(gl_InstanceID) * .61, 0.); vBig = smoothstep(.35, .6, big_.x);
#endif
`,
    color: `vec3 u_ = abs(vFace); vec2 q = u_.y > .6 ? vBit.xz : u_.x > u_.z ? vBit.zy : vBit.xy; vec4 n = texture2D(noise, q * .21), b = texture2D(noise, q * .55 + n.rg * .12), k = texture2D(noise, q * 1.7);
      diffuseColor.rgb *= (.62 + .55 * n.r) * (.8 + .4 * k.b); float line = abs(b.r - .5); bitCrack = smoothstep(.055, .012, line) * vBig; diffuseColor.rgb *= 1. - .7 * smoothstep(.07, .01, line) * vBig;`,
    light: "totalEmissiveRadiance += hotLight * bitCrack * hot * 5.;" }) as THREE.MeshStandardMaterial;
}
const MAX = software ? 60 : small ? 200 : 420;
export interface Throw {
  speed?: number; up?: number; size?: number; life?: number;
  /** Towards this angle, and how wide around it. */ a?: number; cone?: number;
  /** How far around the place they start. */ spread?: number;
}
/** Pieces of rock that fly, bounce, roll and lie still for a while before they sink into the dust. All of them are one mesh. */
export class Rubble {
  readonly obj: THREE.InstancedMesh;
  private n = 0; private count = 0;
  private at = new Float32Array(MAX * 3); private v = new Float32Array(MAX * 3); private turn = new Float32Array(MAX * 3); private spin = new Float32Array(MAX * 3); private size = new Float32Array(MAX * 3);
  private wait = new Float32Array(MAX); private left = new Float32Array(MAX); private busy = new Uint8Array(MAX);
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private c = new THREE.Color();
  /** Whether there is rock here, so that nothing rolls through it. */
  solid: (x: number, y: number) => boolean = () => false;
  /** Called when something heavy lands. */
  landed: ((x: number, y: number, size: number) => void) | null = null;

  constructor(shape: THREE.BufferGeometry, material: THREE.Material) {
    this.obj = new THREE.InstancedMesh(shape, material, MAX);
    this.obj.setColorAt(0, this.c.set("#fff")); this.obj.castShadow = this.obj.receiveShadow = true; this.obj.frustumCulled = false; this.obj.count = 0;
  }
  private take(): number { const i = this.n; this.n = (this.n + 1) % MAX; this.count = Math.max(this.count, i + 1); this.busy[i] = 1; return i; }
  /** Throws `n` pieces away from here. */
  throw(x: number, up: number, y: number, n: number, color: THREE.ColorRepresentation, o: Throw = {}): void {
    const { speed = 3, up: high = 4, size = 0.16, life = 2.4, a = 0, cone = Math.PI * 2, spread = 0.3 } = o;
    if (software) n = Math.ceil(n / 3);
    for (let k = 0; k < n; k++) {
      const i = this.take(), r = i * 3, w = a + (Math.random() - 0.5) * cone, v = speed * (0.35 + Math.random() * 0.8), s = size * (0.45 + Math.random() ** 2 * 1.1);
      this.at[r] = x + (Math.random() - 0.5) * spread * 2; this.at[r + 1] = up + (Math.random() - 0.3) * spread; this.at[r + 2] = y + (Math.random() - 0.5) * spread * 2;
      this.v[r] = Math.cos(w) * v; this.v[r + 1] = high * (0.4 + Math.random() * 0.8); this.v[r + 2] = Math.sin(w) * v;
      for (let d = 0; d < 3; d++) { this.turn[r + d] = Math.random() * 6; this.spin[r + d] = (Math.random() - 0.5) * 16; this.size[r + d] = s * (0.7 + Math.random() * 0.6); }
      this.wait[i] = 0; this.left[i] = life * (0.6 + Math.random() * 0.6);
      this.c.set(color).multiplyScalar(0.75 + Math.random() * 0.5); this.obj.setColorAt(i, this.c);
    }
    this.obj.instanceColor!.needsUpdate = true;
  }
  /** One block that stands here, and starts to fall after a while. */
  stand(x: number, up: number, y: number, w: number, h: number, d: number, color: THREE.Color, after: number, vx: number, vz: number, life = 5): void {
    const i = this.take(), r = i * 3;
    this.at[r] = x; this.at[r + 1] = up; this.at[r + 2] = y; this.v[r] = vx; this.v[r + 1] = 1 + some(i) * 2.5; this.v[r + 2] = vz; this.turn.fill(0, r, r + 3);
    this.spin[r] = vz * 1.6 + (some(i + 3) - 0.5) * 3; this.spin[r + 1] = (some(i + 5) - 0.5) * 4; this.spin[r + 2] = -vx * 1.5 + (some(i + 7) - 0.5) * 3;
    this.size[r] = w; this.size[r + 1] = h; this.size[r + 2] = d; this.wait[i] = after; this.left[i] = life + some(i + 9) * 2;
    this.obj.setColorAt(i, color); this.obj.instanceColor!.needsUpdate = true;
  }
  clear(): void { this.busy.fill(0); this.count = this.n = 0; this.obj.count = 0; }
  update(dt: number): void {
    let any = 0;
    const { at, v, turn, spin, size } = this;
    for (let i = 0; i < this.count; i++) {
      const r = i * 3;
      if (!this.busy[i]) { this.s.setScalar(0); this.obj.setMatrixAt(i, this.m.compose(this.p.set(0, -9, 0), this.q.identity(), this.s)); continue; }
      any = i + 1;
      const low = Math.min(size[r], size[r + 1], size[r + 2]) * 0.42;
      if ((this.wait[i] -= dt) <= 0) {
        this.left[i] -= dt; v[r + 1] -= 17 * dt;
        const nx = at[r] + v[r] * dt, nz = at[r + 2] + v[r + 2] * dt;
        if (at[r + 1] < 0.9 && this.solid(nx, nz) && !this.solid(at[r], at[r + 2])) { if (this.solid(nx, at[r + 2])) { v[r] *= -0.4; spin[r + 2] *= -0.6; } if (this.solid(at[r], nz)) { v[r + 2] *= -0.4; spin[r] *= -0.6; } }
        else { at[r] = nx; at[r + 2] = nz; }
        at[r + 1] += v[r + 1] * dt;
        if (at[r + 1] < low && v[r + 1] < 0) {
          const hard = -v[r + 1]; at[r + 1] = low; v[r + 1] = hard > 1.4 ? hard * 0.32 : 0;
          if (hard > 4 && low > 0.12) this.landed?.(at[r], at[r + 2], low);
          const k = hard > 1.4 ? 0.7 : Math.exp(-dt * 5); v[r] *= k; v[r + 2] *= k; for (let d = 0; d < 3; d++) spin[r + d] *= k;
        }
        for (let d = 0; d < 3; d++) turn[r + d] += spin[r + d] * dt;
        if (this.left[i] < 0.7) at[r + 1] = low - (0.7 - this.left[i]) * low * 3.2;
        if (this.left[i] < 0) { this.busy[i] = 0; continue; }
      }
      this.obj.setMatrixAt(i, this.m.compose(this.p.set(at[r], at[r + 1], at[r + 2]), this.q.setFromEuler(this.e.set(turn[r], turn[r + 1], turn[r + 2])), this.s.set(size[r], size[r + 1], size[r + 2])));
    }
    if (!any) this.count = this.n = 0;
    this.obj.count = this.count; this.obj.visible = any > 0;
    if (this.count) { this.obj.instanceMatrix.clearUpdateRanges(); this.obj.instanceMatrix.addUpdateRange(0, this.count * 16); this.obj.instanceMatrix.needsUpdate = true; }
  }
  dispose(): void { this.obj.removeFromParent(); this.obj.dispose(); }
}
