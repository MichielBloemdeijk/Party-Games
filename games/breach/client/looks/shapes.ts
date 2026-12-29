import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software, solid } from "../../../../core/client/device.ts";
import { bevel } from "../../../../core/client/surface.ts";
import type { BUILT } from "../../cave.ts";
import type { Gear } from "../../spec.ts";
import { patch } from "../../../../core/client/shade.ts";
import { bake, stuff } from "../bake.ts";
import type { Cut } from "../rock.ts";

/** A phone or tablet. */
export const small = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
/** Simpler shapes, for devices that are not that fast. */
export const simple = software || small;

/** A number from 0 to 1 that belongs to this one. */
export const some = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };
// Shared by everything, so never disposed. Beads are for things that there are hundreds of.
const q = simple ? 0.7 : 1, n = (v: number) => Math.round(v * q);
export const box = new THREE.BoxGeometry(1, 1, 1), ball = new THREE.SphereGeometry(1, n(18), n(12)), can = new THREE.CylinderGeometry(1, 1, 1, n(14)), cone = new THREE.ConeGeometry(1, 1, 8), bead = new THREE.SphereGeometry(1, 9, 6), gemShape = new THREE.OctahedronGeometry(1);
/** A box with slanted edges, that catch the light. */
export const block = bevel(1, 1, 1, 0.09), slab = bevel(1, 1, 1, 0.2);
/** Lies along z, so that the sawn end faces the camera. */
export const log = new THREE.CylinderGeometry(1, 1, 1, 12).rotateX(Math.PI / 2);
/** An old trunk along z: bark with grooves in it, and sawn ends with rings and a crack. With colours of its own. */
export const trunk = (() => {
  const at: number[] = [], color: number[] = [], index: number[] = [], S = simple ? 8 : 12, groove = (k: number, z: number) => 1 - (k % 2 ? 0.1 : 0) + (some(k % S * 3.7 + z * 9) - 0.5) * 0.09, add = (x: number, y: number, z: number, c: [number, number, number]) => { at.push(x, y, z); color.push(...c); return at.length / 3 - 1; };
  const L = [-0.5, 0.06, 0.5], rows = L.map((z, n) => Array.from({ length: S }, (_, k) => { const a = k / S * Math.PI * 2, r = groove(k, n), b = k % 2 ? 0.5 : 0.95 + some(k + n * 5) * 0.4; return add(Math.cos(a) * r, Math.sin(a) * r, z + (n === 1 ? (some(k + n) - 0.5) * 0.1 : 0), [b, b, b]); }));
  for (let n = 0; n < 2; n++) for (let k = 0; k < S; k++) { const a = rows[n][k], b = rows[n][(k + 1) % S], c = rows[n + 1][k], d = rows[n + 1][(k + 1) % S]; index.push(a, b, c, b, d, c); }
  for (const s of [-1, 1]) {
    const ring = (r: number, c: [number, number, number], out: number) => Array.from({ length: S }, (_, k) => { const a = k / S * Math.PI * 2, g = r * groove(k, s < 0 ? 0 : 2); return add(Math.cos(a) * g, Math.sin(a) * g, s * (0.5 + out), c); });
    const light: [number, number, number] = [2.5, 2.05, 1.55], dark: [number, number, number] = [1.3, 1, 0.72], rings = [ring(1, [0.7, 0.62, 0.55], 0), ring(0.88, light, 0.004), ring(0.62, light, 0.006), ring(0.54, dark, 0.006), ring(0.46, light, 0.006)], mid = add(0, 0, s * 0.508, dark);
    const face = (a: number, b: number, c: number) => (s > 0 ? index.push(a, b, c) : index.push(a, c, b));
    for (let n = 0; n + 1 < rings.length; n++) for (let k = 0; k < S; k++) { const l = (k + 1) % S; face(rings[n][k], rings[n][l], rings[n + 1][k]); face(rings[n][l], rings[n + 1][l], rings[n + 1][k]); }
    const last = rings[rings.length - 1]; for (let k = 0; k < S; k++) face(last[k], last[(k + 1) % S], mid);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
})();
export const dome = new THREE.SphereGeometry(1, n(18), 8, 0, Math.PI * 2, 0, Math.PI / 2), hoop = new THREE.TorusGeometry(1, 0.22, 8, n(22)).rotateX(Math.PI / 2);
/** Thick at the top and pointed at the bottom, like a beard. From y = 0 down to -1. */
export const drop = new THREE.LatheGeometry([[0, 0.02], [0.32, -0.02], [0.5, -0.16], [0.52, -0.32], [0.42, -0.55], [0.24, -0.78], [0.08, -0.95], [0, -1]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), n(12));
// There are many of these, and they are small: few triangles.
/** A rough lump of rock: a ball with flat sides knocked off it. */
export const boulder = (() => { const g = new THREE.IcosahedronGeometry(1, software ? 0 : 1), P = g.attributes.position, v = new THREE.Vector3(), sides = [[0.9, 0.3, 0.2, 0.74], [-0.6, 0.7, 0.3, 0.7], [0.1, 0.95, -0.2, 0.68], [-0.3, -0.2, 0.93, 0.76], [0.3, 0.1, -0.95, 0.72], [-0.92, -0.3, -0.2, 0.78], [0.5, -0.7, 0.5, 0.74]].map(([x, y, z, d]) => ({ n: new THREE.Vector3(x, y, z).normalize(), d })); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); for (const s of sides) { const over = v.dot(s.n) - s.d; if (over > 0) v.addScaledVector(s.n, -over); } P.setXYZ(i, v.x * 1.18, v.y * 1.18, v.z * 1.18); } g.computeVertexNormals(); return g; })();
export const rib = new THREE.TorusGeometry(1, 0.24, 4, 9, Math.PI).rotateY(Math.PI / 2), bit = new THREE.SphereGeometry(1, 6, 4), stick = new THREE.CylinderGeometry(1, 1, 1, 5), cap = new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2);

export const TAU = Math.PI * 2;
export type Three = [number, number, number];
export type Lit = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
export function mesh(to: THREE.Object3D, geo: THREE.BufferGeometry, color: string, at: Three, size: Three, o: THREE.MeshStandardMaterialParameters = {}, turn: Three = [0, 0, 0]): Lit {
  const m = new THREE.Mesh(geo, solid({ color, roughness: 0.75, ...o }) as THREE.MeshStandardMaterial);
  m.position.set(...at);
  m.rotation.set(...turn);
  m.scale.set(...size);
  m.castShadow = m.receiveShadow = true;
  to.add(m);
  return m;
}
/** Gives light by itself. */
export const glow = (color: string, much = 1): THREE.MeshStandardMaterialParameters => ({ emissive: color, emissiveIntensity: much });
export function trash(o: THREE.Object3D): void { o.traverse((m) => { if (m instanceof THREE.Points || m.userData.own) (m as THREE.Mesh).geometry.dispose(); if ((m instanceof THREE.Mesh || m instanceof THREE.Points) && !(m.material as THREE.Material).userData.shared) (m.material as THREE.Material).dispose(); }); o.removeFromParent(); }

/** One shape out of several, each with its own colour, for things that there are many of. */
export function join(...parts: [geo: THREE.BufferGeometry, color: string, at: Three, size: Three, turn?: Three][]): THREE.BufferGeometry {
  return mergeGeometries(parts.map(([geo, color, at, size, turn = [0, 0, 0]]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(), c = new THREE.Color(color), n = g.attributes.position.count, colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    for (const k of Object.keys(g.attributes)) if (!["position", "normal"].includes(k)) g.deleteAttribute(k);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
  }))!;
}
/** A shape for hundreds of the same, out of what `make` adds. White parts take the colour that each of them gets. */
export function many(make: (g: THREE.Group) => void): THREE.BufferGeometry { const g = new THREE.Group(); make(g); const out = bake(g); trash(g); return out; }

/** Marks a part of a building that moves by itself, so that it is not melted together with the rest. */
export const moves = <T extends THREE.Object3D>(o: T): T => { o.name = "moves"; return o; };
/** Makes few meshes out of many: one for everything that stands still, and one for every part that moves. */
export function melt(o: THREE.Object3D, material: THREE.Material): void {
  const loose: THREE.Object3D[] = [];
  for (const c of [...o.children]) if (c.name === "moves") { loose.push(c); o.remove(c); }
  const at = o.position.clone(), turn = o.rotation.clone(), size = o.scale.clone(), parent = o.parent;
  parent?.remove(o); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1);
  const shape = o.children.length || o instanceof THREE.Mesh ? bake(o) : null;
  for (const c of [...o.children]) { o.remove(c); c.traverse((m) => { if (m instanceof THREE.Mesh) (m.material as THREE.Material).dispose(); }); }
  if (shape) { const m = o instanceof THREE.Mesh ? o : new THREE.Mesh(); m.geometry = shape; if (o instanceof THREE.Mesh) (m.material as THREE.Material).dispose(); m.material = material; m.castShadow = m.receiveShadow = true; m.userData.own = true; if (m !== o) o.add(m); }
  o.position.copy(at); o.rotation.copy(turn); o.scale.copy(size); parent?.add(o);
  for (const c of loose) { o.add(c); melt(c, material); }
}

// ---------------------------------------------------------------- what a skin draws

export interface Block {
  i: number;
  /** The middle of the block, and how high it is. A block that is half gone is lower. */
  x: number; y: number; high: number;
  /** A name in content.blocks. */
  kind: string;
  /** The colour of the rock here, and the colour of what is in it. */
  rock: THREE.Color; color: string;
  /** Which sides are open: +x, +y, -x, -y. */
  open: [boolean, boolean, boolean, boolean];
  /** This colour, darker where nobody can come. */
  shade(color: string, much?: number): THREE.Color;
}
export type Put = (shape: string, color: THREE.Color, x: number, up: number, y: number, sx: number, sy: number, sz: number, rx?: number, ry?: number, rz?: number) => void;
export type Building = keyof typeof BUILT;
/** A light that something gives: from the middle, how far it reaches, and how much it flickers. */
export interface Shine { color: string; r: number; power: number; flicker?: number; dx?: number; dy?: number }

export interface Look {
  /** Things that there are many of. */
  shapes: Record<string, () => THREE.BufferGeometry>;
  /** How the rock is cut. */
  cut: Cut;
  /** How much of each block is that stuff instead of rock, and how much light that gives. */
  ore: Record<string, [much: number, glow: number]>;
  /** What sticks out of a block. */
  block(b: Block, put: Put): void;
  /** The light of a block with something in it. */
  shine: Partial<Record<string, Shine>>;
  character(coat: string, own: string): Rig;
  /** Adds a building around 0, 0. The core gets the first of its two by two blocks. May return how it moves. Something named "moves" is not melted together with the rest. */
  furnish(what: Building, g: THREE.Group, color: string, i: number): ((now: number) => void) | void;
  /** The light of a building, in the colour of the clan when it has none. */
  lights: Partial<Record<Building, Omit<Shine, "color"> & { color?: string }>>;
  /** Both fly along x. */
  arrow(g: THREE.Group, color: string): void;
  bomb(g: THREE.Group): void;
  /** One piece of the wall between the clans, 2 blocks thick (along x) and 2 long, with its foot at 0. `cracks` is what glows when it is about to fall. */
  wall(g: THREE.Group, n: number): void;
  wallLight: Shine;
  /** What stands in tunnels: a frame that keeps the roof up across a tunnel along x, a lamp on it, something that grows, and a loose stone. */
  decor: { frame: (g: THREE.Group) => void; lamp: Shine & { up: number }; plant: (g: THREE.Group) => void; plantLight: Shine; stone: (g: THREE.Group) => void; /** What the old railway is made of: wood, and metal. */ rail: [string, string] };
  /** The floor: its second colour, how bright its small stones are, and how much of it is wet. */
  floor: { second: string; stones: number; wet: number; kind: "dirt" | "ice" | "moon" };
  /** Whatever is around the map. */
  around?(w: number, h: number): THREE.Group;
}

// ---------------------------------------------------------------- characters

export type Worn = Record<Gear, number>;
/** The parts of a character who faces +x. Only looks: everybody is equally big for the rules. */
export interface Rig {
  body: THREE.Group; arm: THREE.Group; feet: THREE.Object3D[];
  pick: THREE.Object3D; sword: THREE.Object3D; bow: THREE.Object3D;
  /** What flies off when somebody is knocked out. A hat sits on it. */
  cap?: THREE.Object3D;
  head?: THREE.Object3D; other?: THREE.Object3D; bag?: THREE.Object3D;
  /** Shows the levels of the gear. */
  wear(p: Worn): void;
  /** How much they rock from side to side, and how high they step. */
  sway: number; hop: number;
}
const ease = (k: number) => 1 - (1 - k) ** 3, soft = (k: number) => k * k * (3 - 2 * k), TINY = 0.0001;
export interface Pose {
  /** There is rock right in front of them. */
  wall?: boolean; fighting: boolean; /** How full the bag is. */ bag: number; dashing: boolean; happy?: boolean; /** Moves without walking. */ still?: boolean }
export class Character {
  readonly obj = new THREE.Group();
  private make: () => Rig; private rig!: Rig; private skin: THREE.SkinnedMesh | null = null; private material: THREE.MeshStandardMaterial;
  private key = ""; private swings = -1; private swinging = 9; private walked = 0; private flash = 0; private age = 0; private pace = 0; private squash = 0; private lag = 0; private turned = NaN; private full = 0; private side = 1; private lean = 0;
  private shoulder = 0;
  x = NaN; y = 0;

  /** How they are when something hits them: a tint on the skin and a bright edge, in the colour of who did it. */
  private struck = { hurtColor: { value: new THREE.Color() }, hurt: { value: 0 }, safe: { value: 0 } };
  private blocked = 0;
  private shoved = 0; private shoveX = 0; private shoveY = 0; private behind: THREE.SkinnedMesh | null = null;

  constructor(make: () => Rig, private size = 1.5) {
    this.make = make;
    this.material = patch(stuff(1.1, 0.4), { key: "struck", uniforms: this.struck, head: "uniform vec3 hurtColor; uniform float hurt; uniform float safe;", end: "float rim_ = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.6); outgoingLight = mix(outgoingLight, outgoingLight * vec3(1.15, .62, .5) + vec3(.1, .02, 0.), min(.7, hurt)) + hurtColor * rim_ * hurt * .8; outgoingLight = mix(outgoingLight, outgoingLight * .75 + vec3(.3, .36, .4), min(1., safe) * .3) + vec3(.8, .95, 1.) * rim_ * safe * 1.3;" });
  }
  private seen = { value: new THREE.Color() };
  /** The edge of their body, with a few dots in it, through whatever they are behind. Only for yourself, or you see everybody. */
  outline(color: THREE.ColorRepresentation, much: number): void {
    if (software || !this.skin) return;
    if (!this.behind) {
      // Custom blending keeps it among the solid things, so that it can come between the mountain and the body.
      const m = patch(new THREE.MeshStandardMaterial({ depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false, blending: THREE.CustomBlending, opacity: 0.001 }), { key: "behind", uniforms: { seen: this.seen }, head: "uniform vec3 seen;", end: "float edge_ = pow(1. - saturate(abs(dot(normal, normalize(vViewPosition)))), 1.7); vec2 g_ = mod(gl_FragCoord.xy, 6.) - 3.; diffuseColor.a = opacity * max(min(1., edge_ * 1.25), .5 * step(dot(g_, g_), 2.6)); outgoingLight = seen;" });
      // Drawn after the mountain and before the body itself, so that only the mountain can be in front of it.
      const b = this.behind = new THREE.SkinnedMesh(this.skin.geometry, m); b.frustumCulled = false; b.renderOrder = 1; this.skin.renderOrder = 2; b.bind(this.skin.skeleton, this.skin.bindMatrix); this.obj.add(b);
    }
    const m = this.behind.material as THREE.MeshStandardMaterial; this.seen.value.set(color); m.opacity += (much - m.opacity) * 0.15; this.behind.visible = m.opacity > 0.03;
  }
  /** Another look means that everything is melted together again. */
  private build(p: Worn): void {
    this.skin?.geometry.dispose(); this.skin?.removeFromParent(); this.skin?.skeleton.dispose(); (this.behind?.material as THREE.Material | undefined)?.dispose(); this.behind = null;
    this.obj.clear();
    const R = this.rig = this.make();
    R.wear(p); R.body.add(R.arm, R.bow); this.obj.add(R.body, ...R.feet);
    this.obj.position.set(0, 0, 0); this.obj.rotation.set(0, 0, 0); this.obj.scale.setScalar(1);
    for (const o of [R.pick, R.sword, R.bow]) o.visible = true;
    const bones = [this.obj, R.body, R.arm, R.pick, R.sword, R.bow, ...R.feet, ...[R.head, R.other, R.bag, R.cap].filter((o) => !!o)] as THREE.Object3D[], shape = bake(this.obj, bones);
    // The small shapes did their work. Only the bones stay.
    this.obj.traverse((o) => { if (o instanceof THREE.Mesh) { (o.material as THREE.Material).dispose(); if (!bones.includes(o)) o.visible = false; else o.geometry = NOTHING; } });
    const dead: THREE.Object3D[] = []; this.obj.traverse((o) => { if (o instanceof THREE.Mesh && !bones.includes(o)) dead.push(o); }); for (const o of dead) o.removeFromParent();
    const s = this.skin = new THREE.SkinnedMesh(shape, this.material);
    s.castShadow = s.receiveShadow = true; s.frustumCulled = false; this.obj.add(s);
    s.bind(new THREE.Skeleton(bones as THREE.Bone[], bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  }
  /** The tool comes down now. The news that it hit something can be earlier than the news that somebody swung. */
  strike(): void { this.swinging = 0; this.side = -this.side; }
  /** Something hits them, from this side. They stagger away from it. */
  hit(color: THREE.ColorRepresentation = "#ffd9a0", dx = 0, dy = 0): void { this.flash = 0.2; this.squash = 0.8; this.struck.hurtColor.value.set(color); if (dx || dy) { this.shoved = 1; this.shoveX = dx; this.shoveY = dy; } }
  /** Can't be hurt: the whole body glows this much, 0..1. */
  safe(much: number): void { this.struck.safe.value = much * (0.85 + 0.15 * Math.sin(this.age * 9)) + this.blocked; }
  /** A blow bounces off: the glow flares up, and they stand firm. */
  block(): void { this.blocked = 1; }
  /** Nothing in their hands, for a picture. */
  empty(): void { const R = this.rig; for (const o of [R.pick, R.sword, R.bow]) o.scale.setScalar(TINY); R.arm.rotation.z = -1.3; if (R.other) R.other.rotation.z = -1.3; }
  /** Knocked out: they let go of everything, and lose their helmet. From here on somebody else moves them. */
  limp(): void { const R = this.rig; for (const o of [R.pick, R.sword, R.bow, R.bag, R.cap]) o?.scale.setScalar(TINY); this.struck.hurt.value = this.struck.safe.value = 0; if (this.behind) this.behind.visible = false; this.obj.scale.setScalar(this.size); this.obj.rotation.set(0, -this.turned, 0); R.body.rotation.set(0, 0, 0); R.body.position.set(0, 0, 0); if (R.head) R.head.rotation.set(0, 0, 0.2); }
  /** Arms and legs that go everywhere, and lie still in the end. */
  flail(t: number): void { const R = this.rig, k = Math.max(0, 1 - t / 1.1), w = Math.sin(t * 27) * k; R.arm.rotation.set(0.5 * k, 0.4, 1.2 + w * 1.1); R.other?.rotation.set(-0.5 * k, -0.4, 1.2 - w * 1.1); R.feet.forEach((f, i) => { f.position.x = 0.03 + (i ? w : -w) * 0.2; f.position.y = 0.08 + (1 - k) * 0.03; }); }
  /** Is there already, without popping up. */
  grown(): void { this.age = 5; }
  /** Pops up out of nothing, for somebody who comes back. */
  rise(): void { this.age = 0; }
  update(p: Worn & { swings: number }, x: number, y: number, aim: number, o: Pose, dt: number): void {
    const key = `${p.pick}${p.sword}${p.bow}${p.armour}`;
    if (key !== this.key) { const first = !this.key; this.key = key; this.build(p); if (!first) this.squash = -1.2; }
    const R = this.rig, moved = Number.isNaN(this.x) ? 0 : Math.hypot(x - this.x, y - this.y), step = dt > 0 && !o.still ? Math.min(1, moved / Math.max(dt, 0.001) / 3.2) : 0;
    this.age += dt; this.walked += moved < 1 && !o.still ? moved : 0; this.pace += (step - this.pace) * (1 - Math.exp(-dt * 16));
    if (p.swings !== this.swings) { if (this.swings >= 0 && this.swinging > 0.16) this.strike(); this.swings = p.swings; }
    this.swinging += dt; this.flash -= dt; this.blocked *= Math.exp(-dt * 10); this.squash *= Math.exp(-dt * 9);
    const spin = Number.isNaN(this.turned) ? 0 : Math.atan2(Math.sin(aim - this.turned), Math.cos(aim - this.turned)); this.turned = Number.isNaN(this.turned) ? aim : this.turned + spin * (1 - Math.exp(-dt * 26));
    this.lag += (Math.max(-0.7, Math.min(0.7, spin * 1.3)) - this.lag) * (1 - Math.exp(-dt * 12)); this.full += (o.bag - this.full) * (1 - Math.exp(-dt * 7));
    this.x = x; this.y = y;
    // Up with a little too much, and then right.
    const born = Math.min(1, this.age / 0.4), pop = born < 1 ? 1 + 2.2 * (born - 1) ** 3 + 1.2 * (born - 1) ** 2 : 1, breath = Math.sin(this.age * 2.6) * 0.012 * (1 - this.pace), q = this.squash * 0.16 * Math.cos((1 - Math.abs(this.squash)) * 9);
    this.obj.position.set(x, 0, y); this.obj.rotation.set(0, -this.turned, 0); this.obj.scale.set(this.size * pop * (1 + q - breath), this.size * pop * (1 - q + breath * 1.5), this.size * pop * (1 + q - breath));

    const t = this.walked * 5.6, walk = Math.sin(t) * this.pace, up = Math.abs(Math.cos(t)) * this.pace;
    this.lean += ((o.dashing ? 0.55 : this.pace * 0.1) - this.lean) * (1 - Math.exp(-dt * 18));
    // A swing is felt when it lands, so it starts at the end: down, stuck for a moment, and slowly up again.
    const s = this.swinging, DOWN = 0.032, STUCK = 0.12, BACK = 0.3, REST = 0.62;
    let lift: number, twist: number;
    if (s < DOWN) { const k = (s / DOWN) ** 2; lift = 1 - k; twist = 1 - k * 2; }
    else if (s < STUCK) { lift = 0.05 * Math.sin((s - DOWN) * 90); twist = -1; }
    else if (s < BACK) { const k = soft((s - STUCK) / (BACK - STUCK)); lift = k; twist = -1 + k * 2; }
    else { const k = ease(Math.min(1, Math.max(0, (s - BACK - 0.08) / (REST - BACK)))); lift = 1 - k * 0.72; twist = 1 - k; }
    const busy = s < REST ? 1 : 0, chop = o.fighting ? 0 : 1;
    R.arm.rotation.set(0, 0, 0);
    if (chop) { R.arm.rotation.z = -0.62 + lift * 2.35; R.arm.rotation.y = 0.28 + twist * 0.1 * busy; }
    else { R.arm.rotation.y = 0.25 + this.side * twist * 1.45 * busy + (1 - busy) * -0.2; R.arm.rotation.z = -0.1 + (1 - busy) * 0.45 + lift * 0.15; }
    // In front of a wall the pickaxe rests on the shoulder, or its head would be in the rock.
    this.shoulder += ((o.wall && !busy && !o.fighting ? 1 : 0) - this.shoulder) * (1 - Math.exp(-dt * 14)); R.arm.rotation.z += this.shoulder * 1.15; R.arm.rotation.y -= this.shoulder * 0.5;
    R.sword.rotation.z = o.fighting && busy ? -1.25 : -0.35;
    if (o.happy) { R.arm.rotation.z = 1.9 + Math.sin(this.age * 11) * 0.35; R.arm.rotation.y = 0; }
    if (R.other) R.other.rotation.z = o.happy ? 1.9 + Math.sin(this.age * 11 + 2) * 0.35 : chop && busy ? -0.5 + lift * 1.9 : -0.5 - walk * 0.75;
    R.body.position.y = up * R.hop - (busy && s > DOWN && s < BACK ? 0.07 * (1 - lift) : 0) + (o.happy ? Math.abs(Math.sin(this.age * 8)) * 0.2 : 0);
    R.body.rotation.set(walk * R.sway, busy * (chop ? -0.22 : -0.4 * this.side) * twist, -this.lean + busy * chop * (lift * 0.52 - 0.36)); R.body.position.x = busy * chop * (0.1 - lift * 0.17);
    if (R.head) R.head.rotation.set(-walk * R.sway * 0.6, this.lag * -0.7, 0.1 + busy * chop * (0.02 - lift * 0.2) + Math.sin(this.age * 1.3) * 0.03 * (1 - this.pace));
    if (R.bag) { R.bag.scale.setScalar(0.72 + this.full * 0.62); R.bag.rotation.x = -walk * 0.1; }
    R.feet.forEach((f, i) => { const w = i ? walk : -walk; f.position.x = 0.03 + w * 0.17; f.position.y = 0.08 + Math.max(0, Math.cos(t + (i ? Math.PI : 0))) * this.pace * 0.11 + R.body.position.y * (o.happy ? 0.8 : 0); });
    R.pick.scale.setScalar(o.fighting ? TINY : 1); R.sword.scale.setScalar(o.fighting ? 1 : TINY); R.bow.scale.setScalar(p.bow > 0 ? 1 : TINY);
    this.struck.hurt.value = Math.max(0, this.flash / 0.2) ** 2;
    // A shove: thrown back with the arms out, and up again.
    if (this.shoved > 0.01) {
      this.shoved *= Math.exp(-dt * 6.5); const k = this.shoved, c = Math.cos(this.turned), s_ = Math.sin(this.turned), fx = this.shoveX * c + this.shoveY * s_, fz = -this.shoveX * s_ + this.shoveY * c;
      R.body.rotation.z -= fx * k * 0.85; R.body.rotation.x += fz * k * 0.75; R.body.position.y += Math.sin(Math.min(1, (1 - k) * 2.2) * Math.PI) * 0.12 * k;
      R.arm.rotation.z += k * 1.1; if (R.other) R.other.rotation.z += k * 1.5; if (R.head) R.head.rotation.z += fx * k * 0.5;
      R.feet.forEach((f, i) => { f.position.x += fx * k * 0.12 * (i ? 1 : -0.6); f.position.y += k * 0.06 * i; });
    }
  }
  /** Where the end of the tool is, for sparks and light. */
  dispose(): void { (this.behind?.material as THREE.Material | undefined)?.dispose(); this.skin?.geometry.dispose(); this.skin?.skeleton.dispose(); this.material.dispose(); this.obj.removeFromParent(); }
}
const NOTHING = new THREE.BufferGeometry();

// ---------------------------------------------------------------- what every skin has

/** A keg of powder: red, so that everybody knows what it does. It stands with its foot at 0. */
export function keg(g: THREE.Group): void {
  const wood = { roughness: 0.6 }, iron = { metalness: 0.75, roughness: 0.4 };
  mesh(g, can, "#c23a26", [0, 0.36, 0], [0.3, 0.7, 0.3], wood); mesh(g, can, "#d94a30", [0, 0.36, 0], [0.335, 0.34, 0.335], wood);
  for (const y of [0.12, 0.6]) mesh(g, can, "#4a5063", [0, y, 0], [0.335, 0.07, 0.335], iron);
  mesh(g, can, "#8a2a1c", [0, 0.715, 0], [0.26, 0.02, 0.26], wood); mesh(g, can, "#4a5063", [0, 0.74, 0], [0.07, 0.05, 0.07], iron);
  mesh(g, can, "#f3e2c0", [0.02, 0.82, 0], [0.022, 0.16, 0.022], {}, [0, 0, -0.35]); mesh(g, bead, "#ffd24a", [0.05, 0.9, 0], [0.045, 0.045, 0.045], glow("#ff8a1f", 3));
  // A flame on its belly, on two sides.
  for (const s of [-1, 1]) { mesh(g, box, "#ffd23f", [0, 0.36, s * 0.327], [0.24, 0.24, 0.03], { ...glow("#ff9a1f", 0.7), roughness: 0.6 }, [0, 0, Math.PI / 4]); mesh(g, box, "#2a1512", [0, 0.36, s * 0.337], [0.13, 0.13, 0.03], wood, [0, 0, Math.PI / 4]); }
}
/** What fell out of somebody's bag. */
export function sack(g: THREE.Group, gem: string, ore: string): void {
  const cloth = { roughness: 0.95 };
  mesh(g, bead, "#b98a54", [0, 0.17, 0], [0.27, 0.2, 0.25], cloth); mesh(g, can, "#b98a54", [0.03, 0.34, 0], [0.13, 0.12, 0.13], cloth); mesh(g, can, "#6b4526", [0.03, 0.31, 0], [0.145, 0.04, 0.145], cloth); mesh(g, cone, "#c99a63", [0.04, 0.4, 0], [0.19, 0.14, 0.19], cloth, [Math.PI, 0, 0]);
  mesh(g, gemShape, gem, [0.3, 0.09, 0.12], [0.1, 0.13, 0.1], glow(gem, 1), [0.5, 0.3, 0.9]); mesh(g, block, ore, [-0.24, 0.07, 0.2], [0.15, 0.13, 0.14], { metalness: 0.5, roughness: 0.4 }, [0.3, 0.7, 0.2]); mesh(g, gemShape, gem, [0.05, 0.46, 0], [0.09, 0.12, 0.09], glow(gem, 1), [0.2, 0, 0.4]);
}
const old = { roughness: 0.75 };
/** What lies in the rock since long before anybody dug here. Flat on y = 0, about as big as a block. */
export const FOSSILS: ((g: THREE.Group) => void)[] = [
  // A curled shell.
  (g) => { for (let n = 0; n < 17; n++) { const a = n * 0.56, r = 0.04 + n * 0.0215, w = 0.035 + n * 0.0068; mesh(g, bit, "#ffffff", [Math.cos(a) * r, 0.02 + w * 0.2, Math.sin(a) * r], [w * 1.3, w, w * 0.72], old, [0, -a, 0]); } },
  // A big fish.
  (g) => {
    for (let n = 0; n < 8; n++) mesh(g, bit, "#ffffff", [-0.42 + n * 0.115, 0.03, Math.sin(n * 0.5) * 0.05], [0.055, 0.05, 0.05], old);
    for (let n = 0; n < 6; n++) for (const s of [-1, 1]) { const l = 0.26 - Math.abs(n - 3.2) * 0.04; mesh(g, stick, "#ffffff", [-0.25 + n * 0.115 - l * 0.3, 0.02, s * l * 0.55 + 0.03], [0.02, l, 0.02], old, [Math.PI / 2, 0, s * 0.55]); }
    mesh(g, bit, "#ffffff", [0.56, 0.05, -0.02], [0.17, 0.1, 0.13], old); mesh(g, bit, "#141010", [0.58, 0.12, 0.0], [0.045, 0.04, 0.045]); for (const s of [-1, 1]) mesh(g, stick, "#ffffff", [-0.55, 0.02, s * 0.11], [0.025, 0.28, 0.025], old, [Math.PI / 2, 0, s * 0.8]);
  },
  // The skull of something with horns.
  (g) => {
    mesh(g, bit, "#ffffff", [0, 0.06, -0.08], [0.24, 0.16, 0.22], old); mesh(g, bit, "#ffffff", [0, 0.05, 0.2], [0.14, 0.12, 0.24], old); for (const s of [-1, 1]) { mesh(g, bit, "#120e0e", [s * 0.115, 0.17, -0.02], [0.065, 0.05, 0.075]); mesh(g, bit, "#120e0e", [s * 0.045, 0.14, 0.36], [0.025, 0.03, 0.04]); for (let n = 0; n < 5; n++) mesh(g, bit, "#ffffff", [s * (0.24 + n * 0.085), 0.05, -0.16 - n * n * 0.022], [0.075, 0.062 - n * 0.009, 0.062 - n * 0.009], old, [0, s * n * 0.22, 0]); }
  },
  // A creature with many legs.
  (g) => {
    for (let n = 0; n < 9; n++) { const w = 0.25 * Math.sqrt(1 - (n / 10) ** 2); mesh(g, bit, "#ffffff", [0, 0.03, -0.16 + n * 0.066], [w, 0.065, 0.045], old); mesh(g, bit, "#ffffff", [0, 0.075, -0.16 + n * 0.066], [0.075, 0.05, 0.042], old); }
    mesh(g, bit, "#ffffff", [0, 0.03, -0.26], [0.29, 0.09, 0.15], old); for (const s of [-1, 1]) { mesh(g, bit, "#1b1514", [s * 0.13, 0.11, -0.27], [0.045, 0.03, 0.035]); mesh(g, stick, "#ffffff", [s * 0.17, 0.02, -0.48], [0.012, 0.3, 0.012], old, [Math.PI / 2, 0, s * 0.4]); }
  },
  // A leaf.
  (g) => { mesh(g, stick, "#ffffff", [0, 0.01, 0.02], [0.02, 1.05, 0.02], old, [Math.PI / 2, 0, 0]); for (let n = 0; n < 9; n++) for (const s of [-1, 1]) { const l = 0.31 - n * 0.028; mesh(g, bit, "#ffffff", [s * l * 0.52, 0.01, 0.36 - n * 0.1 - l * 0.22], [l * 0.52, 0.025, 0.036], old, [0, s * 0.42, 0]); } },
];
