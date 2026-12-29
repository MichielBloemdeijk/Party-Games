import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { airLight } from "../../../../core/client/shade.ts";
import type { Glow } from "./glow.ts";

// What flies off the wheels: hot sparks with a hard edge, and fat little clouds. Both are solid, so you read them from the corner of your eye
// on every road, also on a pink kerb.

interface Bit { x: number; y: number; z: number; /** Where the car goes: it takes them along for a moment. */ cx: number; cz: number; vx: number; vy: number; vz: number; life: number; max: number; long: number; wide: number; color: string; floor: number }
const MOST = software ? 90 : 260;

/** Sparks of a drift. They fly away from the car, not from the road, so they stay in sight at any speed. */
export class Sparks {
  private bits: Bit[] = [];
  /** `cx, cz` is how fast the car goes, and `vx, vy, vz` how the spark leaves it. */
  add(x: number, y: number, z: number, cx: number, cz: number, vx: number, vy: number, vz: number, life: number, long: number, wide: number, color: string): void {
    if (this.bits.length >= MOST) this.bits.shift();
    this.bits.push({ x, y, z, cx, cz, vx, vy, vz, life, max: life, long, wide, color, floor: y - 0.06 });
  }
  draw(G: Glow, dt: number): void {
    let n = 0;
    for (const b of this.bits) {
      b.life -= dt; if (b.life <= 0) continue; this.bits[n++] = b;
      b.vy -= 17 * dt; b.x += (b.cx + b.vx) * dt; b.y += b.vy * dt; b.z += (b.cz + b.vz) * dt; if (b.y < b.floor && b.vy < 0) { b.y = b.floor; b.vy *= -0.45; }
      const v = Math.hypot(b.vx, b.vy, b.vz) || 1, k = b.life / b.max, l = (b.long * Math.min(1, k * 1.8)) / v;
      G.spike(b.x, b.y, b.z, b.x - b.vx * l, b.y - b.vy * l, b.z - b.vz * l, b.wide * Math.min(1, 0.35 + k), b.color);
    }
    this.bits.length = n;
  }
  clear(): void { this.bits.length = 0; }
}

interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; drag: number; pull: number; life: number; max: number; size: number; turn: number; spin: number; r: number; g: number; b: number; floor: number }
const PUFFS = software ? 70 : 220;

/** Small clouds with flat sides. They swell up at once and then shrink until they are gone. One draw call. */
export class Puffs {
  readonly mesh: THREE.InstancedMesh; private list: Puff[] = []; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private c = new THREE.Color();
  constructor(scene: THREE.Object3D) {
    const m = new THREE.MeshBasicMaterial();
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvN = normalize(mat3(instanceMatrix) * normal);\n// They make way for the camera.\ntransformed *= smoothstep(.9, 3.4, -(modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).z);");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vN;").replace("#include <opaque_fragment>", "vec3 pn = normalize(vN); outgoingLight *= mix(vec3(.58, .56, .74), vec3(1.06, 1.04, 1.), smoothstep(-.5, .75, dot(pn, vec3(-.36, .85, .38))));\n#include <opaque_fragment>");
    };
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, software ? 0 : 1), m, PUFFS); this.mesh.setColorAt(0, this.c.set("#fff")); this.mesh.frustumCulled = false; this.mesh.count = 0; scene.add(this.mesh);
  }
  /** `glow` lights it up by itself, whatever the light is. */
  add(x: number, y: number, z: number, size: number, life: number, color: string, o: { vx?: number; vy?: number; vz?: number; drag?: number; pull?: number; floor?: number; glow?: number } = {}): void {
    if (this.list.length >= PUFFS) this.list.shift(); this.c.set(color); const k = o.glow ?? 0, L = airLight.value, lift = (v: number) => Math.max(k, 0.28 + 0.72 * v);
    this.list.push({ x, y, z, vx: o.vx ?? 0, vy: o.vy ?? 0, vz: o.vz ?? 0, drag: o.drag ?? 2.4, pull: o.pull ?? 0, life, max: life, size, turn: Math.random() * 7, spin: (Math.random() - 0.5) * 5, r: this.c.r * lift(L.r), g: this.c.g * lift(L.g), b: this.c.b * lift(L.b), floor: o.floor ?? -1e4 });
  }
  draw(dt: number): void {
    let n = 0;
    for (const p of this.list) {
      p.life -= dt; if (p.life <= 0) continue; this.list[n] = p; const u = 1 - p.life / p.max, slow = Math.exp(-p.drag * dt); p.vx *= slow; p.vz *= slow; p.vy = (p.vy - p.pull * dt) * (p.pull ? 1 : slow); p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.turn += p.spin * dt; if (p.y < p.floor) p.life = 0;
      const k = u < 0.22 ? 0.45 + 0.55 * Math.sin((u / 0.22) * Math.PI * 0.5) : 1 - ((u - 0.22) / 0.78) ** 1.7; this.m.compose(this.p.set(p.x, p.y, p.z), this.q.setFromEuler(this.e.set(p.turn, p.turn * 0.7, 0)), this.s.setScalar(Math.max(0.001, p.size * k)));
      this.mesh.setMatrixAt(n, this.m); this.mesh.setColorAt(n, this.c.setRGB(p.r, p.g, p.b)); n++;
    }
    this.list.length = n; this.mesh.count = n; this.mesh.visible = n > 0; if (n) { this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = true; }
  }
  clear(): void { this.list.length = 0; }
}
