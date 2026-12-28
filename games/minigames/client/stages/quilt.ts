import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { drawn } from "../shapes.ts";

/** Metres of cloth before the pattern repeats: four patches. */
const REPEAT = 3.3, N4 = 4, HANG = 0.46;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (k: number) => k * k * (3 - 2 * k), ridge = (v: number) => (0.5 + 0.5 * Math.sin(v)) ** 2;

/** A picture of slopes, from a height for each point. It is smooth, also from very close by. `deep` is how high 1 is, in parts of the picture. */
export function slopes(size: number, deep: number, height: (u: number, v: number) => number): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d")!, img = g.createImageData(size, size), h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = height((x + 0.5) / size, (y + 0.5) / size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const at = (i: number, j: number) => h[((y + j + size) % size) * size + ((x + i + size) % size)], nx = -(at(1, 0) - at(-1, 0)) * 0.5 * size * deep, ny = (at(0, 1) - at(0, -1)) * 0.5 * size * deep, l = Math.hypot(nx, ny, 1), i = (y * size + x) * 4;
    img.data[i] = 127.5 + (nx / l) * 127.5; img.data[i + 1] = 127.5 + (ny / l) * 127.5; img.data[i + 2] = 127.5 + (1 / l) * 127.5; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
/** Sample a repeating grid smoothly. Many pixels share the same four corners. */
export function noiseGrid(n: number): (u: number, v: number) => number {
  const values = new Float64Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    values[j * n + i] = s - Math.floor(s);
  }
  const wrap = (i: number) => { const r = i % n; return r < 0 ? r + n : r; };
  return (u, v) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), f = ease(x - i), g = ease(y - j);
    const left = wrap(i), right = wrap(i + 1), top = wrap(j) * n, bottom = wrap(j + 1) * n;
    return (values[top + left] * (1 - f) + values[top + right] * f) * (1 - g) + (values[bottom + left] * (1 - f) + values[bottom + right] * f) * g;
  };
}

/** Patches with prints, sewn together. */
function patches(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture | null } {
  const base = ["#d2463d", "#f3e2c2", "#2c8a88", "#eaa93b", "#3a5ca6", "#f3e2c2", "#dc7595", "#649f64"], print = ["#ffd3a6", "#d2463d", "#bdeadd", "#fff3d0", "#ffd05f", "#3a5ca6", "#fff0e6", "#f5e3c0"], order = [0, 1, 2, 3, 5, 4, 7, 6, 3, 6, 1, 0, 2, 5, 4, 7];
  const star = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.fill(); };
  const map = drawn(1024, (c, s) => {
    const p = s / N4;
    order.forEach((k, n) => {
      const x = (n % N4) * p, y = Math.floor(n / N4) * p; c.save(); c.beginPath(); c.rect(x, y, p, p); c.clip(); c.fillStyle = base[k]; c.fillRect(x, y, p, p); c.fillStyle = c.strokeStyle = print[k];
      if (k % 4 === 0) for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { c.beginPath(); c.arc(x + (i + 0.5 + (j % 2) * 0.5) * p / 5, y + (j + 0.5) * p / 5, 9, 0, 7); c.fill(); }
      if (k === 1) { c.lineWidth = 8; c.globalAlpha = 0.6; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(x + (i + 0.5) * p / 5, y); c.lineTo(x + (i + 0.5) * p / 5, y + p); c.moveTo(x, y + (i + 0.5) * p / 5); c.lineTo(x + p, y + (i + 0.5) * p / 5); c.stroke(); } }
      if (k === 2 || k === 7) { star(c, x + p / 2, y + p / 2, p * 0.31); if (k === 7) { c.fillStyle = base[7]; star(c, x + p / 2, y + p / 2, p * 0.18); } }
      if (k === 3) { c.lineWidth = 13; for (let i = -1; i < 9; i++) { c.beginPath(); c.moveTo(x + i * p / 4 - p, y + p); c.lineTo(x + i * p / 4, y); c.stroke(); } }
      if (k === 5) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) star(c, x + (i + 0.5) * p / 3, y + (j + 0.5) * p / 3, 18);
      if (k === 6) { const X = x + p / 2, Y = y + p / 2, r = p * 0.27; c.beginPath(); c.moveTo(X, Y + r); c.bezierCurveTo(X - r * 1.7, Y - r * 0.2, X - r * 0.8, Y - r * 1.4, X, Y - r * 0.45); c.bezierCurveTo(X + r * 0.8, Y - r * 1.4, X + r * 1.7, Y - r * 0.2, X, Y + r); c.fill(); }
      c.restore();
      // Darker in the seams, and a row of stitches next to them.
      for (const [x0, y0, x1, y1] of [[x, y, x + 22, y], [x + p, y, x + p - 22, y], [x, y, x, y + 22], [x, y + p, x, y + p - 22]]) { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, "rgba(35,10,55,.5)"); g.addColorStop(1, "rgba(35,10,55,0)"); c.fillStyle = g; c.fillRect(x, y, p, p); }
      c.strokeStyle = "rgba(255,246,226,.9)"; c.lineWidth = 3.5; c.lineCap = "round"; c.setLineDash([9, 11]); c.strokeRect(x + 19, y + 19, p - 38, p - 38); c.setLineDash([]);
    });
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  return { map, normal: software ? null : patchNormals() };
}

/** Every patch is a little pillow, with creases that come out of its seams. */
function patchNormals(): THREE.CanvasTexture {
  const folds = noiseGrid(24), cloth = noiseGrid(20), thread = noiseGrid(256);
  return slopes(1024, 0.02, (u, v) => {
    const x = (u * N4) % 1, y = (v * N4) % 1, dx = Math.min(x, 1 - x), dy = Math.min(y, 1 - y), puff = (1 - Math.exp(-dx / 0.085)) * (1 - Math.exp(-dy / 0.085));
    const crease = Math.exp(-dx / 0.09) * Math.sin(y * 44 + 3 * folds(u, v)) + Math.exp(-dy / 0.09) * Math.sin(x * 44 + 3 * folds(v, u)), sewn = Math.exp(-(((Math.min(dx, dy) - 0.074) / 0.012) ** 2));
    return puff + crease * 0.075 - sewn * 0.05 + (cloth(u, v) - 0.5) * 0.12 + (thread(u, v) - 0.5) * 0.012;
  });
}

/** One sleeper, for the cloth. */
export interface Sleeper { x: number; /** How much of them it covers, 0..1. */ v: number; /** -1..1: to which side they pull. */ pull: number; /** 0..1: how straight up they sit. */ sit: number; /** Nobody lies here, it is only blanket. */ empty?: boolean }

/**
 * One blanket over everybody. Its upper edge hangs on springs, it lies over whoever is below it, and at the foot of the bed the rest hangs down.
 * The pattern sits on the cloth: pull at it and the patches come along. Four draw calls: the top, the soft side below, and the thick hem.
 */
export class Quilt {
  readonly obj = new THREE.Group();
  private N: number; private M: number; private geo: THREE.BufferGeometry; private roll: THREE.BufferGeometry; private K = 8;
  private edge: Float32Array; private edgeV: Float32Array; private slide: Float32Array; private side: Float32Array; private lump: Float32Array; private near: Float32Array; private L = 0; private R = 0;
  private waves: { x: number; z: number; t: number; power: number }[] = []; private kicks: { x0: number; x1: number; t: number }[] = [];
  private free: (() => void)[] = []; private o: { foot: number; high: number; wide: number; body: (d: number) => number; feet: number };
  /** 0..1: wind from the window. */
  wind = 0;
  /** `foot` is where the bed ends, `high` how high it is, and `body(d)` how high somebody is at `d` metres from their feet. */
  constructor(half: number, small: boolean, o: Quilt["o"]) {
    this.o = o; this.N = Math.min(170, Math.round(half * (small ? 13 : 21))); this.M = small ? 20 : 34;
    const grid = (rows: number) => { const g = new THREE.PlaneGeometry(1, 1, this.N, rows); for (const k of ["position", "uv", "normal"]) (g.getAttribute(k) as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage); const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } return g; };
    this.geo = grid(this.M); this.roll = grid(this.K);
    const { map, normal } = patches(), top = solid({ map, roughness: 0.92, ...(normal ? { normalMap: normal, normalScale: new THREE.Vector2(1, 1) } : {}) }), fleece = solid({ color: "#e9b58c", roughness: 1, side: THREE.BackSide });
    const stitch = drawn(128, (c, s) => { c.fillStyle = "#fff1da"; c.fillRect(0, 0, s, s); c.strokeStyle = "#d2463d"; c.lineWidth = 9; c.lineCap = "round"; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo((i + 0.35) * s / 3, s * 0.16); c.lineTo((i + 0.65) * s / 3, s * 0.8); c.stroke(); } }); stitch.wrapS = stitch.wrapT = THREE.RepeatWrapping; stitch.anisotropy = 8;
    const hem = solid({ map: stitch, roughness: 0.95, side: THREE.DoubleSide });
    for (const [g, m] of [[this.geo, top], [this.geo, fleece], [this.roll, hem]] as const) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = true; o.castShadow = m === top || m === hem; this.obj.add(o); }
    top.shadowSide = THREE.DoubleSide;
    this.free.push(() => { this.geo.dispose(); this.roll.dispose(); for (const x of [map, normal, stitch, top, fleece, hem]) x?.dispose(); }); this.obj.userData.free = () => this.free.forEach((f) => f());
    const row = () => new Float32Array(this.N + 1); this.edge = row().fill(1.3); this.edgeV = row(); this.slide = row(); this.side = row(); this.lump = row(); this.near = row();
  }
  /** Smooth again, for a new round. */
  reset(): void { this.edge.fill(1.3); this.edgeV.fill(0); this.R = this.L = 0; this.waves.length = this.kicks.length = 0; }
  /** A foot that goes below it, from one place to another. */
  kick(x0: number, x1: number): void { this.kicks.push({ x0, x1, t: 0 }); }
  /** A ring that runs outwards from here. */
  wave(x: number, z: number, power: number): void { if (this.waves.length < 5) this.waves.push({ x, z, t: 0, power }); }

  update(at: Sleeper[], time: number, dt: number): void {
    this.obj.visible = at.length > 0; if (!at.length) return;
    at.sort((x, y) => x.x - y.x);
    const { N, M, edge, edgeV } = this, O = this.o, last = at[at.length - 1], wantL = at[0].x - 0.82, wantR = last.x + 0.82, k = Math.min(1, dt * 7), h = Math.min(dt, 0.04);
    if (!this.R || Math.abs(this.L - wantL) > 4) { this.L = wantL; this.R = wantR; } this.L += (wantL - this.L) * k; this.R += (wantR - this.R) * k;
    for (const l of [this.waves, this.kicks]) { for (const w of l) w.t += dt; if (l.length && l[0].t > 1.1) l.shift(); }
    let mean = 0; for (const o of at) mean += o.v / at.length; mean ||= 1;
    const P = (this.geo.getAttribute("position") as THREE.BufferAttribute).array as Float32Array, U = (this.geo.getAttribute("uv") as THREE.BufferAttribute).array as Float32Array, step = (this.R - this.L) / N, row = (N + 1) * 3;
    let sum = 0, j = 0;
    for (let i = 0; i <= N; i++) {
      const x = this.L + step * i; while (j < at.length && at[j].x <= x) j++;
      const p = at[Math.max(0, j - 1)], q = at[Math.min(at.length - 1, j)], f = p === q ? 0 : ease(clamp(((x - p.x) / (q.x - p.x) - 0.3) / 0.4)), v = p.v + (q.v - p.v) * f, pull = p.pull * (1 - f) + q.pull * f, sag = Math.sin(f * Math.PI), sit = p.sit * (1 - f) + q.sit * f;
      // Where the upper edge wants to be: at the chin of whoever has everything. Whoever sits up loses hold of it.
      const long = 0.42 + Math.min(v, 1) * 1.36 - sag * 0.14 - sit * Math.min(0.55, v * 0.8);
      edgeV[i] += ((long - edge[i]) * 170 - edgeV[i] * 15) * h; edge[i] += edgeV[i] * h; this.side[i] += (pull - this.side[i]) * Math.min(1, dt * 9);
      // More cloth in one place means that the patches are closer together there.
      this.slide[i] = sum; sum += (0.68 + 0.32 * clamp(v / mean, 0.2, 2)) * step;
      let near = 9; for (const o of at) if (!o.empty) near = Math.min(near, Math.abs(x - o.x)); this.near[i] = near; this.lump[i] = near < 0.62 ? (1 - (near / 0.62) ** 3.2) ** 1.1 : 0;
    }
    for (let i = 0; i <= N; i++) {
      const x0 = this.L + step * i, long = edge[i], end = Math.min(i, N - i) * step, drop = end < 0.3 ? (1 - end / 0.3) ** 2 : 0, sd = this.side[i], tight = Math.abs(sd), lump = this.lump[i], free = 1 - 0.7 * lump, bunch = clamp((long - 1.35) / 0.5), few = clamp((1.25 - long) / 0.8), wob = clamp(Math.abs(edgeV[i]) * 0.1), feet = Math.max(0, 1 - ((this.near[i] - 0.17) / 0.17) ** 2);
      const u = (this.slide[i] - sum / 2 + sd * 0.12) / REPEAT, hang = HANG + (1.78 - long) * 0.22, total = long + hang;
      let kick = 0; for (const o of this.kicks) { const X = o.x0 + (o.x1 - o.x0) * clamp(o.t / 0.16), d = (x0 - X) / 0.3; if (d * d < 1) kick = Math.max(kick, (1 - d * d) * clamp((0.5 - o.t) * 4)); }
      for (let r = 0; r <= M; r++) {
        // More rows where it bends over the edge of the bed.
        const s = (r / M) ** 1.12 * total, w = clamp((s - hang) / long), n = r * row + i * 3; let x = x0 + sd * w * 0.18 * (1 - lump * 0.4), y: number, z: number;
        const on = s - hang;
        if (on < 0.1) {
          // What hangs down at the foot, around the edge, with waves at the bottom.
          const low = Math.max(0, -on), bend = clamp((on + 0.14) / 0.24), swing = low / hang; z = O.foot + 0.27 - 0.1 * bend * bend + swing * (0.05 * Math.sin(x0 * 5.2 + 1) + 0.03 * Math.sin(x0 * 11 + time * 0.7) + 0.02 * Math.sin(time * 1.1 + x0) + sd * 0.05) - Math.max(0, on) * 0.9; y = O.high + 0.12 - low - 0.1 * (1 - bend) ** 2; x += swing * 0.03 * Math.sin(x0 * 7);
          if (on > 0) y += 0.02 * lump;
        } else {
          z = O.foot + 0.1 - on; const d = O.feet - z; y = 0.11 + 0.035 * Math.sin(x0 * 3.1 + z * 1.7);
          if (d > -0.4) { const up = lump * ease(clamp((d + 0.4) / 0.46)); y = Math.max(y, (O.body(d) + 0.11) * up + y * (1 - up)); if (d < 0.3) y += feet * 0.13 * ease(clamp((d + 0.4) / 0.4)) * clamp((0.3 - d) * 6); }
          // Folds: lengthways where it is pushed together, slanted and tight where somebody pulls, and across where it lies in a heap.
          y += free * (0.035 + bunch * 0.09) * ridge(x0 * 13 + z * 1.6 + Math.sin(z * 3) * 0.6) + tight * w * (0.35 + 0.65 * free) * 0.115 * ridge((x0 * Math.sign(sd) * 0.9 + z * 1.1) * 11 + Math.sin(time * 12) * 0.35) + few * 0.13 * ridge(z * 14 + Math.sin(x0 * 2.1) * 1.4) * free + wob * w * 0.12 * Math.sin(w * 9 - time * 22) + this.wind * 0.06 * w * Math.sin(x0 * 3 + z * 4 - time * 9);
          y += kick * 0.42 * Math.exp(-(((z - 0.75) / 0.34) ** 2));
          for (const o of this.waves) { const q = Math.hypot(x0 - o.x, z - o.z), a = q - o.t * 6; if (a > -1.2 && a < 0.5) y += o.power * (1 - o.t / 1.1) * Math.exp(-((a / 0.35) ** 2)) * 0.34; }
          y = O.high + y * (1 - drop) - drop * 0.22;
        }
        P[n] = x; P[n + 1] = y; P[n + 2] = z; const q = (r * (N + 1) + i) * 2; U[q] = u; U[q + 1] = (s + (1.78 - long) - 0.1) / REPEAT;
      }
    }
    this.light(this.geo, N, M);
    // The hem: a thick roll along the upper edge.
    const H = (this.roll.getAttribute("position") as THREE.BufferAttribute).array as Float32Array, V = (this.roll.getAttribute("uv") as THREE.BufferAttribute).array as Float32Array, K = this.K;
    for (let i = 0; i <= N; i++) { const n = M * row + i * 3, fat = 0.075 * (0.9 + 0.1 * Math.sin(this.slide[i] * 17)); for (let e = 0; e <= K; e++) { const a = (e / K) * Math.PI * 1.7 - 0.5, l = e * row + i * 3; H[l] = P[n]; H[l + 1] = P[n + 1] - 0.03 + Math.sin(a) * fat; H[l + 2] = P[n + 2] - 0.02 - Math.cos(a - 1.2) * fat * 1.15; V[(e * (N + 1) + i) * 2] = this.slide[i] / 0.42; V[(e * (N + 1) + i) * 2 + 1] = e / K; } }
    this.light(this.roll, N, K);
    for (const g of [this.geo, this.roll]) for (const a of ["position", "uv", "normal"]) g.getAttribute(a).needsUpdate = true;
  }
  /** Normals from the points next to each one. */
  private light(g: THREE.BufferGeometry, N: number, M: number): void {
    const P = g.getAttribute("position").array as Float32Array, D = g.getAttribute("normal").array as Float32Array, row = (N + 1) * 3;
    for (let r = 0; r <= M; r++) for (let i = 0; i <= N; i++) {
      const n = r * row + i * 3, a = i ? n - 3 : n, b = i < N ? n + 3 : n, c = r ? n - row : n, d = r < M ? n + row : n, ax = P[b] - P[a], ay = P[b + 1] - P[a + 1], az = P[b + 2] - P[a + 2], bx = P[d] - P[c], by = P[d + 1] - P[c + 1], bz = P[d + 2] - P[c + 2];
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = 1 / (Math.hypot(x, y, z) || 1); D[n] = x * l; D[n + 1] = y * l; D[n + 2] = z * l;
    }
  }
  /** Where the hem is, for hands. */
  hem(x: number, out: THREE.Vector3): THREE.Vector3 { const i = clamp(Math.round(((x - this.L) / (this.R - this.L || 1)) * this.N), 1, this.N - 1), n = (this.M * (this.N + 1) + i) * 3, P = this.geo.getAttribute("position").array; return out.set(x, P[n + 1], P[n + 2]); }
}
