import * as THREE from "three";
import { software } from "../../../core/client/device.ts";

/** What happens to something when a truck drives into it: it flies away, it bends and swings back, or it jumps aside by itself. */
export type Knock = "fly" | "bend" | "hop";
export interface Kind {
  near: THREE.BufferGeometry; /** For far away, with a few triangles. */ far?: THREE.BufferGeometry; /** From where. */ swap?: number;
  /** Nobody sees it further away than this. It shrinks before that, so nothing pops. */ end: number;
  look: THREE.Material; shadow?: boolean; /** How big it is around its foot. */ size: number;
  hit?: { r: number; how: Knock; sound: string };
}
/** Somebody who drives: a circle, and how fast it goes. */
export interface Body { x: number; y: number; r: number; vx: number; vy: number; mine: boolean }
interface Live { t: number; x: number; y: number; h: number; vx: number; vy: number; vh: number; turn: number; spin: number; tip: number; ax: number; az: number; how: Knock }
interface Kin { kind: Kind; name: string; near: THREE.InstancedMesh; far: THREE.InstancedMesh | null; n: number; at: Float32Array; m: Float32Array; rgb: Float32Array; live: Int16Array; a: number; b: number }
interface Cell { x: number; y: number; h: number; r: number; lists: { k: Kin; items: number[]; end: number }[] }
export interface Seed { x: number; y: number; h: number; a?: number; size?: number; tall?: number; color?: THREE.ColorRepresentation }

const CELL = 50, M = new THREE.Matrix4(), T = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), AX = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), B = new THREE.Sphere(), few = software;

/**
 * Thousands of small things that stand along the roads. Only what you can see goes to the graphics card, in one draw call for each kind,
 * and further away with fewer triangles. Trucks knock them over. That is only for the eye: every screen does it for itself, and later they stand up again.
 */
export class Flock {
  readonly obj = new THREE.Group();
  /** Called for everything that is hit. */
  onHit: ((sound: string, x: number, y: number, h: number, mine: boolean) => void) | null = null;
  private kins = new Map<string, Kin>(); private seeds = new Map<string, Seed[]>(); private kinds = new Map<string, Kind>(); private cells = new Map<number, Cell>();
  private live: (Live & { k: Kin; i: number } | null)[] = []; private c = new THREE.Color();

  kind(name: string, k: Kind): void { this.kinds.set(name, k); this.seeds.set(name, []); }
  add(name: string, s: Seed): void { this.seeds.get(name)!.push(s); }
  /** After everything is in. */
  build(): void {
    for (const [name, kind] of this.kinds) {
      const all = this.seeds.get(name)!; if (!all.length) continue;
      const mesh = (g: THREE.BufferGeometry, most: number, shadow: boolean) => { const o = new THREE.InstancedMesh(g, kind.look, Math.min(most, all.length)); o.setColorAt(0, this.c.set("#fff")); o.castShadow = shadow; o.receiveShadow = !few; o.frustumCulled = false; o.count = 0; o.name = name; this.obj.add(o); return o; };
      const k: Kin = { kind, name, near: mesh(kind.near, 700, !!kind.shadow), far: kind.far || kind.shadow ? mesh(kind.far ?? kind.near, 1200, false) : null, n: all.length, at: new Float32Array(all.length * 4), m: new Float32Array(all.length * 16), rgb: new Float32Array(all.length * 3), live: new Int16Array(all.length).fill(-1), a: 0, b: 0 };
      all.forEach((s, i) => {
        const size = s.size ?? 1; k.at.set([s.x, s.h, s.y, size], i * 4);
        M.compose(P.set(s.x, s.h, s.y), Q.setFromAxisAngle(UP, -(s.a ?? 0)), S.set(size, size * (s.tall ?? 1), size)).toArray(k.m, i * 16); this.c.set(s.color ?? "#ffffff").toArray(k.rgb, i * 3);
        const cx = Math.floor(s.x / CELL), cy = Math.floor(s.y / CELL), id = cy * 1024 + cx; let c = this.cells.get(id);
        if (!c) this.cells.set(id, (c = { x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL, h: s.h, r: CELL * 0.71 + 14, lists: [] }));
        c.h += (s.h - c.h) * 0.2; let l = c.lists.find((q) => q.k === k); if (!l) c.lists.push((l = { k, items: [], end: kind.end })); l.items.push(i);
      });
      this.kins.set(name, k);
    }
    this.seeds.clear();
  }

  /** Every frame: what the camera sees, and what trucks do to it. `far` makes everything end sooner. */
  update(camera: THREE.Vector3, frustum: THREE.Frustum, focus: { x: number; y: number }, bodies: readonly Body[], dt: number, far = 1): void {
    for (const b of bodies) this.touch(b);
    this.move(bodies, dt);
    const X = camera.x, Y = camera.z;
    for (const k of this.kins.values()) k.a = k.b = 0;
    for (const c of this.cells.values()) {
      const away = Math.hypot(c.x - X, c.y - Y), close = Math.hypot(c.x - focus.x, c.y - focus.y) < 70;
      B.center.set(c.x, c.h + 5, c.y); B.radius = c.r + 8;
      const seen = frustum.intersectsSphere(B);
      if (!seen && !close) continue;
      for (const { k, items, end: e } of c.lists) {
        const end = e * far, kind = k.kind, swap = (kind.swap ?? (kind.shadow ? 58 : 1e9)) * far;
        if (away - c.r > end) continue;
        for (const i of items) {
          const o = i * 4, dx = k.at[o] - X, dy = k.at[o + 2] - Y, d = Math.sqrt(dx * dx + dy * dy);
          if (d > end) continue;
          const beside = close && kind.shadow && Math.hypot(k.at[o] - focus.x, k.at[o + 2] - focus.y) < 46;
          if (!beside) { if (!seen) continue; if (away < 160) { B.center.set(k.at[o], k.at[o + 1] + kind.size * k.at[o + 3] * 0.6, k.at[o + 2]); B.radius = kind.size * k.at[o + 3] * 1.3 + 0.5; if (!frustum.intersectsSphere(B)) continue; } }
          const near = !k.far || d < swap, mesh = near ? k.near : k.far!, n = near ? k.a : k.b;
          if (n >= mesh.instanceMatrix.count) continue;
          if (near) k.a++; else k.b++;
          const out = mesh.instanceMatrix.array as Float32Array, from = i * 16, to = n * 16, fade = Math.min(1, (end - d) / (end * 0.18)), l = k.live[i];
          if (l >= 0) this.pose(k, i, this.live[l]!, out, to); else for (let q = 0; q < 16; q++) out[to + q] = k.m[from + q];
          if (fade < 1) for (let q = 0; q < 11; q++) out[to + q] *= fade;
          const rgb = mesh.instanceColor!.array as Float32Array; rgb[n * 3] = k.rgb[i * 3]; rgb[n * 3 + 1] = k.rgb[i * 3 + 1]; rgb[n * 3 + 2] = k.rgb[i * 3 + 2];
        }
      }
    }
    for (const k of this.kins.values()) for (const [m, n] of [[k.near, k.a], [k.far, k.b]] as const) { if (!m) continue; m.count = n; m.visible = n > 0; if (n) for (const [a, w] of [[m.instanceMatrix, 16], [m.instanceColor!, 3]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, n * w); a.needsUpdate = true; } }
  }

  private touch(b: Body): void {
    const speed = Math.hypot(b.vx, b.vy); if (speed < 0.6) return;
    const x0 = Math.floor((b.x - 5) / CELL), x1 = Math.floor((b.x + 5) / CELL), y0 = Math.floor((b.y - 5) / CELL), y1 = Math.floor((b.y + 5) / CELL);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (const l of this.cells.get(y * 1024 + x)?.lists ?? []) {
      const hit = l.k.kind.hit; if (!hit) continue;
      const early = hit.how === "hop" ? 5 : 0;
      for (const i of l.items) {
        const dx = l.k.at[i * 4] - b.x, dy = l.k.at[i * 4 + 2] - b.y, r = b.r + hit.r * l.k.at[i * 4 + 3] + early;
        if (dx * dx + dy * dy > r * r) continue;
        const was = l.k.live[i] >= 0 ? this.live[l.k.live[i]] : null, d = Math.hypot(dx, dy) || 1, nx = dx / d, ny = dy / d;
        if (was) { if (was.how === "bend") { was.ax += (ny * 0.7 + (b.vy / speed) * 0.5 - was.ax) * 0.3; was.az += (-nx * 0.7 - (b.vx / speed) * 0.5 - was.az) * 0.3; if (was.tip < 1.05) was.spin = Math.max(was.spin, 3 + speed * 0.12); } continue; }
        const kick = 2.5 + speed * 0.55, side = Math.sign(b.vx * dy - b.vy * dx) || 1, ox = -b.vy / speed * side, oy = b.vx / speed * side;
        const o: Live = hit.how === "bend" ? { t: 0, x: 0, y: 0, h: 0, vx: 0, vy: 0, vh: 0, turn: 0, tip: 0, spin: 2.5 + speed * 0.2, ax: ny * 0.6 + (b.vy / speed) * 0.7, az: -nx * 0.6 - (b.vx / speed) * 0.7, how: "bend" }
          : hit.how === "hop" ? { t: 0, x: 0, y: 0, h: 0, vx: ox * (7 + Math.random() * 4), vy: oy * (7 + Math.random() * 4), vh: 8 + Math.random() * 3, turn: 0, tip: 0, spin: 6.2832 / 0.9, ax: oy, az: -ox, how: "hop" }
          : { t: 0, x: 0, y: 0, h: 0.1, vx: b.vx * (0.7 + Math.random() * 0.3) + nx * kick * 0.6, vy: b.vy * (0.7 + Math.random() * 0.3) + ny * kick * 0.6, vh: 3.5 + speed * 0.24 + Math.random() * 3, turn: 0, tip: 0, spin: 5 + Math.random() * 9, ax: ny + Math.random() - 0.5, az: -nx + Math.random() - 0.5, how: "fly" };
        let at = this.live.indexOf(null); if (at < 0) at = this.live.length;
        if (at > 240) continue;
        this.live[at] = Object.assign(o, { k: l.k, i }); l.k.live[i] = at;
        this.onHit?.(hit.sound, l.k.at[i * 4], l.k.at[i * 4 + 2], l.k.at[i * 4 + 1], b.mine);
      }
    }
  }
  private move(bodies: readonly Body[], dt: number): void {
    for (let n = 0; n < this.live.length; n++) {
      const o = this.live[n]; if (!o) continue;
      o.t += dt;
      const X = o.k.at[o.i * 4], Y = o.k.at[o.i * 4 + 2], free = () => bodies.every((b) => Math.abs(b.x - X) + Math.abs(b.y - Y) > 26), done = () => { o.k.live[o.i] = -1; this.live[n] = null; };
      if (o.how === "bend") { o.spin += (-o.tip * 46 - o.spin * 2.1) * dt; o.tip += o.spin * dt; if (o.tip > 1.35) { o.tip = 1.35; o.spin = 0; } if (o.t > 5 || (o.t > 1 && Math.abs(o.tip) < 0.004 && Math.abs(o.spin) < 0.04)) done(); continue; }
      if (o.how === "hop") {
        if (o.h >= 0 && o.t < 0.95) { o.vh -= 20 * dt; o.h = Math.max(0, o.h + o.vh * dt); o.x += o.vx * dt; o.y += o.vy * dt; o.tip = Math.min(6.2832, o.t * o.spin); } else { o.h = 0; o.tip = 0; if (o.t > 14 && free()) { o.x *= 1 - dt * 1.5; o.y *= 1 - dt * 1.5; if (Math.hypot(o.x, o.y) < 0.3) done(); } }
        continue;
      }
      if (o.vh || o.h > 0) {
        o.vh -= 22 * dt; o.h += o.vh * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.tip += o.spin * dt;
        if (o.h < 0) { o.h = 0; o.vh = o.vh < -3 ? -o.vh * 0.42 : 0; o.vx *= 0.6; o.vy *= 0.6; o.spin *= 0.6; if (!o.vh) { o.vx = o.vy = 0; o.tip = (Math.round(o.tip / 1.5708 - 0.5) + 0.5 + 0.5) * 1.5708; } }
      }
      if (o.t > 12 && free()) { o.turn += dt * 2.4; if (o.turn > 2) done(); }
    }
  }
  private pose(k: Kin, i: number, o: Live, out: Float32Array, to: number): void {
    M.fromArray(k.m, i * 16); const x = k.at[i * 4], h = k.at[i * 4 + 1], y = k.at[i * 4 + 2], size = k.kind.size * k.at[i * 4 + 3];
    AX.set(o.ax, 0, o.az); if (AX.lengthSq() < 1e-4) AX.set(1, 0, 0); AX.normalize();
    // Things that lie down turn around their middle, trees around their foot.
    const mid = o.how === "bend" ? 0 : size * 0.45;
    T.makeRotationAxis(AX, o.tip); M.premultiply(S1.makeTranslation(-x, -h - mid, -y)).premultiply(T);
    const gone = o.how === "fly" ? (o.turn < 1 ? 1 - o.turn : 0) : 1, back = o.how === "fly" && o.turn > 1 ? o.turn - 1 : 0;
    if (back > 0) { M.fromArray(k.m, i * 16); const q = back * back * (3 - 2 * back) * (1 + Math.sin(back * 3.14) * 0.25); for (let e = 0; e < 11; e++) M.elements[e] *= q; } else { if (gone < 1) M.premultiply(S1.makeScale(gone, gone, gone)); M.premultiply(S1.makeTranslation(x + o.x, h + mid + o.h - (o.how === "fly" && !o.vh ? mid * 0.35 : 0), y + o.y)); }
    M.toArray(out, to);
  }
  dispose(): void { this.obj.removeFromParent(); for (const k of this.kins.values()) { k.near.dispose(); k.far?.dispose(); k.kind.near.dispose(); k.kind.far?.dispose(); } }
}
const S1 = new THREE.Matrix4();
