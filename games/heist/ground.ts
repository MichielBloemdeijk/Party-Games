import { CELL, DOOR, carGap, dock, flood, nodeOf, underCar, type Door, type Place, type Spot } from "./place.ts";

/** What is in the way right now: the building, the doors that are still locked and the cars that have not left. The pages use it too. */
export class Ground {
  readonly place: Place;
  /** 0 is free, 1 stops everything, 2 is low, so things fly over it and guards look over it. */
  readonly block: Uint8Array;
  private flows = new Map<string, Uint16Array>();

  constructor(place: Place) {
    this.place = place;
    this.block = new Uint8Array(place.cells.length);
    this.update(() => 0, () => false);
  }

  /** Call when a lock opens, a car leaves or a desk breaks. */
  update(lock: (door: number) => number, gone: (car: number) => boolean, broken?: Iterable<number>): void {
    const { w, h, cells, doors, cars } = this.place;
    for (let i = 0; i < cells.length; i++) this.block[i] = cells[i] === CELL.EDGE || cells[i] === CELL.WALL || cells[i] === CELL.TALL ? 1 : cells[i] === CELL.LOW ? 2 : 0;
    if (broken) for (const i of broken) this.block[i] = 0;
    doors.forEach((d, n) => { if (lock(n) > 0) for (const [x, y] of squares(d)) this.block[y * w + x] = 1; });
    cars.forEach((c, n) => { if (!gone(n)) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (underCar(c, x + 0.5, y + 0.5)) this.block[y * w + x] = 2; });
    this.flows.clear();
  }

  at(x: number, y: number): number { return x < 0 || y < 0 || x >= this.place.w || y >= this.place.h ? 1 : this.block[Math.floor(y) * this.place.w + Math.floor(x)]; }
  solid = (x: number, y: number): boolean => this.at(x, y) > 0;
  tall = (x: number, y: number): boolean => this.at(x, y) === 1;
  /** Something that breaks, such as a desk, and is still whole. -1 when there is none. */
  desk(x: number, y: number): number { const i = Math.floor(y) * this.place.w + Math.floor(x); return this.at(x, y) === 2 && this.place.cells[i] === CELL.LOW ? i : -1; }
  inside(x: number, y: number): boolean { const c = this.place.cells[Math.floor(y) * this.place.w + Math.floor(x)]; return c >= CELL.FLOOR; }
  /** Does a circle fit here? */
  clear(x: number, y: number, r: number): boolean {
    for (let cy = Math.floor(y - r); cy <= Math.floor(y + r); cy++) for (let cx = Math.floor(x - r); cx <= Math.floor(x + r); cx++) {
      if (!this.solid(cx, cy)) continue;
      const dx = x - Math.max(cx, Math.min(cx + 1, x)), dy = y - Math.max(cy, Math.min(cy + 1, y));
      if (dx * dx + dy * dy < r * r - 1e-6) return false;
    }
    return true;
  }
  /** Can somebody at the one spot see the other? */
  sees(x: number, y: number, tx: number, ty: number): boolean {
    const d = Math.hypot(tx - x, ty - y), n = Math.ceil(d / 0.2);
    for (let i = 1; i < n; i++) if (this.tall(x + (tx - x) * i / n, y + (ty - y) * i / n)) return false;
    return true;
  }
  /** A spot close by where a person fits. */
  near(x: number, y: number): Spot {
    if (this.clear(x, y, 0.33)) return { x, y };
    for (let r = 0.25; r < 6; r += 0.25) for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, nx = x + Math.cos(a) * r, ny = y + Math.sin(a) * r; if (this.clear(nx, ny, 0.33)) return { x: nx, y: ny }; }
    return { x, y };
  }
  dock(car: number, off = 0): Spot { return dock(this.place.cars[car], off); }
  gap(car: number, x: number, y: number): number { return carGap(this.place.cars[car], x, y); }

  /** The way to a spot from everywhere. With `keys`, locked doors are not in the way. */
  way(to: Spot, keys = false): Uint16Array {
    const node = nodeOf(this.place, to), key = `${node}/${keys}`;
    let f = this.flows.get(key);
    if (!f) {
      if (this.flows.size > 160) this.flows.clear();
      const shut = keys ? (x: number, y: number) => this.at(x, y) > 0 && !this.door(x, y) : (x: number, y: number) => this.at(x, y) > 0;
      this.flows.set(key, (f = flood(this.place, node, shut, true)));
    }
    return f;
  }
  /** Which locked door is here? */
  door(x: number, y: number): Door | null {
    const fx = Math.floor(x), fy = Math.floor(y);
    return this.place.doors.find((d) => d.kind !== DOOR.OPEN && squares(d).some(([a, b]) => a === fx && b === fy)) ?? null;
  }
  /** How far it is to where this way leads. */
  steps(flow: Uint16Array, at: Spot): number {
    const n = nodeOf(this.place, at), w = this.place.w;
    return Math.min(flow[n], flow[n - 1] + 1, flow[n + 1] + 1, flow[n - w] + 1, flow[n + w] + 1);
  }
  /** Which way to walk now. `ahead` is how many steps to look forward: with something big it has to be one. */
  head(flow: Uint16Array, at: Spot, ahead = 2): Spot {
    const { w } = this.place;
    let n = nodeOf(this.place, at), best = flow[n];
    for (const m of [n - 1, n + 1, n - w, n + w, n - w - 1, n - w + 1, n + w - 1, n + w + 1]) if (best >= 9999 && flow[m] < best) { best = flow[m]; n = m; }
    for (let i = 0; i < ahead && best < 9999; i++) {
      const from = n;
      for (const m of [from - 1, from + 1, from - w, from + w]) if (flow[m] < best) { best = flow[m]; n = m; }
      if (n === from) break;
    }
    const x = n % w - at.x, y = Math.floor(n / w) - at.y, d = Math.hypot(x, y);
    return d < 0.08 ? { x: 0, y: 0 } : { x: x / d, y: y / d };
  }
  /** The same for something long. It aims for the furthest spot that it can go to in a straight line, so that its nose is ready for the next door. */
  haul(flow: Uint16Array, b: { x: number; y: number; long: number; wide: number }): Spot {
    const { w } = this.place, r = Math.min(b.wide, 0.8) + 0.08;
    let n = nodeOf(this.place, b), best = flow[n], to: Spot | null = null;
    for (const m of [n - 1, n + 1, n - w, n + w, n - w - 1, n - w + 1, n + w - 1, n + w + 1]) if (best >= 9999 && flow[m] < best) { best = flow[m]; n = m; }
    for (let i = 0; i < 7; i++) {
      const x = n % w, y = Math.floor(n / w), d = Math.hypot(x - b.x, y - b.y), parts = Math.ceil(d / 0.3);
      let open = true;
      for (let k = 1; k <= parts && open; k++) open = this.clear(b.x + (x - b.x) * k / parts, b.y + (y - b.y) * k / parts, r);
      if (open && d > 0.3) to = { x: (x - b.x) / d, y: (y - b.y) / d };
      if (!open && to) break;
      const from = n;
      for (const m of [from - 1, from + 1, from - w, from + w]) if (flow[m] < best) { best = flow[m]; n = m; }
      if (n === from) break;
    }
    return to ?? this.head(flow, b, 1);
  }
}
export const squares = (d: Door): [number, number][] => [[d.x, d.y], d.flat ? [d.x + 1, d.y] : [d.x, d.y + 1]];
export const doorAt = (d: Door): Spot => (d.flat ? { x: d.x + 1, y: d.y + 0.5 } : { x: d.x + 0.5, y: d.y + 1 });
