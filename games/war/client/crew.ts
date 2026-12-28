import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { ModernBody } from "../../../core/client/models.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import { Flames } from "./armada.ts";
import { Swarm, rocket } from "./hulls.ts";

/** Everybody who flies: a round rocket in their colour with themselves behind the glass, and a ribbon of light behind it. */
export interface Rider { /** Which of TRAILS and HORNS. */ trail: number; horn: number; p: THREE.Vector3; q: THREE.Quaternion; speed: number; boost: boolean; wave: number; turn: number; color: THREE.Color; key: string; hex: string; skin: SkinDef; body: ModernBody | null; path: THREE.Vector3[]; since: number; /** Seconds that it still wobbles, and how much it glows because it flies next to somebody. */ wobble: number; glow: number; together: number }
export const SIZE = 1.15;
const MOST = 14, LONG = software ? 12 : 40;
const FIRE = new THREE.Color("#58c0ff"), HOT = new THREE.Color("#ffb45a");

export class Crew {
  readonly obj = new THREE.Group();
  readonly all = new Map<string, Rider>();
  private ships: Swarm; private flames = new Flames(MOST * 3);
  private domes: THREE.InstancedMesh; private ribbon: THREE.Mesh;
  private hue = new THREE.Color(); private m = new THREE.Matrix4(); private s = new THREE.Vector3(); private a = new THREE.Vector3();
  constructor() {
    this.ships = new Swarm(rocket(), MOST, this.obj);
    this.domes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.245, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.56).scale(1, 1.12, 1).translate(0, 0.262, 0.02), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: "varying vec3 n, v; void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); n = normalize(mat3(instanceMatrix) * normal); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: "varying vec3 n, v; void main() { vec3 N = normalize(n), V = normalize(v); float e = clamp(1. - dot(N, V), 0., 1.), h = pow(max(0., dot(N, normalize(vec3(-.8, .7, .36) + V))), 60.); gl_FragColor = vec4(vec3(.55, .85, 1.) * (pow(e, 2.6) * .75 + .035) + vec3(1., .97, .9) * h * 1.6, 1.); }" }), MOST);
    this.domes.frustumCulled = false; this.domes.count = 0; this.domes.renderOrder = 4;
    const g = new THREE.BufferGeometry(), n = MOST * LONG * 2, idx: number[] = [];
    for (const [k, size] of [["position", 3], ["way", 3], ["tint", 4]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage));
    for (let r = 0; r < MOST; r++) for (let i = 0; i + 1 < LONG; i++) { const b = (r * LONG + i) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    g.setIndex(idx);
    this.ribbon = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: "attribute vec3 way; attribute vec4 tint; varying vec4 c; varying float x; void main() { vec4 m = modelViewMatrix * vec4(position, 1.); vec3 w = mat3(modelViewMatrix) * way; x = sign(tint.a); float a = abs(tint.a); vec3 s = cross(w, m.xyz); m.xyz += s / max(.0001, length(s)) * x * (.035 + .085 * a) * step(.0001, a); c = vec4(tint.rgb, a); gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying vec4 c; varying float x; void main() { float e = clamp(1. - abs(x), 0., 1.); gl_FragColor = vec4((c.rgb * (e * .8) + vec3(1.) * pow(e, 7.) * .5) * pow(max(c.a, 0.), 1.4), 1.); }" }));
    this.ribbon.frustumCulled = false; this.ribbon.renderOrder = 3;
    this.obj.add(this.domes, this.flames.mesh, this.ribbon);
  }
  /** Gets the ship of somebody, and makes it when they are new. */
  rider(id: string, hex: string, skin: SkinDef): Rider {
    let r = this.all.get(id);
    const key = JSON.stringify([hex, skin]);
    if (!r) this.all.set(id, r = { trail: 0, horn: 0, p: new THREE.Vector3(), q: new THREE.Quaternion(), speed: 0, boost: false, wave: 0, turn: 0, color: new THREE.Color(hex), key: "", hex, skin, body: null, path: [], since: 0, wobble: 0, glow: 0, together: 0 });
    if (r.key !== key) {
      if (r.body) { this.obj.remove(r.body.obj); r.body.dispose(); }
      r.key = key; r.color.set(hex); r.body = new ModernBody(hex, skin);
      const hand = r.body.obj.getObjectByName("handslotr"); if (hand) hand.visible = false;
      this.obj.add(r.body.obj);
    }
    return r;
  }
  drop(id: string): void { const r = this.all.get(id); if (!r) return; if (r.body) { this.obj.remove(r.body.obj); r.body.dispose(); } this.all.delete(id); }
  private off = new THREE.Vector3(); private q = new THREE.Quaternion(); private tilt = new THREE.Quaternion(); private f = new THREE.Vector3(); private g = new THREE.Vector3();
  /** Two who fly next to each other for a while share one golden trail. */
  private pair(dt: number): void {
    for (const r of this.all.values()) {
      let next = false; this.f.set(0, 0, 1).applyQuaternion(r.q);
      if (r.speed > 6) for (const o of this.all.values()) if (o !== r && o.speed > 6 && o.p.distanceToSquared(r.p) < 30 && this.g.set(0, 0, 1).applyQuaternion(o.q).dot(this.f) > 0.86) next = true;
      r.together = next ? Math.min(3, r.together + dt) : Math.max(0, r.together - dt * 3); r.glow += ((r.together > 1.4 ? 1 : 0) - r.glow) * Math.min(1, dt * 4);
    }
  }
  update(dt: number, T: number): void {
    this.obj.visible = this.all.size > 0;
    if (!this.obj.visible) return;
    this.pair(dt); this.ships.begin(); this.flames.begin();
    const { position, way, tint } = this.ribbon.geometry.attributes as Record<string, THREE.BufferAttribute>;
    let n = 0;
    for (const r of this.all.values()) {
      if (n >= MOST) break;
      // Who waves rocks their wings, and a honk from nearby makes you wobble.
      r.wobble = Math.max(0, r.wobble - dt); const rock = (r.wave > 0 ? Math.sin(r.wave * 13) * 0.62 * Math.min(1, r.wave) : 0) + (r.wobble > 0 ? Math.sin(r.wobble * 34) * 0.3 * r.wobble : 0);
      this.q.copy(r.q); if (rock) this.q.multiply(this.tilt.setFromAxisAngle(this.f.set(0, 0, 1), rock));
      this.m.compose(r.p, this.q, this.s.setScalar(SIZE));
      this.ships.put(this.m, r.color); this.domes.setMatrixAt(n, this.m);
      const wide = r.boost ? 1.35 : 1, long = 0.25 + Math.min(1, r.speed / 17) * 0.85 + (r.boost ? 1.5 : 0) + 0.12 * Math.sin(T * 47 + n), c = r.boost ? HOT : FIRE;
      this.flames.put(this.m, 0, 0, -0.5, 0.1 * wide, long, c); this.flames.put(this.m, 0.32, -0.08, -0.47, 0.05 * wide, long * 0.75, c); this.flames.put(this.m, -0.32, -0.08, -0.47, 0.05 * wide, long * 0.75, c);
      if (r.body) {
        r.wave = Math.max(0, r.wave - dt);
        const b = r.body; b.obj.quaternion.copy(this.q); b.obj.position.copy(this.off.set(0, -0.1, 0.02).multiplyScalar(SIZE).applyQuaternion(this.q)).add(r.p); b.obj.scale.setScalar(0.44 * SIZE);
        b.pose({ dt, vx: 0, vy: 0, aim: Math.PI / 2 - r.turn * 0.3, dashing: false, dashDir: 0, fall: 0, flash: 0, kick: 0, reloading: false, cheer: r.wave > 0, weapon: undefined, size: 1 });
      }
      // The ribbon remembers where the ship was.
      r.since += dt;
      const tail = this.a.set(0, -0.02, -0.55).multiplyScalar(SIZE).applyQuaternion(r.q).add(r.p);
      if (!r.path.length || r.path[0].distanceTo(tail) > 14) { r.path = Array.from({ length: LONG }, () => tail.clone()); r.since = 0; }
      if (r.since > 0.028) { r.since %= 0.028; const last = r.path.pop()!; r.path.unshift(last.copy(tail)); }
      r.path[0].copy(tail);
      const gold = r.glow * 0.75, power = Math.min(1, r.speed / 14) * (r.boost ? 1 : 0.7);
      for (let i = 0; i < LONG; i++) {
        const p = r.path[i], q = r.path[Math.min(LONG - 1, i + 1)], o = r.path[Math.max(0, i - 1)], k = (n * LONG + i) * 2, a = Math.max(0.0002, (1 - i / (LONG - 1)) * power) * (i ? 1 : 0.6);
        const t = i / (LONG - 1), h = this.hue; let w = a; if (r.trail === 1) h.setHSL((t * 1.6 - T * 0.9) % 1 + 1, 1, 0.55).multiplyScalar(1.35); else if (r.trail === 2) { const on = (i + Math.floor(T * 14)) % 4 === 0; h.setRGB(2.4, 2, 1.1).multiplyScalar(on ? 1.5 : 0.3); w = a * (on ? 2.1 : 0.35); } else if (r.trail === 3) { h.setRGB(2.6, 1.9 * Math.max(0.12, 1 - t * 1.7), 0.9 * Math.max(0, 1 - t * 4)); w = a * (1.25 + 0.55 * Math.sin(i * 2.1 - T * 31)); } else h.copy(r.color);
        for (const s of [0, 1]) { position.setXYZ(k + s, p.x, p.y, p.z); way.setXYZ(k + s, o.x - q.x, o.y - q.y, o.z - q.z); tint.setXYZW(k + s, h.r + (2.2 - h.r) * gold, h.g + (1.45 - h.g) * gold, h.b + (0.4 - h.b) * gold, (s ? w : -w) * (1 + r.glow * 0.9)); }
      }
      n++;
    }
    this.ships.end(); this.flames.end(); this.domes.count = n; this.domes.instanceMatrix.needsUpdate = true;
    this.ribbon.geometry.setDrawRange(0, n * (LONG - 1) * 6); position.needsUpdate = way.needsUpdate = tint.needsUpdate = true;
  }
}
