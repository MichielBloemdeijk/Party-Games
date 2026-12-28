import * as THREE from "three";
import { colorOf } from "../../../core/client/character.ts";
import type { Homes as Berths } from "../flight.ts";
import { GROUND, berths, homeAt, placeOf, type HomePlace } from "../home.ts";
import type { Fx, Home, Ship, ShipState } from "../schema.ts";
import { BARE, groundOf } from "./garden.ts";
import { free, fuse, group, random, roughly } from "./kit.ts";
import { Meadow, WIND, air, meadow } from "./nature.ts";
import { modern } from "./models.ts";
import { PIECES } from "../pieces.ts";
import { pieceView, pose, type Around } from "./pieces.ts";
import { NearShip, join } from "./ship.ts";
import { note, plop, tune } from "./sounds.ts";

/** The tools and the picture know ships. For them a home is a ship with one room: the ground. */
const ships = new WeakMap<Home, Ship>();
export function asShip(h: Home, gold: Iterable<string> = []): Ship {
  let s = ships.get(h);
  if (!s) {
    const ground = { part: "ground", x: 0, y: 0, color: 0, look: 0, owner: "", loan: 0 };
    ships.set(h, (s = { rooms: new Map([[String(GROUND), ground]]), pieces: h.pieces, stickers: h.stickers, authors: h.authors, things: new Map(), gold: [...gold], hull: [0, 0], slot: 0, burn: false, at: 0, goes: 0 } as unknown as Ship));
  }
  return s;
}
export const colorOfHome = (h: Home): string => colorOf({ color: h.color, team: 0 });
/** What still can be seen from far away. */
const LARGE = ["hut", "cup", "rocketcup", "flagpole", "pine", "tree", "palm", "cactus", "nose", "mushroom"], MOST = 10;

/** Somebody's planet from far away: the ground and a few large things. */
class FarHome {
  readonly obj = new THREE.Group();
  private key = "";
  private check = Math.random() * 0.6;
  private stuff: THREE.Group | null = null;
  /** From very far away only the planet itself is drawn. */
  see(eye: THREE.Vector3): void { if (this.stuff) this.stuff.visible = this.obj.position.distanceToSquared(eye) < 110 ** 2; }
  update(h: Home, place: HomePlace, dt: number, may: boolean): boolean { return roughly(0.45, () => this.make(h, place, dt, may)); }
  private make(h: Home, place: HomePlace, dt: number, may: boolean): boolean {
    if (!may || (this.check -= dt) > 0) return false;
    this.check = 1;
    const large = [...h.pieces.values()].filter((q) => LARGE.includes(q.what)).sort((a, b) => LARGE.indexOf(a.what) - LARGE.indexOf(b.what)).slice(0, MOST), key = `${h.rev},${h.color},${h.seed},${large.map((p) => modern(p.what)).join()}`;
    if (key === this.key) return false;
    this.key = key;
    this.dispose();
    const c = colorOfHome(h), g = group(), { ball } = groundOf(place, c, 6, random(1));
    for (const p of large) { const v = pieceView(p, c); pose(v.obj, p); g.add(v.obj); }
    this.obj.add(ball, air(place.r, meadow(c), h.seed, false), (this.stuff = group(...join(g))));
    return true;
  }
  dispose(): void { for (const o of [...this.obj.children]) free(o); }
}

export interface Frame {
  state: ShipState; dt: number; t: number; may: boolean; builds: boolean;
  /** The home that you walk on, or 0. */ on: number;
  /** The middle of the picture, in space. */ x: number; y: number;
  eye: THREE.Vector3 | null;
  put(o: THREE.Object3D, x: number, y: number, z: number, a: number): void;
  spray(at: THREE.Vector3, n: number, color: string, how: object): void;
  last: Around["last"];
}
/** Draws everybody's planet: the one where you are with everything on it, the others from far away. */
export class HomesView {
  readonly near: NearShip;
  readonly obj = new THREE.Group();
  /** Whose planet is drawn with everything on it. */
  shown = "";
  private home: Home | null = null;
  private far = new Map<string, FarHome>();
  private place: HomePlace | null = null;
  private meadow: Meadow | null = null;
  private trimmed = "";
  constructor() {
    this.near = new NearShip((color) => {
      const p = this.place!, rnd = random(this.home!.seed + 3), { ball, more } = groundOf(p, color, 20, rnd), still = [ball, ...fuse(more)], look = new THREE.Vector3(p.look[0], p.look[2], p.look[1]);
      this.meadow = new Meadow(p, meadow(color), ["#ffffff", "#ffd95a", "#ff9fc4", "#ff8a5c", "#c3a0ff"], rnd, { at: look, r: BARE }); this.trimmed = "";
      return { obj: group(ball, more, this.meadow.obj, air(p.r, meadow(color), this.home!.seed, true)), still, glass: [], does: [], skin: [] };
    });
    this.obj.add(this.near.obj);
  }
  /** Returns false when others have to wait, because this one built something. */
  update(f: Frame): boolean {
    const { state } = f;
    let id = homeAt(state, f.on)?.id ?? "", best = 48, may = f.may;
    if (!id) for (const [k, h] of state.homes) { const p = placeOf(k, h), d = Math.hypot(p.x - f.x, p.y - f.y); if (d < best) { best = d; id = k; } }
    const h = state.homes.get(id) ?? null;
    if (h !== this.home) { this.near.clear(); this.home = h; }
    this.shown = id;
    this.near.obj.visible = !!h;
    if (h) {
      this.place = placeOf(id, h);
      f.put(this.near.obj, this.place.x, this.place.y, -this.place.r * 0.55 + 1, 0);
      this.near.obj.updateMatrixWorld(true);
      const around: Omit<Around, "me" | "spray"> = { t: f.t, engines: false, note, home: h, last: f.last };
      this.near.update(asShip(h, state.ships.get(id)?.gold), id, colorOfHome(h), around, f.on ? f.eye : null, f.spray, f.dt, false, f.builds);
      if (this.near.busy) may = false;
      WIND.time.value = f.t; if (f.eye && f.on) WIND.foot.value.copy(f.eye).sub(this.near.obj.position).multiplyScalar(1 - 1.5 / Math.max(3, f.eye.distanceTo(this.near.obj.position))).add(this.near.obj.position); else WIND.foot.value.setScalar(1e5);
      const key = `${h.rev},${h.pieces.size}`;
      if (this.meadow && key !== this.trimmed) { this.trimmed = key; this.meadow.trim([...h.pieces.values()].map((q) => ({ at: new THREE.Vector3(q.x, q.z, q.y).normalize(), r: q.what === "pond" ? 2.3 : Math.max(0.3, ...(PIECES[q.what]?.solids ?? []).map(([x, y, r]) => Math.hypot(x, y) + r)) * (q.size / 100) }))); }
    }
    for (const [k, v] of this.far) if (!state.homes.has(k)) { v.dispose(); v.obj.removeFromParent(); this.far.delete(k); }
    for (const [k, q] of state.homes) {
      let v = this.far.get(k);
      if (!v) { this.far.set(k, (v = new FarHome())); this.obj.add(v.obj); }
      const p = placeOf(k, q);
      f.put(v.obj, p.x, p.y, -p.r * 0.55 + 1, 0);
      // The far one stays until the near one has its ground.
      v.obj.visible = k !== id || !this.near.ready; if (f.eye) v.see(f.eye);
      if (v.update(q, p, f.dt, may)) may = false;
    }
    return may;
  }
  private map: Berths = new Map();
  private asked = 0;
  /** Where ships can land, looked up again now and then. */
  berths(state: ShipState): Berths { if (performance.now() > this.asked) { this.asked = performance.now() + 500; this.map = berths(state); } return this.map; }
  /** Where the fire of this planet burns, for a warm light around it. */
  fire(): THREE.Vector3 | null {
    const p = this.home && [...this.home.pieces.values()].find((q) => q.what === "campfire");
    return p ? new THREE.Vector3(p.x, p.z, p.y).multiplyScalar(0.001 * (1 + 0.9 / 10)) : null;
  }
  /** All other planets, and how large they are. */
  balls(state: ShipState, add: (o: THREE.Object3D, r: number) => void): void { for (const [k, v] of this.far) { const h = state.homes.get(k); if (h) add(v.obj, placeOf(k, h).r); } }
  /** Above somebody's planet, for its name. */
  above(id: string): THREE.Vector3 | null { const o = this.far.get(id)?.obj; return o ? new THREE.Vector3(0, 15, 0).add(o.position) : null; }
  event(f: Extract<Fx, { k: "home" }>, on: number): void {
    if (f.on !== on) return;
    const o = this.near.pieceObject(String(f.piece));
    if (f.does === "put") { plop(0, 1); if (o) this.burst?.(o.getWorldPosition(new THREE.Vector3())); }
    else if (f.does === "stick") return;
    else if (f.does === "posted") tune([659, 880], 0.08);
    else this.near.react(f);
  }
  burst: ((at: THREE.Vector3) => void) | null = null;
}
