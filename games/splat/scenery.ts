import { CELL, CRATE, WINDOW, type Spot } from "./level.ts";
import { Breakage } from "./schema.ts";
import type { PaintSim } from "./sim.ts";
import type { Hit, Solid } from "./solids.ts";
import { squareOf } from "./squares.ts";

type Point = Spot & { z: number };
const sideOf = (alongX: boolean, speed: number) => Number(alongX) + (speed < 0 ? 2 : 0);
export const braceKey = (cell: number, side: number) => cell * 4 + side;
export const braceSlope = (side: number) => (side % 2 ? 1 : -1) * (CRATE.height - 2 * CRATE.trim) / (CRATE.width - 2 * CRATE.trim);

/** One entry per broken part for the whole round, including for people who join late. */
export class Scenery {
  private gone = new Set<number>();
  private boxes = new Map<number, Solid>();
  private sim: PaintSim;
  constructor(sim: PaintSim) { this.sim = sim; }
  reset(): void {
    this.gone.clear(); this.sim.state.broken.clear(); this.boxes.clear();
    const f = this.sim.field;
    for (const box of f.solids) if (box.look === "crate") {
      const cell = squareOf(f, box.x, box.y);
      if (!f.roof[cell]) this.boxes.set(cell, box); // A cupboard indoors.
    }
  }
  private split(cell: number, side: number, u: number, z: number): void {
    const key = this.sim.field.windows.has(cell) ? cell * 4 : braceKey(cell, side);
    if (this.gone.has(key)) return;
    this.gone.add(key);
    this.sim.state.broken.push(new Breakage({ cell, side, u, z }));
  }

  /** Only the segment the projectile actually flew. A player or a wall can stop it short. */
  cross(x: number, y: number, z: number, to: Point): void {
    const f = this.sim.field;
    if (!f.windows.size || Math.max(z, to.z) < WINDOW.sill || Math.min(z, to.z) > WINDOW.top) return;
    const first = squareOf(f, Math.min(x, to.x), Math.min(y, to.y)), last = squareOf(f, Math.max(x, to.x), Math.max(y, to.y));
    for (let row = first - first % f.cols; row <= last; row += f.cols) for (let c = first % f.cols; c <= last % f.cols; c++) {
      const cell = row + c, pane = f.windows.get(cell);
      if (!pane) continue;
      const dx = to.x - x, dy = to.y - y, speed = pane.alongX ? dy : dx;
      if (!speed) continue;
      const t = (pane.alongX ? pane.y - y : pane.x - x) / speed;
      if (t < 0 || t > 1) continue;
      const u = pane.alongX ? x + dx * t - pane.x : y + dy * t - pane.y, h = z + (to.z - z) * t;
      if (h > WINDOW.sill && h < WINDOW.top && Math.abs(u) < CELL / 2 - WINDOW.post) this.split(cell, sideOf(pane.alongX, speed), u, h);
    }
  }

  blast(x: number, y: number, z: number, radius: number): void {
    const h = (WINDOW.top + WINDOW.sill) / 2;
    for (const [cell, p] of this.sim.field.windows) {
      if (this.gone.has(cell * 4) || Math.hypot(p.x - x, p.y - y, h - z) > radius || !this.sim.clear(x, y, z, p.x, p.y, h)) continue;
      this.split(cell, sideOf(p.alongX, p.alongX ? p.y - y : p.x - x), 0, h);
    }
    // Only the side facing the blast. Stop just outside it when testing for cover.
    const edge = CRATE.width / 2 + 0.01, height = CRATE.height / 2;
    for (const [cell, box] of this.boxes) {
      const dx = x - box.x, dy = y - box.y, alongX = Math.abs(dy) > Math.abs(dx), offset = alongX ? dy : dx;
      const side = sideOf(alongX, offset);
      if (Math.abs(offset) < edge || Math.abs(offset) > radius + edge || this.gone.has(braceKey(cell, side))) continue;
      const u = box.x + (alongX ? 0 : Math.sign(dx) * edge), v = box.y + (alongX ? Math.sign(dy) * edge : 0);
      if (Math.hypot(u - x, v - y, height - z) <= radius && this.sim.clear(x, y, z, u, v, height)) this.split(cell, side, 0, height);
    }
  }

  /** The side boards cover a solid box. Only a hit along the diagonal takes a board off. */
  wood(box: Solid, normal: Hit, at: Point): void {
    const cell = squareOf(this.sim.field, box.x, box.y);
    if (normal.nz || !this.boxes.has(cell)) return;
    const side = sideOf(!!normal.ny, normal.nx || normal.ny);
    const u = normal.nx ? at.y - box.y : at.x - box.x;
    if (Math.abs(u) <= box.w / 2 - CRATE.trim && Math.abs(at.z - box.z1 / 2 - u * braceSlope(side)) <= CRATE.trim) this.split(cell, side, u, at.z);
  }
}
