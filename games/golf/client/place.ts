import * as THREE from "three";
import { Clay } from "../../../core/client/clay.ts";
import type { Grade } from "../../../core/client/film.ts";
import type { Lamps, Look } from "../../../core/client/light.ts";
import { dice, rocks, scatter, trees, type PlantSpot, type TreeColors, type TreeKind, type TreeSpot } from "../../../core/client/nature.ts";
import type { Hole, Mill, Point, Post, Slider } from "../course.ts";
import { outward, within, type Fields } from "./fields.ts";
import type { GroundLook, LandLook } from "./ground.ts";
import type { KerbLook } from "./kerb.ts";

/** How high the land lies next to the hole, and the water in the hole. */
export const LAND = -0.16, WATER = -0.24;

/** Everything that makes a course look like a place. Each has a file in places/. */
export interface Place {
  /** Changes to the light of its mood, and to the film. */ look?: Partial<Look>; grade?: Partial<Grade>;
  ground: GroundLook; land: LandLook;
  /** The edge around the hole, and the same for thin walls when they are different. */ kerb: KerbLook; wall?: Pick<KerbLook, "colors" | "stripes" | "piece" | "gap" | "uneven">;
  /** A second edge on top of it, such as snow, moss or the teeth of a castle. */ cap?: KerbLook;
  /** What the kerb is made of. */ stuff?: "paint" | "plaster" | "metal" | "snow";
  water?: { shallow: string; deep: string; foam?: string; flow?: [number, number]; waves?: number };
  /** The sea lies all around, and the hole is an island. */ sea?: boolean; /** Other islands in that sea, where things can stand. */ isles?(h: Hole): Isle[];
  /** How high the land is, with `d` metres to the hole. At less than 5 it counts as flat. Not for a sea. */ high?(x: number, z: number, d: number): number;
  /** The top of a piece of nothing in the middle of the hole, and what stands on it: see `Yard.beds`. */ bed?: string;
  /** Colours of pipes, the first pipe has the first one. */ pipes?: string[];
  /** What stands still in the way of a ball: draw it around 0, 0 and no wider than `p.r` below a height of 0.8. */ post?(c: Clay, p: Post, rnd: () => number): void;
  /** On top of a bumper, from the height `y`, no wider than `r`. */ bumper?(c: Clay, r: number, y: number): void; /** Its colours: the side and the top. */ bump?: [string, string];
  /** On top of a block that slides, from the height `y`. It is `w` by `d` metres, and `i` counts them. */ slider?(c: Clay, w: number, d: number, y: number, i: number, s: Slider): void; /** How high the block itself is. */ block?: number; /** The two colours of its stripes. */ stripes?: [string, string];
  /** One arm of a mill, along x from 0 to `long`, 0.16 thick to each side and below 0.75, and what turns on top of the middle. */ arm?(c: Clay, long: number, i: number, m: Mill): void; hub?(c: Clay, m: Mill): void;
  /** Everything around the hole. */
  dress(y: Yard): void;
}

/** An island `r` metres wide to each side. */
export interface Isle { x: number; z: number; r: number }

/** What a place gets to put its things in, and what it can ask about the hole. */
export class Yard {
  readonly rnd = dice(7);
  /** For everything that stands still and is small: it all melts into one shape. */
  readonly clay = new Clay();
  readonly ticks: ((t: number, dt: number) => void)[] = [];
  readonly hole: Hole; readonly root: THREE.Group; readonly fields: Fields; readonly look: Look;
  /** Lamps that light the floor, see `Lamps`. They are only there when a place uses them. */ readonly lamps: () => Lamps;
  private high: (x: number, z: number) => number;
  constructor(hole: Hole, root: THREE.Group, fields: Fields, look: Look, high: (x: number, z: number) => number, lamps: () => Lamps) { this.hole = hole; this.root = root; this.fields = fields; this.look = look; this.high = high; this.lamps = lamps; }

  /** The height of the land here. */
  y(x: number, z: number): number { return this.high(x, z); }
  /** Metres from the wall, below 0 on the hole itself. */
  out(x: number, z: number): number { return -this.fields.edge(x, z); }
  /**
   * May something this high and this wide (from its middle) stand here, without ever hiding a part of the hole?
   * The camera hangs above the hole and a little to the south, so what is high leans away from it: to the north, and to the side where it stands.
   */
  free(x: number, z: number, tall: number, r = 0.5): boolean {
    const { w, h } = this.hole; if (this.out(x, z) < r + 0.55) return false;
    // The camera is lowest and closest when it is about 15 metres high.
    const cam = Math.max(15, tall + 6), side = [clamp((x - w) / (cam - tall), 0.9), clamp(x / (cam - tall), 0.9)], up = [clamp((z - h) / (cam - tall) - 0.47, 1.15), Math.min(0, clamp(z / (cam - tall) - 0.47, 1.15))];
    for (const t of [0.35, 0.7, 1]) for (let i = 0; i <= 3; i++) for (let k = 0; k <= 3; k++) if (this.out(x + (side[0] + ((side[1] - side[0]) * i) / 3) * tall * t, z + (up[0] + ((up[1] - up[0]) * k) / 3) * tall * t) < r + 0.3) return false;
    return true;
  }
  /** Tries places around the hole until `count` of them are free, at least `apart` from each other and from `taken`. The closest to the hole come first when `near` is true. */
  spots(count: number, tall: number, r: number, o: { apart?: number; near?: boolean; from?: number; to?: number; seed?: number; ok?: (x: number, z: number) => boolean } = {}): { x: number; y: number; z: number }[] {
    const rnd = dice(o.seed ?? 5), { w, h } = this.hole, far = o.to ?? 20, tries: { x: number; z: number; d: number }[] = [], out: { x: number; y: number; z: number }[] = [];
    for (let i = 0; i < count * 14; i++) { const x = -far + rnd() * (w + far * 2), z = -far + rnd() * (h + far * 1.4), d = this.out(x, z); if (d > (o.from ?? 0.8) && d < far) tries.push({ x, z, d }); }
    if (o.near) tries.sort((a, b) => a.d - b.d);
    for (const p of tries) { if (out.length >= count) break; if (this.taken.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + r) || out.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < (o.apart ?? r * 2)) || (o.ok && !o.ok(p.x, p.z)) || !this.free(p.x, p.z, tall, r)) continue; out.push({ x: p.x, y: this.y(p.x, p.z), z: p.z }); }
    for (const p of out) this.taken.push({ x: p.x, z: p.z, r });
    return out;
  }
  /** Places on the edge around the hole, `step` metres apart and `out` metres away from the side that balls hit. `turn` is the way out. */
  along(step: number, out = 0.23, ok: (x: number, z: number) => boolean = () => true): { x: number; z: number; turn: number }[] {
    const all: { x: number; z: number; turn: number }[] = [];
    for (const ring of this.fields.rings) {
      const side = outward(ring), long = ring.map((a, i) => { const b = ring[(i + 1) % ring.length]; return Math.hypot(b.x - a.x, b.y - a.y); }), total = long.reduce((a, b) => a + b, 0), n = Math.max(3, Math.round(total / step)); let i = 0, gone = 0;
      for (let k = 0; k < n; k++) { const s = (k / n) * total; while (i < ring.length - 1 && gone + long[i] < s) gone += long[i++]; const j = (i + 1) % ring.length, u = (s - gone) / (long[i] || 1), a = ring[i], b = ring[j], ox = side[i].x + (side[j].x - side[i].x) * u, oy = side[i].y + (side[j].y - side[i].y) * u, x = a.x + (b.x - a.x) * u, z = a.y + (b.y - a.y) * u; if (ok(x, z)) all.push({ x: x + ox * out, z: z + oy * out, turn: Math.atan2(ox, oy) }); }
    }
    return all;
  }
  /** Places in the water of the hole, at least `r` from the bank and from each other. Things there float at the height `wet`, and stay low. */
  water(count: number, r: number, seed = 6): { x: number; z: number }[] {
    if (!this.fields.pools.length) return []; const rnd = dice(seed), { w, h } = this.hole, out: { x: number; z: number }[] = [];
    for (let i = 0; i < 400 && out.length < count; i++) { const x = rnd() * w, z = rnd() * h; if (this.fields.water(x, z) > r && this.fields.edge(x, z) > r && out.every((q) => Math.hypot(q.x - x, q.z - z) > r * 2)) out.push({ x, z }); }
    return out;
  }
  readonly wet = WATER;
  /** Keeps this place free of what comes later. */
  readonly taken: { x: number; z: number; r: number }[] = [];
  take(x: number, z: number, r: number): void { this.taken.push({ x, z, r }); }
  /** The first of these places (in the order that you like best) where something this large fits, and it is taken then. */
  find(list: readonly (readonly [x: number, z: number])[], tall: number, r: number): { x: number; y: number; z: number } | null {
    for (const [x, z] of list) if (this.free(x, z, tall, r) && !this.taken.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + r)) { this.take(x, z, r); return { x, y: this.y(x, z), z }; }
    return null;
  }
  /** Small plants close to the hole, for `grass` and `flowers`. `size` gets the metres from the wall, and gives 0 for none. */
  plants(each: number, size: (d: number, x: number, z: number, rnd: () => number) => number, seed = 3, far = 8): PlantSpot[] {
    const { w, h } = this.hole; return scatter(Math.round((w + far * 2) * (h + far * 2) * each), -far, -far, w + far, h + far, (x, z, rnd) => { const d = this.out(x, z); return d < 0.62 || rnd() < (d - 3.5) / (far - 3.5) || this.taken.some((q) => Math.hypot(q.x - x, q.z - z) < q.r * 0.8) ? 0 : size(d, x, z, rnd); }, seed).map((s) => ({ ...s, y: this.y(s.x, s.z) }));
  }
  /** The pieces of nothing in the middle of the hole, with the places on them where something small can stand. */
  beds(): { ring: Point[]; spots(count: number, r: number, seed?: number): Point[]; x: number; z: number }[] {
    const size = (r: Point[]) => r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]; return s + a.x * b.y - b.x * a.y; }, 0), all = this.fields.rings, most = all.reduce((a, b) => (Math.abs(size(b)) > Math.abs(size(a)) ? b : a), all[0]);
    return all.filter((r) => r !== most && Math.sign(size(r)) !== Math.sign(size(most))).map((ring) => {
      const xs = ring.map((p) => p.x), zs = ring.map((p) => p.y), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...zs), d = Math.max(...zs);
      return { ring, x: (a + b) / 2, z: (c + d) / 2, spots: (count: number, r: number, seed = 3) => { const rnd = dice(seed), out: Point[] = []; for (let i = 0; i < count * 20 && out.length < count; i++) { const p = { x: a + rnd() * (b - a), y: c + rnd() * (d - c) }; if (within(ring, p) && this.fields.edge(p.x, p.y) < -r - 0.4 && out.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > r * 1.7)) out.push(p); } return out; } };
    });
  }
  /** Trees, bushes and stones like in core/client/nature.ts. Their shapes are made once for a course, so that the next hole appears without a hitch. */
  trees(kind: TreeKind, spots: readonly TreeSpot[], colors: TreeColors = {}, fine = 0.4): void { this.grow(`${kind}${JSON.stringify(colors)}${fine}`, () => trees(kind, SEEDS, colors, fine), spots, 0.2, 0.25, 0.86); }
  rocks(spots: readonly TreeSpot[], color = "#9a9aa8", moss?: string): void { this.grow(`rocks${color}${moss}`, () => rocks(SEEDS, color, 4, moss), spots, 0.08, 0.1, 0.88); }
  private grow(key: string, make: () => THREE.Group, spots: readonly TreeSpot[], hue: number, sat: number, light: number): void {
    let g = kept.get(key); if (!g) kept.set(key, (g = make())); const kinds = g.children as THREE.InstancedMesh[], o = new THREE.Object3D(), c = new THREE.Color(), rnd = dice(spots.length + 5);
    kinds.forEach((k, n) => {
      const mine = spots.filter((_, i) => i % kinds.length === n); if (!mine.length) return; const m = new THREE.InstancedMesh(k.geometry, k.material, mine.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.shared = true;
      mine.forEach((s, i) => { o.position.set(s.x, s.y ?? 0, s.z); o.rotation.set(0, s.turn ?? rnd() * 6.283, 0); o.scale.setScalar(s.size ?? 0.85 + rnd() * 0.3); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, s.tint ? c.set(s.tint) : c.setHSL(hue + rnd() * 0.1, sat, light + rnd() * 0.08)); }); this.root.add(m);
    });
  }
  add<T extends THREE.Object3D>(o: T): T { this.root.add(o); return o; }
  tick(f: (t: number, dt: number) => void): void { this.ticks.push(f); }
  /** Something large that every hole of the course has. It is made once, and later holes only put it somewhere else. The `key` is unique for all courses. */
  keep(key: string, make: (c: Clay) => void, x = 0, y = 0, z = 0, turn = 0, size = 1): THREE.Group {
    let g = kept.get(key); if (!g) { const c = new Clay(); make(c); g = c.bake(); kept.set(key, g); }
    const o = g.clone(); o.position.set(x, y, z); o.rotation.y = turn; o.scale.setScalar(size); this.root.add(o); return o;
  }
}
/** Two different ones of everything that grows. */
const SEEDS = [{ x: 0, z: 0 }, { x: 1, z: 0 }];
const kept = new Map<string, THREE.Group>();
const clamp = (v: number, most: number): number => Math.max(-most, Math.min(most, v));
