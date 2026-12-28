import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { POST, SIDES, deckOf, postsOf, type Deck } from "../deck.ts";
import { C, H, partOf } from "../parts.ts";
import { PAINT, ROOF, isSeat, roams } from "../pieces.ts";
import type { Fx, Piece, Room, Ship } from "../schema.ts";
import { COLS, ROWS, cellOf } from "./art.ts";
import { Sling, nearest, rails } from "./crane.ts";
import type { Shade } from "./floor.ts";
import { LAMPS, LightMap, type Lamp } from "./craft.ts";
import { BLIND, frame, nameOn, openings, plusSign, postAt, property, shell, styleOf, trimmings, type Shell, wear } from "./hull.ts";
import { Beams } from "./sky.ts";
import { SWING, clutter } from "./clutter.ts";
import { free, full, group, halos, level, roughly, solidMesh, unlevel, type Levels, random } from "./kit.ts";
import { modern, packs } from "./models.ts";
import { pieceView, pose, thingKey, thingView, type Around, type PieceView } from "./pieces.ts";
import { Flap, SLAP, STUCK, cutOut, stickerInk, stickerMesh, type Look, type Thump } from "./stickers.ts";

/** The two large stickers on the sides, on top of the skin of the ship, and whose the stolen rooms are. */
function sides(ship: Ship, names: Names, inside: boolean, name = "", color = "#4cc9f0"): THREE.Object3D[] {
  const rooms = [...ship.rooms.values()];
  return [...nameOn(rooms, name, color), ...rooms.filter((r) => r.owner).map((r) => Object.assign(property(r, rooms, names.get(r.owner) || "somebody", inside), { userData: { room: r } })), ...[1, -1].flatMap((side, i) => {
    const art = ship.hull[i];
    if (!art || !rooms.length) return [];
    const r = rooms.reduce((a, b) => (b.x * side - Math.abs(b.y) * 0.1 > a.x * side - Math.abs(a.y) * 0.1 ? b : a)), g = new THREE.PlaneGeometry(2.4, 2.4), uv = g.attributes.uv, x = cellOf(art) % COLS, y = Math.floor(cellOf(art) / COLS);
    for (let k = 0; k < 4; k++) uv.setXY(k, (x + uv.getX(k)) / COLS, 1 - (y + 1 - uv.getY(k)) / ROWS);
    const m = new THREE.Mesh(g, stickerInk());
    m.position.set(r.x * C + side * (C / 2 + 0.31), 1.42, r.y * C);
    m.rotation.y = (side * Math.PI) / 2;
    m.renderOrder = 1;
    m.userData.room = r;
    return [m];
  })];
}
type Names = { get(id: string): string | undefined };
const owners = (ship: Ship) => [...ship.rooms.values()].map((r) => r.owner).join();
const poseKey = (p: Piece) => `${p.x},${p.y},${p.z},${p.qx},${p.qy},${p.qz},${p.qw},${p.size},${p.flip}`;
const lookKey = (p: Piece, owner: string, gold: string) => `${p.what},${p.text},${p.out},${p.color},${p.look},${owner},${gold},${modern(p.what)}`;

interface RoomEntry { key: string; view: Shell; box: THREE.Group; marks: THREE.Mesh | null; stuck: string }
interface PieceEntry { skin?: THREE.BufferGeometry[]; key: string; at: string; view: PieceView; marks: THREE.Mesh | null; stuck: string; around: Around; p: Piece; lift: number }
/** What a ray from the screen can hit. `n` points away from the surface. */
export interface Hit { kind: "room" | "piece"; id: number; point: THREE.Vector3; n: THREE.Vector3; far: number; /** It moves, so nothing sticks to it. */ loose?: boolean }

/** The ship that you are on, with everything in it. Only what changed is built again, and never too much in one frame. */
/** How much detail a room needs, from how far: on a computer, on a phone and without a graphics card. */
const ROOMS: readonly Levels[] = [[[2.9, 0.014], [6, 0.03]], [[-1, 0.012], [3.4, 0.024], [6.5, 0.055]], [[-1, 0.03], [3, 0.06], [6, 0.12]]], BIG: readonly Levels[] = [[[-1, 0.01], [14, 0.03]], [[-1, 0.016], [12, 0.045]], [[-1, 0.04], [12, 0.1]]], OUTER: Levels = [[-1, 0.09]], SHELL: Levels = [[24, 0.03], [42, 0.08]];
export class NearShip {
  readonly obj = new THREE.Group();
  deck!: Deck;
  /** Is there still something to build? */
  busy = false;
  owner = "";
  private rooms = new Map<string, RoomEntry>();
  private pieces = new Map<string, PieceEntry>();
  private things = new Map<string, { obj: THREE.Group; kind: string; r: THREE.Euler; seen: boolean }>();
  private frameKey = "";
  private frame = new THREE.Group();
  private plus = new THREE.Group();
  private sides: THREE.Object3D[] = [];
  /** Names of people, by their id. */
  names: Names = new Map();
  /** Whose ship it is, for the name on its side. */
  title = "";
  private sideKey = "";
  private check = 0;
  private ray = new THREE.Raycaster();
  /** Shows a piece somewhere else than the server says, while you move it. */
  held: { id: string; p: Piece } | null = null;
  /** Seats that somebody sits in, so they rise into the dome. */
  lifted = new Set<string>();

  /** While nobody builds, all pieces are one shape per material. The loose ones stay, unseen, for pointing at. */
  private whole: THREE.Mesh[] = [];
  private wholeKey = "";
  private quiet = 0;

  /** Is somebody looking at it from outside? Then everything on it throws a shadow. Inside, the lamps do the work and only the walls stop the sun. */
  outside = false;
  thump: Thump | null = null;
  /** The posts and beams next to a room, as a part of that room: stickers go around them too. */
  private beside = new Map<string, THREE.BufferGeometry[]>();
  /** Where the posts really stand. */
  private standing: [number, number][] = [];
  private besideKey = "";
  private solids(id: string): THREE.BufferGeometry[] {
    const e = this.rooms.get(id)!, own = [...e.view.still, ...e.view.glass].map(full);
    if (this.ground) return own;
    if (this.besideKey !== this.frameKey) { for (const l of this.beside.values()) for (const g of l) g.dispose(); this.beside.clear(); this.besideKey = this.frameKey; }
    let list = this.beside.get(id);
    if (!list) {
      list = [];
      const { x, z } = e.box.position, R = C / 2 + 0.24;
      for (const m of this.timber) {
        const P = m.geometry.attributes.position.array, N = m.geometry.attributes.normal.array, pos: number[] = [], nor: number[] = [];
        for (let t = 0; t < P.length; t += 9) {
          const a = Math.min(P[t], P[t + 3], P[t + 6]) - x, b = Math.max(P[t], P[t + 3], P[t + 6]) - x, c = Math.min(P[t + 2], P[t + 5], P[t + 8]) - z, d = Math.max(P[t + 2], P[t + 5], P[t + 8]) - z;
          if (a > R || b < -R || c > R || d < -R) continue;
          for (let k = 0; k < 9; k += 3) { pos.push(P[t + k] - x, P[t + k + 1], P[t + k + 2] - z); nor.push(N[t + k], N[t + k + 1], N[t + k + 2]); }
        }
        if (!pos.length) continue;
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); list.push(g);
      }
      for (const [x0, z0] of this.standing) if (Math.abs(x0 - x) < R && Math.abs(z0 - z) < R) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([], 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute([], 3)); g.userData.post = { x: x0 - x, z: z0 - z, r: POST * 0.9 }; list.push(g); }
      this.beside.set(id, list);
    }
    return [...own, ...list];
  }
  /** The shape of a piece for stickers. A piece that is one loose model counts as it stands. */
  private faces(e: PieceEntry): THREE.BufferGeometry[] {
    if (e.view.still.length) return e.view.still.map(full);
    if (e.skin) return e.skin;
    e.skin = []; e.view.obj.updateWorldMatrix(true, true); const inv = e.view.obj.matrixWorld.clone().invert();
    e.view.live.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || (m.material as THREE.Material).transparent || !m.geometry.attributes.normal) return; const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(), q = new THREE.BufferGeometry(); for (const k of ["position", "normal"]) { const a = g.attributes[k], f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3); q.setAttribute(k, new THREE.BufferAttribute(f, 3)); } g.dispose(); e.skin!.push(q.applyMatrix4(inv.clone().multiply(m.matrixWorld))); });
    return e.skin;
  }
  /** Where the posts are, for the doll's house. */
  get stands(): readonly [number, number][] { return this.standing; }
  boxOf(id: string): THREE.Group | null { return this.rooms.get(id)?.box ?? null; }
  /** Hides what stands in one room, while that room is still in the sky. */
  hush(r: { x: number; y: number } | null): void { for (const [id, e] of this.pieces) if (id !== this.held?.id) e.view.obj.visible = !r || Math.round(e.p.x / 1000 / C) !== r.x || Math.round(e.p.y / 1000 / C) !== r.y; }
  private get timber(): THREE.Mesh[] { return this.frame.children.filter((o) => (o as THREE.Mesh).isMesh && o.userData.timber) as THREE.Mesh[]; }
  private shady = false;
  private shades(on: boolean): void {
    if (this.shady === on) return;
    this.shady = on;
    for (const e of this.rooms.values()) for (const m of e.view.skin) m.castShadow = on;
    for (const m of this.frame.children) if (!(m as THREE.Mesh).material || !((m as THREE.Mesh).material as THREE.Material).transparent) m.castShadow = on;
  }
  readonly beams = new Beams();
  private lamps = new LightMap();
  private clutter: THREE.Mesh | null = null;
  private hung = "";
  private halo: THREE.Points | null = null;
  /** How often its shadows have to be worked out again: at once, and when everything has settled. */
  darkens = 0;
  get toward() { return this.lamps.toward; }
  /** Everything loose on the floor, for its shadow. */
  spots(out: Shade[]): void {
    for (const e of this.things.values()) if (e.obj.visible) out.push({ x: e.obj.position.x, z: e.obj.position.z, r: 0.15, up: Math.max(0, e.obj.position.y - 0.12), tall: 0.25 });
    for (const e of this.pieces.values()) if (roams(e.p.what)) out.push({ x: e.view.obj.position.x, z: e.view.obj.position.z, r: 0.2, up: e.view.obj.position.y, tall: 0.7 });
  }
  private lampKey = "";
  private lampWait = 0;
  /** Works out the light again when a room or a lamp changed, and never while something moves. */
  private relight(ship: Ship, dt: number): void {
    let key = "";
    for (const [id, r] of this.rooms) key += `${id}:${r.key};`;
    for (const [id, e] of this.pieces) if (!e.p.out) key += `${id}:${e.p.what},${e.p.on},${e.p.color}${e.at};`;
    if (key === this.lampKey) { this.lampWait = 0; return; }
    if ((this.lampWait += dt) < (this.lampKey ? 0.35 : 0) || this.busy || this.held) return;
    this.lampKey = key;
    const rooms = [...ship.rooms.values()], lamps: Lamp[] = rooms.map((r) => ({ x: r.x * C, z: r.y * C, color: styleOf(r).lamp, power: r.part === "bridge" ? 0.7 : 1.05, reach: 1.2 }));
    for (const p of ship.pieces.values()) {
      if (p.out) continue;
      const l = SHINES[p.what], x = p.x / 1000, z = p.y / 1000, k = p.size / 100;
      if (l && !(l[3] && !p.on)) lamps.push({ x, z, color: (p.color && TINTED.has(p.what) && PAINT[p.color]) || l[0], power: l[1] * Math.min(2, k), reach: l[2] });
    }
    const hangs = rooms.map((r) => `${r.part}${r.x},${r.y},${r.theme}`).join(); if (hangs !== this.hung && !this.ground) { this.hung = hangs; if (this.clutter) { unlevel(this.clutter); this.clutter.geometry.dispose(); this.clutter.removeFromParent(); } this.clutter = clutter(rooms); if (this.clutter) this.obj.add(this.clutter); }
    // The lamps shine around themselves.
    if (this.halo) free(this.halo);
    const glows = rooms.flatMap((r) => { const x = r.x * C, z = r.y * C, color = styleOf(r).lamp; return r.part === "bridge" ? [] : partOf(r.part).dome ? Array.from({ length: 10 }, (_, i) => ({ at: [x + Math.cos(i * 0.6283) * 1.27, H - 0.06, z + Math.sin(i * 0.6283) * 1.27] as [number, number, number], size: 0.42, color })) : [{ at: [x, H - 0.47, z] as [number, number, number], size: 1.05, color }]; });
    this.halo = glows.length && !this.ground ? halos(glows, 0.8) : null; if (this.halo) this.obj.add(this.halo);
    this.lamps.build(rooms, C, lamps); this.darkens = 2;
    this.beams.build(rooms, (p) => BLIND.has(p));
  }
  /** Fire out of the tail pipes. */
  private jets: Jets | null = null;
  /** The biggest flame and how hard it burns, for the light that it throws. */
  get flame(): { at: THREE.Vector4; power: number } | null { return this.jets?.at ? { at: this.jets.at, power: this.jets.power } : null; }

  /** The big glove, with a whole room and everything in it. */
  readonly sling = new Sling(this.obj);
  private aloft = "";
  /** What the glove does to somebody at this place on the ship, or null when they stand on the floor. */
  carried(x: number, y: number): THREE.Matrix4 | null { const r = this.aloft && this.deck?.apart; return r && r === `${Math.round(x / C)},${Math.round(y / C)}` ? this.sling.matrix : null; }
  /** Moves the room that hangs in the air. */
  private carry(ship: Ship, color: string, dt: number, note: Around["note"]): void {
    const id = ship.lift ? String(ship.lift) : "", r = ship.rooms.get(id), at = this.rooms.get(id), cargo = this.sling.cargo;
    if (id !== this.aloft) {
      // Everything of this room goes along, and comes back when it is down.
      const old = ship.rooms.get(this.aloft);
      if (old) this.rooms.get(this.aloft)?.box.position.set(old.x * C, 0, old.y * C);
      this.aloft = r ? id : ""; this.loosen();
      if (r) { note(150, 0.5, "triangle", 60); setTimeout(() => note(120, 0.7, "sawtooth", 260), 700); }
    }
    const up = this.aloft && r ? r : null, there = (x: number, y: number) => !!up && Math.round(x / C) === up.x && Math.round(y / C) === up.y, go = (o: THREE.Object3D, yes: boolean) => { const to = yes ? cargo : this.obj; if (o.parent !== to) to.add(o); };
    if (up || cargo.children.length) {
      for (const e of this.rooms.values()) go(e.box, !!up && e === at);
      const side = (p: Piece) => (p.out && up ? nearest([...ship.rooms.values()], p) === up : there(p.x / 1000, p.y / 1000));
      for (const e of this.pieces.values()) go(e.view.obj, side(e.p));
      for (const e of this.things.values()) go(e.obj, there(e.obj.position.x, e.obj.position.z));
      for (const m of this.sides) go(m, !!up && m.userData.room === up);
      if (this.posts) go(this.posts, !!up);
    }
    if (this.clutter) this.clutter.visible = !this.aloft; if (this.halo) this.halo.visible = !this.aloft;
    this.sling.update(ship, up, color, dt);
  }
  /** The corners of the room in the air. */
  private posts: THREE.Group | null = null;

  /** A home planet has ground instead of rooms, and nothing around it. */
  private ground?: (color: string) => Shell;
  constructor(ground?: (color: string) => Shell) { this.ground = ground; this.obj.add(this.frame, this.plus); if (!ground) this.obj.add(this.beams.obj); }
  /** Is there something to stand on? */
  get ready(): boolean { return this.rooms.size > 0; }

  /** Draws what changed. `now` skips the wait, for when you have just built something yourself. */
  update(ship: Ship, owner: string, color: string, around: Omit<Around, "me" | "spray">, eye: THREE.Vector3 | null, spray: (at: THREE.Vector3, n: number, color: string, how: object) => void, dt: number, pluses: boolean, builds = false): void {
    if (owner !== this.owner) this.clear();
    if (!this.ground) { SWING.time.value = around.t; if (eye) SWING.foot.value.copy(eye).sub(this.obj.position); else SWING.foot.value.set(1e4, 0, 0); }
    this.owner = owner;
    this.plus.visible = pluses;
    if ((this.check -= dt) <= 0 || this.busy || (ship.lift ? String(ship.lift) : "") !== this.aloft) this.sync(ship, color, around, eye, spray);
    const h = this.held && this.pieces.get(this.held.id);
    if (h) { pose(h.view.obj, this.held!.p); h.at = ""; }
    for (const [, r] of this.rooms) for (const l of r.view.does) { const a = this.arounds.get(l)!; a.t = around.t; a.engines = around.engines; l.tick?.(dt, a); }
    for (const [id, e] of this.pieces) {
      e.around.t = around.t; e.around.engines = around.engines;
      const up = this.lifted.has(id) ? 1 : 0;
      if (e.lift !== up) { e.lift += Math.max(-dt * 1.6, Math.min(dt * 1.6, up - e.lift)); if (Math.abs(e.lift - up) < 0.001) e.lift = up; e.view.obj.position.y = e.p.z / 1000 + rise(e.lift); }
      e.view.does.tick?.(dt, e.around);
    }
    if (!this.ground) this.relight(ship, dt);
    this.jets?.burn(ship.burn, around.t);
    this.settle(dt, builds || !!ship.lift);
    if (this.flaps.length) this.flaps = this.flaps.filter((q) => q.tick(dt));
    this.roll(ship, dt);
    this.carry(ship, color, dt, around.note);
    if (!this.ground) this.shades(this.outside);
  }
  /** Seats rise into the dome and gnomes roam, so they stay loose. */
  private get calm(): PieceEntry[] { return [...this.pieces.values()].filter((e) => !isSeat(e.p.what) && !roams(e.p.what)); }
  /** Melts all pieces and their stickers together once nothing has changed for a while, and takes them apart again for building. */
  private settle(dt: number, builds: boolean): void {
    if (this.busy || builds || this.held) { this.loosen(); return; }
    let key = "";
    for (const [id, e] of this.pieces) if (!roams(e.p.what)) key += `${id}:${e.key}:${e.at}:${e.stuck};`;
    if (key !== this.wholeKey) { this.loosen(); this.wholeKey = key; return; }
    if (this.whole.length || (this.quiet += dt) < 1.2) return;
    const list = this.calm;
    if (list.length < 8) return;
    this.obj.updateMatrixWorld(true);
    const back = this.obj.matrixWorld.clone().invert(), at = new THREE.Matrix4(), sets = new Map<THREE.Material, THREE.BufferGeometry[][]>();
    for (const e of list) for (const m of [...e.view.still, ...(e.marks ? [e.marks] : [])]) {
      const k = m.material as THREE.Material, g = full(m).index ? full(m).toNonIndexed() : full(m).clone();
      // Glass has to be drawn from far to near, so it stays loose.
      if (k.transparent && m !== e.marks) { g.dispose(); continue; }
      g.applyMatrix4(at.multiplyMatrices(back, m.matrixWorld));
      if (e.p.flip) turnOver(g);
      let to = sets.get(k); if (!to) sets.set(k, (to = [[], []])); to[e.p.out ? 1 : 0].push(g);
      m.visible = false;
    }
    for (const [mat, two] of sets) two.forEach((all, out) => { if (!all.length) return; const m = mat === stickerInk() ? stickerMesh(merge(all)) : solidMesh({ geo: merge(all), mat }); if (!out && !this.ground) m.castShadow = false; this.whole.push(m); this.obj.add(m); });
  }
  /** Rooms further away, and the outside while you are in, get by with fewer triangles. One new shape at a time, because it takes a moment. */
  detail(eye: THREE.Vector3, inside: boolean, light: 0 | 1 | 2): void {
    const at = this.obj.worldToLocal(this.toward2.copy(eye)), room = ROOMS[light], big = BIG[light], mid = Math.hypot(at.x, at.y, at.z);
    for (const e of this.rooms.values()) { const p = e.box.position, d = Math.hypot(at.x - p.x, at.y - 1.3, at.z - p.z); for (const m of e.view.still) if (level(m, d, room)) return; }
    for (const m of this.frame.children as THREE.Mesh[]) if (m.isMesh && !(m.material as THREE.Material).transparent && level(m, inside ? 0 : mid, m.userData.outer ? (inside ? OUTER : SHELL) : big)) return;
    for (const m of this.whole) if (m.material !== stickerInk() && level(m, inside ? 0 : mid, big)) return;
    if (this.clutter && level(this.clutter, inside ? 0 : mid, big)) return;
  }
  private toward2 = new THREE.Vector3();
  private loosen(): void {
    this.quiet = 0;
    if (!this.whole.length) return;
    for (const m of this.whole) { unlevel(m); m.removeFromParent(); m.geometry.dispose(); }
    this.whole = [];
    for (const e of this.pieces.values()) for (const m of [...e.view.still, ...(e.marks ? [e.marks] : [])]) m.visible = true;
  }
  /** How far the seat of somebody is up now. */
  liftOf(seat: number): number { return rise(this.pieces.get(String(seat))?.lift ?? 0); }
  private arounds = new Map<object, Around>();
  private around(o: THREE.Object3D, base: Omit<Around, "me" | "spray">, spray: (at: THREE.Vector3, n: number, color: string, how: object) => void): Around {
    const at = new THREE.Vector3();
    return { ...base, me: () => (this.eye ? o.worldToLocal(at.copy(this.eye)) : null), spray: (p, n, c, how = {}) => { at.set(...p); o.localToWorld(at); spray(at, n, c, how); } };
  }
  private eye: THREE.Vector3 | null = null;

  private sync(ship: Ship, color: string, around: Omit<Around, "me" | "spray">, eye: THREE.Vector3 | null, spray: (at: THREE.Vector3, n: number, color: string, how: object) => void): void {
    this.check = 0.08;
    this.busy = false;
    this.eye = eye;
    const start = performance.now(), late = () => performance.now() - start > 14, list = [...ship.rooms.values()], at = new Set(list.map((r) => `${r.x},${r.y}`)), has = (x: number, y: number) => at.has(`${x},${y}`), gold = [...ship.gold], goldKey = gold.join();
    const stuck = new Map<string, string>();
    for (const [id, s] of ship.stickers) stuck.set(String(s.to), `${stuck.get(String(s.to)) ?? ""}${id},`);
    for (const [id, e] of this.rooms) if (!ship.rooms.has(id)) { free(e.box); this.rooms.delete(id); }
    for (const [id, e] of this.pieces) if (!ship.pieces.has(id)) { e.view.dispose(); this.pieces.delete(id); }

    const wears = wear(this.title), key = `${color}|${wears}|${ship.lift}|${[...at].join(" ")}|${list.map((r) => r.theme).join("")}`, up = ship.lift ? ship.rooms.get(String(ship.lift)) : undefined;
    if (key !== this.frameKey && !this.ground) {
      this.frameKey = key;
      this.deck = deckOf(ship); this.standing = this.deck.posts.map(([x, y]) => postAt(list, x, y));
      for (const c of [...this.frame.children, ...this.plus.children]) free(c);
      if (this.posts) { free(this.posts); this.posts = null; }
      if (up) {
        // The room in the air has corners of its own, and the rest does without it.
        const rest = list.filter((r) => r !== up), corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [(up.x + a / 2) * C, (up.y + b / 2) * C] as [number, number]);
        this.frame.add(...frame(rest, postsOf(rest, (x, y) => rest.some((r) => r.x === x && r.y === y)).map(([x, y]) => [x * C, y * C]), color));
        this.obj.add((this.posts = group(...frame([up], corners, color), ...rails(up, SIDES.filter(([x, y]) => has(up.x + x, up.y + y)), color))));
      } else this.frame.add(...frame(list, this.deck.posts, color));
      for (const m of this.frame.children) m.userData.timber = true;
      const trim = trimmings(up ? list.filter((r) => r !== up) : list, color);
      this.jets = new Jets(trim.jets); for (const m of trim.still) m.userData.outer = true; this.frame.add(...trim.still, this.jets.obj); this.shady = !this.outside;
      for (const o of openings(list)) { const g = plusSign(o.dx, o.dy), w = group(g); w.position.set(o.from.x * C, 0, o.from.y * C); w.userData.room = o; this.plus.add(w); }
    }
    for (const [id, r] of ship.rooms) {
      const near = `${wears}${r.part},${r.x},${r.y},${r.color},${r.look},${(r as { theme?: number }).theme ?? 0},${color},${[[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, y]) => Number(has(r.x + x, r.y + y))).join("")}`;
      let e = this.rooms.get(id);
      if (e?.key !== near) {
        if (late()) { this.busy = true; continue; }
        if (e) free(e.box);
        const view = this.ground?.(color) ?? shell(r, has, color, true), box = group(view.obj);
        box.position.set(r.x * C, 0, r.y * C);
        this.obj.add(box);
        for (const m of [...view.still, ...view.glass]) m.userData.hit = { kind: "room", id: Number(id) };
        e = { key: near, view, box, marks: null, stuck: "" };
        this.rooms.set(id, e); this.shady = !this.outside;
        box.updateMatrixWorld(true);
        for (const l of view.does) this.arounds.set(l, this.around(box, around, spray));
      }
      this.stick(ship, e, id, stuck.get(id) ?? "", () => this.solids(id), e.box, late);
    }
    for (const [id, p] of ship.pieces) {
      const k = lookKey(p, color, goldKey);
      let e = this.pieces.get(id);
      if (e?.key !== k) {
        if (late()) { this.busy = true; continue; }
        e?.view.dispose();
        const view = pieceView(p, color, gold);
        this.obj.add(view.obj); if (!p.out && !this.ground) view.obj.traverse((o) => { o.castShadow = false; });
        for (const m of [...view.still, ...view.live.children]) m.traverse((o) => { o.userData.hit = { kind: "piece", id: Number(id) }; });
        e = { key: k, at: "", view, marks: null, stuck: "", around: this.around(view.obj, { ...around, id }, spray), p, lift: e?.lift ?? 0 };
        this.pieces.set(id, e);
      }
      e.p = p;
      const where = poseKey(p);
      if (e.at !== where && this.held?.id !== id) { e.at = where; pose(e.view.obj, p); e.view.obj.position.y += rise(e.lift); }
      this.stick(ship, e!, id, stuck.get(id) ?? "", () => this.faces(e!), e.view.obj, late);
    }
    const side = `${ship.hull.join()}|${key}|${owners(ship)}|${this.title}`;
    if (side !== this.sideKey && !this.ground) { this.sideKey = side; for (const m of this.sides) free(m); this.sides = sides(ship, this.names, true, this.title, color); if (this.sides.length) this.obj.add(...this.sides); }
  }
  /** What was stuck on every room and piece the last time, when each sticker lands, and what is still in the air. */
  private seen = new Map<string, Map<string, Look>>();
  private born = new Map<string, number>();
  private flaps: Flap[] = [];
  /** Melts the stickers of one room or piece together. */
  private stick(ship: Ship, e: { marks: THREE.Mesh | null; stuck: string }, id: string, key: string, faces: () => THREE.BufferGeometry[], to: THREE.Object3D, late: () => boolean): void {
    if (e.stuck === key) { if (!key && !this.seen.has(id)) this.seen.set(id, new Map()); return; }
    if (late()) { this.busy = true; return; }
    e.stuck = key;
    if (e.marks) { e.marks.removeFromParent(); e.marks.geometry.dispose(); e.marks = null; }
    const mine = [...ship.stickers].filter(([, s]) => String(s.to) === id).sort((a, b) => Number(a[0]) - Number(b[0])), old = this.seen.get(id), now = STUCK.time.value;
    // What is new flies to its place, and what is gone peels off. Not when you only just came in.
    if (old && this.eye) {
      const fresh = mine.filter(([k]) => !old.has(k)), gone = [...old].filter(([k]) => !ship.stickers.has(k)), eye = to.worldToLocal(this.eye.clone()), far = (s: Look) => Math.hypot(s.x / 1000 - eye.x, s.z / 1000 - eye.y, s.y / 1000 - eye.z);
      if (fresh.length < 6) for (const [k, s] of fresh) { this.born.set(k, now + SLAP - 0.02); this.flaps.push(new Flap(to, s, false, far(s), cutOut([s], faces()), this.thump)); }
      if (gone.length < 12) for (const [, s] of gone) this.flaps.push(new Flap(to, s, true, far(s)));
    }
    this.seen.set(id, new Map(mine.map(([k, s]) => [k, { art: s.art, size: s.size, turn: s.turn, x: s.x, y: s.y, z: s.z, nx: s.nx, ny: s.ny, nz: s.nz }])));
    const g = key && cutOut(mine.map(([, s]) => s), faces(), (i) => this.born.get(mine[i][0]) ?? 0);
    if (g) to.add((e.marks = stickerMesh(g)));
  }
  private roll(ship: Ship, dt: number): void {
    for (const [id, e] of this.things) if (!ship.things.has(id)) { e.obj.removeFromParent(); this.things.delete(id); }
    const k = 1 - Math.exp(-dt * 18);
    for (const [id, t] of ship.things) {
      let e = this.things.get(id);
      if (!e || e.kind !== thingKey(t.kind)) { e?.obj.removeFromParent(); this.things.set(id, (e = { obj: thingView(t.kind), kind: thingKey(t.kind), r: new THREE.Euler(), seen: false })); this.obj.add(e.obj); }
      e.obj.visible = !t.by;
      const p = e.obj.position, dx = t.x - p.x, dy = t.z - p.y, dz = t.y - p.z;
      if (!e.seen || t.by || Math.hypot(dx, dy, dz) > 2.5) { p.set(t.x, t.z, t.y); e.seen = true; continue; }
      p.x += dx * k; p.y += dy * k; p.z += dz * k;
      e.obj.rotation.x += dz * k * 5; e.obj.rotation.z -= dx * k * 5;
    }
  }
  /** Something was used. */
  react(f: Pick<Extract<Fx, { k: "use" }>, "piece" | "n" | "v">): void { const e = this.pieces.get(String(f.piece)); e?.view.does.react?.(f.n, f.v, e.around); }
  /** The keys of a piano that somebody stands on, as bits. */
  press(id: string, keys: number): void { const e = this.pieces.get(id); e?.view.does.react?.(keys, 0, e.around); }

  /** What is under this place on the screen (-1 to 1)? */
  hit(camera: THREE.Camera, x: number, y: number, far: number, only?: (kind: "room" | "piece", id: number) => boolean, glass = false, sticks = false): Hit | null {
    this.ray.setFromCamera(new THREE.Vector2(x, y), camera);
    return this.first(far, only, glass, sticks);
  }
  /** The same, but from any place and in any direction. */
  along(from: THREE.Vector3, to: THREE.Vector3, far: number, only?: (kind: "room" | "piece", id: number) => boolean): Hit | null { this.ray.set(from, to); return this.first(far, only); }
  private first(far: number, only?: (kind: "room" | "piece", id: number) => boolean, glass = false, sticks = false): Hit | null {
    this.ray.far = far;
    const on: THREE.Object3D[] = [];
    for (const [id, e] of this.rooms) if (!only || only("room", Number(id))) on.push(...e.view.still, ...(glass || sticks ? e.view.glass : []), ...(sticks ? e.view.obj.children.filter((o) => !(o as THREE.Mesh).isMesh) : []));
    if (!only || only("room", 0)) on.push(...this.timber);
    for (const [id, e] of this.pieces) if (!only || only("piece", Number(id))) on.push(...e.view.still, e.view.live);
    for (const h of this.ray.intersectObjects(on, true)) {
      let w = h.object.userData.hit as { kind: "room" | "piece"; id: number; loose?: boolean } | undefined;
      const m = h.object as THREE.Mesh;
      if (!w && h.object.userData.timber && h.face) {
        // A post belongs to the room that you see it from.
        const q = this.obj.worldToLocal(h.point.clone().addScaledVector(h.face.normal.clone().transformDirection(h.object.matrixWorld), 0.2)); let best = 9;
        for (const [id, e] of this.rooms) { const d = Math.max(Math.abs(q.x - e.box.position.x), Math.abs(q.z - e.box.position.z)); if (d < best) { best = d; w = { kind: "room", id: Number(id) }; } }
        if (best > C / 2 + 0.3) continue;
      } else if (!w && sticks && m.isMesh && m.visible && (m.material as THREE.Material).blending !== THREE.AdditiveBlending) { for (const [id, e] of this.rooms) { let o: THREE.Object3D | null = m; while (o && o !== e.view.obj) o = o.parent; if (o) { w = { kind: "room", id: Number(id), loose: true }; break; } } }
      else if (w?.kind === "piece" && sticks) { const e = this.pieces.get(String(w.id)); if (e?.view.still.length && !e.view.still.includes(m)) w = { ...w, loose: true }; }
      if (!w || !h.face || (h.object as THREE.InstancedMesh).isInstancedMesh) continue;
      return { ...w, point: h.point, n: h.face.normal.clone().transformDirection(h.object.matrixWorld), far: h.distance };
    }
    return null;
  }
  /** The shapes of what was hit, for a sticker that is not stuck yet. */
  surface(h: Hit): { to: THREE.Object3D; on: THREE.BufferGeometry[] } | null {
    const r = this.rooms.get(String(h.id)), p = this.pieces.get(String(h.id));
    return h.kind === "room" ? r ? { to: r.box, on: this.solids(String(h.id)) } : null : p ? { to: p.view.obj, on: this.faces(p) } : null;
  }
  /** The plus that you look at. */
  plusAt(camera: THREE.Camera, x: number, y: number): { x: number; y: number } | null {
    this.ray.setFromCamera(new THREE.Vector2(x, y), camera);
    this.ray.far = 4;
    const h = this.plus.visible ? this.ray.intersectObjects(this.plus.children, true)[0] : undefined;
    for (let o: THREE.Object3D | null = h?.object ?? null; o; o = o.parent) if (o.userData.room) return o.userData.room as { x: number; y: number };
    return null;
  }
  /** From a place in the world to a place on a room or piece, in the way the rules want it. */
  local(h: Hit): { at: THREE.Vector3; n: THREE.Vector3; k: number } | null {
    const o = h.kind === "room" ? this.rooms.get(String(h.id))?.box : this.pieces.get(String(h.id))?.view.obj;
    if (!o) return null;
    const at = o.worldToLocal(h.point.clone()), n = o.worldToLocal(h.point.clone().add(h.n)).sub(at).normalize();
    return { at, n, k: Math.abs(o.scale.y) };
  }
  pieceObject(id: string): THREE.Group | undefined { return this.pieces.get(id)?.view.obj; }
  /** A frame around a piece, for what you have chosen. */
  bounds(id: string, to: THREE.Box3): boolean { const o = this.pieces.get(id)?.view; if (!o) return false; to.makeEmpty(); for (const m of o.still) to.expandByObject(m); o.live.updateWorldMatrix(true, true); o.live.traverse((x) => { const m = x as THREE.Mesh; if (!m.isMesh || !m.visible || (m.material as THREE.Material).blending === THREE.AdditiveBlending) return; m.geometry.boundingBox ?? m.geometry.computeBoundingBox(); to.union(BOX.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld)); }); return !to.isEmpty(); }
  clear(): void {
    this.loosen(); this.wholeKey = ""; this.aloft = "";
    if (this.posts) { free(this.posts); this.posts = null; }
    this.sling.clear();
    for (const e of this.rooms.values()) free(e.box);
    for (const e of this.pieces.values()) e.view.dispose();
    for (const e of this.things.values()) e.obj.removeFromParent();
    for (const m of this.sides) free(m);
    for (const q of this.flaps) q.stop(); this.flaps = []; this.seen.clear(); this.born.clear();
    this.rooms.clear(); this.pieces.clear(); this.things.clear(); this.arounds.clear(); this.lifted.clear();
    this.sides = []; this.sideKey = this.frameKey = ""; this.lampKey = ""; this.check = 0; this.held = null;
  }
}
/** What gives light: its colour, how strong, how far, and in which state it is off. */
const BOX = new THREE.Box3();
export const SHINES: Record<string, [string, number, number, number?]> = { torch: ["#ff9a45", 0.6, 1], lamp: ["#ffd9a0", 0.7, 1.3], lava: ["#ff4f8a", 0.45, 0.8, 1], neon: ["#ff5fa2", 0.6, 1.1, 1], fairy: ["#ffd9a0", 0.4, 1.1, 1], lantern: ["#ff9a4a", 0.6, 1.1], jukebox: ["#ff8fc7", 0.35, 0.8], holo: ["#4cc9f0", 0.3, 1.5], fire: ["#ff8a3a", 0.8, 1.3], fridge: ["#dff2ff", 0.2, 0.8] };
/** The light of these has the colour that you give them. */
const TINTED = new Set(["lamp", "lava", "neon", "lantern", "jukebox"]);
/** Even at rest the pipes keep a small flame. */
const IDLE = 0.16;
const WAVES = "float fh(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); } float fn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(fh(i), fh(i + vec3(1, 0, 0)), f.x), mix(fh(i + vec3(0, 1, 0)), fh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(fh(i + vec3(0, 0, 1)), fh(i + vec3(1, 0, 1)), f.x), mix(fh(i + vec3(0, 1, 1)), fh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }";
/** Fire for all the tail pipes in one shape: three soft cones inside each other that lick and tear at the end, sparks that fly out, and a warm glow around the pipe. */
class Jets {
  readonly obj = new THREE.Group();
  /** The biggest flame, for the light that it throws on the ship. */
  readonly at: THREE.Vector4 | null;
  private k = { value: 0 }; private t = { value: 0 };
  constructor(at: THREE.Vector4[]) {
    this.at = at[0] ?? null;
    const list = at.flatMap((p, i) => [[0.5, 4.4, 0], [0.36, 2.9, 0.5], [0.2, 1.7, 1]].map(([r, l, hot]) => {
      const g = new THREE.LatheGeometry(Array.from({ length: 11 }, (_, j) => { const v = j / 10; return new THREE.Vector2(r * p.w * (0.82 + 0.3 * Math.sin(Math.min(1, v * 3.2) * 1.57)) * (1 - v ** 1.5) ** 0.85 + 0.001, v); }), 18), n = g.attributes.position.count, fire = new Float32Array(n * 4);
      for (let q = 0; q < n; q++) fire.set([p.z, l * p.w, hot, i], q * 4);
      g.setAttribute("fire", new THREE.BufferAttribute(fire, 4));
      return g.rotateX(-Math.PI / 2).translate(p.x, p.y, 0);
    }));
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: this.k, t: this.t } };
    const cones = new THREE.Mesh(list.length ? mergeGeometries(list)! : new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      ...add, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 fire; uniform float k, t; varying float v, hot, id; varying vec3 n, e, w; ${WAVES} void main() { v = -position.z; hot = fire.z; id = fire.w; vec3 p = position; w = vec3(position.xy * 3., v * 3.);
        float shake = (fn(vec3(position.xy * 2.4, v * 3.4 + t * 9.) + id * 7.) - .5) * v * v * .9 * (1.2 - hot * .6); p.xy += normal.xy * shake; p.xy += vec2(sin(t * 17. + id * 2. + v * 5.), cos(t * 13. + id + v * 4.)) * v * v * .07;
        p.z = fire.x + position.z * fire.y * k * (1. + .1 * sin(t * 31. + id * 2.) + .06 * sin(t * 57.)); vec4 m = modelViewMatrix * vec4(p, 1.); n = normalMatrix * normal; e = -m.xyz; gl_Position = projectionMatrix * m; }`,
      fragmentShader: `uniform float k, t; varying float v, hot, id; varying vec3 n, e, w; ${WAVES} void main() { float f = abs(dot(normalize(n), normalize(e))), lick = fn(vec3(w.xy * 1.6, w.z * 1.5 + t * 11.) + id * 5.) * .6 + fn(vec3(w.xy * 4., w.z * 3. + t * 19.)) * .4;
        float body = smoothstep(.0, .75, f) * smoothstep(v * 1.05 - .28, v * 1.05 + .22, lick + .22 - v * .1) * pow(1. - v, .8);
        vec3 c = mix(mix(vec3(1., .55, .14), vec3(.95, .16, .05), smoothstep(.1, .85, v)), mix(vec3(1., .82, .42), vec3(.75, .88, 1.), hot * hot), hot); gl_FragColor = vec4(c * body * (.55 + .5 * hot) * (.35 + k), 1.); }`,
    }));
    const N = 16, g = new THREE.BufferGeometry(), P = new Float32Array(at.length * (N + 1) * 3), F = new Float32Array(at.length * (N + 1) * 4), rnd = random(5);
    at.forEach((p, i) => { for (let j = 0; j <= N; j++) { const q = i * (N + 1) + j; P.set([p.x, p.y, p.z], q * 3); F.set(j ? [rnd() * 6.283, rnd(), 0.5 + rnd(), p.w] : [0, -1, 1, p.w], q * 4); } });
    g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("fire", new THREE.BufferAttribute(F, 4));
    const bits = new THREE.Points(g, new THREE.ShaderMaterial({
      ...add,
      vertexShader: "attribute vec4 fire; uniform float k, t; varying vec3 c; void main() { vec3 p = position; float s = 1.; if (fire.y < 0.) { c = vec3(1., .5, .16) * (.12 + .4 * k); s = fire.w * (2.4 + 1.4 * k + .15 * sin(t * 29.)); } else { float a = fract(t * (.9 + fire.z) + fire.y), out_ = a * (.35 + fire.z * .5) * fire.w; p += vec3(cos(fire.x + t) * out_, sin(fire.x + t * 1.3) * out_, -a * (3. + fire.z * 5.) * fire.w * k); c = mix(vec3(1., .85, .5), vec3(1., .3, .08), a) * (1. - a) * smoothstep(.3, .8, k) * 1.6; s = .1 * (1.3 - a); } vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = min(700., s * projectionMatrix[1][1] * 900. / max(.5, -m.z)); }",
      fragmentShader: "varying vec3 c; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c * pow(max(0., 1. - r), 2.2), 1.); }",
    }));
    for (const o of [cones, bits]) { o.frustumCulled = false; o.renderOrder = 4; o.raycast = () => {}; } this.obj.add(cones, bits); this.obj.visible = false;
  }
  /** How hard they burn now, 0 to 1. */
  get power(): number { return this.k.value; }
  burn(on: boolean, t: number): void { this.k.value += ((on ? 1 : IDLE) - this.k.value) * (on ? 0.09 : 0.05); this.t.value = t; this.obj.visible = this.k.value > 0.02; }
}
const rise = (k: number): number => k * k * (3 - 2 * k) * (ROOF - 0.75);

/** How much detail ships far away have. */
const FAR = 0.45;
/** Somebody else's ship, seen from far away: only the outside, all in a few shapes. */
export class FarShip {
  readonly obj = new THREE.Group();
  private key = "";
  private lift = 0;
  /** The big glove is seen from every other ship and planet. */
  readonly sling = new Sling(this.obj);
  /** Seconds until it looks whether something was built. */
  check = Math.random();
  private body: THREE.Object3D[] = [];
  private fires: PieceView[] = [];
  private jets: Jets | null = null;
  private around: Around = { t: 0, engines: false, me: () => null, spray: () => {}, note: () => {}, last: () => ({ name: "", color: "#ffffff", title: "" }) };
  /** Returns true when it had to build something, so the others wait for the next frame. */
  update(ship: Ship, color: string, t: number, dt: number, may: boolean, names: Names = new Map(), name = ""): boolean {
    this.around.t = t;
    this.around.engines = ship.burn;
    for (const f of this.fires) f.does.tick?.(dt, this.around);
    this.jets?.burn(ship.burn, t);
    this.sling.update(ship, ship.lift ? ship.rooms.get(String(ship.lift)) ?? null : null, color, dt);
    // The glove does not wait for its turn.
    if (ship.lift !== this.lift) this.check = 0; else if (!may || (this.check -= dt) > 0) return false;
    this.lift = ship.lift;
    this.check = 0.7;
    const out = [...ship.pieces.values()].filter((p) => p.out), gold = [...ship.gold], key = `${packs()}|${name}|${ship.lift}|${color}|${owners(ship)}|${ship.hull.join()}|${gold.join()}|${[...ship.rooms.values()].map((r: Room) => `${r.part}${r.x},${r.y}`).join(" ")}|${out.map((p) => `${p.what}${p.color},${p.look}${poseKey(p)}`).join(" ")}`;
    if (key === this.key) return false;
    this.key = key;
    this.dispose();
    // Far away nobody counts the screws.
    wear(name); roughly(FAR, () => this.build(ship, color, names, out, gold, name));
    return true;
  }
  private build(ship: Ship, color: string, names: Names, out: Piece[], gold: string[], name: string): void {
    const up = ship.lift ? ship.rooms.get(String(ship.lift)) : undefined, air = new THREE.Group(), all = [...ship.rooms.values()], list = all.filter((r) => r !== up), g = new THREE.Group(), has = (x: number, y: number) => list.some((r) => r.x === x && r.y === y);
    for (const r of list) { const s = shell({ part: r.part, x: r.x, y: r.y, color: r.color, look: 0 }, has, color, false); s.obj.position.set(r.x * C, 0, r.y * C); g.add(s.obj); }
    if (up) { const s = shell({ part: up.part, x: up.x, y: up.y, color: up.color, look: 0 }, has, color, false); s.obj.position.set(up.x * C, 0, up.y * C); air.add(s.obj, ...frame([up], [], color)); }
    // One room on its own has no beams.
    for (const m of frame(list, [], color)) g.add(m);
    const trim = trimmings(list, color);
    for (const m of trim.still) g.add(m);
    this.jets = new Jets(trim.jets);
    for (const p of out) {
      const v = pieceView(p, color, gold);
      pose(v.obj, p);
      if (["rocket", "fan", "bottle"].includes(p.what)) { this.fires.push(v); this.obj.add(v.obj); } else (up && nearest(all, p) === up ? air : g).add(v.obj);
    }
    // Everything here already has its colours in its points, so it can simply be put together.
    this.body = [...join(g), ...sides(ship, names, false, name, color)];
    this.obj.add(...this.body, this.jets.obj);
    if (up) { const list = join(air); this.body.push(...list); this.sling.cargo.add(...list); }
  }
  dispose(): void { for (const m of this.body) free(m); if (this.jets) free(this.jets.obj); this.jets = null; for (const f of this.fires) f.dispose(); this.body = []; this.fires = []; }
}
/** Joins shapes that were melted before, per material. */
export function join(g: THREE.Group): THREE.Mesh[] {
  g.updateMatrixWorld(true);
  const sets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  g.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh) return; const a = m.geometry.clone().applyMatrix4(m.matrixWorld), k = m.material as THREE.Material; if (m.matrixWorld.determinant() < 0 && !a.index) turnOver(a); if (!a.attributes.color) a.setAttribute("color", new THREE.BufferAttribute(new Float32Array(a.attributes.position.count * 3).fill(1), 3)); if (a.index) return; if (!a.attributes.craft) a.setAttribute("craft", new THREE.BufferAttribute(new Float32Array(a.attributes.position.count * 4), 4)); for (const n of Object.keys(a.attributes)) if (!["position", "normal", "color", "craft"].includes(n)) a.deleteAttribute(n); sets.set(k, [...(sets.get(k) ?? []), a]); });
  g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !m.geometry.userData.keep) m.geometry.dispose(); });
  return [...sets].map(([mat, list]) => { const geo = merge(list); return solidMesh({ geo, mat }); });
}
/** A mirrored shape is inside out until its triangles go round the other way. */
function turnOver(g: THREE.BufferGeometry): void {
  for (const a of Object.values(g.attributes) as THREE.BufferAttribute[]) {
    const n = a.itemSize, v = a.array;
    for (let i = 0; i < a.count; i += 3) for (let k = 0; k < n; k++) { const x = (i + 1) * n + k, y = (i + 2) * n + k, q = v[x]; v[x] = v[y]; v[y] = q; }
  }
}
const merge = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => { const g = mergeGeometries(list)!; for (const a of list) a.dispose(); return g; };
