import { rngFrom } from "../../core/shared/random.ts";

// The country: roads, hills, water, yards and houses. Everything is made from the text of a level, the same on the server and in every browser.
// The format is explained in README.md. x goes east and y goes south, in metres. h is height, and water stands at 0.

export type RoadKind = "main" | "road" | "dirt";
export interface Sample { x: number; y: number; h: number; /** Metres from the start of the road. */ s: number; /** Direction it goes in. */ dx: number; dy: number; bridge: boolean; ford: boolean }
export interface Road { n: number; kind: RoadKind; half: number; pts: Sample[]; len: number; /** The named points on it, in order. */ stops: { node: number; s: number }[] }
export interface Edge { road: number; from: number; to: number; s0: number; s1: number; cost: number }
export interface Node { name: string; x: number; y: number; h: number; out: Edge[] }
/** The middle of the back wall of a parking bay. `a` is the way out: a parked trailer points there. */
export interface Dock { x: number; y: number; a: number; depot: number; n: number }
/** Where a load waits: this is its nose, and `a` is where it points. */
export interface Stand { x: number; y: number; a: number; depot: number; n: number }
export interface Depot { n: number; look: string; name: string; node: number; x: number; y: number; h: number; /** From the building to the road. */ a: number; docks: Dock[]; stands: Stand[] }
export interface Box { kind: "house" | "shed" | "post"; x: number; y: number; a: number; /** Along `a`, and across. Half of it. */ hx: number; hy: number; tall: number; h: number; seed: number; r: number }
/** Something to steer by, that you see from far away: a windmill, a lighthouse. `a` is where its front points. */
export interface Thing { what: string; x: number; y: number; h: number; a: number }
export interface Tree { x: number; y: number; h: number; size: number; kind: "pine" | "round" }
export interface Ground { /** On a road or in a yard. */ hard: boolean; h: number; road: number; s: number; /** Metres to the right of the middle of the road. */ side: number; /** Metres to the edge of the road. Below 0 is on it. */ off: number; depot: number; ford: boolean; bridge: boolean }

/** Size of a yard: from the building to the road, and along the road. */
export const YARD = { deep: 46, wide: 66, shed: 13 };
/** The kingpin of a trailer is its origin. Its back is this far behind that, and its wheels a bit less. */
export const TRAILER = { back: 9.6, axle: 7.2, nose: 0.9, half: 1.3 };
const STEP = 4, CELL = 16, GRID = 4, REACH = 13;
const mix = (a: number, b: number, k: number) => a + (b - a) * k, clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (k: number) => { const c = clamp(k); return c * c * (3 - 2 * c); };
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

interface Control { node: number; x: number; y: number; h: number; bridge: boolean; ford: boolean }
interface Blob { x: number; y: number; r: number; h: number }

export class Country {
  readonly w: number; readonly d: number;
  readonly roads: Road[] = []; readonly nodes: Node[] = []; readonly depots: Depot[] = [];
  readonly boxes: Box[] = []; readonly trees: Tree[] = []; readonly things: Thing[] = [];
  /** Lines of water with their half width. */
  readonly rivers: { half: number; pts: { x: number; y: number }[] }[] = [];
  readonly names = new Map<string, number>();
  private readonly hills: Blob[] = [];
  private readonly nx: number; private readonly ny: number; private readonly high: Float64Array;
  private readonly cells = new Map<number, { r: number; i: number }[]>();
  private readonly boxCells = new Map<number, Box[]>();
  /** Per depot: how far every node is from it, and which edge goes there. */
  private readonly far: Float64Array[] = []; private readonly next: (Edge | null)[][] = [];

  constructor(text: string) {
    let size = 1, w = 800, d = 560;
    const roads: { kind: RoadKind; half: number; at: string[][] }[] = [], places: string[][] = [], towns: string[][] = [], woods: string[][] = [], things: string[][] = [];
    for (const raw of text.split("\n")) {
      const line = raw.trim(), [word, ...rest] = line.split(/\s+/);
      if (!line || word === "#") continue;
      const list = () => line.slice(line.indexOf(":") + 1).split(",").map((p) => p.trim().split(/\s+/));
      if (word === "size") { w = Number(rest[0]) || w; d = Number(rest[1]) || d; size = Number(rest[2]) || 1; }
      else if (word === "main" || word === "road" || word === "dirt") roads.push({ kind: word, half: (parseFloat(rest[0]) || 11) / 2, at: list() });
      else if (word === "water") this.rivers.push({ half: (parseFloat(rest[0]) || 20) / 2, pts: list().map(([x, y]) => ({ x: Number(x) * size, y: Number(y) * size })) });
      else if (word === "hill") { const [x, y, r, h] = rest.map(Number); this.hills.push({ x: x * size, y: y * size, r: r * size, h }); }
      else if (word === "place") places.push(rest);
      else if (word === "town") towns.push(rest);
      else if (word === "wood") woods.push(rest);
      else if (word === "thing") things.push(rest);
    }
    this.w = w * size; this.d = d * size;
    this.nx = Math.ceil(this.w / GRID) + 1; this.ny = Math.ceil(this.d / GRID) + 1; this.high = new Float64Array(this.nx * this.ny);
    for (const r of roads) this.road(r.kind, r.half, r.at, size);
    this.index();
    for (const p of places) this.depot(p);
    this.shape();
    for (const s of this.depots) s.h = this.nodes[s.node].h;
    this.ways();
    for (const d of this.depots) this.boxes.push({ kind: "shed", ...this.out(d, -YARD.deep / 2 - YARD.shed / 2 - 0.2, 0), a: d.a, hx: YARD.shed / 2, hy: YARD.wide / 2, tall: 8, h: d.h, seed: d.n, r: Math.hypot(YARD.shed, YARD.wide) / 2 });
    for (const [what, x, y, turn] of things) {
      const px = Number(x) * size, py = Number(y) * size, a = (Number(turn) || 0) / 180 * Math.PI, foot = FEET[what], h = this.land(px, py);
      this.things.push({ what, x: px, y: py, h, a });
      if (foot) this.boxes.push({ kind: "post", x: px, y: py, a, hx: foot[0], hy: foot[1], tall: foot[2], h, seed: this.things.length, r: Math.hypot(foot[0], foot[1]) });
    }
    towns.forEach((t, n) => this.town(Number(t[0]) * size, Number(t[1]) * size, Number(t[2]) * size, Number(t[3]), rngFrom(n + 11)));
    woods.forEach((t, n) => this.wood(Number(t[0]) * size, Number(t[1]) * size, Number(t[2]) * size, Number(t[3]), rngFrom(n + 77)));
    for (const b of this.boxes) for (let x = Math.floor((b.x - b.r - 3) / CELL); x <= Math.floor((b.x + b.r + 3) / CELL); x++) for (let y = Math.floor((b.y - b.r - 3) / CELL); y <= Math.floor((b.y + b.r + 3) / CELL); y++) { const k = y * 4096 + x, l = this.boxCells.get(k); if (l) l.push(b); else this.boxCells.set(k, [b]); }
  }

  // ---------------------------------------------------------------- making it

  /** The land without roads and water. */
  private base(x: number, y: number): number {
    let h = 3 + Math.sin(x * 0.021 + 1.3) * Math.sin(y * 0.026 + 0.4) * 1.6 + Math.sin(x * 0.009 - y * 0.013) * 1.2;
    for (const b of this.hills) { const d = Math.hypot(x - b.x, y - b.y) / b.r; if (d < 1) h += b.h * (1 - d * d) * (1 - d * d); }
    // Hills around the edge of the world, one higher than the other.
    const edge = Math.min(x, y, this.w - x, this.d - y), high = 11 + Math.sin(x * 0.017 + 2) * 4 + Math.sin(y * 0.023 + x * 0.006) * 5;
    return h + high * smooth(1 - edge / 44) ** 2;
  }

  private road(kind: RoadKind, half: number, at: string[][], size: number): void {
    const cs: Control[] = at.map((p) => {
      const known = this.names.get(p[0]), flags: string[] = p.filter((f) => f === "bridge" || f === "ford"), nums = p.slice(1).filter((f) => !flags.includes(f)).map(Number);
      if (known !== undefined && !nums.length) { const n = this.nodes[known]; return { node: known, x: n.x, y: n.y, h: n.h, bridge: flags.includes("bridge"), ford: false }; }
      const x = nums[0] * size, y = nums[1] * size, ford = flags.includes("ford"), h = nums[2] ?? (ford ? -0.25 : Math.max(2, this.base(x, y)));
      if (p[0] === ".") return { node: -1, x, y, h, bridge: flags.includes("bridge"), ford };
      this.names.set(p[0], this.nodes.length);
      this.nodes.push({ name: p[0], x, y, h, out: [] });
      return { node: this.nodes.length - 1, x, y, h, bridge: false, ford };
    });
    const pts: Sample[] = [], stops: Road["stops"] = [];
    let s = 0, lx = cs[0].x, ly = cs[0].y;
    for (let i = 0; i < cs.length - 1; i++) {
      const p0 = cs[i - 1] ?? { ...cs[i], x: 2 * cs[i].x - cs[i + 1].x, y: 2 * cs[i].y - cs[i + 1].y }, p1 = cs[i], p2 = cs[i + 1], p3 = cs[i + 2] ?? { ...p2, x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y };
      const n = Math.max(2, Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y) / STEP)), t = (a: number, b: number, c: number, e: number, k: number) => 0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - e) * k * k + (3 * b - a - 3 * c + e) * k * k * k);
      if (p1.node >= 0) stops.push({ node: p1.node, s: 0 });
      for (let j = 0; j < n; j++) {
        const k = j / n, x = t(p0.x, p1.x, p2.x, p3.x, k), y = t(p0.y, p1.y, p2.y, p3.y, k);
        s += Math.hypot(x - lx, y - ly); lx = x; ly = y;
        if (j === 0 && p1.node >= 0) stops[stops.length - 1].s = s;
        pts.push({ x, y, h: mix(p1.h, p2.h, smooth(k)), s, dx: 0, dy: 0, bridge: p1.bridge && p2.bridge, ford: p1.ford ? k < 0.3 : p2.ford && k > 0.7 });
      }
    }
    const last = cs[cs.length - 1];
    s += Math.hypot(last.x - lx, last.y - ly);
    pts.push({ x: last.x, y: last.y, h: last.h, s, dx: 0, dy: 0, bridge: false, ford: false });
    if (last.node >= 0) stops.push({ node: last.node, s });
    pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; p.dx = (b.x - a.x) / l; p.dy = (b.y - a.y) / l; });
    // A steep start and end are no fun, so heights become a bit smoother.
    for (let pass = 0; pass < 70; pass++) for (let i = 1; i < pts.length - 1; i++) if (!stops.some((q) => Math.abs(q.s - pts[i].s) < 12)) pts[i].h = (pts[i - 1].h + pts[i].h * 2 + pts[i + 1].h) / 4;
    this.roads.push({ n: this.roads.length, kind, half, pts, len: s, stops });
  }

  private index(): void {
    for (const r of this.roads) for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1], m = r.half + REACH;
      for (let x = Math.floor((Math.min(a.x, b.x) - m) / CELL); x <= Math.floor((Math.max(a.x, b.x) + m) / CELL); x++) for (let y = Math.floor((Math.min(a.y, b.y) - m) / CELL); y <= Math.floor((Math.max(a.y, b.y) + m) / CELL); y++) {
        const k = y * 4096 + x, l = this.cells.get(k);
        if (l) l.push({ r: r.n, i }); else this.cells.set(k, [{ r: r.n, i }]);
      }
    }
  }

  private depot([look, name, node, side]: string[]): void {
    const at = this.names.get(node), n = this.depots.length;
    if (at === undefined) return;
    const p = this.nodes[at], r = this.roads.find((r) => r.stops.some((s) => s.node === at))!, t = this.at(r, r.stops.find((s) => s.node === at)!.s), way = Math.atan2(t.dy, t.dx), a = way + (side === "left" ? Math.PI / 2 : -Math.PI / 2);
    const far = r.half + YARD.deep / 2 - 1, d: Depot = { n, look, name: name.replaceAll("_", " "), node: at, x: p.x - Math.cos(a) * far, y: p.y - Math.sin(a) * far, h: p.h, a, docks: [], stands: [] };
    for (let i = 0; i < 3; i++) { const q = this.out(d, -YARD.deep / 2, -25 + i * 9.5); d.docks.push({ ...q, a, depot: n, n: i }); }
    for (let i = 0; i < 3; i++) { const q = this.out(d, -YARD.deep / 2 + 17.5, 10.5 + i * 8.5); d.stands.push({ ...q, a, depot: n, n: i }); }
    this.depots.push(d);
  }
  /** A place in a yard: metres towards the road from the middle, and metres to the side. */
  out(d: { x: number; y: number; a: number }, u: number, v: number): { x: number; y: number } { const c = Math.cos(d.a), s = Math.sin(d.a); return { x: d.x + c * u - s * v, y: d.y + s * u + c * v }; }

  /** Bends the land towards the roads, the yards and the water. */
  private shape(): void {
    const near: { x: number; y: number; h: number; m: number }[] = [];
    for (const r of this.roads) for (const p of r.pts) if (!p.bridge) near.push({ x: p.x, y: p.y, h: p.h, m: r.half });
    const cell = 48, by = new Map<number, typeof near>();
    for (const p of near) { const k = Math.floor(p.y / cell) * 512 + Math.floor(p.x / cell), l = by.get(k); if (l) l.push(p); else by.set(k, [p]); }
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) {
      const x = i * GRID, y = j * GRID;
      let h = this.base(x, y), best = 1e9, sum = 0, weight = 0;
      for (const r of this.rivers) { const d = lineGap(r.pts, x, y) - r.half; if (d < 14) h = mix(h, -3.4, smooth((14 - d) / 17)); }
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of by.get((Math.floor(y / cell) + b) * 512 + Math.floor(x / cell) + a) ?? []) {
        const d = Math.hypot(p.x - x, p.y - y) - p.m;
        if (d > 34) continue;
        const f = 1 / (Math.max(0, d) + 1.5) ** 4;
        sum += p.h * f; weight += f; if (d < best) best = d;
      }
      if (weight) h = mix(sum / weight, h, smooth((best - 4) / 30));
      for (const d of this.depots) {
        const dx = x - d.x, dy = y - d.y, c = Math.cos(d.a), s = Math.sin(d.a), u = Math.abs(dx * c + dy * s + YARD.shed / 2) - YARD.deep / 2 - YARD.shed / 2, v = Math.abs(dy * c - dx * s) - YARD.wide / 2, gap = Math.max(u, v);
        if (gap < 30) h = mix(d.h, h, smooth((gap - 4) / 26));
      }
      this.high[j * this.nx + i] = h;
    }
  }

  private free(x: number, y: number, gap: number): boolean {
    if (x < 26 || y < 26 || x > this.w - 26 || y > this.d - 26 || this.land(x, y) < 1.2) return false;
    if (this.ground(x, y).off < gap) return false;
    for (const d of this.depots) { const dx = x - d.x, dy = y - d.y, c = Math.cos(d.a), s = Math.sin(d.a); if (Math.abs(dx * c + dy * s + 7) < YARD.deep / 2 + 10 + gap && Math.abs(dy * c - dx * s) < YARD.wide / 2 + 3 + gap) return false; }
    return true;
  }
  /** Houses in rows along the roads, with their front to the street. The middle of the town fills up first. */
  private town(x: number, y: number, r: number, count: number, rng: () => number): void {
    const rows: { road: Road; side: number; way: number; s: number; done: boolean }[] = [];
    for (const road of this.roads) {
      if (road.kind === "dirt") continue;
      const mid = road.pts.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a));
      if (Math.hypot(mid.x - x, mid.y - y) < r) for (const side of [1, -1]) for (const way of [1, -1]) rows.push({ road, side, way, s: mid.s + way * 1.5, done: false });
    }
    for (let made = 0, tries = 0; made < count && tries < 900 && rows.some((q) => !q.done); tries++) {
      const row = rows[tries % rows.length];
      if (row.done) continue;
      const hx = 4 + rng() * 1.4, hy = 3.6 + rng() * 2.6, s = row.s + row.way * hy, p = this.at(row.road, clamp(s, 0, row.road.len)), far = row.road.half + 5.5 + rng() * 2 + hx, px = p.x - p.dy * row.side * far, py = p.y + p.dx * row.side * far, big = Math.hypot(hx, hy);
      if (s < 0 || s > row.road.len || Math.hypot(px - x, py - y) > r) { row.done = true; continue; }
      const fits = this.free(px, py, hx + 2.5) && this.boxes.every((b) => Math.hypot(b.x - px, b.y - py) > (b.kind === "house" ? Math.min(b.hx + hx, b.hy + hy) * 0.98 : b.r + big));
      if (fits) { this.boxes.push({ kind: "house", x: px, y: py, a: Math.atan2(-p.dx * row.side, p.dy * row.side), hx, hy, tall: 3.2 + Math.floor(rng() * 2.6) * 2.8, h: this.land(px, py), seed: Math.floor(rng() * 1e6), r: big }); made++; }
      // Mostly wall to wall, with a garden here and there.
      row.s = s + row.way * (fits ? hy + (rng() < 0.55 ? 0.3 : 3 + rng() * 5) : 3);
    }
  }
  private wood(x: number, y: number, r: number, count: number, rng: () => number): void {
    for (let n = 0; n < count; n++) {
      const a = rng() * Math.PI * 2, far = Math.sqrt(rng()) * r, px = x + Math.cos(a) * far, py = y + Math.sin(a) * far, size = 0.8 + rng() * 0.7;
      if (!this.free(px, py, 4.5) || this.boxes.some((b) => Math.hypot(b.x - px, b.y - py) < b.r + 3)) continue;
      const h = this.land(px, py);
      this.trees.push({ x: px, y: py, h, size, kind: h > 11 || rng() < 0.3 ? "pine" : "round" });
    }
  }

  // ---------------------------------------------------------------- asking about it

  /** Height of the land, without what bridges do. */
  land(x: number, y: number): number {
    const fx = clamp(x / GRID, 0, this.nx - 1.001), fy = clamp(y / GRID, 0, this.ny - 1.001), i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, H = this.high, o = j * this.nx + i;
    return mix(mix(H[o], H[o + 1], u), mix(H[o + this.nx], H[o + this.nx + 1], u), v);
  }
  /** What is below you here. */
  ground(x: number, y: number): Ground {
    let best = 1e9, bh = 0, bs = 0, bside = 0, br = -1, ford = false, bridge = false;
    for (const c of this.cells.get(Math.floor(y / CELL) * 4096 + Math.floor(x / CELL)) ?? NONE) {
      const r = this.roads[c.r], a = r.pts[c.i], b = r.pts[c.i + 1], ex = b.x - a.x, ey = b.y - a.y, l2 = ex * ex + ey * ey || 1, k = clamp(((x - a.x) * ex + (y - a.y) * ey) / l2), px = a.x + ex * k, py = a.y + ey * k, d = Math.hypot(x - px, y - py) - r.half;
      if (d >= best) continue;
      best = d; bh = a.h + (b.h - a.h) * k; bs = a.s + (b.s - a.s) * k; br = c.r; bside = ((y - py) * ex - (x - px) * ey) / Math.sqrt(l2); ford = a.ford; bridge = a.bridge || b.bridge;
    }
    let depot = -1;
    for (const d of this.depots) { const dx = x - d.x, dy = y - d.y; if (dx * dx + dy * dy > 2400) continue; const c = Math.cos(d.a), s = Math.sin(d.a); if (Math.abs(dx * c + dy * s) <= YARD.deep / 2 + 1 && Math.abs(dy * c - dx * s) <= YARD.wide / 2) { depot = d.n; break; } }
    const hard = best < 0.4 || depot >= 0, h = best < 0.4 ? bh : depot >= 0 ? this.depots[depot].h : best < 3.4 ? mix(bh, this.land(x, y), (best - 0.4) / 3) : this.land(x, y);
    return { hard, h, road: br, s: bs, side: bside, off: best, depot, ford, bridge: bridge && best < 0.4 };
  }
  height(x: number, y: number): number { return this.ground(x, y).h; }
  /** The nearest road, however far away. */
  nearest(x: number, y: number): { road: number; s: number; side: number; off: number } {
    const g = this.ground(x, y);
    if (g.road >= 0) return g;
    let best = 1e9, out = { road: 0, s: 0, side: 0, off: 0 };
    for (const r of this.roads) for (const p of r.pts) { const d = Math.hypot(p.x - x, p.y - y) - r.half; if (d < best) { best = d; out = { road: r.n, s: p.s, side: (y - p.y) * p.dx - (x - p.x) * p.dy, off: d }; } }
    return out;
  }
  at(r: Road, s: number): Sample {
    const P = r.pts;
    let lo = 0, hi = P.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].s <= s) lo = m; else hi = m; }
    const a = P[lo], b = P[hi], k = clamp((s - a.s) / (b.s - a.s || 1)), dx = mix(a.dx, b.dx, k), dy = mix(a.dy, b.dy, k), l = Math.hypot(dx, dy) || 1;
    return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), h: mix(a.h, b.h, k), s, dx: dx / l, dy: dy / l, bridge: a.bridge, ford: a.ford };
  }
  boxesAt(x: number, y: number): readonly Box[] { return this.boxCells.get(Math.floor(y / CELL) * 4096 + Math.floor(x / CELL)) ?? NONE; }

  // ---------------------------------------------------------------- finding the way

  private ways(): void {
    const speed = { main: 1.15, road: 1, dirt: 0.82 };
    for (const r of this.roads) for (let i = 0; i < r.stops.length - 1; i++) {
      const a = r.stops[i], b = r.stops[i + 1], cost = (b.s - a.s) / speed[r.kind];
      this.nodes[a.node].out.push({ road: r.n, from: a.node, to: b.node, s0: a.s, s1: b.s, cost });
      this.nodes[b.node].out.push({ road: r.n, from: b.node, to: a.node, s0: b.s, s1: a.s, cost });
    }
    for (const d of this.depots) {
      const far = new Float64Array(this.nodes.length).fill(1e9), next: (Edge | null)[] = this.nodes.map(() => null), open = new Set([d.node]);
      far[d.node] = 0;
      while (open.size) {
        let n = -1;
        for (const o of open) if (n < 0 || far[o] < far[n]) n = o;
        open.delete(n);
        for (const e of this.nodes[n].out) if (far[n] + e.cost < far[e.to]) { far[e.to] = far[n] + e.cost; next[e.to] = this.nodes[e.to].out.find((o) => o.to === n && o.road === e.road && o.s1 === e.s0)!; open.add(e.to); }
      }
      this.far.push(far); this.next.push(next);
    }
  }
  /** Metres to drive between two yards. */
  between(a: number, b: number): number { return this.far[b][this.depots[a].node]; }

  /**
   * The way from here to a yard: a point `ahead` metres along the road, how it goes there, and how far it still is.
   * `dir` is where you look, because nobody likes to turn around with a trailer. `lane` is how far to the right of the middle to stay.
   */
  guide(x: number, y: number, dir: number, depot: number, ahead: number, lane = 0): { x: number; y: number; dx: number; dy: number; left: number } {
    const D = this.depots[depot], g = this.nearest(x, y), r = this.roads[g.road], far = this.far[depot], p = this.at(r, g.s), along = p.dx * Math.cos(dir) + p.dy * Math.sin(dir);
    let k = 0;
    while (k < r.stops.length - 2 && r.stops[k + 1].s < g.s) k++;
    const a = r.stops[k], b = r.stops[k + 1], back = Math.abs(g.s - a.s) + far[a.node] + (along > 0.2 ? 45 : 0), on = Math.abs(b.s - g.s) + far[b.node] + (along < -0.2 ? 45 : 0);
    let road = r, s = g.s, to = on <= back ? b : a, left = Math.min(on, back), go = ahead;
    for (let hop = 0; hop < 12; hop++) {
      const way = to.s >= s ? 1 : -1, room = Math.abs(to.s - s);
      if (go <= room) { const q = this.at(road, s + way * go); return { x: q.x - q.dy * way * lane, y: q.y + q.dx * way * lane, dx: q.dx * way, dy: q.dy * way, left }; }
      go -= room;
      const e = this.next[depot][to.node];
      if (!e) break;
      road = this.roads[e.road]; s = e.s0; to = { node: e.to, s: e.s1 };
    }
    return { x: D.x + Math.cos(D.a) * 6, y: D.y + Math.sin(D.a) * 6, dx: -Math.cos(D.a), dy: -Math.sin(D.a), left };
  }
}
const NONE: readonly never[] = [];
/** What you can bump into at the foot of a thing: half of it along and across, and how tall. */
const FEET: Record<string, [number, number, number]> = { windmill: [3.4, 3.4, 14], lighthouse: [3, 3, 24], church: [8, 4.6, 12], tower: [3.4, 3.4, 16], mast: [1.6, 1.6, 30], silo: [3.2, 6.4, 14], wheel: [2, 7, 26], barn: [6, 9, 8] };

/** How far a point is from a line. */
export function lineGap(pts: readonly { x: number; y: number }[], x: number, y: number): number {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], ex = pts[i + 1].x - a.x, ey = pts[i + 1].y - a.y, k = clamp(((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey || 1)); best = Math.min(best, Math.hypot(x - a.x - ex * k, y - a.y - ey * k)); }
  return best;
}

const made = new Map<string, Country>();
/** The same text gives the same country, so it is only made once. */
export function countryOf(level: { map: string }): Country {
  let c = made.get(level.map);
  if (!c) { if (made.size > 6) made.clear(); made.set(level.map, (c = new Country(level.map))); }
  return c;
}
