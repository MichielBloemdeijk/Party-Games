import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { solid } from "../../../../core/client/device.ts";
import { dice } from "../../../../core/client/nature.ts";

// People in thick coats who came to watch. Every sort of part is one shape for everybody, so all of them together are a few draw calls.

const COAT = ["#c8504a", "#3f78a8", "#d89a3c", "#5a8f5f", "#8a5aa8", "#c86a90", "#4a5a8a", "#7a5a48"], KNIT = ["#f0d9a8", "#e8413c", "#5fb8ff", "#ffd04a", "#f3eee6", "#7dc46a", "#ff8ac0"], SKIN = ["#f3c9a5", "#d9a07a", "#a8714f", "#f7d7bd", "#8a5a3e"];
type Bit = [geo: THREE.BufferGeometry, color?: string];
/** Makes one shape of many, each with its own colour in its points. */
function join(bits: Bit[]): THREE.BufferGeometry {
  const c = new THREE.Color(), parts = bits.map(([g, color = "#ffffff"]) => { const n = g.getAttribute("position").count, rgb = new Float32Array(n * 3); c.set(color); for (let i = 0; i < n; i++) c.toArray(rgb, i * 3); g.setAttribute("color", new THREE.BufferAttribute(rgb, 3)); g.deleteAttribute("uv"); return g; });
  const out = mergeGeometries(parts)!; for (const p of parts) p.dispose(); return out;
}
const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, w = 12) => new THREE.SphereGeometry(r, w, Math.ceil(w * 0.7)).scale(sx, sy, sz).translate(x, y, z);
const ring = (r: number, w: number, x: number, y: number, z: number, high = 1) => new THREE.TorusGeometry(r, w, 7, 18).rotateX(Math.PI / 2).scale(1, high, 1).translate(x, y, z);
/** Turned around its middle. The points go from low to high, so that the outside is outside. */
const turned = (points: [number, number][], n = 16) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), n);

export interface Guest { x: number; z: number; turn: number }
interface One extends Guest { /** How big, how wide, and how long the body is. */ s: number; wide: number; long: number; /** On whose shoulders. */ up: number; seed: number; hat: number; yaw: number; tilt: number; spark: boolean }

export class Crowd {
  readonly obj = new THREE.Group();
  /** 0 is watching, 1 is a party. */
  joy = 0;
  /** Where the sparklers burn. */
  readonly sparks: THREE.Vector3[] = [];
  private body: THREE.InstancedMesh[] = []; private head: THREE.InstancedMesh[] = []; private hats: THREE.InstancedMesh[] = []; private arm: THREE.InstancedMesh[] = []; private folk: One[] = [];
  private hatSlot: number[];
  private m = new THREE.Matrix4(); private n = new THREE.Matrix4(); private o = new THREE.Object3D(); private v = new THREE.Vector3();

  constructor(places: Guest[], seed = 3) {
    const rnd = dice(seed), c = new THREE.Color(), pick = (a: string[]) => a[Math.floor(rnd() * a.length)];
    places.forEach((p, i) => {
      const kind = i % 7, tall = kind === 2 || kind === 5, s = kind === 4 ? 0.68 : 0.92 + rnd() * 0.12, one: One = { ...p, s, wide: kind === 1 ? 1.2 : tall ? 0.92 : 1 + rnd() * 0.06, long: tall ? 1.3 : kind === 1 ? 0.92 : 1, up: 0, seed: rnd() * 9, hat: Math.floor(rnd() * 3), yaw: 0, tilt: 0, spark: kind === 4 || kind === 6 };
      this.folk.push(one);
      if (kind === 2) this.folk.push({ ...one, s: 0.55, wide: 1, long: 0.8, up: 1.18 * s * one.long, seed: one.seed, hat: (one.hat + 1) % 3, spark: true });
    });
    const many = this.folk.length, white = solid({ color: "#ffffff", roughness: 0.85, vertexColors: true });
    const part = (list: THREE.InstancedMesh[], geo: THREE.BufferGeometry, colors: string[] | null, shadow = false) => { const n = colors?.length ?? many, m = new THREE.InstancedMesh(geo, white, n); for (let i = 0; i < n; i++) m.setColorAt(i, c.set(colors?.[i] ?? "#ffffff")); m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; m.userData.free = () => { geo.dispose(); m.dispose(); white.dispose(); }; this.obj.add(m); list.push(m); return m; };
    const coats = this.folk.map(() => pick(COAT)), knits = this.folk.map(() => pick(KNIT)), skins = this.folk.map(() => pick(SKIN));
    // A coat that gets wider below, with a fur edge, buttons, trousers and boots.
    part(this.body, join([[turned([[0, 0.2], [0.34, 0.2], [0.37, 0.26], [0.35, 0.42], [0.29, 0.7], [0.27, 0.84], [0.22, 0.96], [0.12, 1.04], [0, 1.05]])]]), coats, true);
    const boots: Bit[] = []; for (const s of [-1, 1]) boots.push([new THREE.CylinderGeometry(0.095, 0.1, 0.2, 9).translate(s * 0.13, 0.17, 0), "#3a3550"], [ball(0.125, s * 0.13, 0.07, 0.05, 0.9, 0.65, 1.35, 10), "#4a2f2a"]);
    part(this.body, join([...boots, [ring(0.352, 0.05, 0, 0.24, 0, 0.9), "#f4ead8"], ...[0.42, 0.58, 0.74].map((y): Bit => [ball(0.028, 0, y, 0.345 - (y - 0.42) * 0.2, 1, 1, 1, 6), "#ffe0a0"])]), null);
    // A scarf with an end that hangs down.
    part(this.body, join([[ring(0.19, 0.075, 0, 1.03, 0.01, 0.9)], [new THREE.CapsuleGeometry(0.06, 0.24, 3, 8).scale(1, 1, 0.5).rotateX(-0.18).rotateZ(0.12).translate(0.1, 0.86, 0.27)]]), knits);
    part(this.head, join([[ball(0.27, 0, 0.24, 0, 1, 0.96, 0.95, 16)], [ball(0.05, 0, 0.21, 0.265, 1, 0.9, 1, 8), "#ffd0c0"], [ball(0.055, -0.26, 0.2, 0, 0.6, 1, 0.9, 8)], [ball(0.055, 0.26, 0.2, 0, 0.6, 1, 0.9, 8)]]), skins, true);
    const face: Bit[] = [[new THREE.TorusGeometry(0.075, 0.017, 5, 10, Math.PI).rotateZ(Math.PI).translate(0, 0.145, 0.25), "#7a2f36"]];
    for (const s of [-1, 1]) face.push([ball(0.036, s * 0.095, 0.275, 0.236, 0.85, 1.35, 0.6, 8), "#241c30"], [ball(0.012, s * 0.095 + 0.012, 0.295, 0.262, 1, 1, 1, 5), "#ffffff"], [ball(0.05, s * 0.165, 0.185, 0.198, 1, 0.7, 0.5, 8), "#ef8f86"]);
    part(this.head, join(face), null);
    // Three hats: with a ball, with flaps, and a high one.
    // Each spectator only needs a slot in the batch for the hat they wear.
    const hatColors: string[][] = [[], [], []];
    this.hatSlot = this.folk.map((p, i) => hatColors[p.hat].push(knits[i]) - 1);
    const knit = turned([[0.285, 0.3], [0.29, 0.36], [0.26, 0.46], [0.19, 0.56], [0.09, 0.62], [0, 0.63]]), flap = turned([[0.29, 0.3], [0.3, 0.36], [0.28, 0.48], [0.16, 0.56], [0, 0.57]]), high = turned([[0.17, 0.4], [0.24, 0.4], [0.22, 0.6], [0.24, 0.76], [0, 0.77]]);
    part(this.hats, join([[knit], [ring(0.272, 0.055, 0, 0.34, 0, 1.2), "#fff6e6"], [ball(0.095, 0, 0.68, 0, 1, 1, 1, 9), "#fff6e6"]]), hatColors[0], true);
    part(this.hats, join([[flap], [ring(0.285, 0.05, 0, 0.34, 0, 1.3), "#d8b48a"], [ball(0.1, -0.27, 0.2, -0.01, 0.55, 1.5, 0.95, 9)], [ball(0.1, 0.27, 0.2, -0.01, 0.55, 1.5, 0.95, 9)]]), hatColors[1], true);
    part(this.hats, join([[high, "#5a5470"], [turned([[0.2, 0.36], [0.37, 0.38], [0.37, 0.41], [0.2, 0.42]]), "#5a5470"], [ring(0.235, 0.028, 0, 0.45, 0, 1.4)]]), hatColors[2], true);
    // Arms from the shoulder down, with mittens.
    const arms = coats.flatMap((v) => [v, v]), mitts = knits.flatMap((v) => [v, v]);
    part(this.arm, join([[new THREE.CapsuleGeometry(0.092, 0.27, 4, 9).translate(0, -0.19, 0)], [ring(0.085, 0.032, 0, -0.36, 0), "#f4ead8"]]), arms);
    part(this.arm, join([[ball(0.095, 0, -0.45, 0, 0.95, 1.1, 0.8, 9)], [ball(0.042, 0, -0.42, 0.085, 1, 1.2, 1, 6)]]), mitts);
    for (const f of this.folk) if (f.spark) this.sparks.push(new THREE.Vector3());
    this.update(0, 1, null);
  }
  /** `at` is what they look at: x, height and z of each, close to somebody or not. */
  update(time: number, dt: number, at: readonly [number, number, number][] | null): void {
    const o = this.o, k = 1 - Math.exp(-6 * dt); let spark = 0;
    this.folk.forEach((p, i) => {
      const beat = time * (2.1 + this.joy * 4.6) + p.seed * 3, hop = Math.abs(Math.sin(beat)) * (0.025 + this.joy * 0.34), lean = Math.sin(time * 1.3 + p.seed) * 0.05, y = p.up + hop * p.s;
      o.position.set(p.x, y, p.z); o.rotation.set(0, p.turn, lean, "YXZ"); o.scale.set(p.s * p.wide, p.s * p.long, p.s * p.wide); o.updateMatrix(); for (const m of this.body) m.setMatrixAt(i, o.matrix);
      // Everybody watches the one that is closest.
      let yaw = Math.sin(time * 0.5 + p.seed * 5) * 0.3, tilt = 0; if (at?.length) { let best = 1e9, b = at[0]; for (const q of at) { const d = (q[0] - p.x) ** 2 + (q[2] - p.z) ** 2; if (d < best) { best = d; b = q; } } const a = Math.atan2(b[0] - p.x, b[2] - p.z) - p.turn; yaw = Math.max(-1.1, Math.min(1.1, Math.atan2(Math.sin(a), Math.cos(a)))); tilt = Math.max(-0.2, Math.min(0.7, Math.atan2(b[1] - 1.4, Math.sqrt(best)))); }
      p.yaw += (yaw - p.yaw) * k; p.tilt += (tilt - p.tilt) * k;
      this.m.makeRotationFromEuler(o.rotation).setPosition(p.x, y, p.z); const neck = 1.04 * p.s * p.long;
      o.position.set(0, neck, 0); o.rotation.set(-p.tilt, p.yaw, 0, "YXZ"); o.scale.setScalar(p.s * (p.s < 0.75 ? 1.22 : 1)); o.updateMatrix(); this.n.multiplyMatrices(this.m, o.matrix); for (const m of this.head) m.setMatrixAt(i, this.n);
      this.hats[p.hat].setMatrixAt(this.hatSlot[i], this.n);
      for (const s of [-1, 1]) {
        // Down, or up in the air. Whoever has a sparkler holds that up, and a child holds on to a hat.
        const up = p.spark && s > 0 ? 2.5 + Math.sin(time * 3 + p.seed) * 0.25 : 0.3 + this.joy * (2.35 + Math.sin(beat * 2 + s) * 0.3) + Math.max(0, Math.sin(time * 0.7 + p.seed * 4) - 0.85) * 9 * (s > 0 ? 1 : 0.2);
        o.position.set(s * 0.25 * p.s * p.wide, 0.9 * p.s * p.long, 0.02); o.rotation.set(-0.25 * Math.min(1, up), 0, s * Math.min(2.8, up), "YXZ"); o.scale.setScalar(p.s); o.updateMatrix(); this.n.multiplyMatrices(this.m, o.matrix); const j = i * 2 + (s > 0 ? 1 : 0); for (const m of this.arm) m.setMatrixAt(j, this.n);
        if (p.spark && s > 0) this.sparks[spark++].set(0, -0.72, 0.05).applyMatrix4(this.n);
      }
    });
    for (const l of [this.body, this.head, this.hats, this.arm]) for (const m of l) m.instanceMatrix.needsUpdate = true;
  }
}
