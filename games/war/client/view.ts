import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { ModernBody } from "../../../core/client/models.ts";
import { planetTime } from "../../../core/client/planet.ts";
import { Space } from "../../../core/client/space.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import { FINALE, UNIT_IDS, type Army } from "../finale.ts";
import { homeAt } from "../map.ts";
import type { Front, Seen } from "../schema.ts";
import { HOLE_MEAL } from "../spec.ts";
import { Armada, berthOf, type Trip, uploadActive } from "./armada.ts";
import { R as MODEL, clock, makeBeam, makeHome, makePlanet, makeShield, softDot, unitShape } from "./art.ts";
import { worldOf } from "../worlds.ts";
import { Film } from "./film.ts";
import { Crests } from "./crests.ts";
import { clear } from "./emblems.ts";
import { Jolt, Stream, road } from "./feast.ts";
import { Fights, attack, type Target } from "./fights.ts";
import { brave } from "./grip.ts";
import { flightTime, formation, launch } from "./fleets.ts";
import { Belts, Borders, Hole, Lines, RING, Rings, Traffic, makeDepths, makeSuns, pixel, type Line } from "./galaxy.ts";
import { MODELS, unitModel } from "./models.ts";
import { makeTown, type Town } from "./town.ts";
import { PLOT } from "./landmark.ts";
import { R, Studio, World, sky } from "./worlds.ts";

/** World units per unit of the map. */
export const S = 16;
/** Screens are wide, so the map is too. On a phone that is held upright the camera turns, and the long side goes up. */
export const WIDE = 1.36;
const MAX = 420, SPARKS = 500, EDGE = 62, NEAR = 7.6, FAR = 330, TILT = [0.24, 1.02, 1.22] as const, TURNS = [0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3, 0.4, -0.4, 0.5, -0.5, 0.6, -0.6];
/** The sun is on the left and in front, so that every planet has a day and a night. */
const SUN = new THREE.Vector3(-0.8, 0.42, 0.36).normalize();
/** Everything that you choose or order. */
const ORDER = "#f6fbff", ALARM = "#ff4a3d";
const EMBER = new THREE.Color("#ff8a4a"), HOT = new THREE.Color("#ff7a2c");
const mix = (a: number, b: number, t: number) => a + (b - a) * t, step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Not everything lies in one flat plane. */
const lift = (i: number) => Math.sin(i * 2.4 + 0.6) * 2.1;
interface Spark { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; size: number; c: THREE.Color; still?: boolean }
interface Globe { world: World; obj: THREE.Group; top: THREE.Group; free: () => void; town: Town | null; townKey: string; /** What stands on it, and how it looks from far. */ building: string; level: number; sign: THREE.Object3D | null; key: string; kind: string; x: number; y: number; z: number; /** Seconds since the black hole took it, below zero as long as it is there. */ gone: number; /** How long its last trip takes. */ fall: number; moon: World | null; moonSize: number; /** Signs and rings that are only for who looks closer. */ more: THREE.Group; detail: number; shade: number; owner: number; color: string }
interface Home { isle: World | null; key: string; obj: THREE.Group; free: () => void; bodies: { body: ModernBody; x: number }[]; x: number; y: number; z: number }
export interface Wall { x0: number; y0: number; x1: number; y1: number }
const tall = () => innerHeight > innerWidth * 1.15;
/** `to` is what it looks at, if that matters on the way there. */
interface Pose { p: THREE.Vector3; q: THREE.Quaternion; fov: number; to?: THREE.Vector3 }
/** What the page adds to what everybody sees. */
export interface Marks { reach: Set<number>; mine: number; selected: number; targets: Set<number>;
  /** Where you and your fleets go, as arrows. Homes are below zero. */
  routes: { from: number; to: number; you: boolean }[]; /** Planets of yours that somebody else can reach. */ danger?: Set<number>; side?: number; /** What the mouse is on, or -1. */ hover?: number }

export class WarView {
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.4, 2600);
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private film: Film | null = null;
  private contextLost = false;
  private globes: Globe[] = [];
  private homes: Home[] = [];
  private studio: Studio;
  private moon: World; private isle: World;
  private shields: THREE.Mesh[] = [];
  private beam = makeBeam("#ffd166");
  private hole: Hole; private belts = new Belts(); private borders = new Borders(); private crests = new Crests(); private lanes = new Lines(); private routes = new Lines(); private heads = new THREE.Group(); private traffic = new Traffic(); private rings = new Rings();
  /** Where the lanes are, for whoever flies along them. */
  ways: { a: THREE.Vector3; b: THREE.Vector3 }[] = [];
  /** Everything that you can fly to and into. */
  *places(): Generator<{ i: number; x: number; y: number; z: number; r: number }> { for (const [i, g] of this.globes.entries()) if (g.gone < 0) yield { i, x: g.x, y: g.y, z: g.z, r: R }; for (const [i, h] of this.homes.entries()) yield { i: -1 - i, x: h.x, y: h.y, z: h.z, r: R }; }
  /** A planet or a home that you can't see, because something closer is in front of it. */
  behind(i: number): boolean {
    const e = this.camera.position, o = this.spot(i, this.toward).sub(e), d = o.length(); o.divideScalar(d);
    // Right behind the black hole you see its light, and not the planet.
    const mid = -(e.x * o.x + e.y * o.y + e.z * o.z); if (mid > 0 && mid < d && e.lengthSq() - mid * mid < (4.2 * this.hole.want) ** 2) return true;
    for (const [j, g] of this.globes.entries()) { if (j === i || g.gone >= 0) continue; const x = g.x - e.x, y = g.y - e.y, z = g.z - e.z, along = x * o.x + y * o.y + z * o.z; if (along > 0 && along < d - 2 && x * x + y * y + z * z - along * along < R * R * 0.9) return true; }
    return false;
  }
  private toward = new THREE.Vector3();
  get holeSize(): number { return this.hole.want; }
  /** The middle of the black hole on the screen, and how wide its dark part is, in pixels. */
  holeSpot(): { x: number; y: number; r: number } { const p = this.project(this.tmp.set(0, 0, 0)); return { x: p.x, y: p.y, r: 3.05 * this.hole.want * innerHeight / 2 / Math.tan(this.camera.fov * Math.PI / 360) / Math.max(1, this.camera.position.length()) }; }
  private laneKey = ""; private routeKey = ""; private ringKey = "";
  private units = UNIT_IDS.map((u) => { const m = new THREE.InstancedMesh(unitShape(u), new THREE.MeshLambertMaterial({ color: "#fff", flatShading: true, emissive: "#30364a" }), MAX); m.frustumCulled = false; m.count = 0; return m; });
  /** The parts of the units that are the same for everybody, once the models are here. */
  private trims: THREE.InstancedMesh[] = [];
  readonly fights: Fights;
  readonly armada: Armada;
  private again: (() => void) | null = null;
  private sparks: Spark[] = [];
  private dots: THREE.Points;
  private ripples: { mesh: THREE.Mesh; at: number; r: number }[] = [];
  private space: Space;
  private people: Trip[] = [];
  private flying: Seen["flights"] | null = null;
  private quality = 0;
  private slow = 0;
  private look = { x: 0, z: 0, d: 170, yaw: 0 };
  goal = { x: 0, z: 0, d: 170, yaw: 0 };
  /** The whole map, the way it fits best. */
  private rest = { x: 0, z: 0, d: 170, yaw: 0 };
  /** Somebody else holds the camera, such as a ship that you fly. `k` goes from 0, the map, to 1. */
  other: Pose | null = null;
  k = 0; private want = 0; private pace_ = 1;
  /** Parts of the screen that something covers. No planet may end up there. */
  walls: Wall[] = [];
  /** How much room a name needs next to its planet, in pixels: to both sides, and below. */
  room = { side: 46, low: 24 };

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !software, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.info.autoReset = false;
    sky.sun.value.copy(SUN);
    const key = new THREE.DirectionalLight("#fff0dc", 3), rim = new THREE.DirectionalLight("#7ea2ff", 1.5), warm = new THREE.PointLight("#ff9a4d", 1400, 90, 1.9);
    key.position.copy(SUN).multiplyScalar(50); rim.position.set(30, 8, -34);
    this.space = new Space(this.renderer, { colors: { a: "#5b3cc0", b: "#1576ad", sun: "#ffb27a" }, seed: 12, near: 170, far: 760, stars: 2.6, clouds: 10, rocks: 50, sun: SUN });
    this.scene.background = this.space.background;
    this.hole = new Hole(this.space.background);
    this.fights = new Fights(this.scene); this.scene.add(this.fights.obj);
    this.armada = new Armada((i, out) => { const o = i < 0 ? this.homes[-1 - i] : this.globes[i]; return out.set(o?.x ?? 0, o?.y ?? 0, o?.z ?? 0); }, this.fights, { flash: (p, c, big) => this.flash(p, c, big) });
    this.armada.hostile = (a, b) => a !== b && !this.allies.some((p) => p === `${a}-${b}` || p === `${b}-${a}`);
    this.scene.add(new THREE.HemisphereLight("#9fb4ff", "#2c2350", 0.85), key, rim, warm, this.space.obj, makeDepths(this.renderer), makeSuns(SUN), this.belts.obj, this.borders.mesh, this.crests.mesh, this.lanes.mesh, this.routes.mesh, this.heads, this.traffic.points, this.stream.points, this.rings.mesh, this.hole.obj, this.beam, this.armada.obj, ...this.units);
    this.beam.visible = false; this.beam.scale.set(R / MODEL, R / MODEL * 1.6, R / MODEL);
    this.studio = new Studio(this.renderer);
    this.moon = new World("rock", 91, 1); this.studio.add(this.moon);
    this.isle = new World("desert", 7, 1); this.studio.add(this.isle);
    if (!software) this.film = new Film(this.renderer, this.scene, this.camera);
    const geo = new THREE.BufferGeometry();
    for (const [k, n] of [["position", 3], ["color", 3], ["size", 1]] as const) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(SPARKS * n), n));
    this.dots = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: softDot() }, k: pixel },
      vertexShader: "attribute vec3 color; attribute float size; uniform float k; varying vec3 c; void main() { c = color; vec4 m = modelViewMatrix * vec4(position, 1.); float near = smoothstep(1.5, 9., -m.z); c *= near; gl_PointSize = min(260., size * k / -m.z) * (.3 + .7 * near); gl_Position = projectionMatrix * m; }",
      fragmentShader: "uniform sampler2D map; varying vec3 c; void main() { float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(c * a + vec3(dot(c, vec3(.4))) * pow(a, 5.), 1.); }",
    }));
    this.dots.frustumCulled = false; this.dots.renderOrder = 4;
    this.scene.add(this.dots);
    this.resize();
    addEventListener("resize", () => this.resize());
    MODELS.whenReady(() => { this.useModels(); this.again?.(); });
    const worlds = () => [this.moon, this.isle, ...this.globes.map((g) => g.world)];
    canvas.addEventListener("webglcontextlost", () => {
      this.contextLost = true;
      // The next map can replace any of these buffers. Release them while the old context still owns them.
      this.scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line) o.geometry.dispose();
        if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose();
      });
      this.studio.release(worlds()); this.borders.release(); this.film?.release();
    });
    canvas.addEventListener("webglcontextrestored", () => {
      this.contextLost = false;
      this.studio.restore(worlds());
      // The ownership has not changed, but the texture with the borders is gone.
      this.laneKey = ""; this.borders.clear(); this.again?.();
    });
  }
  private useModels(): void {
    UNIT_IDS.forEach((u, i) => {
      const parts = unitModel(u), m = this.units[i];
      if (!parts) return;
      m.geometry.dispose(); (m.material as THREE.Material).dispose();
      m.geometry = parts.dyed; m.material = parts.mat;
      const trim = new THREE.InstancedMesh(parts.rest, parts.mat, MAX);
      trim.instanceMatrix = m.instanceMatrix; trim.frustumCulled = false; trim.count = 0;
      this.scene.add(trim); this.trims.push(trim);
    });
  }
  private resize(): void {
    const w = innerWidth, h = innerHeight, ratio = Math.min(devicePixelRatio, [2, 1.25, 1, 0.7][this.quality]) * (software ? 0.6 : 1);
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false);
    this.film?.resize(Math.round(w * ratio), Math.round(h * ratio));
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  /** Lowers the quality in steps when the device cannot keep up. */
  pace(ms: number): void {
    if (document.hidden || ms > 400) return;
    this.slow = mix(this.slow, ms, 0.02);
    if (this.slow > 27 && this.quality < 3) { this.quality++; this.slow = 16; this.resize(); }
  }

  // ---------------------------------------------------------------- camera

  private aim = new THREE.Vector3();
  /** From far you look down on the map like on a table, and close by you look past a planet at the sky. */
  private place(o: { x: number; z: number; d: number; yaw: number }): void {
    const t = step(Math.log(9), Math.log(95), Math.log(o.d)), a = mix(TILT[0], tall() ? TILT[2] : TILT[1], t), c = Math.cos(a) * o.d;
    this.aim.set(o.x, this.level * (1 - t), o.z);
    this.camera.position.set(o.x + Math.sin(o.yaw) * c, this.aim.y + Math.sin(a) * o.d, o.z + Math.cos(o.yaw) * c); this.camera.up.set(0, 1, 0); this.camera.lookAt(this.aim);
  }
  private level = 0;
  /** How far the whole map is turned. */
  swing = 0;
  /** How many pixels of the map were still under a panel after the last fit. */
  private covered = 0;
  /** Moves the camera so that these places fit between the panels, as big as they can. The corners of the map are empty, so panels may be there. */
  fit(at: { x: number; y: number; z: number }[], most = this.front && tall() ? FAR * 1.8 : FAR): void {
    if (!at.length) return;
    const W = innerWidth, H = innerHeight, yaw = (tall() ? Math.PI / 2 : 0) + this.swing, fov = this.camera.fov, o = { x: 0, z: 0, d: 0, yaw }, v = new THREE.Vector3(), n = at.length, px = new Float32Array(n), py = new Float32Array(n), pr = new Float32Array(n), { side, low } = this.room;
    let mx = 0, mz = 0; for (const p of at) { mx += p.x / n; mz += p.z / n; }
    const measure = () => { this.place(o); this.camera.updateMatrixWorld(); at.forEach((p, i) => { v.set(p.x, p.y, p.z); pr[i] = R * 1.5 * H / (2 * Math.tan(Math.PI / 9) * this.camera.position.distanceTo(v)); v.project(this.camera); px[i] = v.z > 1 ? -9e3 : (v.x + 1) / 2 * W; py[i] = (1 - v.y) / 2 * H; }); };
    // How much is covered when everything moves this many pixels.
    const cost = (dx: number, dy: number, enough: number): number => {
      let sum = 0;
      for (let i = 0; i < n && sum < enough; i++) {
        const w = Math.max(this.homes.includes(at[i] as Home) ? side * 1.9 : side, pr[i]), x0 = px[i] + dx - w, x1 = px[i] + dx + w, y0 = py[i] + dy - pr[i] * 1.15, y1 = py[i] + dy + pr[i] + low;
        sum += Math.max(0, 6 - x0) + Math.max(0, x1 - W + 6) + Math.max(0, 6 - y0) + Math.max(0, y1 - H + 6);
        for (const b of this.walls) { const a = Math.min(x1 - b.x0, b.x1 - x0), c = Math.min(y1 - b.y0, b.y1 - y0); if (a > 0 && c > 0) sum += Math.min(a, c); }
      }
      return sum;
    };
    this.camera.fov = 40; this.camera.updateProjectionMatrix();
    let best = { ...o, d: most, x: mx, z: mz }, least = 1e9;
    for (let d = 40; d <= most; d *= 1.045) {
      o.x = mx; o.z = mz; o.d = d; let left = 1e9;
      for (let turn = 0; turn < 3; turn++) {
        measure(); let bx = 0, by = 0, low_ = 1e9;
        const step_ = turn ? 14 : 46, reach = turn ? 3 : 6;
        for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) { const c = cost(i * step_, j * step_, low_) + (Math.abs(i) + Math.abs(j)) * 0.02 * step_; if (c < low_) { low_ = c; bx = i * step_; by = j * step_; } }
        left = low_ - (Math.abs(bx) + Math.abs(by)) * 0.02;
        const unit = d * 2 * Math.tan(Math.PI / 9) / H, sx = -bx * unit, sz = -by * unit * (tall() ? 1.06 : 1.17), c = Math.cos(yaw), k = Math.sin(yaw); o.x += sx * c + sz * k; o.z += -sx * k + sz * c;
      }
      measure(); left = cost(0, 0, 1e9);
      if (left < least) { least = left; best = { ...o }; }
      if (left < 2) break;
    }
    this.covered = least; this.goal = { ...best }; this.camera.fov = fov; this.camera.updateProjectionMatrix(); this.target = null;
    this.place(this.look);
  }
  /** Everything, or only these planets and homes. Homes are below zero: -1 is the first side. */
  show(which?: number[]): void { this.near_ = null; this.fit((which ?? [...this.globes.map((_, i) => i).filter((i) => this.globes[i].gone < 0), ...this.homes.map((_, i) => -1 - i)]).map((i) => (i < 0 ? this.homes[-1 - i] : this.globes[i])).filter(Boolean)); if (!which) this.rest = { ...this.goal }; }
  /** The planet or home that you look at from close by, or null. */
  private near_: number | null = null; private back = { x: 0, z: 0, d: 170, yaw: 0 };
  get closeTo(): number | null { return this.near_; }
  /** Goes to one planet or home, so close that it fills the screen. */
  close(i: number, d = NEAR * 1.5): void { const o = i < 0 ? this.homes[-1 - i] : this.globes[i]; if (!o) return; if (this.near_ === null) this.back = this.goal.d > 40 ? { ...this.goal } : { ...this.rest }; this.near_ = i; this.target = null; this.goal = { x: o.x, z: o.z, d, yaw: this.goal.yaw }; }
  /** For a fight above a planet: a bit from above, with room for what flies in front of it. */
  watch(i: number): void { const o = this.globes[i], w = innerWidth / innerHeight; if (!o) return; this.near_ = null; this.target = null; this.back = { ...this.rest }; const d = Math.min(38, 22 * Math.max(1, 1.25 / w)), at = (yaw: number) => ({ x: o.x - Math.sin(yaw) * 0.6, z: o.z - Math.cos(yaw) * 0.6, d, yaw }); this.goal = at(this.free(i, at, this.rest.yaw)); }
  /** Something from a list: a step closer, unless you are close already. */
  visit(i: number): void { const o = i < 0 ? this.homes[-1 - i] : this.globes[i]; if (!o) return; const d = Math.min(this.goal.d, this.rest.d * 0.5); this.near_ = d < 26 ? i : null; this.back = { ...this.rest }; this.target = null; this.goal = { x: o.x, z: o.z, d, yaw: this.goal.yaw }; }
  /** Turns the map so that everything on it gets as big as it can be. Homes stand in a ring, and on a wide screen two of them would be behind the panels. */
  widest(): void {
    let best = 0, most = 0;
    for (const turn of TURNS) { this.swing = turn; this.show(); const gap = this.gap() * (turn ? 1 : 1.04) / (1 + this.covered / 8); if (gap > most) { most = gap; best = turn; } }
    this.swing = best;
  }
  /** The smallest distance in pixels between two things to tap, when the camera has arrived. */
  gap(): number {
    this.place(this.goal); this.camera.updateMatrixWorld(); const all = [...this.places()].map((p) => this.project(new THREE.Vector3(p.x, p.y, p.z))); let least = 1e9;
    all.forEach((a, i) => { for (let j = 0; j < i; j++) least = Math.min(least, Math.hypot(a.x - all[j].x, a.y - all[j].y)); });
    this.place(this.look); this.camera.updateMatrixWorld(); return least;
  }
  /** Back to where you were before you went close. */
  away(): void { this.near_ = null; this.target = null; this.goal = { ...this.back, yaw: this.rest.yaw }; }
  get zoomed(): boolean { return this.goal.d < Math.max(34, this.rest.d * 0.55); }
  /** What the wheel or the fingers pull closer. It stays the same as long as the pointer stays in the same place. */
  private target: { i: number; x: number; y: number; at: number } | null = null;
  /** Zooms in on the planet under the pointer, and out to the whole map. */
  zoom(k: number, x = innerWidth / 2, y = innerHeight / 2): void {
    const g = this.goal, now = performance.now(), d = Math.min(Math.max(this.rest.d * 1.12, 60), Math.max(NEAR, g.d * k));
    if (k < 1) {
      const t = this.target;
      if (t && (Math.hypot(t.x - x, t.y - y) > 40 || now - t.at > 1500)) this.target = null;
      if (!this.target) { const i = this.at(x, y, Math.max(70, this.laneWidth * 0.45)); if (i !== null) this.target = { i, x, y, at: now }; }
      if (this.target) {
        this.target.at = now; const o = this.spot(this.target.i, this.tmp), pull = Math.min(1, (1 - k) * 2.1);
        g.x = mix(g.x, o.x, pull); g.z = mix(g.z, o.z, pull); g.d = d; if (d < 26 && this.near_ === null) { this.near_ = this.target.i; this.back = { ...this.rest }; }
        return;
      }
    } else { this.target = null; if (d > 26) this.near_ = null; }
    if (d === g.d) return;
    const a = this.ground(x, y, g); g.d = d; const b = this.ground(x, y, g);
    if (a && b && d > 20) { g.x += a.x - b.x; g.z += a.z - b.z; }
    // On the way out it goes back to the middle by itself.
    if (k > 1) { const w = Math.min(1, (k - 1) * 1.6) * step(this.rest.d * 0.3, this.rest.d * 0.95, d); g.x = mix(g.x, this.rest.x, w); g.z = mix(g.z, this.rest.z, w); g.yaw = mix(g.yaw, this.rest.yaw, w); }
    this.keep(g); this.place(this.look);
  }
  private keep(g: { x: number; z: number }): void { g.x = Math.max(-EDGE * WIDE, Math.min(EDGE * WIDE, g.x)); g.z = Math.max(-EDGE, Math.min(EDGE, g.z)); }
  /** Moves the map a bit, in pixels, so that something comes out from behind a panel. */
  nudge(px: number, py: number): void { const g = this.goal, unit = g.d * 2 * Math.tan(Math.PI / 9) / innerHeight, sx = -px * unit, sz = -py * unit * 1.17, c = Math.cos(g.yaw), k = Math.sin(g.yaw); g.x += sx * c + sz * k; g.z += -sx * k + sz * c; this.keep(g); }
  /** The planet or home at a place on the screen, as seen from where the camera is now. */
  private at(x: number, y: number, slack: number): number | null { let best: number | null = null, far = slack; for (const p of this.places()) { const s = this.screen(p.i); if (s.z > 1) continue; const d = Math.hypot(s.x - x, s.y - y) - this.sizeOf(p.i); if (d < far) { far = d; best = p.i; } } return best; }
  private nearest(x: number, z: number): Globe | Home | null { let best: Globe | Home | null = null, far = 16; for (const o of [...this.globes, ...this.homes]) { if ("gone" in o && o.gone >= 0) continue; const d = Math.hypot(o.x - x, o.z - z); if (d < far) { far = d; best = o; } } return best; }
  turn(by: number): void { this.goal.yaw += by; }
  drag(x0: number, y0: number, x1: number, y1: number): void {
    if (this.k > 0.5) return;
    const a = this.ground(x0, y0), b = this.ground(x1, y1), most = this.look.d * 0.25;
    if (!a || !b) return;
    const dx = Math.max(-most, Math.min(most, a.x - b.x)), dz = Math.max(-most, Math.min(most, a.z - b.z));
    this.goal.x += dx; this.goal.z += dz; this.keep(this.goal); this.target = null;
    this.look.x = mix(this.look.x, this.goal.x, 0.7); this.look.z = mix(this.look.z, this.goal.z, 0.7);
    this.place(this.look);
  }
  private ray = new THREE.Raycaster();
  private floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private ground(x: number, y: number, from = this.look): THREE.Vector3 | null { this.place(from); this.camera.updateMatrixWorld(); this.ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.camera); return this.ray.ray.intersectPlane(this.floor, new THREE.Vector3()); }
  /** The small planet next to a home, where its people have their garden. */
  isleOf(side: number, out = new THREE.Vector3()): THREE.Vector3 | null { const h = this.homes[side]; return h?.isle ? h.isle.obj.getWorldPosition(out) : null; }
  /** Where something is in space. */
  spot(i: number, out = new THREE.Vector3()): THREE.Vector3 { const g = i < 0 ? this.homes[-1 - i] : this.globes[i]; return out.set(g?.x ?? 0, g?.y ?? 0, g?.z ?? 0); }
  /** Where something is on the screen. Homes are below zero. `up` is in sizes of a planet. */
  screen(i: number, up = 0, out = new THREE.Vector3()): THREE.Vector3 {
    this.spot(i, out); out.y += up * R * this.grow / MODEL;
    return this.project(out);
  }
  project(out: THREE.Vector3): THREE.Vector3 { out.project(this.camera); return out.set((out.x + 1) / 2 * innerWidth, (1 - out.y) / 2 * innerHeight, out.z); }
  /** How many pixels one unit is, at this place. */
  scaleAt(p: THREE.Vector3): number { return innerHeight / (2 * Math.tan(this.camera.fov * Math.PI / 360) * Math.max(1, this.camera.position.distanceTo(p))); }
  /** How big a planet is on the screen. */
  sizeOf(i: number): number { return this.scaleAt(this.spot(i, this.tmp)) * R * this.grow; }
  private tmp = new THREE.Vector3();
  /** Approximate distance in pixels between neighbouring planets at the centre. */
  get laneWidth(): number { return S * innerHeight / (2 * Math.tan(this.camera.fov * Math.PI / 360) * this.look.d); }
  /** How far away the camera is, from 0 to 1. */
  get far(): number { return step(28, 150, this.k > 0.5 ? 30 : this.look.d); }
  /** From far everything is drawn a bit too big, so that you can read it. */
  private get grow(): number { return 1 + 0.32 * this.far; }
  /** The planet under a finger, or the closest one next to it. In the finale homes count too, after the planets. */
  pick(x: number, y: number, homes = false): number {
    let best = -1, close = 1e9;
    const n = this.globes.length;
    for (let i = 0; i < n + (homes ? this.homes.length : 0); i++) {
      if (i < n && this.globes[i].gone >= 0) continue;
      const at = i < n ? i : -1 - (i - n), s = this.screen(at, 0), d = Math.hypot(s.x - x, s.y - y);
      if (s.z < 1 && d < Math.max(30, this.sizeOf(at) * 1.5) && d < close) { close = d; best = i; }
    }
    return best;
  }
  /** Hands the camera to somebody else and back, as one flight. */
  hand(to: Pose | null, seconds = 1.1): void {
    // From one ship to another it flies too.
    if (to && to !== this.other && this.k > 0.01) { this.was = { p: this.camera.position.clone(), q: this.camera.quaternion.clone(), fov: this.camera.fov }; this.turned = 0; }
    if (to) this.other = to; this.want = to ? 1 : 0; this.pace_ = 1 / Math.max(0.05, seconds); }
  private was: Pose | null = null; private p1 = new THREE.Vector3(); private p2 = new THREE.Vector3(); private m0 = new THREE.Matrix4(); private turned = 1;
  /** At once, for behind a closed door. */
  jump(to: Pose): void { this.other = to; this.k = this.want = 1; this.was = null; }

  // ---------------------------------------------------------------- the map

  /** Shows this state of the war. In the finale `front` says who owns what. */
  update(seen: Seen, front: Front | null, colors: string[], skins: Record<string, SkinDef>, faces: Record<string, string>, marks: Marks): void {
    const { war } = seen, n = war.sides.length, eco = war.rules.economy;
    // A new war has another map. One of the same size looks the same, but its homes are somewhere else, and what the black hole ate is back.
    if (this.globes.length !== war.planets.length || this.homes.length !== n || this.globes.some((g, i) => Math.abs(g.x - war.planets[i].x * S * WIDE) > 0.01 || (g.gone >= 0 && !front?.nodes[i].gone))
      || this.homes.some((h, i) => { const at = homeAt(war.sides[i].seat, n); return Math.hypot(h.x - at.x * S * WIDE, h.z - at.y * S) > 0.01; })) this.clear();
    const given = colors; this.again = () => this.update(seen, front, given, skins, faces, marks);
    colors = colors.map(clear); this.colors = colors.map((c) => new THREE.Color(c));
    let meal = 0;
    war.planets.forEach((p, i) => {
      const f = front?.nodes[i], owner = f ? f.owner : p.owner, building = f ? f.building : p.building, kind = worldOf(eco ? p.kind : "", i), old = this.globes[i];
      let g = old;
      if (old && old.kind !== kind) { this.dropGlobe(old); g = undefined as never; }
      if (!g) {
        const world = new World(kind, i + 1), obj = new THREE.Group(), top = new THREE.Group();
        obj.add(world.obj); this.studio.add(world);
        g = this.globes[i] = { world, obj, top, free: () => {}, town: null, townKey: "", building: "", level: 0, sign: null, key: "", kind, x: p.x * S * WIDE, y: lift(i), z: p.y * S, gone: f?.gone ? 9 : -1, fall: 0, moon: null, moonSize: 0, more: new THREE.Group(), detail: 0, shade: 0, owner: -1, color: "" };
        obj.position.set(g.x, g.y, g.z); world.obj.rotation.y = i * 1.3;
        const l = Math.hypot(g.x, g.z); world.warm(new THREE.Vector3(-g.x / l, 0, -g.z / l), 0.5 * Math.min(1, (24 / l) ** 2));
        if (i % 3 === 1) { g.moonSize = R * (0.16 + 0.05 * (i % 4)); g.moon = new World("rock", 91, g.moonSize); obj.add(g.moon.obj); }
        world.obj.add(top); this.scene.add(obj);
      }
      if (f?.gone && g.gone < 0 && !this.later) { g.gone = 0; g.fall = HOLE_MEAL.first + meal++ * HOLE_MEAL.next; g.obj.matrixAutoUpdate = false; this.jolt.bump(0.25); this.burst(this.spot(i), EMBER, 26, R); }
      const color = owner >= 0 ? colors[owner] : "", look = { seed: i, world: kind, owner: color, gold: war.gold === i && war.twists.includes("gold"), building, level: f ? f.level : p.level, wonder: p.wonder, laws: front ? 0 : p.laws.length, shield: !front && p.shield, dark: !front && p.dark };
      const key = JSON.stringify([look, MODELS.ready]);
      if (g.key === key) return;
      g.key = key; g.owner = owner; g.color = color; g.free();
      g.world.dress({ owner: color, dark: look.dark, gold: look.gold });
      const plain = makePlanet({ ...look, laws: 0, wonder: 0 }), rest = makePlanet({ ...look, owner: "", building: "" }), { obj } = plain, free = () => { plain.free(); rest.free(); };
      // The models were made for a planet of another size.
      obj.scale.setScalar(1 / MODEL); rest.obj.scale.setScalar(1 / MODEL); g.more.clear(); g.more.add(rest.obj); g.top.clear(); g.top.add(obj, g.more); g.free = free; g.building = building; g.level = look.level; g.sign = obj;
    });
    war.sides.forEach((s, i) => {
      const at = homeAt(s.seat, n), paint = s.people.map((id) => seen.ship?.paint[id] ?? []).find((c) => c.length), key = JSON.stringify([colors[i], s.people.map((id) => [faces[id], seen.people[id]?.skin]), s.away, paint, MODELS.ready]), old = this.homes[i];
      if (old?.key === key) return;
      if (old) this.dropHome(old);
      const { obj, free } = makeHome(colors[i], paint), h: Home = { isle: null, key, obj: new THREE.Group(), free, bodies: [], x: at.x * S * WIDE, y: 0, z: at.y * S };
      obj.scale.setScalar(R / MODEL); h.obj.add(obj); h.obj.position.set(h.x, 0, h.z);
      h.bodies = s.away ? [] : s.people.map((id, k) => { const body = new ModernBody(faces[id], skins[seen.people[id].skin] ?? Object.values(skins)[0]), dx = (k - (s.people.length - 1) / 2) * 2.5; body.obj.position.set(dx, 0.34, 0); body.obj.scale.setScalar(2.1); h.obj.add(body.obj); return { body, x: dx }; });
      // Everybody has a small sandy planet of their own next to their ship.
      if (!s.away && s.people.some((id) => !seen.people[id]?.bot)) { h.isle = new World("desert", 7, R * 0.4); const way = berthOf(h.x, h.z), turn = Math.atan2(-way.x * 0.85 - h.x / Math.hypot(h.x, h.z) * 0.5, -way.z * 0.85 - h.z / Math.hypot(h.x, h.z) * 0.5); h.isle.obj.position.set(Math.sin(turn) * 3.7, -0.5, Math.cos(turn) * 3.7); h.isle.dress({ owner: colors[i], dark: false, gold: false }); h.obj.add(h.isle.obj); }
      this.homes[i] = h;
      this.scene.add(h.obj);
    });
    // Two fought above a planet and one is gone: what is left of it floats around there for a while.
    if (front && this.front && front !== this.front) for (const [i, v] of front.nodes.entries()) { const was = Object.keys(this.front.nodes[i]?.armies ?? {}), now = v.armies; if (!v.gone && was.length > 1) { const lost = was.find((k) => !now[+k]); if (lost) this.wreck(i < war.planets.length ? i : war.planets.length - 1 - i, colors[+lost]); } }
    if (this.front !== front) {
      this.travel = 0;
      if (front) for (const m of front.moves) {
        const group = launch(m.army, 1);
        this.durations.set(m, group ? flightTime(front, m.from, m.to, group.speed) : Infinity);
      }
    }
    this.front = front; this.brave = war.sides.map((_, k) => brave(front, k)); this.allies = seen.war.pacts ?? [];
    if (!this.contextLost) this.drawLanes(seen, front, colors, marks.side ?? -1);
    const mapIndex = (i: number) => i < war.planets.length ? i : war.planets.length - 1 - i;
    this.drawRoutes(front ? [...marks.targets].filter((i) => front.nodes[marks.selected]?.next.includes(i)).map((i) => ({ from: mapIndex(marks.selected), to: mapIndex(i), you: true })) : marks.routes, front ? -1 : marks.side);
    this.last_ = seen; this.sail(seen);
    for (const m of this.shields) if (m) m.visible = false;
    war.planets.forEach((p, i) => { if (front ? !front.shield || front.nodes[i].owner < 0 || front.nodes[i].gone : !p.shield) return; const m = (this.shields[i] ??= (() => { const s = makeShield(); this.scene.add(s); return s; })()); m.visible = true; m.position.copy(this.spot(i)); });
    if (!this.lit) this.open = !front && marks.reach.size ? marks.reach as Set<number> : null; this.asked.clear(); for (const i of [marks.selected, marks.hover ?? -1, marks.mine]) if (i >= 0) this.asked.add(i);
    this.drawRings(seen, front, marks);
    const host = war.host, busy = seen.stage === "play" && !front && host >= 0;
    this.beam.visible = busy && !this.hush;
    if (busy) this.beam.position.copy(this.spot(host));
    const inner = Math.min(...this.globes.filter((g) => g.gone < 0).map((g) => Math.hypot(g.x, g.z)), 40);
    this.hole.want = Math.min(front ? 1.05 + front.act * 0.18 : 1, Math.max(0.55, (inner - R * 1.6) / 12.6));
  }
  private front: Front | null = null;
  private allies: string[] = [];
  /** Sides without any planet hit harder, so their ships burn. */
  private brave: boolean[] = [];
  private colors: THREE.Color[] = [];
  private dropHome(h: Home): void { this.scene.remove(h.obj); h.free(); h.isle?.dispose(); for (const b of h.bodies) { h.obj.remove(b.body.obj); b.body.dispose(); } }
  private dropGlobe(g: Globe): void { this.scene.remove(g.obj); this.studio.drop(g.world); g.free(); g.town?.free(); g.world.dispose(); g.moon?.dispose(); }
  clear(): void {
    for (const g of this.globes) this.dropGlobe(g);
    for (const h of this.homes) this.dropHome(h);
    for (const m of this.shields) if (m) m.visible = false;
    this.duel_ = []; this.last_ = null; this.lit = false; this.armada.stage(-99, null);
    this.beam.visible = false; this.lanes.set([]); this.drawRoutes([]); this.rings.set([]); this.traffic.set([]); this.borders.clear(); this.crests.set([]); this.armada.clear();
    this.globes = []; this.homes = []; this.people = []; this.flying = null; this.routeKey = this.ringKey = this.laneKey = ""; this.front = null; this.again = null;
  }
  private drawRings(seen: Seen, front: Front | null, marks: Marks): void {
    const { war } = seen, list: { at: THREE.Vector3; r: number; color: THREE.Color; kind: number }[] = [], add = (i: number, kind: number, c: THREE.ColorRepresentation, k = 1, r = R * 1.9) => list.push({ at: this.spot(i), r, color: new THREE.Color(c).multiplyScalar(k), kind });
    // One ring says one thing: thin is where you can go, and white is what you chose or point at. White, because no empire has that colour.
    const eye = marks.hover ?? -1, asked = marks.selected >= 0 ? marks.selected : eye, land = !front && war.twists.includes("regions") && war.planets[asked] ? war.planets[asked].region : -1;
    this.globes.forEach((g, i) => {
      if (g.gone >= 0) return;
      if (land >= 0 && war.planets[i].region === land) add(i, RING.region, "#ffe9b8", 0.9, R * 2.5);
      if (g.owner >= 0) add(i, RING.owner, g.color, 0.95);
      if (marks.danger?.has(i)) add(i, RING.look, ALARM, 0.85, R * 2.6);
      if (front?.nodes[i].doomed) add(i, RING.doomed, "#ffffff", 1.25, R * 2.25);
      if (marks.mine === i || (front && marks.selected === i)) add(i, RING.chosen, ORDER, 1.15, R * 2.15);
      else if (marks.selected === i || eye === i) add(i, RING.look, "#ccfaff", 1.3, R * 2.15);
      else if (marks.targets.has(i) || marks.reach.has(i)) add(i, RING.reach, this.colors[marks.side ?? -1] ?? "#dfeaff", 1, R * 2.35);
    });
    this.homes.forEach((_, k) => { if (this.brave[k]) add(-1 - k, RING.brave, HOT, 1, R * 2.9); if (marks.selected === this.globes.length + k) add(-1 - k, RING.chosen, ORDER, 1.15, R * 2.3); });
    const key = JSON.stringify(list.map((o) => [o.at.x, o.at.z, o.r, o.color, o.kind]));
    if (key !== this.ringKey) { this.ringKey = key; this.rings.set(list); }
  }
  private drawLanes(seen: Seen, front: Front | null, colors: string[], me: number): void {
    const { war } = seen, count = war.planets.length, nodes = war.planets.map((p, i) => ({ next: front ? front.nodes[i].next.filter((j) => j < count) : p.next, owner: front ? front.nodes[i].owner : p.owner, gone: !!front?.nodes[i].gone }));
    const homes = war.sides.map((s, i) => front ? front.nodes[count + i].next : homeAt(s.seat, war.sides.length).next);
    const key = JSON.stringify([nodes, homes, colors, me]);
    if (key === this.laneKey) return;
    this.laneKey = key;
    const list: Line[] = [], ways: { a: THREE.Vector3; b: THREE.Vector3; color: THREE.Color }[] = [], ties: [number, number][] = [], pale = new THREE.Color("#5f78c8").multiplyScalar(0.42), line = (i: number, j: number, color: THREE.Color, width: number, busy: boolean) => {
      const a = this.spot(i), b = this.spot(j), w = b.clone().sub(a).normalize(); a.addScaledVector(w, R * 1.75); b.addScaledVector(w, -R * 1.75);
      list.push({ a, b, color, width, flow: 0 }); if (busy) ways.push({ a, b, color });
    };
    nodes.forEach((a, i) => { for (const j of a.next) { const b = nodes[j]; if (j < i || !b || a.gone || b.gone) continue; const same = a.owner >= 0 && a.owner === b.owner; line(i, j, same ? new THREE.Color(colors[a.owner]).multiplyScalar(0.85) : pale, same ? 0.2 : 0.13, same); if (same && ties.length < 56) ties.push([i, j]); } });
    homes.forEach((next, i) => { for (const j of next) if (!nodes[j].gone) { const mine = nodes[j].owner === i; line(-1 - i, j, new THREE.Color(colors[i]).multiplyScalar(mine ? 0.85 : 0.34), mine ? 0.2 : 0.12, mine); if (mine && ties.length < 56) ties.push([count + i, j]); } });
    this.lanes.set(list); this.traffic.set(ways); this.ways = list.map(({ a, b }) => ({ a, b }));
    this.borders.set(this.renderer, [...nodes.map((v, i) => ({ x: this.globes[i].x, z: this.globes[i].z, owner: v.gone ? -1 : v.owner })), ...this.homes.map((h, i) => ({ x: h.x, z: h.z, owner: i, home: true }))], ties, this.colors, me, this.taken >= 0 ? this.globes[this.taken] : null); this.crests.set(this.homes.map((h, i) => ({ x: h.x, z: h.z, color: colors[i] })));
  }
  /** Arrows in your own colour: a thick one for you, and thin ones for fleets that go somewhere else. In the last battle they are white lines. */
  private drawRoutes(all: Marks["routes"], side = -1): void {
    const plain = !this.colors[side], color = plain ? new THREE.Color(ORDER) : this.colors[side].clone().lerp(new THREE.Color(ORDER), 0.18), key = JSON.stringify([all, color]);
    if (key === this.routeKey) return;
    this.routeKey = key;
    for (const m of this.heads.children as THREE.Mesh[]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.heads.clear();
    this.routes.set(all.filter((r) => r.from !== r.to).map((r) => {
      const a = this.spot(r.from), b = this.spot(r.to), w = b.clone().sub(a).normalize(), arc = r.you ? 5 : 3;
      if (plain) return { a: a.addScaledVector(w, R * 1.4), b: b.addScaledVector(w, -R * 1.4), color, width: 0.5, flow: 1, arc };
      a.addScaledVector(w, R * 1.4); b.addScaledVector(w, -R * 1.55);
      // A solid arrow that keeps its colour on every background, with the light of the route running inside it.
      const thick = r.you ? 0.62 : 0.26, long = thick * 5, top = a.clone().lerp(b, 0.5).setY((a.y + b.y) / 2 + arc * 2), curve = new THREE.QuadraticBezierCurve3(a, top, b), end = Math.max(0.5, 1 - long / Math.max(1, curve.getLength())), neck = curve.getPoint(end), way = b.clone().sub(neck).normalize();
      const look = () => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: r.you ? 0.92 : 0.75, depthWrite: false, toneMapped: false });
      const body = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, a.clone().lerp(top, end), neck), 28, thick, 8), look()), head = new THREE.Mesh(new THREE.ConeGeometry(thick * 2.7, long, 20), look());
      head.position.copy(neck).addScaledVector(way, long * 0.5); head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way);
      for (const m of [body, head]) { m.renderOrder = 2; this.heads.add(m); }
      return { a: a.clone(), b: neck, color: new THREE.Color(ORDER).multiplyScalar(0.7), width: r.you ? 0.42 : 0.2, flow: 1, arc };
    }));
  }
  /** The middle of an arrow on the screen, for the number that belongs to it. */
  halfway(from: number, to: number, arc = 5): THREE.Vector3 { const a = this.spot(from), b = this.spot(to); return this.project(a.lerp(b, 0.5).add(new THREE.Vector3(0, arc, 0))); }

  // ---------------------------------------------------------------- what happens

  /** Where every fleet and everybody is. */
  private sail(seen: Seen, instant = false): void {
    if (this.front) { this.armada.set([], true); return; }
    const left = [...(this.flying ?? seen.flights)], all: Trip[] = [];
    seen.war.sides.forEach((s, side) => s.fleets.forEach((at, k) => {
      const from = at < 0 ? -1 - side : at, i = left.findIndex((f) => f.side === side && f.from === at), to = i >= 0 ? left.splice(i, 1)[0].to : at;
      all.push({ id: `f${side}/${k}`, side, at: to < 0 ? -1 - side : to, kind: "fleet", from });
    }));
    this.armada.set([...all, ...this.people, ...this.duel_], instant);
  }
  private duel_: Trip[] = []; private taken = -1; private last_: Seen | null = null;
  /** Fleets of these sides fight in front of a planet, to show how it went. Whoever is not in the list the next time is blown up. */
  duel(i: number, sides: number[], many = 2): void {
    this.armada.stage(i, i < 0 ? null : { x: Math.sin(this.goal.yaw), z: Math.cos(this.goal.yaw) });
    this.duel_ = sides.flatMap((side) => Array.from({ length: many }, (_, k) => ({ id: `d${i}/${side}/${k}`, side, at: i, kind: "fleet" as const })));
    if (this.last_ && !this.front) this.sail(this.last_);
  }
  /** From now on new land grows out of this planet. */
  grab(i: number): void { this.taken = i; }
  /** One planet, all others darker. Below zero: everything as it was. */
  only(i: number[] | null): void { this.open = i ? new Set(i) : null; this.lit = i !== null; }
  private lit = false;
  /** Everybody flies from home to where they go. */
  fly(seen: Seen, choices: Record<string, number>, sideOf: (id: string) => number, instant = false): void {
    this.people = Object.entries(choices).flatMap(([id, at]) => { const s = sideOf(id); return this.homes[s] ? [{ id: `p${id}`, side: s, at, kind: "person" as const, from: -1 - s }] : []; });
    this.flying = seen.flights;
    this.sail(seen, instant);
  }
  /** For a moment that matters: the camera goes right up to a planet, and a bit to the side so that there is room for words. */
  dive(i: number): void {
    const o = this.globes[i]; if (!o) return;
    const up = innerHeight > innerWidth, low = innerHeight < 521, k = up ? 3.6 : low ? 0 : 2.7, side = low ? 6 : 0, d = up ? 26 : 16;
    const spot = (yaw: number) => ({ x: o.x + Math.sin(yaw) * k + Math.cos(yaw) * side, z: o.z + Math.cos(yaw) * k - Math.sin(yaw) * side, d, yaw }), yaw = this.free(i, spot, this.goal.yaw);
    this.near_ = null; this.target = null; this.back = { ...this.rest }; this.goal = spot(yaw);
  }
  /** Nothing big may stand between the camera and a planet, so it turns until the view is free. */
  private free(i: number, spot: (yaw: number) => { x: number; z: number; d: number; yaw: number }, from: number): number {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), line = new THREE.Line3(), others = [...this.places()].filter((p) => p.i !== i).map((p) => new THREE.Vector3(p.x, p.y, p.z));
    const room = (yaw: number) => { this.place(spot(yaw)); line.set(a.copy(this.camera.position), this.spot(i, b)); return Math.min(line.closestPointToPoint(c.set(0, 0, 0), true, c).length() - 4, ...others.map((q) => line.closestPointToPoint(q, true, c).distanceTo(q))); };
    let best = from, most = -1; for (const turn of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.3, -1.3, 1.8, -1.8]) { const f = room(from + turn); if (f > most + 0.5) { most = f; best = from + turn; } if (f > R * 2.6) break; }
    this.place(this.look); return best;
  }
  /** Straight at a planet, as if you land on it. */
  plunge(i: number): void { const o = this.globes[i]; if (!o) return; this.near_ = null; this.target = null; this.goal = { x: o.x, z: o.z, d: 4.6, yaw: this.goal.yaw }; }
  /** The colour of the sky down there. */
  airOf(i: number): string { return `#${this.globes[i]?.world.air.getHexString() ?? "7f97c9"}`; }
  /** Everything about a planet waits: something else tells it now. */
  hush = false;
  /** How much the picture streaks. */
  set rush(v: number) { if (this.film) this.film.look.rush = v; }
  land(): void { this.people = []; this.flying = null; this.again?.(); }
  private stream = new Stream(pixel, R); private jolt = new Jolt(); private fall = { x: 0, z: 0 }; private pull = 0;
  /** The hole waits with its meal, because something else is on the screen: the game between two acts. */
  later = false;
  /** The black hole is busy with a planet. */
  get eating(): boolean { return this.globes.some((g) => g.gone >= 0 && g.gone < g.fall + HOLE_MEAL.tremble); }
  /** Called for every planet that is gone for good. */
  swallowed: (() => void) | null = null;
  /** Another one is down: the hole swells, and everything shakes. */
  private gulp(): void { this.hole.swell(0.16); this.jolt.bump(0.8); this.wave(this.p0.set(0, 0, 0), EMBER, 4); this.flash(this.p0, EMBER, 4); this.swallowed?.(); }
  /** One of the last seconds: the hole beats like a heart. */
  beat(): void { this.hole.swell(0.1); }
  /** The battle is over: light runs over the whole map. */
  finish(): void { this.hole.swell(0.45); this.jolt.bump(1.1); this.p0.set(0, 0, 0); this.flash(this.p0, EMBER, 9); for (const r of [3, 9, 16]) this.wave(this.p0, r === 9 ? EMBER : new THREE.Color("#ffe2ae"), r); }
  /** Somebody held everything until the end: their colour runs from planet to planet. */
  triumph(side: number): void { this.globes.forEach((g, i) => { if (g.gone < 0) setTimeout(() => this.ripple(i, `#${this.colors[side]?.getHexString() ?? "ffffff"}`), i * 70); }); }
  private feast(dt: number): void {
    const f = this.front, eats = this.eating, left = f && f.phase === "map" && f.pause <= 0 && f.act < f.acts && f.left < FINALE.warning ? 1 - f.left / FINALE.warning : -1, to = eats ? 1 : left < 0 ? 0 : 0.3 + 0.7 * left * left;
    this.pull += (to - this.pull) * Math.min(1, dt * (to ? 2 : 5));
    if (f && left >= 0) this.stream.from(this.globes.filter((g, i) => g.gone < 0 && f.nodes[i].doomed));
    this.stream.update(this.pull);
    // Nobody can give orders now. Whoever moves the map or looks at something keeps the camera.
    this.jolt.update(dt, eats && !!f && f.pause > 0 && this.k === 0 && Math.abs(this.goal.d - this.rest.d) < 1 && Math.hypot(this.goal.x - this.rest.x, this.goal.z - this.rest.z) < 1);
  }
  ripple(i: number, color: string): void {
    const p = this.spot(i), c = new THREE.Color(color);
    this.wave(p, c, R * 1.2); this.burst(p, c, 30, R);
  }
  /** A honk: a ring that everybody sees, and stones that move out of the way. */
  honk(p: THREE.Vector3, c: THREE.Color): void { this.wave(p, c, 0.5); this.wave(p, new THREE.Color("#ffd98a").multiplyScalar(0.6), 0.1); this.belts.blow(p); }
  private wave(p: THREE.Vector3, c: THREE.Color, r: number): void {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.position.copy(p); this.scene.add(m); this.ripples.push({ mesh: m, at: performance.now(), r });
  }
  burst(p: THREE.Vector3, c: THREE.Color, n: number, r = 0): void {
    for (let i = 0; i < n && this.sparks.length < SPARKS; i++) { const a = Math.random() * 6.28, h = Math.random() * 2 - 1, w = Math.sqrt(1 - h * h), d = new THREE.Vector3(Math.cos(a) * w, h, Math.sin(a) * w), v = 3 + Math.random() * 8; this.sparks.push({ p: p.clone().addScaledVector(d, r), v: d.multiplyScalar(v), life: 0, max: 0.7 + Math.random() * 0.8, size: 0.35 + Math.random() * 0.5, c }); }
  }
  /** One bright moment, for a jump or an explosion. */
  flash(p: THREE.Vector3, c: THREE.Color, big: number): void { const k = big * (1 + this.far * 0.5); for (const [s, t] of [[3.6, 0.28], [1.7, 0.5]]) if (this.sparks.length < SPARKS) this.sparks.push({ p: p.clone(), v: new THREE.Vector3(), life: 0, max: t, size: s * k, c: c.clone().lerp(new THREE.Color("#fff"), 0.35), still: true }); }
  /** A fleet that lost: it blows up, and its two halves float around for a while. */
  wreck(i: number, color: string): void { const o = this.spot(i), l = Math.hypot(o.x, o.z) || 1, r = R * this.grow * 2.35 + 1.2, a = (Math.random() - 0.5) * 0.9, c = Math.cos(a), k = Math.sin(a), x = (o.x * c - o.z * k) / l, z = (o.x * k + o.z * c) / l; this.fights.boom(this.p0.set(o.x + x * r, o.y + 0.5, o.z + z * r), this.front ? 0.6 : 1 + this.far * 0.9, new THREE.Color(color), new THREE.Vector3(-z, 0.05, x).normalize()); }

  private q0 = new THREE.Quaternion(); private p0 = new THREE.Vector3();
  private leaned = { x: 0, z: 0, d: 0, yaw: 0 };
  /** The TV takes longer to travel from the whole map to one planet. */
  filming = false;
  private aimCamera(dt: number): void {
    const l = this.look, g = this.goal, k = 1 - Math.exp(-dt * (this.filming ? 2.45 : this.lit ? 8 : 5.5));
    // In depth it goes by steps of the same size for the eye, so that zooming never seems to rush.
    l.d = Math.exp(mix(Math.log(l.d), Math.log(g.d), k)); l.x = mix(l.x, g.x, k); l.z = mix(l.z, g.z, k); l.yaw = mix(l.yaw, g.yaw, k);
    const n = this.nearest(l.x, l.z); this.level = mix(this.level, n?.y ?? 0, k);
    if (this.jolt.still) this.place(l); else { const o = this.leaned, e = this.jolt.lean * HOLE_MEAL.lean; o.x = l.x * (1 - e * 2); o.z = l.z * (1 - e * 2); o.d = l.d * (1 - e); o.yaw = l.yaw; this.place(o); this.jolt.shake(this.camera.position, o.d); }
    this.k = this.want > this.k ? Math.min(this.want, this.k + dt * this.pace_) : Math.max(this.want, this.k - dt * this.pace_);
    let fov = 40;
    if (this.k > 0 && this.other) { const e = this.k * this.k * this.k * (this.k * (this.k * 6 - 15) + 10); const c = this.camera, o = this.other;
      // On the way the picture stays on something: from the middle of the map to what the other looks at. Never on empty sky.
      this.p1.set(0, 0, -1).applyQuaternion(c.quaternion); this.p1.multiplyScalar(this.p1.y < -0.1 ? c.position.y / -this.p1.y : 20).add(c.position);
      if (o.to) this.p2.copy(o.to); else this.p2.set(0, 0, -14).applyQuaternion(o.q).add(o.p);
      const early = 1 - (1 - e) * (1 - e); this.p1.lerp(this.p2, early); this.p0.copy(c.position).lerp(o.p, e); c.position.copy(this.p0);
      this.q0.setFromRotationMatrix(this.m0.lookAt(this.p0, this.p1, THREE.Object3D.DEFAULT_UP)).slerp(o.q, e ** 5); c.quaternion.copy(this.q0); fov = mix(40, this.other.fov, e); }
    if (this.was) { this.turned = Math.min(1, this.turned + dt * this.pace_); const e = 1 - this.turned ** 3 * (this.turned * (this.turned * 6 - 15) + 10); this.camera.position.lerp(this.was.p, e); this.camera.quaternion.slerp(this.was.q, e); fov = mix(fov, this.was.fov, e); if (this.turned >= 1) this.was = null; }
    if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    this.camera.updateMatrixWorld();
  }
  /** Where you can go while you choose, and the planets that you point at or picked. */
  private open: Set<number> | null = null; private asked = new Set<number>();
  private moonAt = new THREE.Vector3(); private ahead = new THREE.Vector3();
  /** 1 for something that is out of the way, and 0 right in front of the camera or of the small ship that it follows. */
  private inWay(p: THREE.Vector3): number { const e = this.camera.position, f = this.ahead.set(0, 0, -1).applyQuaternion(this.camera.quaternion), t = Math.min(9, Math.max(0, f.dot(this.tmp.subVectors(p, e)))), d = this.tmp.copy(e).addScaledVector(f, t).distanceTo(p); return this.k > 0.5 ? step(2.2, 4.4, d) : step(1.6, 3.2, d); }
  /** Something that moves with every picture, such as the ship that you fly. */
  extra: ((dt: number, T: number) => void) | null = null;
  render(dt: number): void {
    this.renderer.info.reset();
    const now = performance.now(), T = (clock.value += dt);
    sky.t.value = T; this.extra?.(dt, T); this.feast(dt); this.aimCamera(dt);
    // Setting a render target would recreate the bindings we just released.
    if (this.contextLost) return;
    const eye = this.camera.position, far = this.far, grow = this.grow;
    planetTime.value += dt; this.space.update(dt, this.camera, this.renderer.domElement.height); pixel.value = this.renderer.domElement.height / 2 / Math.tan(this.camera.fov * Math.PI / 360);
    this.hole.update(dt, this.camera, 0.62 - 0.2 * this.k + 0.3 * this.pull); this.belts.update(dt); this.borders.update(dt, this.front ? 0.55 : mix(0.16, 1, step(25, 90, this.k > 0.5 ? 60 : this.look.d))); this.rings.look(far, grow, (1 - 0.72 * this.k) * mix(0.42, 1, step(12, 48, this.k > 0.5 ? 60 : this.look.d)));
    const close: { w: World; d: number; i: number }[] = [], busy: { i: number; owner: number }[] = [];
    this.globes.forEach((g, i) => {
      if (g.gone >= 0) {
        // It trembles, and then it is torn off in a spiral. The closer it gets, the longer it is.
        const was = g.gone; g.gone += dt; const e = Math.min(1, Math.max(0, g.gone - HOLE_MEAL.tremble) / (g.fall || 1)), e2 = e * e, fear = Math.min(1, g.gone / HOLE_MEAL.tremble) * (1 - e) * 0.16; g.obj.visible = e < 1;
        if (e < 1) {
          road(g.x, g.z, e, this.fall); const { x, z } = this.fall, l = Math.hypot(x, z) || 1, c = x / l, k = z / l, long = 1 + e2 * 2.4, size = grow * (1 - e2 * e * 0.8), thin = size / Math.sqrt(long), dl = size * long - thin;
          g.obj.matrix.set(thin + dl * c * c, 0, dl * c * k, x + Math.sin(g.gone * 71 + i) * fear, 0, thin, 0, g.y * (1 - e), dl * c * k, 0, thin + dl * k * k, z + Math.sin(g.gone * 83 + i) * fear, 0, 0, 0, 1);
          g.world.update(dt, 99);
        } else if (was < g.fall + HOLE_MEAL.tremble && was < 8) { this.gulp(); }
        return;
      }
      const apart = Math.hypot(eye.x - g.x, eye.y - g.y, eye.z - g.z) / (R * grow);
      g.obj.scale.setScalar(grow); g.world.obj.rotation.y += dt * 0.018; g.world.update(dt, apart);
      // From far only what you need to choose. Whatever you cannot reach is darker, and signs are for the one that you look at.
      const asked = this.asked.has(i), wide = step(15, 34, apart), ease = Math.min(1, dt * 7);
      g.detail += ((asked ? 1 : 1 - wide) - g.detail) * ease; g.shade += ((this.open && !this.open.has(i) && !asked ? 0.5 * step(8, 20, apart) : 0) - g.shade) * ease; g.world.soft(g.shade);
      g.top.scale.setScalar(mix(0.5, 1.3, step(4, 20, apart)) * mix(0.72, 1, g.detail)); g.more.scale.setScalar(Math.max(0.001, g.detail)); g.more.visible = g.detail > 0.02;
      if (apart < 14) {
        close.push({ w: g.world, d: apart, i });
        const key = `${g.color} ${g.building} ${g.level}`;
        if (g.townKey !== key) { if (g.town) { g.world.obj.remove(g.town.obj); g.town.free(); } g.townKey = key; g.world.obj.updateWorldMatrix(true, false); g.town = makeTown(g.world, g.kind as never, i + 1, g.color, g.building, g.level, g.world.obj.worldToLocal(this.camera.getWorldDirection(this.tmp).multiplyScalar(-9).add(this.moonAt.setFromMatrixPosition(g.world.obj.matrixWorld))).setY(0).normalize().setY(0.62).normalize().clone()); g.world.obj.add(g.town.obj); }
      }
      // From far a building stands on top as a sign. Close by it stands on the land, and there it really works.
      const down = g.town ? 1 - step(7.5, 11.5, apart) : 0;
      if (g.sign) { g.sign.scale.setScalar(Math.max(0.001, 1 - down) / MODEL); g.sign.visible = down < 0.99; }
      if (g.town) { g.town.obj.visible = apart < 16; const big = g.town.big; if (big) { big.obj.visible = down > 0.01; if (down > 0.01) { big.obj.scale.setScalar(PLOT * down); big.update(T); } } }
      if (g.owner >= 0 && apart < 22) busy.push({ i, owner: g.owner });
      if (g.moon) { if (this.moon.rough?.ready) g.moon.show(this.moon.rough, null); const a = T * 0.06 + i, r = R * 3.45, m = g.moon.obj; m.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.25, Math.sin(a) * r); this.moonAt.copy(m.position).multiplyScalar(grow).add(g.obj.position); m.scale.setScalar(g.moonSize * Math.max(0.001, this.inWay(this.moonAt))); m.visible = m.scale.x > 0.01; g.moon.update(dt, 99); }
    });
    this.studio.want(close.filter((c) => c.d < 9).sort((a, b) => a.d - b.d).map((c) => c.w)); this.studio.work();
    for (const m of this.shields) if (m?.visible) m.scale.setScalar(R / MODEL * grow);
    this.homes.forEach((h, i) => {
      h.y = Math.sin(T * 0.8 + i * 2.1) * 0.3; h.obj.position.y = h.y; h.obj.children[0].rotation.y += dt * 0.12; h.obj.scale.setScalar(grow);
      if (h.isle) { if (this.isle.rough?.ready) h.isle.show(this.isle.rough, null); h.isle.obj.rotation.y += dt * 0.05; h.isle.update(dt, Math.hypot(eye.x - h.x, eye.y, eye.z - h.z) / R < 7 ? 6 : 99); }
      for (const b of h.bodies) b.body.pose({ dt, vx: 0, vy: 0, aim: Math.PI / 2 + Math.sin(T * 0.5 + i) * 0.4, dashing: false, dashDir: 0, fall: 0, flash: 0, kick: 0, reloading: false, cheer: false, weapon: undefined, size: 1 } as never);
    });
    this.armada.update(dt, T, this.colors, far, grow, busy, eye); this.fights.update(dt, far);
    this.drawUnits(dt, T);
    for (const r of this.ripples) { const t = (now - r.at) / 1300, e = 1 - (1 - t) ** 3; r.mesh.scale.setScalar((r.r + e * 9) * grow); (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t) ** 2 * step(2, 14, Math.abs(r.mesh.position.distanceTo(this.camera.position) - r.mesh.scale.x)); if (t > 1) { this.scene.remove(r.mesh); r.mesh.geometry.dispose(); (r.mesh.material as THREE.Material).dispose(); } }
    this.ripples = this.ripples.filter((r) => now - r.at < 1300);
    const { position, color, size } = this.dots.geometry.attributes as Record<string, THREE.BufferAttribute>;
    this.sparks = this.sparks.filter((s) => (s.life += dt) < s.max);
    this.sparks.forEach((s, i) => { s.v.multiplyScalar(1 - Math.min(0.6, dt * 1.6)); s.p.addScaledVector(s.v, dt); const f = 1 - s.life / s.max, b = s.still ? f * f * 1.5 : f * 1.6; position.setXYZ(i, s.p.x, s.p.y, s.p.z); color.setXYZ(i, s.c.r * b, s.c.g * b, s.c.b * b); size.setX(i, s.still ? s.size * (0.55 + 0.45 * (1 - f)) : s.size * (1 + far)); });
    this.dots.geometry.setDrawRange(0, this.sparks.length);
    uploadActive(position, this.sparks.length); uploadActive(color, this.sparks.length); uploadActive(size, this.sparks.length);
    if (this.film && this.quality < 3) this.film.render(); else this.renderer.render(this.scene, this.camera);
  }
  private run = { p: new THREE.Vector3(), way: new THREE.Vector3(), bank: 0, fires: false }; private marks: Record<string, Target & { round: number }> = {}; private round = 0;
  // Armies are immutable between snapshots from the server.
  private formations = new WeakMap<Army, number[]>();
  private o = new THREE.Object3D();
  private put(u: number, x: number, y: number, z: number, face: number, bank: number, size: number, c: THREE.Color, dive = 0, hot = false): void {
    const m = this.units[u];
    if (m.count >= MAX) return;
    this.o.position.set(x, y, z); this.o.rotation.set(dive, face, bank, "YXZ"); this.o.scale.setScalar(size); this.o.updateMatrix();
    m.setMatrixAt(m.count, this.o.matrix); m.setColorAt(m.count, c); m.count++;
    if (hot) this.armada.flames.put(this.o.matrix, 0, 0.02, -0.3, 0.13, 1.5, HOT); else this.armada.flames.put(this.o.matrix, 0, 0.02, -0.32, 0.07, 0.75, this.fire);
  }
  private fire = new THREE.Color("#5fc0ff");
  private travel = 0;
  private durations = new WeakMap<Front["moves"][number], number>();
  private a = new THREE.Vector3(); private b = new THREE.Vector3();
  /** The armies of the finale. */
  private drawUnits(dt: number, T: number): void {
    for (const m of this.units) m.count = 0;
    const f = this.front, big = 1.5 + this.far * 1.95, grow = this.grow;
    if (f) {
      this.armada.flames.begin();
      const ships = (army: Army, limit: number) => { let l = this.formations.get(army); if (!l) { l = formation(army, limit); this.formations.set(army, l); } return l; }, at = (i: number, out: THREE.Vector3) => this.spot(i < this.globes.length ? i : -1 - (i - this.globes.length), out);
      f.nodes.forEach((v, i) => {
        if (v.gone) return;
        const sides = Object.keys(v.armies).map(Number), fight = sides.length > 1, part = Math.PI * 2 / Math.max(1, sides.length), c = at(i, this.a), r = R * grow * 1.95;
        if (!fight) { sides.forEach((s, k) => { const list = ships(v.armies[s], 9); list.forEach((u, n) => { const a = T * 0.22 + k * part + (n / list.length) * part; this.put(u, c.x + Math.cos(a) * r, c.y + 0.4 + Math.sin(T * 2 + n * 2) * 0.25, c.z - Math.sin(a) * r, a + Math.PI, 0.35, big, this.colors[s], 0, this.brave[s]); }); }); return; }
        // Every side has its own corner, on the outer side of the planet. From there they dive at the others in pairs.
        const l = Math.hypot(c.x, c.z) || 1, ox = c.x / l, oz = c.z / l, rr = R * grow * 2.3 + big, half = 2.5 * (1 + this.far * 0.6), px = c.x + ox * rr, pz = c.z + oz * rr;
        const corner = (k: number, out: THREE.Vector3) => { const a = (k / sides.length) * Math.PI * 2, x = Math.cos(a) * half, z = sides.length > 2 ? Math.sin(a) * half : 0; return out.set(px - oz * x + ox * z, c.y + 0.6, pz + ox * x + oz * z); };
        sides.forEach((s, k) => {
          const list = ships(v.armies[s], Math.max(2, Math.floor(10 / sides.length))), to = (k + 1 + (Math.floor(T / 6) % (sides.length - 1))) % sides.length; corner(k, this.b); corner(to, this.p1);
          list.forEach((u, n) => { const g = this.run; attack(n + k, this.b, this.p1, T + k * 1.3, big, g); this.put(u, g.p.x, g.p.y, g.p.z, Math.atan2(g.way.x, g.way.z), g.bank, big, this.colors[s], -Math.asin(g.way.y), this.brave[s]); const mark = (this.marks[`${i}/${s}/${n}`] ??= { p: new THREE.Vector3(), way: new THREE.Vector3(), size: 1, round: 0 }); mark.p.copy(g.p); mark.way.copy(g.way); mark.size = big * 0.46; mark.gone = false; mark.round = this.round; if (g.fires && Math.random() < dt * 7) { const other = this.marks[`${i}/${sides[to]}/${Math.floor(Math.random() * 3)}`]; if (other && !other.gone) this.fights.shoot(g.p, other, this.colors[s], 1); } });
        });
        if (Math.random() < dt * 0.55) { const s = sides[Math.floor(Math.random() * sides.length)], one = this.marks[`${i}/${s}/0`]; if (one && !one.gone) this.fights.boom(one.p, 0.55 + this.far * 0.5, this.colors[s]); }
      });
      for (const k in this.marks) if (this.marks[k].round !== this.round) this.marks[k].gone = true;
      this.round++;
      // Two squadrons can share a lane and still be travelling at different speeds.
      // Advance each from its own last report, for at most one network update.
      if (f.phase === "map" && f.pause <= 0) this.travel = Math.min(0.2, this.travel + dt);
      for (const m of f.moves) {
        const t = Math.min(1, m.at + this.travel / this.durations.get(m)!);
        const a = at(m.from, this.a), b = at(m.to, this.b), face = Math.atan2(b.x - a.x, b.z - a.z), sx = Math.cos(face), sz = -Math.sin(face), x = mix(a.x, b.x, t), y = mix(a.y, b.y, t) + Math.sin(t * Math.PI) * 1.6, z = mix(a.z, b.z, t);
        ships(m.army, 5).forEach((u, n) => { const row = Math.ceil(n / 2), wing = row * (n % 2 ? -1 : 1) * 0.95 * big * 0.62, back = row * 0.9 * big * 0.7; this.put(u, x + sx * wing - Math.sin(face) * back, y + Math.sin(T * 3 + n) * 0.12, z + sz * wing - Math.cos(face) * back, face, Math.sin(T * 1.1 + n) * 0.12, big * 1.15, this.colors[m.side], 0, this.brave[m.side]); });
      }
      this.armada.flames.end();
    }
    this.trims.forEach((m, i) => { m.count = this.units[i].count; m.visible = m.count > 0; });
    for (const m of this.units) {
      m.visible = m.count > 0;
      uploadActive(m.instanceMatrix, m.count); uploadActive(m.instanceColor, m.count);
    }
  }
}
