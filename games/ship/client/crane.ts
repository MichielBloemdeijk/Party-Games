import * as THREE from "three";
import { SIDES } from "../deck.ts";
import { hang } from "../glove.ts";
import { C, partOf } from "../parts.ts";
import { ROOF, ballsOf } from "../pieces.ts";
import type { Piece, Room, Ship } from "../schema.ts";
import { coil, sausage } from "./glove.ts";
import { box, cyl, free, fuse, group, mat, mesh } from "./kit.ts";

// The giant glove from the sky that lifts a whole room. When and how high is in ../glove.ts, and who sees it from where in lift.ts.

type V = [number, number, number];
const INK = new THREE.MeshBasicMaterial({ color: "#141a33", side: THREE.BackSide });
INK.userData.keep = true;
/** A dark line around a shape, so that it stays a hand from every side and in front of everything. */
function outline(g: THREE.Group, thick = 0.055): THREE.Group {
  const list: THREE.Mesh[] = [];
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) list.push(o as THREE.Mesh); });
  for (const m of list) {
    const geo = m.geometry.clone(), p = geo.attributes.position, n = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * thick, p.getY(i) + n.getY(i) * thick, p.getZ(i) + n.getZ(i) * thick);
    g.add(new THREE.Mesh(geo, INK));
  }
  return g;
}
/** The room that something on the outside belongs to, the same way as the rules do it. */
export const nearest = (rooms: Room[], p: Piece): Room => { const far = (r: Room) => Math.hypot(Math.max(0, Math.abs(p.x / 1000 - r.x * C) - C / 2), Math.max(0, Math.abs(p.y / 1000 - r.y * C) - C / 2)); return rooms.reduce((a, b) => (far(b) < far(a) ? b : a)); };
/** Where the room was joined to the ship. That side stays open, so everybody can look in and out. */
export function gap(ship: Ship, r: Room): [number, number] {
  const near = SIDES.filter(([x, y]) => [...ship.rooms.values()].some((q) => q.x === r.x + x && q.y === r.y + y));
  // The side that the trip does not go to, so nothing hangs in front of it.
  return (near.find(([x, y]) => x * (ship.liftX - r.x) + y * (ship.liftY - r.y) <= 0) ?? near[0] ?? [0, 1]) as [number, number];
}
/** How high the things on the roof are. The palm stays above them, and above whoever sits in the dome. */
function height(ship: Ship, r: Room): number {
  const rooms = [...ship.rooms.values()], tall = partOf(r.part).dome;
  let top = tall ? tall + 1.12 : 0;
  for (const p of ship.pieces.values()) if (p.out && nearest(rooms, p) === r) for (const [c, k] of ballsOf(p)) top = Math.max(top, c[2] + k - ROOF);
  return Math.min(3.6, Math.max(0.7, top));
}

/** How far the fingers come down over the edge of the roof. A head inside still sees out below them. */
const OVER = 0.85;
/** The hand, with the middle of the roof at 0. Fingers hang on the side of +z and the thumb on the other. `high` is where the palm starts. */
export class Hand {
  readonly obj = new THREE.Group();
  private fingers: THREE.Group; private thumb: THREE.Group;
  constructor(color: string, high: number) {
    // Never the colour of the ship itself, or it would look like a piece of it.
    const own = new THREE.Color(color).getHSL({ h: 0, s: 0, l: 0 }), c = new THREE.Color(own.s > 0.2 && (own.h < 0.09 || own.h > 0.86) ? "#ffc21f" : "#ff4a3a"), m = mat(c, { roughness: 0.5 }), deep = mat(c.clone().multiplyScalar(0.55)), white = mat("#ffffff"), y = high + 0.75;
    const palm = group(mesh(box(3.7, 1.35, 3.5, 0.62), m, [0, y, -0.1]), mesh(cyl(1.12, 1.5, 1.2, 28), m, [0, y + 0.95, -0.35], [-0.12, 0, 0]));
    for (const x of [-0.95, 0, 0.95]) palm.add(sausage([[x, y + 0.6, 1.25], [x, y + 0.72, 0.55], [x, y + 0.7, -0.05]], 0.085, deep));
    // A fat white cuff with a stripe.
    palm.add(mesh(new THREE.TorusGeometry(1.2, 0.36, 14, 34), white, [0, y + 1.6, -0.42], [Math.PI / 2, 0, 0]), mesh(cyl(1.4, 1.28, 0.95, 30), white, [0, y + 2.1, -0.42]), mesh(cyl(1.44, 1.42, 0.22, 30), deep, [0, y + 2.25, -0.42]), mesh(new THREE.TorusGeometry(1.22, 0.24, 12, 34), white, [0, y + 2.6, -0.42], [Math.PI / 2, 0, 0]));
    this.fingers = group(...[-1.32, -0.44, 0.44, 1.32].map((x, i) => { const tip = -OVER - [0.05, 0.2, 0.15, -0.1][i]; return sausage([[x, 0.05, -0.5], [x, 0.12, 0.35], [x * 1.02, -0.3, 0.82], [x * 1.02, (tip - y) * 0.55 - 0.1, 0.86], [x, tip - y + 0.42, 0.66]] as V[], 0.44, m); }));
    this.fingers.position.set(0, y, 1.35);
    this.thumb = group(sausage([[0.9, 0, 0.6], [1.15, -0.1, -0.25], [0.8, -0.55, -0.85], [0.35, (-OVER - y) * 0.6, -0.95], [0, -OVER - 0.25 - y + 0.5, -0.72]] as V[], 0.52, m));
    this.thumb.position.set(0, y, -1.55);
    for (const g of [palm, this.fingers, this.thumb]) { fuse(g); outline(g); }
    this.obj.add(palm, this.fingers, this.thumb);
  }
  /** 0 is wide open and 1 holds on. */
  close(k: number): void { this.fingers.rotation.x = (k - 1) * 0.75; this.thumb.rotation.x = (1 - k) * 0.7; }
}

const smooth = (k: number) => { const v = Math.max(0, Math.min(1, k)); return v * v * (3 - 2 * v); };
/** Where the room is while it hangs: the middle of its roof, how far up it is, and to which side it is open. */
export interface Hang { x: number; y: number; up: number; high: number; dx: number; dy: number }
/** Everything that hangs from the sky over one ship. Put what goes along in `cargo`. */
export class Sling {
  readonly cargo = new THREE.Group();
  /** The last place of the room, also a moment after it is down. */
  at: Hang | null = null;
  private obj = new THREE.Group();
  private hand: Hand | null = null;
  private spring = coil(34);
  private key = "";
  private trip = 0;
  private gone = 9;
  constructor(private to: THREE.Object3D) { to.add(this.cargo, this.obj); this.obj.add(this.spring); this.obj.visible = false; }
  /** `up` is the room that hangs now. */
  update(ship: Ship, up: Room | null, color: string, dt: number): void {
    if (!up) {
      this.cargo.position.set(0, 0, 0); this.cargo.quaternion.identity(); this.cargo.updateMatrix();
      if (!this.obj.visible) return;
      this.gone += dt; this.key = ""; this.trip = 0;
      if (this.at) this.at.up = 0;
      // Opens, and goes back to where it came from.
      this.hand?.close(1 - smooth(this.gone / 0.25));
      this.obj.position.y += dt * Math.max(0, this.gone - 0.12) * 42;
      this.obj.quaternion.slerp(new THREE.Quaternion(), Math.min(1, dt * 8));
      if (this.gone > 1.3) { this.obj.visible = false; this.at = null; }
      return;
    }
    const key = `${ship.lift},${up.x},${up.y},${ship.liftX},${ship.liftY},${color}`;
    if (key !== this.key) {
      this.key = key; this.trip = 0; this.gone = 0;
      const [dx, dy] = gap(ship, up), high = height(ship, up);
      if (this.hand) free(this.hand.obj);
      this.hand = new Hand(color, high + 0.95);
      this.hand.obj.rotation.y = Math.atan2(dx, dy);
      this.obj.add(this.hand.obj);
      this.at = { x: up.x * C, y: up.y * C, up: 0, high, dx, dy };
    }
    this.trip = Math.min(1, this.trip + (dt * 10) / Math.max(1, ship.liftS));
    const h = hang(this.trip), at = this.at!, x = up.x * C, y = up.y * C, ways = Math.hypot(ship.liftX - up.x, ship.liftY - up.y) || 1, ax = (ship.liftX - up.x) / ways, ay = (ship.liftY - up.y) / ways;
    // It leans the way it goes, and swings.
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(h.swing * (0.5 + ay), 0, h.swing * (0.5 - ax)));
    const top = new THREE.Vector3(x, ROOF, y), to = new THREE.Vector3(x + (ship.liftX - up.x) * C * h.way, ROOF + h.up, y + (ship.liftY - up.y) * C * h.way);
    Object.assign(at, { x: to.x, y: to.z, up: h.up });
    this.cargo.quaternion.copy(turn);
    this.cargo.position.copy(to).sub(top.applyQuaternion(turn));
    this.cargo.updateMatrix();
    this.obj.visible = true;
    this.obj.position.copy(to); this.obj.quaternion.copy(turn);
    // On the ship it only takes the edge of the roof, because the neighbours are right next to it. In the air it gets a better grip.
    const over = 0.95 * (1 - smooth((h.up - 0.9) / 1.4));
    this.hand!.close(smooth((h.grip - 0.55) / 0.45));
    this.hand!.obj.position.y = over - 0.95 + (1 - smooth(h.grip / 0.7)) * 11;
    this.spring.position.set(-at.dx * 0.42, this.hand!.obj.position.y + at.high + 0.95 + 3.2, -at.dy * 0.42);
    this.spring.scale.set(7, 46, 7);
  }
  /** The matrix for somebody who stands in the room. */
  get matrix(): THREE.Matrix4 { return this.cargo.matrix; }
  clear(): void { this.obj.visible = false; this.at = null; this.key = ""; this.cargo.position.set(0, 0, 0); this.cargo.quaternion.identity(); this.cargo.updateMatrix(); }
  dispose(): void { free(this.obj); this.cargo.removeFromParent(); }
}
/** Two bars where the door was, so that nobody falls out. */
export function rails(r: Room, open: readonly (readonly [number, number])[], color: string): THREE.Object3D[] {
  return open.flatMap(([dx, dy]) => [0.45, 0.85].map((z) => mesh(cyl(0.035, 0.035, C, 8), z < 0.5 ? "#ffffff" : color, [(r.x + dx * 0.49) * C, z, (r.y + dy * 0.49) * C], dx ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2])));
}
