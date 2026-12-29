import * as THREE from "three";
import { dice } from "../../../core/client/nature.ts";
import type { Point } from "../course.ts";
import { outward } from "./fields.ts";

export interface KerbLook {
  /** The shape when you cut through it: metres away from the hole, and height. The first points are the side that a ball hits, at 0. */ shape?: readonly (readonly [out: number, up: number])[];
  /** Stones, logs or bricks of this long with a gap between them. Without it, it is one piece. */ piece?: number; gap?: number;
  /** One of these for every piece, and how much each differs in height, length and tone, 0..1. */ colors: readonly string[]; uneven?: number;
  /** In this order instead of by luck, for stripes. */ stripes?: boolean;
  /** Leave out the pieces for which this is true, for example where nothing but sea is. */ skip?: (p: Point) => boolean;
  /** Below the ground, in metres. */ deep?: number;
}
/** Half round, as wide as a hand. */
export const ROUND = (wide = 0.44, high = 0.46, foot = -0.75): [number, number][] => [[0, foot], [0, high * 0.62], [wide * 0.07, high * 0.83], [wide * 0.22, high * 0.96], [wide * 0.5, high], [wide * 0.78, high * 0.96], [wide * 0.93, high * 0.83], [wide, high * 0.62], [wide, foot]];
export const SQUARE = (wide = 0.44, high = 0.46, foot = -0.75, r = 0.07): [number, number][] => [[0, foot], [0, high - r], [r * 0.3, high - r * 0.3], [r, high], [wide - r, high], [wide - r * 0.3, high - r * 0.3], [wide, high - r], [wide, foot]];

/** Long things that follow a line: kerbs, walls, rails, ropes and paths. Everything that you add is one shape. */
export class Strip {
  private at: number[] = []; private up: number[] = []; private rgb: number[] = []; private edge: number[] = []; private index: number[] = [];
  private rnd = dice(17);
  /** The side with grass is where the line has it: on the outside of `outward`. */
  along(line: Point[], closed: boolean, L: KerbLook): this {
    const shape = L.shape ?? ROUND(), out = outward(line, closed), n = line.length, total: number[] = [0];
    for (let i = 0; i < (closed ? n : n - 1); i++) { const a = line[i], b = line[(i + 1) % n]; total.push(total[i] + Math.hypot(b.x - a.x, b.y - a.y)); }
    const long = total[total.length - 1], spot = (s: number) => { let i = 0; while (i + 2 < total.length && total[i + 1] < s) i++; const k = Math.min(1, Math.max(0, (s - total[i]) / (total[i + 1] - total[i] || 1))), a = line[i], b = line[(i + 1) % n], u = out[i], v = out[(i + 1) % n]; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, ox: u.x + (v.x - u.x) * k, oy: u.y + (v.y - u.y) * k }; };
    const side = shape.map(([o, h], i) => { const a = shape[Math.max(0, i - 1)], b = shape[Math.min(shape.length - 1, i + 1)], x = -(b[1] - a[1]), y = b[0] - a[0], l = Math.hypot(x, y) || 1; return { o, h, x: x / l, y: y / l }; });
    const uneven = L.uneven ?? 0.3, rnd = this.rnd, count = L.piece ? Math.max(closed ? 3 : 1, Math.round(long / L.piece)) : 1, gap = L.piece ? L.gap ?? 0.05 : 0, c = new THREE.Color();
    // Where one piece ends and the next begins.
    const cuts = Array.from({ length: count + 1 }, (_, i) => ((i + (i && i < count ? (rnd() - 0.5) * uneven * 0.9 : 0)) / count) * long);
    for (let p = 0; p < count; p++) {
      const from = cuts[p] + gap / 2, to = cuts[p + 1] - gap / 2, mid = spot((from + to) / 2); if (L.skip?.({ x: mid.x - mid.ox * 0.4, y: mid.y - mid.oy * 0.4 })) continue;
      const stops = [from, ...total.filter((s) => s > from + 0.02 && s < to - 0.02), to], tall = 1 + (rnd() - 0.5) * uneven * 0.35, first = this.at.length / 3, m = side.length;
      c.set(L.colors[L.stripes ? p % L.colors.length : Math.floor(rnd() * L.colors.length)]).multiplyScalar(1 + (rnd() - 0.5) * uneven * 0.3);
      const one = (s: number, cap = 0) => {
        const q = spot(s), l = Math.hypot(q.ox, q.oy) || 1, nx = q.ox / l, ny = q.oy / l;
        for (const w of side) {
          const h = w.h > 0 ? w.h * tall : w.h - (L.deep ?? 0); this.at.push(q.x + q.ox * w.o, h, q.y + q.oy * w.o);
          // Ends are a bit rounder than flat.
          if (cap) this.up.push(ny * cap * 0.8 + nx * w.x * 0.4, w.y * 0.4, -nx * cap * 0.8 + ny * w.x * 0.4); else this.up.push(nx * w.x, w.y, ny * w.x);
          const k = 0.62 + 0.38 * Math.min(1, Math.max(0, (h + 0.15) / 0.5)); this.rgb.push(c.r * k, c.g * k, c.b * k); this.edge.push(w.y > 0.3 && w.y < 0.95 ? 0.7 : 0);
        }
      };
      for (const s of stops) one(s);
      for (let i = 0; i + 1 < stops.length; i++) for (let k = 0; k + 1 < m; k++) { const a = first + i * m + k, b = a + m; this.index.push(a, b, a + 1, b, b + 1, a + 1); }
      if (L.piece || !closed) for (const [s, cap] of [[from, 1], [to, -1]] as const) { const f = this.at.length / 3; one(s, cap); for (let k = 1; k + 1 < m; k++) this.index.push(f, ...(cap > 0 ? [f + k, f + k + 1] : [f + k + 1, f + k])); }
    }
    return this;
  }
  get empty(): boolean { return !this.index.length; }
  shape(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), F = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute("position", F(this.at, 3)); g.setAttribute("normal", F(this.up, 3)); g.setAttribute("color", F(this.rgb, 3)); g.setAttribute("edge", F(this.edge, 1)); g.setIndex(this.index);
    return g;
  }
  mesh(material: THREE.Material): THREE.Mesh { const m = new THREE.Mesh(this.shape(), material); m.castShadow = m.receiveShadow = true; m.userData.own = true; return m; }
}
