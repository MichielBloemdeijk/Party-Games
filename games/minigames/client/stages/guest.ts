import * as THREE from "three";
import { solid } from "../../../../core/client/device.ts";
import { puck, surface } from "../../../../core/client/surface.ts";
import type { Thing } from "../../schema.ts";
import { G, drawn, mat, still } from "../shapes.ts";
import { crumbs, crust } from "./pub.ts";

// The guest at the table of The Last Bitterbal: a giant in a red jumper who is as hungry as you are.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ease = (k: number) => k * k * (3 - 2 * k), clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** A round tube that bends from one point to another, past a third one: an arm in a sleeve, or a finger. */
class Hose {
  readonly mesh: THREE.Mesh;
  private p: THREE.BufferAttribute; private n: THREE.BufferAttribute; private rows: number; private sides: number;
  private c = V(); private t = V(); private a = V(); private b = V();
  constructor(m: THREE.Material, rows: number, sides: number, repeat: [number, number] = [1, 1]) {
    this.rows = rows + 6; this.sides = sides;
    const g = new THREE.BufferGeometry(), many = (this.rows + 1) * (sides + 1), uv = new Float32Array(many * 2), at: number[] = [];
    for (let i = 0; i <= this.rows; i++) for (let j = 0; j <= sides; j++) { const k = i * (sides + 1) + j; uv[k * 2] = (j / sides) * repeat[0]; uv[k * 2 + 1] = (i / this.rows) * repeat[1]; if (i < this.rows && j < sides) at.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1); }
    g.setAttribute("position", (this.p = new THREE.BufferAttribute(new Float32Array(many * 3), 3))); g.setAttribute("normal", (this.n = new THREE.BufferAttribute(new Float32Array(many * 3), 3))); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setIndex(at);
    this.p.setUsage(THREE.DynamicDrawUsage); this.n.setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.Mesh(g, m); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
  }
  /** `sharp` is how close it comes to the point in the middle, and `wide` how thick it is along the way, 0..1. */
  set(from: THREE.Vector3, over: THREE.Vector3, to: THREE.Vector3, sharp: number, wide: (k: number) => number): void {
    const { rows, sides, c, t, a, b } = this, mid = rows - 6;
    for (let i = 0; i <= rows; i++) {
      // Three rows at both ends make them round.
      const k = clamp((i - 3) / mid), cap = i < 3 ? (3 - i) / 3 : i > rows - 3 ? (i - rows + 3) / 3 : 0, end = i < 3 ? -1 : 1, w0 = (1 - k) * (1 - k), w1 = 2 * k * (1 - k) * sharp, w2 = k * k, w = w0 + w1 + w2, r = wide(k), out = Math.cos(cap * 1.5708), far = Math.sin(cap * 1.5708);
      c.set(0, 0, 0).addScaledVector(from, w0 / w).addScaledVector(over, w1 / w).addScaledVector(to, w2 / w);
      t.copy(over).sub(from).multiplyScalar(1 - k).addScaledVector(to, k).addScaledVector(over, -k).normalize();
      a.set(t.z, 0, -t.x); if (a.lengthSq() < 0.02) a.set(1, 0, 0).addScaledVector(t, -t.x); a.normalize(); b.crossVectors(t, a);
      for (let j = 0; j <= sides; j++) {
        const q = (j / sides) * 6.28319, x = Math.cos(q), y = Math.sin(q), at = i * (sides + 1) + j, nx = a.x * x + b.x * y, ny = a.y * x + b.y * y, nz = a.z * x + b.z * y;
        this.p.setXYZ(at, c.x + (nx * out + t.x * far * end) * r, c.y + (ny * out + t.y * far * end) * r, c.z + (nz * out + t.z * far * end) * r);
        this.n.setXYZ(at, nx * out + t.x * far * end, ny * out + t.y * far * end, nz * out + t.z * far * end);
      }
    }
    this.p.needsUpdate = this.n.needsUpdate = true;
  }
}

/** Fingers of the right hand around the point where they pinch: [knuckle, middle, tip] when shut, and the tip and middle when open. */
type Finger = { hose: Hose; nail: THREE.Mesh; at: [THREE.Vector3, THREE.Vector3, THREE.Vector3]; open: [THREE.Vector3, THREE.Vector3]; r: number; side: number };

export class Guest {
  readonly root = new THREE.Group();
  /** Where the fingers meet. */
  readonly pinch = V(0, -9, -20);
  /** The middle of the open mouth. */
  readonly mouth = V();
  /** Seconds since the hand came down, and what it caught: "" is nothing, "ball", or somebody. */
  since = 99; caught = "";
  private own: { dispose(): void }[] = [];
  private face = new THREE.Group(); private eyes: THREE.Group[] = []; private brows: THREE.Mesh[] = []; private cheeks: THREE.Mesh[] = []; private lips!: THREE.Mesh; private tongue!: THREE.Mesh;
  private rest = new THREE.Group(); private hand = new THREE.Group(); private fingers: Finger[] = []; private sleeve!: Hose; private cuffs: THREE.Mesh[] = [];
  private morsel: THREE.Mesh; private skin = crust(); private size = 0.7;
  private gaze = V(); private blink = 2; private chew = 0; private high = 0; private open = 0.26; private grip = 0; private out = 0; private sad = 0; private hold = V(); private gap = 0.6;
  private back: number; private X = 4.3; private from = V(); private was = 0;
  private a = V(); private b = V(); private c = V(); private d = V();

  constructor(back: number) {
    this.back = back; const X = this.X, root = this.root, knitted = drawn(128, knit), rough = drawn(128, tweed);
    knitted.wrapS = knitted.wrapT = rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
    const woolOf = (u: number, v: number) => { const map = knitted.clone(); map.repeat.set(u, v); map.needsUpdate = true; const m = solid({ map, bumpMap: map, bumpScale: 2.2, roughness: 0.95 }); this.own.push(map, m); return m; };
    const cloth = rough.clone(); cloth.repeat.set(9, 5); cloth.needsUpdate = true; const cap = solid({ map: cloth, bumpMap: cloth, bumpScale: 1, roughness: 0.95 }); this.own.push(knitted, rough, cloth, cap);
    const flesh = "#eba985", skin = surface("paint", { color: flesh, second: "#dd9070", wear: 0.8, own: true, rough: 0.5 }), hand = mat(flesh, { rough: 0.5 }), hair = mat("#b85a24", { rough: 0.75 }), pink = mat("#ea8672", { rough: 0.45 }), nail = mat("#ffd9c6", { rough: 0.22 });
    const bit = (geo: THREE.BufferGeometry, mt: THREE.Material, x: number, y: number, z: number, s: [number, number, number], to: THREE.Object3D) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); o.scale.set(...s); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    const pill = (r: number, l: number) => { const g = new THREE.CapsuleGeometry(r, l, 8, 16); this.own.push(g); return g; }, dome = new THREE.SphereGeometry(1, 48, 32); this.own.push(dome);

    // What never moves by itself becomes one shape for each material.
    const calm = (o: THREE.Object3D) => { still(o as THREE.Group); this.own.push({ dispose: () => o.userData.free?.() }); }, trunk = new THREE.Group(), skull = new THREE.Group(), palm = new THREE.Group();
    bit(dome, woolOf(30, 15), X, -3.2, back - 6.2, [9.4, 5.8, 4.4], trunk); bit(puck(3.3, 1.3, 0.55, 40), woolOf(20, 2), X, 1.5, back - 4.6, [1, 1, 0.8], trunk);
    const F = this.face; F.position.set(X, 1, back - 2.4); F.scale.setScalar(0.72); root.add(F);
    bit(dome, skin, 0, 0, 0, [4.5, 5.2, 4.1], skull);
    for (const s of [-1, 1]) {
      bit(G.ball, skin, s * 4.5, 0.2, -0.4, [0.8, 1.35, 0.9], skull); this.cheeks.push(bit(G.ball, pink, s * 2.35, -0.75, 2.75, [1.35, 1.15, 0.9], F)); bit(G.ball, hair, s * 4, 1.6, -0.7, [1, 1.7, 1.8], skull);
      const o = bit(pill(0.62, 1.5), hair, s * 1.05, -1.6, 4, [1, 1, 0.8], skull); o.rotation.z = s * 1.18;
    }
    bit(G.ball, pink, 0, -0.45, 4.35, [1.05, 0.95, 1.05], skull);
    // A flat cap.
    bit(dome, cap, 0, 3.75, -0.5, [4.75, 2.2, 4.5], skull); bit(dome, cap, 0, 3.2, 3.2, [3.3, 0.5, 2], skull).rotation.x = 0.3; bit(G.ball, cap, 0, 5.95, -0.5, [0.45, 0.22, 0.45], skull); calm(skull); F.add(skull);
    this.lips = bit(G.ball, mat("#4a1016", { rough: 0.4 }), 0, -2.75, 3.15, [1.2, 0.3, 0.9], F); this.tongue = bit(G.ball, mat("#e8707a", { rough: 0.25 }), 0.3, -2.9, 3.55, [0.62, 0.34, 0.7], F);
    for (const s of [-1, 1]) {
      const e = new THREE.Group(); e.position.set(s * 1.5, 1.15, 3.1); F.add(e); this.eyes.push(e); bit(G.ball, mat("#fffaf0", { rough: 0.15 }), 0, 0, 0, [1.02, 1.12, 0.95], e); const look = new THREE.Group(); e.add(look);
      bit(G.ball, mat("#3f7ab0", { rough: 0.2 }), 0, 0, 0.7, [0.5, 0.5, 0.3], look); bit(G.ball, mat("#100c14", { rough: 0.1 }), 0, 0, 0.86, [0.29, 0.29, 0.18], look); bit(G.ball, mat("#ffffff", { glow: 1 }), 0.14, 0.17, 1, [0.1, 0.1, 0.06], look); bit(G.ball, skin, 0, 0, 0, [1.12, 1.22, 1.06], e);
      this.brows.push(bit(pill(0.3, 1.15), hair, s * 1.55, 2.75, 3.55, [1, 1, 1], F));
    }
    // Both hands on the edge of the table. The right one is not there while it is busy.
    for (const s of [-1, 1]) {
      const to = s < 0 ? this.rest : trunk; bit(G.ball, hand, X + s * 5.4, 0.05, back - 0.1, [1.95, 0.75, 1.1], to);
      for (let i = 0; i < 4; i++) { const o = bit(pill(0.4, 1.2), hand, X + s * (4.1 + i * 0.86), 0.15 - (i === 3 ? 0.08 : 0), back + 0.75 - (i === 0 || i === 3 ? 0.25 : 0), [1, 1, 1], to); o.rotation.x = Math.PI / 2 + 0.12; bit(G.ball, nail, o.position.x, 0.38, o.position.z + 0.75, [0.25, 0.1, 0.28], to); }
    }
    calm(trunk); calm(this.rest); root.add(trunk, this.rest);

    const sleeve = woolOf(9, 26); this.sleeve = new Hose(sleeve, 26, 20); root.add(this.sleeve.mesh, this.hand);
    const H = this.hand; bit(G.ball, hand, -0.75, 2.15, -0.85, [1.45, 0.95, 1.25], palm).rotation.set(0.5, 0, 0.12); bit(pill(0.8, 0.9), hand, -0.8, 2.75, -1.75, [1, 1, 1], palm).rotation.x = 0.85; calm(palm); H.add(palm);
    this.cuffs = [bit(puck(1.08, 0.5, 0.16, 28), mat("#f6ecd8", { rough: 0.9 }), 0, 0, 0, [1, 1, 1], H), bit(puck(1.38, 0.85, 0.3, 28), woolOf(10, 1), 0, 0, 0, [1, 1, 1], H)];
    const finger = (at: Finger["at"], open: Finger["open"], r: number, side: number) => { const hose = new Hose(hand, 9, 12), n = bit(G.ball, nail, 0, 0, 0, [r * 0.62, r * 0.75, r * 0.3], H); H.add(hose.mesh); this.fingers.push({ hose, nail: n, at, open, r, side }); };
    // Thumb and first finger pinch, from both sides, so that you see what is in between. The others stay out of the way, the little one the most.
    finger([V(0.35, 1.9, -0.6), V(1.55, 1.1, 0.05), V(0, 0, 0.12)], [V(1.75, 1.15, 0.2), V(1.25, 0.15, 0.3)], 0.46, 1);
    finger([V(-0.4, 2.15, 0), V(-1.15, 1.45, 0.7), V(0, 0, 0.12)], [V(-0.9, 1.9, 1.2), V(-1.05, 0.35, 0.85)], 0.4, -1);
    finger([V(-1, 2.25, 0), V(-1.7, 2.1, 1.35), V(-1.55, 1.05, 0.95)], [V(-1.7, 2.2, 1.4), V(-1.85, 0.8, 1.2)], 0.39, 0);
    finger([V(-1.5, 2.3, -0.2), V(-2.4, 2.4, 1.05), V(-2.3, 1.45, 0.95)], [V(-2.45, 2.4, 1.1), V(-2.6, 1.2, 1.1)], 0.37, 0);
    finger([V(-1.85, 2.35, -0.6), V(-2.75, 2.8, 0.25), V(-3.05, 2.25, 0.7)], [V(-2.85, 2.75, 0.3), V(-3.15, 1.9, 0.7)], 0.32, 0);
    this.morsel = bit(crumbs(), this.skin.m, 0, 0, 0, [0.7, 0.7, 0.7], root); this.morsel.visible = false; this.own.push(this.skin.m);
    H.visible = this.sleeve.mesh.visible = false;
    this.own.push({ dispose: () => { this.sleeve.mesh.geometry.dispose(); for (const f of this.fingers) f.hose.mesh.geometry.dispose(); } });
  }
  dispose(): void { for (const o of this.own) o.dispose(); }

  /** It came down on a ball worth so much. */
  gobble(size: number, tone: number): void { this.caught = "ball"; this.size = size; this.skin.tone.value = tone; this.skin.gold.value = tone > 1 ? 0.6 : 0; }
  snatch(id: string): void { this.caught = id; }
  miss(): void { this.caught = ""; }
  /** Somebody else ate the last one. */
  mourn(): void { this.sad = 1; }

  /** `look` is what it would like to have, `warn` and `air` are how long the hand takes to come, and to have you. */
  update(dt: number, time: number, h: Thing, look: { x: number; y: number } | null, warn: number, air: number): void {
    if (h.n === 2 && this.was !== 2) { this.since = 0; this.hold.set(h.x, 0, h.y); } else this.since += dt; if (h.n === 1 && this.was !== 1) this.caught = ""; this.was = h.n;
    const u = h.n === 2 ? clamp(this.since / air) : 1, eats = h.n === 2 && this.caught !== "", tall = innerWidth < innerHeight;
    // The head comes up when there is food on its way, and leans back before it spits you out.
    const bite = eats && u > 0.06 && u < 0.74; this.high += ((bite ? 1 : h.n === 1 ? 0.35 : 0) - this.high) * (1 - Math.exp(-dt * 7)); this.chew = eats && u > 0.38 && (u < 0.64 || this.caught === "ball") ? 1 : 0;
    this.look(dt, time, h, look, u, eats);
    // From behind the edge of the table to a place above the food, a breath, and down.
    const home = this.a.set(this.X - 5.2, -2.6, this.back - 0.6), up = this.b.set(this.X - 5.2, 4.6, this.back + 1.4), P = this.c; let shut = 0, gap = 0.62;
    if (h.n === 1) {
      const k = 1 - Math.max(0, h.v) / warn, rise = ease(clamp(k / 0.16)), go = ease(clamp((k - 0.12) / 0.42)), down = clamp((k - 0.88) / 0.12), wind = clamp((k - 0.74) / 0.14);
      P.copy(home).lerp(up, rise); this.d.set(h.x, 4.4, h.y); P.lerp(this.d, go); P.y += Math.sin(go * Math.PI) * 1.2 + Math.sin(time * 4) * 0.1 * go + ease(wind) * 1.1 * (1 - down) - down * down * 3.7; shut = 0.12 * Math.sin(time * 9) * go * (1 - wind) - 0.2 * wind; gap = 0.7;
    } else if (h.n === 2) {
      gap = this.caught === "ball" ? this.size * 0.92 : this.caught ? 0.26 : 0.1; shut = 1;
      const top = this.caught === "ball" ? 0.7 : this.caught ? 2.05 : 0.5; this.d.set(this.hold.x, top, this.hold.z);
      if (eats) { const go = ease(clamp((u - 0.07) / 0.25)), away = ease(clamp((u - 0.38) / 0.2)); P.copy(this.d); this.b.copy(this.mouth); this.b.y += this.caught === "ball" ? 0.2 : 1.7; this.b.z += 1.6; P.lerp(this.b, go); P.y += Math.sin(go * Math.PI) * 3.2 + Math.sin(Math.min(1, u / 0.07) * Math.PI) * -0.25; if (u > 0.36) shut = 1 - clamp((u - 0.36) / 0.05) * 1.1; this.b.set(this.X - 5.2, 3.6, this.back + 1.2); P.lerp(this.b, away); P.lerp(home, ease(clamp((u - 0.54) / 0.14))); }
      else { const away = ease(clamp((u - 0.22) / 0.3)); P.copy(this.d); P.x += Math.sin(this.since * 26) * 0.16 * clamp(1 - this.since * 2.4); this.b.set(this.X - 5.2, 4.4, this.back + 1.2); P.lerp(this.b, away); P.lerp(home, ease(clamp((u - 0.5) / 0.14))); shut = 1 - away; }
    } else P.copy(home);
    const out = h.n === 1 || (h.n === 2 && u < 0.67); this.out += ((out ? 1 : 0) - this.out) * (1 - Math.exp(-dt * 14)); this.rest.position.y = -2.2 * this.out; this.rest.visible = this.out < 0.97;
    this.pinch.lerp(P, 1 - Math.exp(-dt * (h.n === 1 && h.v < 0.25 ? 60 : 32))); this.grip += (shut - this.grip) * (1 - Math.exp(-dt * 26)); this.gap += (gap - this.gap) * (1 - Math.exp(-dt * 30));
    const on = out || this.pinch.y > -1.6; this.hand.visible = this.sleeve.mesh.visible = on;
    if (on) this.reach(tall);
    this.morsel.visible = this.caught === "ball" && h.n === 2 && u < 0.41;
    if (this.morsel.visible) { const k = clamp((u - 0.35) / 0.05); this.morsel.position.copy(this.pinch).lerp(this.mouth, ease(k)); this.morsel.scale.setScalar(this.size * (1 - k * 0.35)); this.morsel.rotation.z = Math.sin(this.since * 7) * 0.15; }
  }

  /** The hand around the pinch, and an arm that bends from the right shoulder over the table. */
  private reach(tall: boolean): void {
    const H = this.hand, k = tall ? 0.64 : 0.86; H.position.copy(this.pinch); H.scale.setScalar(k);
    const sx = this.X - 6.4, swing = clamp((this.pinch.x - sx) * 0.035, -0.5, 0.5); H.rotation.y = swing;
    for (const f of this.fingers) {
      const g = f.side ? clamp(this.grip, -0.3, 1) : clamp(this.grip * 0.8), mid = this.a.copy(f.open[0]).lerp(f.at[1], g), tip = this.b.copy(f.open[1]).lerp(f.at[2], g);
      if (f.side) { tip.x += f.side * (this.gap / k + f.r * 0.8) * clamp(g); if (this.gap > 0.5) mid.x += f.side * (this.gap - 0.4) * 0.6; }
      f.hose.set(f.at[0], mid, tip, 1.5, (q) => f.r * (1.12 - q * 0.22 + 0.06 * Math.sin(q * 9.4)));
      this.d.copy(tip).sub(mid).normalize(); f.nail.position.copy(tip).addScaledVector(this.d, f.r * 0.1); f.nail.position.z += f.r * 0.74; f.nail.rotation.set(-0.15, 0, -this.d.x * 0.7);
    }
    const wrist = this.a.set(-0.85, 3.2, -2.4), way = this.b.set(-0.05, 0.62, -1).normalize(); this.cuffs[0].position.copy(wrist).addScaledVector(way, -0.25); this.cuffs[1].position.copy(wrist).addScaledVector(way, 0.25);
    this.cuffs[0].quaternion.setFromUnitVectors(UP, way); this.cuffs[1].quaternion.copy(this.cuffs[0].quaternion);
    wrist.addScaledVector(way, 0.4).multiplyScalar(k).applyAxisAngle(UP, swing).add(H.position);
    // On a narrow screen the arm comes straight from above, so that it hides nothing beside it.
    const shoulder = this.from.set(tall ? sx + (this.pinch.x - sx) * 0.85 : sx, tall ? 7 : 0.6, this.back - 4.6), far = shoulder.distanceTo(wrist), elbow = this.c.copy(shoulder).lerp(wrist, 0.52); elbow.y = Math.max(shoulder.y, wrist.y) + 1.4 + far * 0.13; elbow.x -= tall ? 0.5 : 2 + far * 0.08;
    this.sleeve.set(shoulder, elbow, wrist, 1.7, (q) => k * (2.2 - q * 0.9 + 0.1 * Math.exp(-((q - 0.5) ** 2) * 60) + 0.035 * Math.sin(q * 60) * (0.4 + Math.exp(-((q - 0.5) ** 2) * 30))));
  }

  /** The face: eyes on the food, and a mouth that waters. */
  private look(dt: number, time: number, h: Thing, best: { x: number; y: number } | null, u: number, eats: boolean): void {
    const F = this.face, want = h.n === 1 ? h : eats && u < 0.38 ? { x: this.pinch.x, y: this.pinch.z } : best, k = Math.min(1, dt * 6), full = eats && u > 0.38, back = eats && this.caught !== "ball" ? ease(clamp((u - 0.58) / 0.07)) * (1 - clamp((u - 0.66) / 0.03)) : 0, spit = eats && this.caught !== "ball" ? clamp((u - 0.655) / 0.02) * clamp((0.85 - u) / 0.1) : 0;
    const tx = want ? want.x - F.position.x : 0, ty = want ? want.y - F.position.z : 9, yaw = clamp(Math.atan2(tx, ty), -0.75, 0.75), pitch = 0.42 - Math.min(0.24, ty * 0.012); this.gaze.x += (yaw - this.gaze.x) * k; this.gaze.y += (pitch - this.gaze.y) * k; this.gaze.z += ((h.n === 1 ? 1 : 0) - this.gaze.z) * k; const wants = this.gaze.z;
    this.blink -= dt; if (this.blink < -0.12) this.blink = 1.5 + Math.random() * 3.5;
    const munch = this.chew ? Math.sin(time * 15) : 0;
    F.rotation.set(0.1 + wants * 0.1 - back * 0.35 + spit * 0.3 + munch * 0.025, this.gaze.x * 0.45 + this.sad * Math.sin(time * 3.4) * 0.28, Math.sin(time * 0.8) * 0.03); F.position.y = 0.75 + Math.sin(time * 1.3) * 0.1 + this.high * 1.5 + munch * 0.07 - this.sad * 0.5; F.position.z = this.back - 2.4 + this.high * 0.6 + back * -0.7 + spit * 0.9;
    this.eyes.forEach((e, i) => { e.children[1].rotation.set(this.gaze.y, this.gaze.x * 0.75, 0); const lid = e.children[2], wide = this.blink < 0 ? 0 : full && !spit ? 0.55 : this.sad ? 0.62 : 1; lid.rotation.x = -1.15 * wide - wants * 0.35 - spit * 0.3; lid.position.z = wide ? -0.42 : 0.05; this.brows[i].rotation.z = (i ? 1 : -1) * (1.42 - wants * 0.25 + this.sad * 0.45); this.brows[i].position.y = 2.7 + (wants + spit) * 0.5; });
    const open = spit > 0 ? 1.35 : this.chew ? 0.3 + 0.3 * Math.abs(munch) : eats && u > 0.18 && u < 0.4 ? 1.5 : 0.26 + wants * 0.7; this.open += (open - this.open) * Math.min(1, dt * 22); const w = this.chew && this.caught !== "ball" ? Math.max(this.open, 0.85) : this.open;
    this.lips.scale.set(1.2 + Math.max(0, w - 0.9) * 0.35, w, 0.9); this.lips.position.y = -2.6 - w * 0.6; this.tongue.position.set(Math.sin(time * 2.2) * 0.8 * wants, -2.75 - w * 0.75, 3.45); this.tongue.visible = wants > 0.3 && !eats;
    const puff = full && u < 0.66 ? 1.2 + munch * 0.12 : 1; this.cheeks.forEach((o, i) => { const q = o.scale.x / 1.35 + (puff - o.scale.x / 1.35) * Math.min(1, dt * 14); o.scale.set(1.35 * q, 1.15 * q, 0.9 * q); o.position.x = (i ? 1 : -1) * (2.35 + (q - 1) * 1.6); });
    F.updateMatrixWorld(); F.localToWorld(this.mouth.set(0, this.lips.position.y, 3.9));
  }
}
const UP = V(0, 1, 0);

/** Rows of small V's, as in a jumper that somebody's mother made. */
function knit(g: CanvasRenderingContext2D, s: number): void {
  g.fillStyle = "#7a1f1a"; g.fillRect(0, 0, s, s); const n = 4, w = s / n; g.lineCap = "round";
  for (let i = -1; i <= n; i++) for (let j = -1; j <= n; j++) for (const d of [-1, 1]) { const x = (i + 0.5) * w + d * w * 0.23, y = (j + 0.5) * w; for (const [c, k] of [["#a5342a", 0.36], ["#c84a3a", 0.2], ["#dc6450", 0.07]] as const) { g.strokeStyle = c; g.lineWidth = w * k; g.beginPath(); g.moveTo(x + d * w * 0.1, y - w * 0.36); g.lineTo(x - d * w * 0.1, y + w * 0.36); g.stroke(); } }
}
/** Herringbone in green and grey. */
function tweed(g: CanvasRenderingContext2D, s: number): void {
  g.fillStyle = "#44584e"; g.fillRect(0, 0, s, s); const n = 4, w = s / n; g.lineCap = "butt";
  for (let i = 0; i < n; i++) for (let j = -2; j < n * 2 + 2; j++) { const x = i * w, y = (j * w) / 2, d = i % 2 ? 1 : -1; g.strokeStyle = j % 2 ? "#6e8272" : "#2e3d3a"; g.lineWidth = w * 0.2; g.beginPath(); g.moveTo(x, y - (d * w) / 4); g.lineTo(x + w, y + (d * w) / 4); g.stroke(); }
  for (let i = 0; i < 40; i++) { g.fillStyle = ["#c98a4a", "#8fa08a", "#26322f"][i % 3]; g.globalAlpha = 0.5; g.fillRect(((i * 37.7) % 1) * s + ((i * 53) % s), (i * 29) % s, 2, 2); } g.globalAlpha = 1;
}
