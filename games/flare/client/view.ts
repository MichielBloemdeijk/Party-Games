import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { Film, GRADES } from "../../../core/client/film.ts";
import { TILES, tileAt } from "../../../core/shared/hex.ts";
import { AROUND, LAND, SIZE, distance, isOpen } from "../map.ts";
import { BUILD, WRECK, isStorm, type Cells } from "../rules.ts";
import type { Fx } from "../schema.ts";
import type { Content, LevelDef } from "../spec.ts";
import type { Skin } from "./skins/skin.ts";
import { makeHole, makeMiddle, makeWreck, stormMaterial } from "./art.ts";
import { Arrows, type Arrow } from "./arrows.ts";
import { Deep } from "./deep.ts";
import { Effects, FIRE, WHITE } from "./effects.ts";
import { Fields, type Paint } from "./fields.ts";
import { Fleets, type Fleet } from "./fleets.ts";
import { Many, X, Z, clamp, clock, ease, mix, setScreen } from "./look.ts";
import { bakeModel, discard, modelMaterial, release, starlight } from "./models.ts";
import { Sky } from "./sky.ts";
import { Stars } from "./stars.ts";
import { Trails } from "./trails.ts";
import { Wall } from "./wall.ts";

/** The galaxy as you see it: what everybody knows, your own plan, or a moment of a film. */
export interface Seen { owners: Cells; ships: Cells; done: Cells; builds: Cells; wrecks: Cells }
export interface Picture {
  land: ArrayLike<number>; lanes: ArrayLike<number>; seen: Seen; level: LevelDef; paint: Paint;
  /** You, while you are planning, and otherwise 0. */ me: number;
  /** The fleets as they stand there now, before anybody goes anywhere. */ parked: ArrayLike<number>;
  /** Where the fleets of your plan will be: how strong, and where they come from. */ ghosts: ReadonlyMap<number, { n: number; from: number }>;
  /** Where the fleets that have orders go. */ goals: ReadonlyMap<number, number>;
  arrows: readonly Arrow[];
  /** How far every sun has swollen, 0..1. */ heat: ArrayLike<number>; /** Suns that somebody cooled down. */ frost: ReadonlySet<number>; /** Where suns burst in this match. */ scars: ReadonlySet<number>;
}
/** Where the camera looks, from how far, how steep (0 = from the side, 1 = from above), and from which side. */
export interface Shot { x: number; z: number; d: number; /** How high it looks. */ y?: number; steep?: number; turn?: number }
interface Ship extends Fleet { goX: number; goY: number; goZ: number; goFace: number; born: number; hop: number }

export class FlareView {
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.3, 420);
  readonly scene = new THREE.Scene();
  readonly renderer: THREE.WebGLRenderer;
  readonly film: Film;
  deep: Deep; readonly fields = new Fields(); stars: Stars; readonly arrows = new Arrows(); readonly effects = new Effects(); readonly wall = new Wall(); readonly trails = new Trails();
  private fleets: Fleets;
  private space: Sky;
  private hole: { obj: THREE.Mesh; size: number } | null = null;
  private storms = new Many(new THREE.CircleGeometry(0.95, 24).rotateX(-Math.PI / 2), stormMaterial(), 200, { at: 4 }, 3);
  private wrecks = new Many(bakeModel(makeWreck()), modelMaterial(), 80, { at: 4, turn: 4, tint: 4, lamp: 4 });
  private ships = new Map<number, Ship>();
  /** Fleets that a film moves. They are drawn on top of the ones that stand somewhere. */
  flying: Fleet[] = [];
  private landed = new Map<number, Fleet>(); private promised: Fleet[] = [];
  /** The fleet that waits at a system, as it is drawn now. */
  shipAt(i: number): Readonly<Fleet> | undefined { return this.ships.get(i); }
  /** A fleet that flew somewhere goes on from where it is. */
  settle(i: number, f: Fleet): void { this.landed.set(i, f); }
  private was: number[] = []; private skyKey = ""; private land: ArrayLike<number> = [];
  private picture: Picture | null = null;
  private shake = 0;
  private look = { x: 0, y: 0.2, z: 0, d: 40, steep: 0.6, turn: 0 };
  goal: { x: number; y?: number; z: number; d: number; steep?: number; turn?: number } = { x: 0, z: 0, d: 30 };
  /** How many pixels at the bottom of the screen are behind buttons. */
  covered = 0; private up = 0; /** Pixels at the right that something covers: the map moves half as far to the left. */ aside = 0; private left = 0;
  /** How fast the camera follows. A film flies slower than a finger. */
  speed = 7;
  size = 7;
  private list: Fleet[] = [];
  /** A battle has a camera of its own: where it is, what it looks at, and how far it leans. */
  eye: { x: number; y: number; z: number; tx: number; ty: number; tz: number; roll: number } | null = null;

  constructor(canvas: HTMLCanvasElement, private skin: Skin | null = null) {
    this.deep = new Deep(skin); this.stars = new Stars(skin); this.fleets = new Fleets(skin); this.wet();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    const grade = { ...GRADES.space(), ao: 0, bloom: 0.62, glowFrom: 1.05, vignette: 0.42, tilt: 0, exposure: 1.08, saturation: 1.1, contrast: 1.07 };
    this.film = new Film(this.renderer, this.scene, this.camera, grade, "clear");
    this.space = new Sky(this.renderer, skin);
    this.scene.background = this.space.background; this.scene.backgroundIntensity = 1.1;
    // Only what a campaign adds uses real lights.
    const key = new THREE.DirectionalLight("#dfe8ff", 2.4); key.position.set(-8, 16, 10);
    this.scene.add(new THREE.HemisphereLight("#a9bcff", "#2b2146", 1.3), key, this.space.obj, this.deep.mesh, this.fields.mesh, this.arrows.obj, this.stars.obj, this.storms.mesh, this.wrecks.mesh, this.fleets.obj, this.wall.obj, this.effects.obj, this.trails.obj);
    this.resize();
    // Drop the bindings to the lost context before Three uploads the same meshes again.
    canvas.addEventListener("webglcontextlost", () => {
      this.space.release(); this.fleets.release(); release(this.deep.mesh); release(this.stars.obj);
      if (this.hole) release(this.hole.obj);
    });
    addEventListener("resize", () => this.resize());
  }
  private wet(): void { for (const x of [this.effects, this.wall, this.fields]) x.wear(!!this.skin?.water); }
  /** Puts everything in another skin. The map is drawn again with the next picture. */
  wear(skin: Skin | null): void {
    if (skin === this.skin) return;
    this.skin = skin; this.wet();
    this.space.dispose(); this.fleets.dispose(); discard(this.deep.mesh); discard(this.stars.obj);
    this.space = new Sky(this.renderer, skin); this.deep = new Deep(skin); this.stars = new Stars(skin); this.fleets = new Fleets(skin);
    this.scene.background = this.space.background; this.scene.add(this.space.obj, this.deep.mesh, this.stars.obj, this.fleets.obj);
    this.skyKey = ""; this.was = [];
  }
  get holeSize(): number { return this.hole?.size ?? 0; }
  get phone(): boolean { return Math.min(innerWidth, innerHeight) < 520; }
  private resize(): void {
    setScreen(innerWidth, innerHeight); this.film.resize(innerWidth, innerHeight, this.phone);
    this.effects.resize(this.film.height, this.camera.fov);
  }
  pace(ms: number): void { this.film.pace(ms); }

  // ---------------------------------------------------------------- the camera

  /** The system under a point of the screen, or -1. */
  pick(x: number, y: number): number {
    const p = this.ground(x, y), i = p ? tileAt(p.x, p.z) : -1;
    return i >= 0 && isOpen(this.land[i]) ? i : -1;
  }
  private ray = new THREE.Raycaster();
  private floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private ground(x: number, y: number): THREE.Vector3 | null {
    this.ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.camera);
    return this.ray.ray.intersectPlane(this.floor, new THREE.Vector3());
  }
  private v = new THREE.Vector3();
  /** Where a system is on the screen. */
  project(i: number, high = 0): { x: number; y: number } { return this.spot(X(i), high, Z(i)); }
  spot(x: number, y: number, z: number): { x: number; y: number } { const v = this.v.set(x, y, z).project(this.camera); return { x: ((v.x + 1) * innerWidth) / 2, y: ((1 - v.y) * innerHeight) / 2 }; }
  /** Did somebody move the map themselves? Then it stays where they put it. */
  touched = false;
  drag(x0: number, y0: number, x1: number, y1: number): void {
    const a = this.ground(x0, y0), b = this.ground(x1, y1);
    if (!a || !b) return;
    this.touched = true;
    const lim = this.size * 1.1;
    this.goal.x = clamp(this.goal.x + a.x - b.x, -lim, lim); this.goal.z = clamp(this.goal.z + a.z - b.z, -lim, lim);
    this.look.x = this.goal.x; this.look.z = this.goal.z;
  }
  zoom(by: number): void { this.touched = true; this.goal.d = clamp(this.goal.d * by, 7, this.size * 3.6); }
  focus(i: number, d = this.goal.d): void { this.goal = { x: X(i), z: Z(i), d }; }
  /** The camera of a film: goes there, and stays until somebody asks for something else. */
  shot(s: Shot, at_once = false): void { this.goal = { ...s }; if (at_once) this.look = { x: s.x, y: s.y ?? 0.2, z: s.z, d: s.d, steep: s.steep ?? this.steepFor(s.d), turn: s.turn ?? 0 }; }
  /** Everything that matters in one picture. */
  frame(tiles: readonly number[], room = 3.4): Shot {
    if (!tiles.length) return this.whole();
    let x0 = 99, x1 = -99, z0 = 99, z1 = -99;
    for (const i of tiles) { x0 = Math.min(x0, X(i)); x1 = Math.max(x1, X(i)); z0 = Math.min(z0, Z(i)); z1 = Math.max(z1, Z(i)); }
    const wide = (x1 - x0 + room) / Math.max(0.5, this.camera.aspect), high = (z1 - z0 + room) * 0.92;
    return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, d: clamp(Math.max(wide, high) * 1.5, 9, this.size * 3.2) };
  }
  /** The same, but with all of it between what is at the top of the screen and the buttons. `bare`: there is nothing at the top, or at the sides. */
  home(tiles: readonly number[], room: number, bare = false): Shot {
    const s = this.frame(tiles, room), H = innerHeight, tall = this.camera.aspect < 0.8, bar = this.covered || (bare ? 0 : tall ? 176 : clamp(H * 0.15, 84, 165)), top = bare ? clamp(H * 0.11, 44, 80) : tall ? 150 : clamp(H * 0.13, 58, 140), up = tall ? Math.max(0, bar - 90) / 2 : bar * 0.42;
    let z0 = 99, z1 = -99, side = 0; for (const i of tiles) { z0 = Math.min(z0, Z(i) - 0.9); z1 = Math.max(z1, Z(i) + 1.1); side = Math.max(side, Math.abs(X(i) - s.x) + 1); }
    const tan = Math.tan((this.camera.fov * Math.PI) / 360), most = this.size * 3.2;
    s.d = Math.max(9, s.d * 0.7); s.steep = undefined;
    for (; s.d < most; s.d *= 1.04) {
      const D = s.d * 1.2, e = this.steepFor(s.d) * Math.PI * 0.5, y = (z: number) => { const q = z - s.z - Math.cos(e) * D, deep = Math.sin(e) ** 2 * D - Math.cos(e) * q; return ((1 + (Math.sin(e) * Math.cos(e) * D + Math.sin(e) * q) / deep / tan) / 2) * H - up; };
      // First in the middle of what is free, and then further away until it fits.
      for (let k = 0; k < 5; k++) s.z += (((y(z0) + y(z1)) / 2 - (top + H - bar) / 2) / H) * D * 0.8;
      if (y(z0) >= top && y(z1) <= H - bar - 6 && side / (D * tan * this.camera.aspect) < (tall || bare ? 0.94 : 0.62)) break;
    }
    return s;
  }
  /** How far the whole galaxy sits above the middle, as a part of its size. */
  lift = 0.04;
  /** The place in the middle of the screen. */
  near(): number { return Math.max(0, tileAt(this.goal.x, this.goal.z)); }
  private whole(): Shot { return { x: 0, z: this.size * this.lift, d: this.size * 2.72 * Math.max(1, 1.16 / this.camera.aspect) }; }
  /** Shows the whole galaxy. */
  overview(): void { this.goal = this.whole(); }
  private steepFor(d: number): number { return mix(0.5, 0.68, clamp((d - 9) / 26)); }
  jolt(v: number): void { this.shake = Math.max(this.shake, v); }

  // ---------------------------------------------------------------- what is where

  /** Things that happen in the modes that are not shown as a film. */
  event(f: Fx, color: (o: number) => THREE.Color, content: Content): void {
    if ("at" in f && f.at < 0) return;
    const e = this.effects, hit = (at: number, c: THREE.Color, n: number, power: number) => e.burst(X(at), 0.5, Z(at), c, n, power), shake = (v: number) => this.jolt(v * content.view.main.shake);
    if (f.k === "take") { e.ring(X(f.at), Z(f.at), color(f.by), 1.6); hit(f.at, color(f.by), 14, 2.5); if (f.lost) { e.boom(X(f.at), 0.5, Z(f.at), color(f.by), 0.7 + f.lost * 0.2); shake(0.1 + f.lost * 0.06); } }
    if (f.k === "place") { e.ring(X(f.at), Z(f.at), color(f.by), 1.4); e.flash(3, X(f.at), 0.5, Z(f.at), color(f.by), 1.6, 0.45); hit(f.at, color(f.by), 14, 1.8); }
    if (f.k === "clash") { e.ring(X(f.at), Z(f.at), WHITE, 2); e.boom(X(f.at), 0.6, Z(f.at), WHITE, 0.8); shake(0.25); }
    if (f.k === "end") { e.flash(0, 0, 0.5, 0, FIRE, this.size * 1.6, 1.4); e.ring(0, 0, FIRE, this.size * 1.5, 2.2); e.burst(0, 0.5, 0, FIRE, 260, 14, 2); shake(1); }
    if (f.k === "reign") { e.ring(0, 0, color(f.by), this.size * 1.5, 2.2); e.flash(3, 0, 0.5, 0, color(f.by), this.size, 1.2); }
    if (f.k === "wreck") e.boom(X(f.at), 0.5, Z(f.at), FIRE, 0.7);
    if (f.k === "salvage") hit(f.at, new THREE.Color("#8dffb0"), 18, 2);
    if (f.k === "fall") { e.flash(0, X(f.at), 0.4, Z(f.at), FIRE, 4, 0.8); e.boom(X(f.at), 0.5, Z(f.at), FIRE, 2.2); e.ring(X(f.at), Z(f.at), FIRE, 5, 1.2); shake(0.9); }
    if (f.k === "flare") { this.wave = { at: clock.value, dir: f.dir }; shake(0.6); }
  }
  private wave = { at: -99, dir: 0 };

  private setLand(p: Picture): void {
    const { land, level } = p, look = level.armColor + level.holeColor;
    this.land = land;
    // A few systems are gone after a burst. A new galaxy changes far more, and then everything starts again.
    let other = this.skyKey === look ? 0 : 99;
    for (let i = 0; i < SIZE; i++) if (this.was[i] !== land[i]) { other++; this.was[i] = land[i]; }
    if (other < 12) return;
    this.size = 4; let hole = 0;
    for (let i = 0; i < SIZE; i++) {
      if (land[i] === LAND.HOLE) hole = Math.max(hole, TILES[i].ring + 0.8);
      if (isOpen(land[i])) this.size = Math.max(this.size, Math.hypot(X(i), Z(i)) + 0.6);
    }
    this.skyKey = look;
    // The tiny galaxy of practice lies in the clouds of a large one.
    this.deep.set(this.size < 6 ? 13 : this.size, level.holeColor, level.armColor);
    if (this.hole) discard(this.hole.obj);
    const size = Math.max(0.5, hole * 0.72);
    this.hole = { obj: (this.skin ? makeMiddle(this.skin, size) : makeHole(level.holeColor, size * 0.92)).obj, size }; this.hole.obj.position.y = 0.05; this.scene.add(this.hole.obj);
    this.ships.clear(); this.fields.skip();
    this.overview();
  }
  /** Where a fleet waits, seen from its star, and how big it is there. In a skin a place is a model with a colour on it, so there the fleet hangs lower, below its place on the screen, and the big ones are smaller. */
  berth(strength: number, core = false): { x: number; y: number; z: number; size: number } {
    return this.skin ? { x: 0, y: 0.3, z: 0.95, size: [1, 1, 0.9, 0.78, 0.64][clamp(strength, 0, 4)] } : { x: 0.1, y: 0.62, z: core ? 0.72 : 0.6, size: 1.16 };
  }
  update(p: Picture): void {
    this.setLand(p);
    this.picture = p;
    const { seen: s, paint, land } = p, owners = s.owners as unknown as ArrayLike<number>;
    this.fields.update(land, owners, paint, p.me);
    this.stars.update(land, owners, s.builds, paint.color);
    this.stars.burnt = paint.embers ?? this.stars.burnt; this.stars.frost = p.frost; this.stars.scars = p.scars;
    for (let i = 0; i < SIZE; i++) { this.stars.heat[i] = p.heat[i] ?? 0; this.stars.bright[i] = !paint.spot?.length || paint.spot.some((j) => distance(i, j) < 2) ? (p.me && !owners[i] && !paint.marks.has(i) && !paint.fire?.has(i) ? 0.62 : 1) : 0.34; }
    this.arrows.setLanes((add) => { for (let i = 0; i < SIZE; i++) for (let k = 0; k < 3; k++) if ((p.lanes[i] >> k) & 1) { const j = AROUND[i][k]; if (j >= 0) add(i, j, owners[i] && owners[i] === owners[j] && !paint.dead.has(i) ? paint.color(owners[i]) : null); } });

    const old = new Map(this.ships); this.ships.clear();
    for (let i = 0; i < SIZE; i++) {
      const n = p.parked[i];
      if (n <= 0) continue;
      const o = s.owners[i], x = X(i), z = Z(i), to = p.goals.get(i), at = this.berth(n, !!(s.builds[i] & BUILD.CORE));
      // A fleet waits next to its star, on the side of the camera. It looks where it is going.
      const goX = x + at.x, goZ = z + at.z, goY = at.y, goFace = to === undefined ? Math.atan2(-x + 6, -z - 9) : Math.atan2(X(to) - goX, Z(to) - goZ), here = this.landed.get(i);
      let m: Ship | undefined = here ? { ...here, goX, goY, goZ, goFace, born: clock.value - 1, hop: 0 } : old.get(i);
      if (!m) m = { x: goX, y: goY, z: goZ, face: goFace, bank: 0, pitch: 0, strength: n, owner: o, size: 0, burn: 0.4, stretch: 0, lampX: x, lampZ: z, marks: 1, seed: i, goX, goY, goZ, goFace, born: clock.value, hop: 0 };
      if (m.strength !== n) m.born = clock.value - 0.12;
      Object.assign(m, { goX, goY, goZ, goFace, strength: n, owner: o, seed: i, lampX: x, lampZ: z, marks: p.me && o === p.me ? (s.done[i] || to !== undefined ? 1 : 3) : 2 });
      this.ships.set(i, m);
    }
    this.promised.length = 0;
    for (const [i, g] of p.ghosts) { const at = this.berth(g.n); this.promised.push({ x: X(i) + at.x, y: at.y, z: Z(i) + at.z, face: Math.atan2(X(i) - X(g.from), Z(i) - Z(g.from)), bank: 0, pitch: 0, strength: g.n, owner: p.me || s.owners[i], size: at.size, burn: 0, stretch: 0, lampX: 0, lampZ: 0, marks: 0, seed: i, ghost: 1 }); }

    this.landed.clear();

    this.storms.clear(); this.wrecks.clear();
    for (let i = 0; i < SIZE; i++) {
      const w = s.wrecks[i];
      if (isStorm(w) && w !== WRECK.EMBER && this.storms.room) { this.storms.set("at", X(i), 0.4, Z(i), 1); this.storms.next(); }
      if (w === WRECK.WRECK && this.wrecks.room) { this.wrecks.set("at", X(i), 0.2, Z(i) + 0.4, 1); this.wrecks.set("turn", i, 0, 0, 0); this.wrecks.set("tint", 1, 1, 1, 0.8); this.wrecks.set("lamp", X(i), 0, Z(i), 0); this.wrecks.next(); }
    }
    this.storms.done(); this.wrecks.done();
  }

  render(dt: number, content: Content): void {
    const T = (clock.value += dt), p = this.picture;
    if (!p) return;
    // The sweep of a flare of the black hole, in the old modes.
    const age = (T - this.wave.at) / 1.9;
    if (age < 1) { const a = (this.wave.dir * Math.PI) / 3, r = age * this.size * 1.25; for (let i = 0; i < 14; i++) { const b = a + (Math.random() - 0.5) * 1.04; this.effects.spark(Math.cos(b) * r, 0.3 + Math.random() * 0.5, Math.sin(b) * r, FIRE, Math.cos(b) * 6, 0.5, Math.sin(b) * 6, 0.7, 0.4, 1); } }
    this.effects.render(dt);

    const q = 1 - Math.exp(-dt * this.speed), l = this.look, g = this.goal;
    l.x = mix(l.x, g.x, q); l.z = mix(l.z, g.z, q); l.d = mix(l.d, g.d, q); l.steep = mix(l.steep, g.steep ?? this.steepFor(g.d), q); l.turn = mix(l.turn, g.turn ?? 0, q); l.y = mix(l.y, g.y ?? 0.2, q);
    this.shake = Math.max(0, this.shake - dt * 1.5);
    const j = this.shake * this.shake * 0.35, v = this.eye, D = v ? Math.hypot(v.x - v.tx, v.y - v.ty, v.z - v.tz) : l.d * 1.2, e = l.steep * Math.PI * 0.5, back = Math.cos(e) * D;
    if (v) {
      const s = j * D * 0.045; this.camera.position.set(v.x, v.y, v.z); this.camera.lookAt(v.tx + Math.sin(T * 71) * s, v.ty + Math.sin(T * 83) * s, v.tz + Math.sin(T * 97) * s); this.camera.rotateZ(v.roll + Math.sin(T * 61) * j * 0.05);
      if (this.camera.view?.enabled) this.camera.clearViewOffset();
    } else {
      this.camera.position.set(l.x + Math.sin(l.turn) * back + Math.sin(T * 71) * j, l.y - 0.2 + Math.sin(e) * D + Math.sin(T * 83) * j, l.z + Math.cos(l.turn) * back + Math.sin(T * 97) * j);
      this.camera.lookAt(l.x, l.y, l.z);
      this.up = mix(this.up, this.camera.aspect < 0.8 && this.covered ? Math.max(0, this.covered - 90) / 2 : this.covered * 0.42, 1 - Math.exp(-dt * 6));
      this.left = mix(this.left, this.aside / 2, 1 - Math.exp(-dt * 6));
      if (this.up > 0.5 || this.left > 0.5) this.camera.setViewOffset(innerWidth, innerHeight, this.left, this.up, innerWidth, innerHeight); else if (this.camera.view?.enabled) this.camera.clearViewOffset();
    }

    // Use this frame’s camera, including impacts and any room left for the controls.
    this.camera.updateMatrixWorld();
    this.stars.render(dt, this.camera); const staged = this.stars.staged; this.fields.low = 1 - 0.86 * staged; this.fields.render(dt); this.arrows.obj.visible = staged < 0.5; if (this.hole) { const q = this.stars.set; this.hole.obj.visible = !q || Math.hypot(q.x, q.y, q.z) > q.r + this.hole.size * 1.6; this.hole.obj.renderOrder = staged > 0.5 ? -1 : 2; } starlight.value.copy(this.stars.glow);
    const k = 1 - Math.exp(-dt * 9), list = this.list; list.length = 0;
    for (const m of this.ships.values()) {
      const dx = m.goX - m.x, dz = m.goZ - m.z, d = Math.hypot(dx, dz), going = d > 0.25, want = going ? Math.atan2(dx, dz) : m.goFace, turn = Math.atan2(Math.sin(want - m.face), Math.cos(want - m.face));
      m.x += dx * k; m.z += dz * k; m.y += (m.goY + Math.sin(T * 1.2 + m.seed) * 0.04 - m.y) * k;
      m.face += turn * (1 - Math.exp(-dt * 8)); m.bank += (clamp(-turn * 0.8, -0.9, 0.9) - m.bank) * k;
      m.burn += ((going ? 1.6 : m.marks === 3 ? 0.65 : 0.35) - m.burn) * k; m.size = this.berth(m.strength).size * (1 - staged) * ease((T - m.born) / 0.3) * (1 + 0.12 * Math.max(0, 1 - (T - m.born) * 2.5));
      list.push(m);
    }
    if (!staged) for (const f of this.promised) { f.ghost = 0.8 + 0.2 * Math.sin(T * 3); list.push(f); }
    for (const f of this.flying) list.push(f);
    this.fleets.draw(list, p.paint.color, staged < 0.2);
    this.arrows.draw(p.arrows, p.paint.color);
    this.space.update(this.camera, this.film.height);
    this.film.grade.bloom = content.view.main.bloom * 2.1; this.film.focus = D;
    this.film.render(dt);
  }
}
