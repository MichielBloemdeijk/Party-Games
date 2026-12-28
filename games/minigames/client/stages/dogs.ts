import * as THREE from "three";
import { Craft, Herd } from "./craft.ts";

// Four kinds of dogs, all looking at +x. Every part is a shape that all dogs of that kind share, so twelve dogs cost no more than four.
interface Kind { body: Craft; head: Craft; tail: Craft; leg: Craft; /** Where the neck is, where the tail starts, and the legs: front, back, sideways and up. */ neck: [number, number]; rear: [number, number]; legs: [number, number, number, number]; collar: number }
const INK = "#1b161c", eyes = (c: Craft, x: number, y: number, z: number, r = 0.055) => { for (const s of [-1, 1]) c.ball("#ffffff", x - 0.012, y, s * z, r * 1.25).ball(INK, x + 0.022, y, s * z * 1.02, r).ball("#ffffff", x + 0.062, y + 0.025, s * z * 1.0 + 0.012, r * 0.3); return c; };
const KINDS: Kind[] = [
  // A corgi: short legs, big ears, and very sure of itself.
  {
    body: new Craft().ball("#e8923c", 0, 0.44, 0, [0.44, 0.25, 0.26]).ball("#e8923c", -0.32, 0.45, 0, [0.24, 0.25, 0.27]).ball("#fff4e2", 0.3, 0.42, 0, [0.24, 0.27, 0.25]).ball("#fff4e2", 0, 0.32, 0, [0.4, 0.17, 0.21]).ball("#fff4e2", -0.48, 0.42, 0, [0.12, 0.15, 0.19]),
    head: eyes(new Craft().ball("#e8923c", 0.06, 0.13, 0, [0.25, 0.22, 0.24]).ball("#fff4e2", 0.2, 0.04, 0, [0.21, 0.12, 0.14]).ball("#fff4e2", 0.21, 0.17, 0, [0.12, 0.17, 0.05]).ball(INK, 0.41, 0.08, 0, [0.05, 0.045, 0.06]).ball("#f27a86", 0.31, -0.07, 0, [0.09, 0.025, 0.06], [0, 0, -0.5]), 0.24, 0.17, 0.11)
      .pole("#d67c2c", -0.02, 0.42, 0.15, 0.115, 0.3, 0.02, [0.25, 0, 0.1]).pole("#d67c2c", -0.02, 0.42, -0.15, 0.115, 0.3, 0.02, [-0.25, 0, 0.1]).pole("#ffc9a8", 0.03, 0.41, 0.15, 0.075, 0.22, 0.012, [0.25, 0, 0.05]).pole("#ffc9a8", 0.03, 0.41, -0.15, 0.075, 0.22, 0.012, [-0.25, 0, 0.05]),
    tail: new Craft().ball("#e8923c", -0.06, 0.05, 0, [0.12, 0.11, 0.11]).ball("#fff4e2", -0.14, 0.09, 0, 0.08), leg: new Craft().pole("#fff4e2", 0, -0.11, 0, 0.075, 0.24, 0.085).ball("#fff4e2", 0.03, -0.22, 0, [0.1, 0.06, 0.085]), neck: [0.42, 0.6], rear: [-0.52, 0.55], legs: [0.3, -0.36, 0.15, 0.27], collar: 0.225,
  },
  // A dalmatian: long legs and no idea where they are.
  {
    body: (() => { const c = new Craft().ball("#fbf7f0", 0.02, 0.62, 0, [0.44, 0.21, 0.2]).ball("#fbf7f0", 0.27, 0.62, 0, [0.22, 0.26, 0.2]).ball("#fbf7f0", -0.33, 0.64, 0, [0.19, 0.2, 0.19]).ball("#fbf7f0", 0.4, 0.78, 0, [0.13, 0.2, 0.13], [0, 0, -0.5]); for (const [x, y, z, r] of [[0.1, 0.79, 0.07, 0.075], [-0.14, 0.77, 0.12, 0.06], [-0.05, 0.62, 0.195, 0.07], [0.24, 0.66, 0.195, 0.055], [-0.34, 0.68, 0.18, 0.065], [-0.3, 0.83, -0.02, 0.06], [0.12, 0.64, -0.2, 0.075], [-0.2, 0.68, -0.18, 0.06], [0.33, 0.6, -0.185, 0.055], [-0.42, 0.58, -0.14, 0.055], [-0.02, 0.81, -0.1, 0.055], [0.29, 0.83, -0.08, 0.05]]) c.ball("#2a2428", x, y, z, [r, r, r * 0.6]); return c; })(),
    head: eyes(new Craft().ball("#fbf7f0", 0.06, 0.12, 0, [0.21, 0.19, 0.18]).ball("#fbf7f0", 0.26, 0.05, 0, [0.21, 0.105, 0.11]).ball(INK, 0.46, 0.09, 0, [0.05, 0.045, 0.06]).ball("#f27a86", 0.36, -0.06, 0.03, [0.1, 0.022, 0.05], [0.2, 0, -0.6]).ball("#2a2428", 0.02, 0.28, 0.06, [0.07, 0.04, 0.06]), 0.2, 0.16, 0.09)
      .ball("#2a2428", -0.04, 0.09, 0.2, [0.1, 0.2, 0.045], [-0.2, 0, 0.15]).ball("#2a2428", -0.04, 0.09, -0.2, [0.1, 0.2, 0.045], [0.2, 0, 0.15]),
    tail: new Craft().line("#fbf7f0", [[0, 0, 0], [-0.14, 0.08, 0], [-0.24, 0.24, 0], [-0.26, 0.4, 0]], 0.035).ball("#2a2428", -0.255, 0.41, 0, 0.05), leg: new Craft().pole("#fbf7f0", 0, -0.24, 0, 0.055, 0.5, 0.075).ball("#fbf7f0", 0.035, -0.47, 0, [0.095, 0.055, 0.075]).ball("#2a2428", 0.01, -0.2, 0.055, 0.035), neck: [0.5, 0.95], rear: [-0.48, 0.72], legs: [0.27, -0.33, 0.12, 0.52], collar: 0.165,
  },
  // A dachshund: a sausage itself.
  {
    body: new Craft().ball("#6b3a26", 0.02, 0.36, 0, [0.66, 0.19, 0.2]).ball("#6b3a26", 0.44, 0.37, 0, [0.22, 0.215, 0.21]).ball("#6b3a26", -0.47, 0.37, 0, [0.21, 0.2, 0.2]).ball("#c98046", 0.52, 0.28, 0, [0.17, 0.14, 0.15]).ball("#7d4730", 0, 0.45, 0, [0.6, 0.12, 0.15]),
    head: eyes(new Craft().ball("#6b3a26", 0.05, 0.12, 0, [0.21, 0.185, 0.18]).ball("#6b3a26", 0.28, 0.06, 0, [0.25, 0.09, 0.095]).ball("#c98046", 0.31, 0.02, 0, [0.21, 0.065, 0.085]).ball("#c98046", 0.19, 0.25, 0.07, 0.03).ball("#c98046", 0.19, 0.25, -0.07, 0.03).ball(INK, 0.52, 0.09, 0, [0.05, 0.045, 0.055]), 0.18, 0.17, 0.09)
      .ball("#4a2618", -0.05, 0.04, 0.2, [0.115, 0.22, 0.045], [-0.25, 0, 0.2]).ball("#4a2618", -0.05, 0.04, -0.2, [0.115, 0.22, 0.045], [0.25, 0, 0.2]),
    tail: new Craft().line("#6b3a26", [[0, 0, 0], [-0.16, 0.03, 0], [-0.32, 0.12, 0], [-0.42, 0.24, 0]], 0.034), leg: new Craft().pole("#6b3a26", 0, -0.09, 0, 0.065, 0.2, 0.08).ball("#c98046", 0.03, -0.18, 0, [0.095, 0.055, 0.08]), neck: [0.6, 0.52], rear: [-0.64, 0.42], legs: [0.45, -0.46, 0.13, 0.225], collar: 0.17,
  },
  // A poodle that comes straight from the hairdresser.
  {
    body: new Craft().ball("#f3dbe4", 0, 0.62, 0, [0.38, 0.17, 0.16]).ball("#f9e8ee", 0.2, 0.66, 0, [0.29, 0.29, 0.27], [0, 0, 0], true).ball("#f9e8ee", 0.28, 0.6, 0.1, 0.19, [1, 0, 0], true).ball("#f9e8ee", 0.28, 0.6, -0.1, 0.19, [0, 1, 0], true).ball("#f9e8ee", -0.3, 0.65, 0, [0.2, 0.2, 0.2], [0, 1, 1], true),
    head: eyes(new Craft().ball("#f3dbe4", 0.05, 0.12, 0, [0.18, 0.17, 0.155]).ball("#f3dbe4", 0.25, 0.06, 0, [0.22, 0.075, 0.08]).ball(INK, 0.46, 0.09, 0, [0.045, 0.04, 0.05]).ball("#f9e8ee", 0, 0.32, 0, [0.21, 0.19, 0.2], [0.4, 0.3, 0], true).ball("#f9e8ee", 0.08, 0.37, 0, 0.14, [1, 1, 0], true), 0.17, 0.15, 0.085, 0.05)
      .ball("#f9e8ee", -0.03, 0.04, 0.2, [0.11, 0.2, 0.08], [-0.2, 0, 0.1], true).ball("#f9e8ee", -0.03, 0.04, -0.2, [0.11, 0.2, 0.08], [0.2, 0, 0.1], true),
    tail: new Craft().pole("#f3dbe4", -0.05, 0.13, 0, 0.03, 0.3, 0.03, [0, 0, 0.35]).ball("#f9e8ee", -0.11, 0.33, 0, 0.12, [1, 0, 1], true), leg: new Craft().pole("#f3dbe4", 0, -0.2, 0, 0.042, 0.42, 0.05).ball("#f9e8ee", 0, -0.35, 0, [0.095, 0.1, 0.095], [0, 0, 1], true).ball("#f3dbe4", 0.03, -0.46, 0, [0.085, 0.05, 0.065]), neck: [0.4, 0.95], rear: [-0.42, 0.72], legs: [0.24, -0.3, 0.11, 0.51], collar: 0.17,
  },
];
export type Mood = "calm" | "sniff" | "want" | "pull" | "eat" | "shake" | "sit" | "alert" | "leap" | "good";
/** One dog: only joints. The shapes are in the pack. */
export class Dog {
  readonly obj = new THREE.Group(); readonly kind: number; color = "#ffffff";
  /** Where the lead is tied to. */
  readonly ring = new THREE.Vector3(); readonly neck: number;
  mood: Mood = "calm"; speed = 0; private step = 0; private since = 0; private tilt = 0; private nod = 0; private bark = 0; private bow = 0; private seed: number;
  readonly joints = { body: new THREE.Object3D(), neck: new THREE.Object3D(), collar: new THREE.Object3D(), tail: new THREE.Object3D(), legs: [0, 1, 2, 3].map(() => new THREE.Object3D()) };
  constructor(kind: number, size = 1.3, seed = 0) {
    const K = KINDS[(this.kind = kind % KINDS.length)], j = this.joints; this.seed = seed; this.neck = K.collar * size * 0.95; this.obj.scale.setScalar(size);
    this.obj.add(j.body); j.body.add(j.neck, j.tail); j.neck.position.set(K.neck[0], K.neck[1] - K.legs[3], 0); j.tail.position.set(K.rear[0], K.rear[1] - K.legs[3], 0); j.body.position.y = K.legs[3];
    j.neck.add(j.collar); j.collar.position.set(-0.05, -0.05, 0); j.collar.rotation.z = -0.5; j.collar.scale.setScalar(K.collar / 0.2);
    j.legs.forEach((l, i) => { l.position.set(i < 2 ? K.legs[0] : K.legs[1], K.legs[3], (i % 2 ? -1 : 1) * K.legs[2]); this.obj.add(l); });
  }
  woof(): void { this.bark = 1; }
  update(time: number, dt: number): void {
    const j = this.joints, K = KINDS[this.kind], t = time + this.seed, m = this.mood, near = 1 - Math.exp(-12 * dt), run = m === "pull" ? 7 : m === "alert" ? 0 : this.speed;
    this.since += dt; this.bark = Math.max(0, this.bark - dt * 3.2); this.step += dt * (6 + run * 2.6) * (run > 0.4 ? 1 : 0);
    const go = Math.min(1, run / 4), s = Math.sin(this.step), high = K.legs[3], gallop = go * 0.5;
    // Nose to where it wants to go; down for sniffing and eating; up for barking.
    const nod = m === "eat" ? -0.95 + Math.sin(t * 22) * 0.16 : m === "sniff" ? -0.75 + Math.sin(t * 9) * 0.08 : m === "pull" ? -0.12 + Math.sin(t * 17) * 0.06 : m === "want" ? 0.1 : m === "alert" ? 0.42 : m === "leap" ? 0.25 : m === "good" ? 0.3 + Math.sin(t * 9) * 0.05 : Math.sin(t * 1.3) * 0.08 + 0.05, tilt = m === "pull" ? -0.14 : m === "leap" ? 0.16 : m === "alert" ? 0.1 : m === "sit" || m === "good" ? 0.42 : m === "eat" || m === "sniff" ? -0.1 : 0;
    this.nod += (nod + this.bark * 0.5 * Math.abs(Math.sin(this.bark * 9)) - this.nod) * near; this.tilt += (tilt - this.tilt) * near;
    j.body.position.y = high + go * Math.abs(s) * 0.09 - (m === "pull" ? 0.05 : m === "sit" || m === "good" ? 0.1 : m === "alert" ? -0.07 : 0) + this.bark * 0.08; j.body.rotation.z = this.tilt + s * gallop * 0.12; j.body.rotation.x = m === "shake" ? Math.sin(t * 42) * 0.4 : Math.sin(this.step * 0.5) * go * 0.04; j.body.rotation.y = m === "shake" ? Math.sin(t * 42 + 1) * 0.12 : 0;
    j.neck.rotation.set(m === "shake" ? Math.sin(t * 42 + 2) * 0.7 : m === "calm" || m === "sit" ? Math.sin(t * 0.9) * 0.2 : 0, m === "calm" || m === "sit" ? Math.sin(t * 0.7) * 0.5 : m === "sniff" ? Math.sin(t * 3) * 0.3 : 0, this.nod - this.tilt * 0.6);
    const wag = m === "alert" ? 0 : m === "pull" || m === "want" ? 26 : m === "eat" || m === "good" ? 30 : 8; j.tail.rotation.set(Math.sin(t * wag) * (m === "calm" ? 0.35 : 0.6), Math.sin(t * wag) * 0.5, m === "sniff" ? 0.2 : m === "alert" ? -0.7 : -0.1);
    // Long legs: down in front, or the sausage is too far away.
    const bow = (this.bow += ((m === "eat" && K.legs[3] > 0.4 ? 1 : 0) - this.bow) * near); j.body.position.y -= bow * 0.13; j.body.rotation.z -= bow * 0.34;
    j.legs.forEach((l, i) => { const back = i > 1, k = (go > 0.75 ? (back ? 0.4 : 0) + (i % 2) * 0.5 : (i === 0 || i === 3 ? 0 : Math.PI)); l.rotation.z = m === "leap" ? (back ? -1.05 : 1.05) : (m === "sit" || m === "good") && back ? 1.15 : (run > 0.4 ? Math.sin(this.step + k + (back && go > 0.75 ? Math.PI : 0)) * (0.35 + go * 0.55) : 0) + (m === "pull" ? (back ? -0.45 : -0.2) : 0); l.position.y = high + ((m === "sit" || m === "good") && back ? -high * 0.35 : 0) - (back ? 0 : bow * 0.2); if (!back) l.rotation.z += bow * 0.85; });
  }
}
/** Draws all dogs. */
export class Pack {
  readonly obj = new THREE.Group(); private max: number;
  private parts: { body: Herd; head: Herd; tail: Herd; leg: Herd }[];
  // A collar with a scarf, in the colour of its human.
  private scarf = new Herd(new Craft().add(new THREE.TorusGeometry(0.205, 0.05, 8, 20).rotateX(Math.PI / 2), "#ffffff").ball("#ffffff", 0.2, -0.1, 0, [0.05, 0.13, 0.13], [0, 0, 0.35]).ball("#ffffff", 0.21, -0.2, 0, [0.035, 0.09, 0.06], [0, 0, 0.35]).done(0), 48);
  private n = [0, 0, 0, 0]; private all = 0;
  /** With `through` you see where they are when somebody stands in front of them. */
  constructor(max = 12, through?: string) {
    this.max = max; this.parts = KINDS.map((k) => ({ body: new Herd(k.body.done(0.35), max), head: new Herd(k.head.done(0.2), max), tail: new Herd(k.tail.done(0), max), leg: new Herd(k.leg.done(0.25), max * 4) }));
    const all = [...this.parts.flatMap((p) => [p.body, p.head, p.tail, p.leg]), this.scarf]; for (const h of all) this.obj.add(h.mesh);
    if (!through) return;
    // First only what is behind something else, in one colour, and then the dog itself.
    const flat = new THREE.MeshBasicMaterial({ color: through, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, opacity: 0.6 });
    for (const h of all) { h.mesh.renderOrder = 2; if (h === this.scarf) continue; const o = new THREE.InstancedMesh(h.mesh.geometry, flat, h.mesh.instanceMatrix.count); o.instanceMatrix = h.mesh.instanceMatrix; o.renderOrder = 1; o.frustumCulled = false; h.mesh.add(o); this.ghosts.push([o, h]); }
    this.obj.userData.free = () => flat.dispose();
  }
  private ghosts: [THREE.InstancedMesh, Herd][] = [];
  begin(): void { this.n.fill(0); this.all = 0; }
  draw(d: Dog): void {
    d.obj.updateWorldMatrix(true, true);
    const p = this.parts[d.kind], i = this.n[d.kind]++, j = d.joints; if (i >= this.max) return;
    p.body.put(i, this.m.copy(j.body.matrixWorld).multiply(this.down[d.kind]));
    p.head.put(i, j.neck.matrixWorld); p.tail.put(i, j.tail.matrixWorld); j.legs.forEach((l, k) => p.leg.put(i * 4 + k, l.matrixWorld));
    this.scarf.put(this.all, j.collar.matrixWorld); this.scarf.tint(this.all++, d.color); d.ring.setFromMatrixPosition(j.collar.matrixWorld);
  }
  private m = new THREE.Matrix4(); private down = KINDS.map((k) => new THREE.Matrix4().makeTranslation(0, -k.legs[3], 0));
  end(): void { this.parts.forEach((p, k) => { const n = Math.min(this.max, this.n[k]); p.body.show(n); p.head.show(n); p.tail.show(n); p.leg.show(n * 4); }); this.scarf.show(this.all); for (const [o, h] of this.ghosts) o.count = h.mesh.count; }
}
