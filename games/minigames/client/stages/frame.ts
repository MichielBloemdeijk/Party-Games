import * as THREE from "three";
import type { Shot } from "../stage.ts";

/** What has to fit in the picture: a box on the floor, `high` metres tall. */
export interface Room { x0: number; x1: number; z0: number; z1: number; high: number; /** Its corners do not count. */ round?: boolean }
/** The part of the picture for it, from -1 to 1 like the graphics card counts: left, right, bottom, top. */
export type Part = [number, number, number, number];
const FOV = Math.tan((46 / 2) * (Math.PI / 180));

/**
 * A camera that looks at a room from the front, `pitch` radians down. It finds the place from which the room fills its part of
 * the picture, so that what is left at the top is free for the world behind it. When the picture is too narrow it follows you.
 */
export class Framing {
  private from = new THREE.Vector3(); private to = new THREE.Vector3(); private a = new THREE.Vector3(); private b = new THREE.Vector3(); private fresh = true;
  /** Puts the camera there at once, for another minigame or a new round. */
  cut(): void { this.fresh = true; }

  private edge: [number, number][] = []; private then = 0;
  /** Seconds since the last picture. The slow motion at the end does not count here. */
  private step(): number { const t = performance.now() / 1000, dt = Math.min(0.1, t - this.then); this.then = t; return dt; }

  /** The nearest place from which all of it fits. */
  private solve(r: Room, pitch: number, part: Part, aspect: number, most: number): { d: number; x: number; z: number; fits: boolean } {
    const s = Math.sin(pitch), c = Math.cos(pitch), [l, rt, bo, to] = part, mx = (r.x0 + r.x1) / 2, mz = (r.z0 + r.z1) / 2;
    this.edge = r.round ? Array.from({ length: 16 }, (_, i) => [mx + Math.cos((i / 8) * Math.PI) * (r.x1 - mx), mz + Math.sin((i / 8) * Math.PI) * (r.z1 - mz)]) : [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]];
    const seen = (d: number, tx: number, tz: number) => {
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const [x, z] of this.edge) for (const y of [0, r.high]) {
        const px = x - tx, pz = z - tz, deep = d - pz * c - y * s, u = px / (deep * FOV * aspect), v = (y * c - pz * s) / (deep * FOV);
        x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v);
      }
      return { x0, x1, y0, y1 };
    };
    const place = (d: number) => {
      let x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2;
      for (let i = 0; i < 8; i++) { const e = seen(d, x, z), dx = (e.x0 + e.x1) / 2 - (l + rt) / 2, dy = (e.y0 + e.y1) / 2 - (bo + to) / 2; x += dx * d * FOV * aspect * 0.9; z -= (dy * d * FOV * 0.9) / Math.max(0.2, s); }
      return { x, z, e: seen(d, x, z) };
    };
    let near = 4, far = 80;
    for (let i = 0; i < 18; i++) { const d = (near + far) / 2, { e } = place(d); if (e.x1 - e.x0 > rt - l || e.y1 - e.y0 > to - bo) near = d; else far = d; }
    const d = Math.min(far, most), p = place(d);
    return { d, x: p.x, z: p.z, fits: far <= most };
  }
  private key = ""; private best = { d: 10, x: 0, z: 0, fits: true };

  /** `me` is where you are, for when it does not fit. `most` is how far away the camera may be at most. */
  shot(r: Room, pitch: number, part: Part, me: { x: number; y: number }, most: number, calm = 5): Shot {
    const aspect = innerWidth / Math.max(1, innerHeight), key = [r.x0, r.x1, r.z0, r.z1, r.high, pitch, ...part, aspect, most].map((v) => v.toFixed(2)).join();
    if (key !== this.key) { this.key = key; this.best = this.solve(r, pitch, part, aspect, most); }
    const { d, fits } = this.best; let { x, z } = this.best;
    if (fits) { x += me.x * 0.05; z += me.y * 0.03; }
    else {
      const half = d * FOV * aspect, roomX = Math.max(0, (r.x1 - r.x0) / 2 + 0.8 - half * 0.92), roomZ = Math.max(0, (r.z1 - r.z0) / 2 - (d * FOV * 0.62) / Math.max(0.3, Math.sin(pitch)));
      x += Math.max(-roomX, Math.min(roomX, me.x - (r.x0 + r.x1) / 2)); z += Math.max(-roomZ, Math.min(roomZ, me.y - (r.z0 + r.z1) / 2));
    }
    return this.go([x, Math.sin(pitch) * d, z + Math.cos(pitch) * d], [x, 0, z], calm);
  }
  private spots = ""; private far = 10; private mid: [number, number] = [0, 0];
  /** Looks from the front, `pitch` radians down, from the nearest place where all these points [x, up, z] are in their part of the picture. */
  around(points: [number, number, number][], pitch: number, part: Part, calm = 5, most = 60): Shot {
    const aspect = innerWidth / Math.max(1, innerHeight), key = [...points.flat(), pitch, ...part, aspect].map((v) => v.toFixed(2)).join(), s = Math.sin(pitch), c = Math.cos(pitch), mx = (Math.min(...points.map((p) => p[0])) + Math.max(...points.map((p) => p[0]))) / 2;
    if (key !== this.spots) {
      this.spots = key; const [l, rt, bo, to] = part;
      // `up` moves the picture along its own height.
      const seen = (d: number, x0: number, up: number) => { let a = 9, b = -9, e = 9, f = -9; for (const [x, y, z] of points) { const v0 = y * c - z * s - up, deep = d - z * c - y * s, u = (x - x0) / (deep * FOV * aspect), v = v0 / (deep * FOV); a = Math.min(a, u); b = Math.max(b, u); e = Math.min(e, v); f = Math.max(f, v); } return [a, b, e, f]; };
      const place = (d: number) => { let x = mx, up = 0; for (let i = 0; i < 9; i++) { const [a, b, e, f] = seen(d, x, up); x += ((a + b) / 2 - (l + rt) / 2) * d * FOV * aspect * 0.9; up += ((e + f) / 2 - (bo + to) / 2) * d * FOV * 0.9; } return { x, up, e: seen(d, x, up) }; };
      let near = 4, far = most; for (let i = 0; i < 18; i++) { const d = (near + far) / 2, { e } = place(d); if (e[1] - e[0] > rt - l || e[3] - e[2] > to - bo) near = d; else far = d; }
      const p = place(far); this.far = far; this.mid = [p.x, p.up];
    }
    const [x, up] = this.mid, d = this.far; return this.go([x, up * c + s * d, -up * s + c * d], [x, up * c, -up * s], calm);
  }
  /** Moves softly to any other place. */
  go(from: [number, number, number], to: [number, number, number], calm = 3): Shot {
    this.a.set(...from); this.b.set(...to);
    const k = this.fresh ? 1 : 1 - Math.exp(-calm * this.step()); this.fresh = false;
    this.from.lerp(this.a, k); this.to.lerp(this.b, k);
    return { from: [this.from.x, this.from.y, this.from.z], to: [this.to.x, this.to.y, this.to.z] };
  }
}
/** The part of the picture that no panel covers: the board is on the right, and on phones the buttons are below. */
export function openPart(top: number, overview = false): Part {
  const w = innerWidth, h = innerHeight, tall = h > w;
  if (overview) return w > 860 ? [-Math.max(0.3, 1 - 640 / w), Math.max(0.3, 1 - 640 / w), -0.8, 0.7] : [-0.95, 0.95, -0.7, 0.7];
  if (tall) return [-0.97, 0.97, -0.5, 0.45];
  return [-0.97, Math.max(0.5, 1 - (2 * Math.min(190, w * 0.15)) / w), -0.95, top];
}
