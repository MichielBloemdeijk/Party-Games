import * as THREE from "three";
import { play } from "../../../core/client/audio.ts";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { solid } from "../../../core/client/device.ts";
import { Effects, Ribbon } from "../../../core/client/effects.ts";
import type { Free } from "../../../core/client/game-hud.ts";
import { LOOKS } from "../../../core/client/light.ts";
import { Marks } from "../../../core/client/marks.ts";
import { ModernBody } from "../../../core/client/models.ts";
import { Studio } from "../../../core/client/studio.ts";
import { CLOTH, DARK, EYE, GLASS, HAT, SHELL, weld, type Welded } from "../../../core/client/weld.ts";
import { effectsOf, trace, type Ball } from "../ball.ts";
import { farFrom, type Point } from "../course.ts";
import { ways } from "../bots.ts";
import { itemOf, padsOf } from "../powers.ts";
import { OFF_CUP, read, shapeOf, type Thing } from "../things.ts";
import { pairOf } from "../oneball.ts";
import { STAGE, type Fx, type GolfState, type Player } from "../schema.ts";
import { holeOf } from "../sim.ts";
import type { Content, LevelDef } from "../spec.ts";
import { levelNow } from "../tour.ts";
import type { Pull } from "./controls.ts";
import { placeOf } from "./places/index.ts";
import { Coat, Presents, tintOf } from "./powers.ts";
import { Things } from "./things.ts";
import { World } from "./world.ts";

/** People are this large on top of their ball. */
const SIZE = 0.62;
/** So much higher stands whoever is on the head of their partner. */
const HEAD = 0.98;
interface Actor { coat: Coat; root: THREE.Group; ball: THREE.Mesh; body: ModernBody; suit: Welded; ribbon: Ribbon; key: string; x: number; y: number; aim: number; there: boolean; /** Seconds since it went into the cup or the water. */ gone: number; /** 1 = on the head of their partner. */ lift: number }
export type Pos = (p: Player) => Point;

const paints = new Map<string, THREE.Material>();
/** The colour of its player, with a white band and dimples, so that you see it roll. */
export function paint(color: string): THREE.Material {
  let m = paints.get(color); if (m) return m;
  const c = document.createElement("canvas"); c.width = 256; c.height = 128; const g = c.getContext("2d")!, dot = (x: number, y: number, r: number, fill: string) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, r / Math.max(0.25, Math.sin((y / 128) * Math.PI)), r, 0, 0, 7); g.fill(); };
  g.fillStyle = color; g.fillRect(0, 0, 256, 128); g.fillStyle = "#ffffff"; g.fillRect(0, 50, 256, 28); g.fillStyle = "#1a1c3055"; g.fillRect(0, 48, 256, 2); g.fillRect(0, 78, 256, 2);
  // Each dimple is dark at one side and light at the other.
  for (let r = 1; r < 12; r++) { const y = (r / 12) * 128, n = Math.max(4, Math.round(Math.sin((r / 12) * Math.PI) * 20)); for (let i = 0; i < n; i++) { const x = ((i + (r % 2) / 2) / n) * 256; dot(x, y + 0.9, 3.1, "#ffffff70"); dot(x, y, 2.9, "#14163040"); } }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  paints.set(color, (m = solid({ map, roughness: 0.3 }))); return m;
}

/** Everything of a course that you see, as one text. */
const lookOf = ({ holes: _, name: _n, ...looks }: LevelDef): string => JSON.stringify(looks);

/** Decides what is where on the screen. It only reads the state of the game and never changes it. */
export class View {
  readonly camera = new THREE.PerspectiveCamera(46, 1, 0.1, 220);
  readonly fx: Effects;
  /** The part of the screen that the card before the start leaves free. */
  free: Free | null = null;
  /** Another hole than that of the match, for the pictures of courses/look.ts. */
  preview: { level: string; hole: string } | null = null;
  /** A camera that stands still, for the pictures of client/cover.ts: where it is, and what it looks at. */
  eye: { at: [number, number, number]; to: [number, number, number] } | null = null;
  /** Your half of a shared ball, see client/oneball.ts. `faint`: nobody said how hard yet. `busy`: somebody aims, so the picture stands still. */
  pair: { faint: boolean; busy: boolean; me: string } | null = null;
  /** What you are putting on the hole now, whether your finger holds it, and the part of the screen that is free for the hole meanwhile. */
  placing: Thing | null = null; /** Where the finger is that holds it. */ wanted: Point | null = null; held = false; box: Free | null = null;
  /** The hole in the picture, with everything that people put on it, for the map. */
  get hole(): World["hole"] | undefined { return this.full ?? undefined; }
  get level(): World["level"] | undefined { return this.world?.level; }
  /** The presents that lie there now, for the map. */
  pads: Point[] = [];
  /** Whom your power-up hits when you use it now. */
  target: Player | null = null;
  /** For everything that moves by itself, smooth. */
  clock = 0;
  private scene = new THREE.Scene();
  readonly renderer: THREE.WebGLRenderer; private studio: Studio;
  private marks: Marks; private actors = new Map<string, Actor>();
  private things = new Things(); private carried = new Things(); private presents = new Presents(); /** From whom to whom a power-up just went. */ private bolts: { from: Point; to: Point; color: string; age: number }[] = [];
  /** The hole with everything that people put on it. */
  private full: World["hole"] | null = null; private flat = 0; /** Where the haze begins and ends. */ private haze: [number, number] | null = null; private glide: Point | null = null;
  private world: World | null = null; private key = "";
  /** The hole after this one. It is made while everybody looks at who won, so that it is there at once. */
  private next: World | null = null; private rest = 0;
  private focus = new THREE.Vector3(0, 20, 0); private cut = true; private lead = { x: 0, y: 0 };
  private phone = false; private at = new THREE.Vector3(); private axis = new THREE.Vector3(); private roll = new THREE.Quaternion();
  private sphere = new THREE.SphereGeometry(1, 22, 16); private blob = new THREE.MeshBasicMaterial({ color: "#0d1a12", transparent: true, opacity: 0.35, depthWrite: false }); private spot = new THREE.CircleGeometry(1.05, 20).rotateX(-Math.PI / 2);

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.studio = new Studio(this.renderer, this.scene, this.camera, "day");
    this.fx = new Effects(this.scene); this.marks = new Marks(this.scene); this.scene.add(this.things.obj, this.carried.obj, this.presents.obj);
    addEventListener("resize", () => this.resize()); this.resize();
  }
  setMobile(on: boolean): void { this.phone = on; this.resize(); }
  private resize(): void { this.studio.resize(innerWidth, innerHeight, this.phone); this.camera.aspect = innerWidth / Math.max(1, innerHeight); this.camera.updateProjectionMatrix(); }
  pace(ms: number): void { this.studio.pace(ms); }

  update(state: GolfState, content: Content, me: string, pos: Pos, pull: Pull | null, ready: boolean, t: number, dt: number, overview: boolean): void {
    const show = this.preview, level = show ? content.levels[show.level] ?? Object.values(content.levels)[0] : levelNow(content, state), hole = show ? holeOf(content, { course: show.hole, hole: 0 }) : holeOf(content, state), bare = show ? hole : holeOf(content, { course: state.course, hole: state.hole }), key = lookOf(level), R = content.world.main;
    if (this.world?.hole !== bare || this.key !== key) {
      const place = placeOf(level);
      if (this.key !== key) { this.studio.set(level.mood, { below: "none", look: place.look, grade: place.grade }); const f = this.scene.fog; this.haze = f instanceof THREE.Fog ? [f.near, f.far] : null; }
      const made = this.next?.hole === bare && lookOf(this.next.level) === key ? this.next : null; if (!made) this.next?.dispose(); this.next = null;
      this.world?.dispose(); this.world = made ?? new World(bare, level, { ...LOOKS[level.mood], ...place.look }); this.scene.add(this.world.obj); this.key = key; this.cut = true;
    }
    this.rest = !show && state.phase === "playing" && state.stage === STAGE.over ? this.rest + dt : 0;
    if (this.rest > 0.9 && !this.next && state.hole + 1 < state.course.split(",").length) { const to = levelNow(content, state, state.hole + 1); this.next = new World(holeOf(content, { course: state.course, hole: state.hole + 1 }), to, { ...LOOKS[to.mood], ...placeOf(to).look }); }
    // A new hole starts its clock again, and otherwise it only catches up.
    this.clock += dt; if (Math.abs(this.clock - t) > 0.3) this.clock = t; else this.clock += (t - this.clock) * Math.min(1, dt * 5);
    this.fx.amount = content.view.main.particles;
    let near = 99; for (const p of state.players.values()) if (p.inGame && !p.sunk && p.alive) { const at = pos(p); near = Math.min(near, Math.hypot(at.x - hole.cup.x, at.y - hole.cup.y)); }
    this.full = hole; const tint = (id: string) => colorOf(state.players.get(id));
    this.things.show(show ? [] : read(state.things), show ? "" : `${state.course} ${state.hole} ${state.things}`, hole, this.world.place, tint, state.stage === STAGE.show); this.things.update(this.clock, dt);
    this.carried.hold(this.placing, bare, this.world.place, tint); this.carried.update(this.clock, dt); this.placingMarks(bare);
    const pads = !show && state.phase !== "lobby" && state.stage !== STAGE.place && content.modes[state.mode]?.powerUps ? padsOf(hole) : null; this.presents.update(pads, state.taken, this.clock, dt); this.pads = pads?.filter((_, i) => !(state.taken & (1 << i))) ?? [];
    this.world.update(this.clock, dt, state.phase === "playing" ? near : 99);
    this.world.cups?.update(show ? 0xffff : state.open, show ? 50 : state.pot, content.modes[state.mode] ?? Object.values(content.modes)[0], state.phase === "playing" ? [...state.players.values()].filter((p) => p.inGame && p.alive && !p.sunk).map(pos) : [], this.clock, dt);
    this.people(state, content, me, pos, pull, dt);
    const self = state.players.get(me);
    if (self && !self.sunk && self.alive && self.inGame && !overview && !this.box) {
      const at = pos(self), color = colorOf(self);
      if (self.wet <= 0) this.marks.ring(at.x, at.y, R.radius + (ready ? 0.34 + 0.07 * Math.sin(performance.now() / 160) : 0.2), ready ? "#ffffff" : color, { width: ready ? 0.13 : 0.07 });
      if (self.magnet > self.t && self.wet <= 0 && Math.hypot(at.x - hole.cup.x, at.y - hole.cup.y) < R.reach) this.marks.line(at.x, at.y, hole.cup.x, hole.cup.y, "#ff6b78", { width: 0.14, alpha: 0.7 });
      const q = this.target; if (q && self.item) { const to = pos(q), beat = 0.1 * Math.sin(performance.now() / 150); this.marks.ring(to.x, to.y, R.radius + 0.42 + beat, tintOf(self.item), { width: 0.16 }); for (let k = 0; k < 4; k++) { const a = performance.now() / 900 + (k * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a); this.marks.line(to.x + c * 1.6, to.y + s * 1.6, to.x + c * 1.05, to.y + s * 1.05, tintOf(self.item), { width: 0.14 }); } }
      if (pull && self.wet <= 0) this.aim({ ...pick(self), x: at.x, y: at.y, t: this.clock }, pull, ready, hole, content, color);
    }
    for (const b of this.bolts) { b.age += dt; this.marks.line(b.from.x, b.from.y, b.to.x, b.to.y, b.color, { width: 0.3, alpha: Math.max(0, 1 - b.age / 0.7), y: 0.5 }); } this.bolts = this.bolts.filter((b) => b.age < 0.7);
    this.marks.draw(); this.fx.update(dt);
    this.move(state, content, me, pos, dt, overview, this.pair ? this.pair.busy : !!pull);
    this.studio.look(this.focus.x, 0, this.focus.z, Math.max(12, this.focus.y * 0.8)); this.studio.render(dt);
  }

  /** Where your thing is, and where it may not be. */
  private placingMarks(hole: World["hole"]): void {
    const t = this.placing; if (!t) return;
    const s = shapeOf(t), beat = 0.12 * Math.sin(performance.now() / 180);
    this.marks.ring(t.x, t.y, Math.max(1, Math.hypot(s.bx - s.ax, s.by - s.ay) / 2 + s.r) + 0.35 + beat, "#ffffff", { width: 0.16 });
    // It doesn't fit under your finger, so you see where it goes instead.
    const w = this.wanted, off = w ? Math.hypot(w.x - t.x, w.y - t.y) : 0;
    if (w && off > 0.7) { this.marks.line(w.x, w.y, t.x, t.y, "#ff4d4d", { width: 0.1, alpha: 0.6 }); this.marks.ring(w.x, w.y, 0.45, "#ff4d4d", { width: 0.16 }); }
    if (this.held) this.marks.spot(hole.cup.x, hole.cup.y, OFF_CUP, "#ff4d4d", 0, { alpha: 0.7 });
  }

  /** The band that you pull, and dots for where it goes. */
  private aim(from: Ball, pull: Pull, ready: boolean, hole: World["hole"], content: Content, color: string): void {
    const R = content.world.main, { points, bounce } = trace(from, pull.aim, pull.power, hole, R), hot = `#${new THREE.Color("#fff4c2").lerp(new THREE.Color("#ff3b30"), pull.power ** 1.4).getHexString()}`, faint = !!this.pair?.faint, alpha = faint ? 0.55 : ready ? 1 : 0.4;
    const back = R.radius + 0.25 + pull.power * 2.4, cos = Math.cos(pull.aim), sin = Math.sin(pull.aim);
    if (!faint) this.marks.line(from.x - cos * (R.radius + 0.1), from.y - sin * (R.radius + 0.1), from.x - cos * back, from.y - sin * back, hot, { width: 0.2 + pull.power * 0.25, alpha });
    let gone = 0, next = 0.9; const shift = (performance.now() / 700) % 1;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i]; gone += Math.hypot(b.x - a.x, b.y - a.y);
      if (gone < next + shift * 0.8) continue; next += 0.8;
      // A ring so small that it is a dot, with a dark edge, so that you see it on snow as well as on grass.
      this.marks.ring(b.x, b.y, 0.07, i > points.length - 3 ? color : hot, { alpha: alpha * (1 - (i / points.length) * 0.35), width: 0.08 });
    }
    if (bounce) this.marks.ring(bounce.x, bounce.y, R.radius, "#ffffff", { width: 0.07, alpha: alpha * 0.8 });
  }

  private move(state: GolfState, content: Content, me: string, pos: Pos, dt: number, overview: boolean, pulling: boolean): void {
    const V = content.view.main, hole = this.full!, self = state.players.get(me), aspect = innerWidth / Math.max(1, innerHeight), tall = Math.min(1.5, Math.max(0.8, 0.78 / aspect));
    const field = !!hole.spots; let x = field ? hole.w / 2 : hole.cup.x, y = field ? hole.h / 2 : hole.cup.y, high = V.height * tall * (field ? 1.25 : 1), speed = V.follow, up = 0;
    const looking = state.phase === "playing" && state.stage === STAGE.look, all = Math.max(hole.h * 1.25 + 3, (hole.w + 4) / Math.max(0.3, aspect) * 1.15);
    if (overview) { const middle = this.preview || innerWidth <= 860 ? 1 : Math.max(0.35, (innerWidth - 640) / innerWidth); x = hole.w / 2; y = hole.h / 2; high = Math.max(hole.h * 1.3 + 3, ((hole.w + 4) * 1.2) / (aspect * middle)); speed = 3; }
    // All of it, from above and as large as it fits.
    else if (this.box) { const b = this.box, see = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)); x = hole.w / 2; y = hole.h / 2; high = Math.max((hole.h + 2.4) / b.h, (hole.w + 2) / (b.w * aspect)) / see; speed = 5; }
    // Before the match you see the whole field first, and then yourself.
    else if (field && this.free && state.phase === "countdown" && state.timer > 3.5) { const b = this.free, see = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)); x = hole.w / 2; y = hole.h / 2; high = Math.max((hole.h + 4) / b.h, (hole.w + 4) / (b.w * aspect)) / see; speed = 3; }
    // First the cup, and then along the way to your own ball.
    else if (looking && state.left > content.modes[state.mode].look * 0.55) { high *= 0.85; speed = 6; }
    else if (looking) { x = hole.w / 2; y = hole.h / 2; high = Math.min(all, high * 1.9); speed = 3; }
    else if (self?.inGame && self.alive && !self.sunk) {
      const p = pos(self), to = field ? [p] : ways(hole, p), goal = to[Math.min(to.length - 1, 4)] ?? hole.cup, dx = goal.x - p.x, dy = goal.y - p.y, d = Math.hypot(dx, dy), k = d ? Math.min(V.lead, d / 2) / d : 0;
      // It only looks ahead when you are not aiming, because then the picture has to stand still.
      if (!pulling) { const s = 1 - Math.exp(-2.5 * dt); this.lead.x += (dx * k - this.lead.x) * s; this.lead.y += (dy * k - this.lead.y) * s; }
      x = p.x + this.lead.x * Math.min(1, aspect); y = p.y + this.lead.y * (aspect > 1 ? 1.3 : 1);
      // At the tee it shows more of the way, and less of what lies behind it.
      if (!field && (!this.free || state.phase !== "countdown")) {
        const back = V.tilt / V.height, down = Math.atan2(1, back) + THREE.MathUtils.degToRad(this.camera.fov / 2), below = high * (back - 1 / Math.tan(down));
        y = Math.min(y, Math.max(hole.h / 2, hole.h + 2.5 - below, p.y - below * 0.62));
      }
      if (state.phase === "countdown" && this.free) { x = p.x; y = p.y; high *= 0.42; up = 0.6; }
    } else if (field && self?.inGame) { x = self.x; y = self.y; } else high *= 0.9;
    const k = this.cut ? 1 : 1 - Math.exp(-speed * dt); this.cut = false;
    this.focus.x += (x - this.focus.x) * k; this.focus.z += (y - this.focus.z) * k; this.focus.y += (high - this.focus.y) * k;
    const free = state.phase === "countdown" && !overview ? this.free : null, box = overview ? null : this.box, middle = (f: Free) => ({ x: f.x + f.w / 2 - 0.5, y: f.y + f.h / 2 - 0.5 }); let shift = free ? middle(free) : null;
    // To and from the hole seen from above the picture glides.
    this.flat += ((box ? 1 : 0) - this.flat) * k;
    // From that high everything would be in the haze.
    if (this.haze && this.scene.fog instanceof THREE.Fog) { const away = Math.max(0, this.focus.y - 20); this.scene.fog.near = this.haze[0] + away; this.scene.fog.far = this.haze[1] + away; }
    if (free || (!box && this.flat < 0.01)) { this.glide = null; this.flat = 0; }
    else if (box || this.glide) { const to = box ? middle(box) : { x: 0, y: 0 }, g = this.glide ??= { x: 0, y: 0 }; g.x += (to.x - g.x) * k; g.y += (to.y - g.y) * k; shift = g; }
    if (shift) this.camera.setViewOffset(innerWidth, innerHeight, -innerWidth * shift.x, -innerHeight * shift.y, innerWidth, innerHeight); else if (this.camera.view?.enabled) this.camera.clearViewOffset();
    const shake = this.fx.trauma ** 2 * 0.7 * V.shake, t = performance.now() / 1000, sx = Math.sin(t * 61) * shake, sy = Math.cos(t * 53) * shake;
    this.camera.position.set(this.focus.x + sx, this.focus.y, this.focus.z + ((V.tilt * this.focus.y) / V.height) * (1 - this.flat * 0.6) + sy); this.camera.lookAt(this.focus.x + sx, up, this.focus.z + sy);
    if (this.eye) { this.camera.clearViewOffset(); this.camera.position.set(...this.eye.at); this.camera.lookAt(...this.eye.to); }
    this.camera.updateMatrixWorld();
  }
  toScreen(x: number, h: number, y: number): Point { const v = this.at.set(x, h, y).project(this.camera); return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight }; }

  /** Where the corners of the hole are on the screen. */
  corners(): Point[] { const { w, h } = this.full!; return [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => this.toScreen(x, 0, y)); }
  /** Which place on the grass is at this place of the screen. */
  ground(x: number, y: number): Point | null {
    const eye = this.camera.position, v = this.at.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(this.camera).sub(eye), far = -eye.y / v.y;
    return far > 0 && Number.isFinite(far) ? { x: eye.x + v.x * far, y: eye.z + v.z * far } : null;
  }

  /** Everybody goes at once, because the next picture is of another game: practice, or the match after it. */
  wipe(): void { for (const a of this.actors.values()) this.drop(a); this.actors.clear(); this.bolts = []; this.target = null; this.fx.trauma = 0; this.cut = true; }
  private drop(a: Actor): void { a.root.removeFromParent(); a.ribbon.dispose(); a.suit.dispose(); a.body.dispose(); }

  private ghosts = new Map<string, THREE.Material>();
  private ghost(color: string): THREE.Material {
    let m = this.ghosts.get(color);
    if (!m) this.ghosts.set(color, m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false }));
    return m;
  }
  private people(state: GolfState, content: Content, me: string, pos: Pos, pull: Pull | null, dt: number): void {
    const r = content.world.main.radius; this.pairs.clear();
    for (const [id, a] of this.actors) if (!state.players.has(id)) { this.drop(a); this.actors.delete(id); }
    for (const [id, p] of state.players) {
      const skin = skinOf(content, p), color = colorOf(p), key = color + JSON.stringify(skin); let a = this.actors.get(id);
      if (a?.key !== key) {
        if (a) this.drop(a);
        const body = new ModernBody(color, skin), root = new THREE.Group(), ball = new THREE.Mesh(this.sphere, paint(color)), ribbon = new Ribbon(color, 0.5, 16), blob = new THREE.Mesh(this.spot, this.blob);
        const suit = weld(body.obj, (part) => {
          const m = part.material as THREE.MeshStandardMaterial, c = m.color.getHexString();
          if (part instanceof THREE.SkinnedMesh) return CLOTH;
          if (m.emissive?.getHexString() === "dff6ff") return EYE;
          return c === "0b0e1a" ? GLASS : c === "262d42" ? DARK : m.map || m.side === THREE.DoubleSide || c === "ffffff" ? HAT : SHELL;
        }, { own: color });
        ball.castShadow = true; blob.position.y = 0.02; blob.scale.setScalar(r); root.add(ball, body.obj, blob); this.scene.add(root, ribbon.obj); ribbon.strength = 0;
        a = { coat: new Coat(root), root, ball, body, suit, ribbon, key, x: p.x, y: p.y, aim: p.aim, there: false, gone: 0, lift: 0 }; this.actors.set(id, a);
      }
      const on = p.inGame && p.alive; a.root.visible = on; if (!on) { a.there = false; a.ribbon.strength = 0; continue; }
      const at = pos(p), far = Math.hypot(at.x - a.x, at.y - a.y), jumped = far > 2.5, vx = jumped ? 0 : (at.x - a.x) / Math.max(dt, 1e-3), vy = jumped ? 0 : (at.y - a.y) / Math.max(dt, 1e-3), v = Math.hypot(vx, vy);
      if (!a.there) { a.there = true; a.body.act("spawn"); a.ribbon.cut(); } else if (jumped) a.ribbon.cut();
      if (v > 0.05 && !jumped) { this.axis.set(vy / v, 0, -vx / v); a.ball.quaternion.premultiply(this.roll.setFromAxisAngle(this.axis, far / r)); }
      a.x = at.x; a.y = at.y;
      // Two on one ball: whoever aims stands on the head of the other, and after every shot they swap.
      const two = p.part ? pairOf(state, id) : [], second = two.length > 1 && two[0][0] !== id, own = id === me || (second && two[0][0] === me), high = two.length > 1 && p.part === 1 ? 1 : 0;
      a.lift += Math.sign(high - a.lift) * Math.min(Math.abs(high - a.lift), dt * 3.2); a.ball.visible = !second; if (two.length > 1) this.pairs.add(id);
      const want = own && pull ? pull.aim : v > 1 ? Math.atan2(vy, vx) : two.length > 1 ? (two.find(([, q]) => q.part === 1)?.[1] ?? p).aim : a.aim; a.aim += Math.atan2(Math.sin(want - a.aim), Math.cos(want - a.aim)) * Math.min(1, dt * 14);
      const out = p.sunk || p.wet > 0; a.gone = out ? a.gone + dt : 0;
      const down = p.sunk ? Math.min(1.7, a.gone * 5) : p.wet > 0 ? Math.min(1.6, a.gone * 2.6) : 0;
      a.root.visible = !out || a.gone < 0.8; a.root.position.set(at.x, -down, at.y); a.ball.position.y = r; a.ball.scale.setScalar(r);
      // Nobody can bump into them yet. Your own ball always looks solid.
      const ghost = !own && p.ghost; a.body.obj.visible = !ghost; a.ball.castShadow = !ghost; a.ball.material = ghost ? this.ghost(color) : paint(color);
      a.coat.dress(p, a.ball, r, p.t, dt);
      if (p.magnet > p.t && !out) for (const s of [0, 0.5]) this.marks.ring(at.x, at.y, r + 0.9 - ((performance.now() / 900 + s) % 1) * 0.8, "#ff6b78", { width: 0.07, alpha: 0.7 });
      // Up on their toes when it goes fast.
      a.body.obj.position.set(0, r * 1.92 + (v > 1 ? Math.abs(Math.sin(performance.now() / 70)) * 0.04 : 0), 0);
      if (two.length > 1) { const k = a.lift * a.lift * (3 - 2 * a.lift), side = Math.sin(Math.PI * k) * (high ? 0.75 : -0.75); a.body.obj.position.x += side; a.body.obj.position.y += k * HEAD + (high ? Math.sin(Math.PI * k) * 0.5 : 0); }
      a.suit.simple(this.phone && state.phase !== "countdown"); a.suit.through.visible = false; a.suit.edge.value = two.length > 1 && this.pair?.me === id ? 0.8 : 0; a.suit.flash.value = 0;
      a.body.pose({ dt, vx: vx * 0.35, vy: vy * 0.35, aim: this.free && state.phase === "countdown" ? Math.PI / 2 : a.aim, bare: true, air: p.wet > 0, dashing: false, dashDir: 0, fall: 0, flash: 0, kick: 0, size: SIZE, reloading: false, cheer: state.phase === "results" || p.sunk });
      a.ribbon.strength = out || second ? 0 : Math.min(1, Math.max(0, (v - 6) / 12)); if (a.ribbon.strength) a.ribbon.add(at.x, r, at.y);
      if (!own && !second && !out) this.marks.ring(at.x, at.y, r + 0.12, color, { width: 0.08, alpha: 0.8 });
    }
  }
  /** Where the top of somebody's head is, or null when there is nothing to see. */
  head(id: string): Point | null { const a = this.actors.get(id); return a?.root.visible && !a.gone ? this.toScreen(a.x, 1.95 + ((this.pairs.has(id) ? 1 : 0) * HEAD), a.y) : null; }
  private pairs = new Set<string>();

  event(f: Fx, state: GolfState, me: string): void {
    if (f.k === "hole") { this.cut = false; return; }
    const F = this.fx, a = this.actors.get(f.id), x = "x" in f ? f.x : this.world?.hole.cup.x ?? 0, y = "y" in f ? f.y : this.world?.hole.cup.y ?? 0, mine = f.id === me, color = colorOf(state.players.get(f.id));
    const near = mine ? 1 : Math.max(0, 1 - Math.hypot(x - this.focus.x, y - this.focus.z) / 24) * 0.55;
    switch (f.k) {
      case "hit": a?.body.act("throw"); play("dash", near, 0.5 + f.power); F.dust(x, y, 2 + f.power * 5); if (mine) { F.shake(f.power * 0.25); F.ring(x, y, 1 + f.power, color, 0.3); } break;
      case "wall": play("wall", near * Math.min(1, 0.25 + f.power), 0.4 + f.power); if (f.power > 0.2) F.burst(x, 0.3, y, 3, "#ffffff", { speed: 3, up: 1.5, size: 0.14 }); break;
      case "bumper": play("hit", near, 1.6); if (!this.things.kick(x, y)) this.world?.kick(x, y); F.star(x, 0.8, y, 1.5); if (mine) F.shake(0.3); break;
      case "boost": play("dash", near, 1.5); F.ring(x, y, 1.6, "#ffe45c", 0.35); break;
      case "pipe": play("throw", near, 1); F.ring(x, y, 1.5, "#ffffff", 0.3); break;
      case "knock": { const own = mine || f.by === me; play("hit", own ? 1 : near, 0.4 + f.power * 2); F.star(x, 0.7, y, 0.5 + f.power * 2); if (own) F.shake(Math.min(0.5, 0.1 + f.power * 0.7)); a?.body.act("hit"); break; }
      case "scored": play("earned", near, f.kind === 2 ? 0.8 : 1); F.confetti(x, 0.4, y, (mine ? 40 : 14) * (f.kind === 2 ? 2 : 1)); F.ring(x, y, f.kind === 2 ? 4 : 2.4, f.kind === 2 ? "#ffcf1f" : color, 0.5); if (f.kind === 2) { play("boom", Math.max(0.35, near) * 0.6); F.burst(x, 0.8, y, 30, "#ffd23f", { speed: 5, up: 8, size: 0.2 }); } if (mine) F.shake(f.kind === 2 ? 0.45 : 0.25); break;
      case "open": F.dust(x, y, 6); F.ring(x, y, f.kind === 2 ? 3.4 : 1.8, f.kind === 2 ? "#ffcf1f" : "#ffffff", 0.5); play("chip", f.kind === 2 ? 0.7 : Math.max(0, 1 - Math.hypot(x - this.focus.x, y - this.focus.z) / 24) * 0.4); break;
      case "pick": play(mine ? "earned" : "chip", mine ? 0.8 : near); F.burst(x, 0.7, y, 14, "#ffd23f", { speed: 3.5, up: 4, size: 0.17 }); F.ring(x, y, 1.7, "#b184ff", 0.35); break;
      case "power": this.used(f, state, me, near); break;
      case "splash": play("fall", near); F.burst(x, 0, y, 26, "#bdf3ff", { speed: 4, up: 7, size: 0.2 }); F.ring(x, y, 2.2, "#e8fcff", 0.6, -0.15); if (mine) { play("down"); F.shake(0.4); } else if (f.by === me) play("ko"); break;
      case "sunk": play("earned", near); F.confetti(x, 0.4, y, mine ? 46 : 16); F.ring(x, y, 2.4, color, 0.5); if (mine) F.shake(0.25); break;
    }
  }
  private used(f: Extract<Fx, { k: "power" }>, state: GolfState, me: string, near: number): void {
    const F = this.fx, from = this.actors.get(f.id), tint = tintOf(f.power), own = f.id === me || f.to === me ? 1 : near;
    F.ring(f.x, f.y, 2, tint, 0.45); F.burst(f.x, 0.7, f.y, 14, tint, { speed: 4, up: 4, size: 0.18 });
    if (from && f.to) this.bolts.push({ from: { x: from.x, y: from.y }, to: { x: f.x, y: f.y }, color: tint, age: 0 });
    if (f.power === itemOf("swap") && from) { play("throw", own, 1.3); F.ring(from.x, from.y, 2, tint, 0.45); F.burst(from.x, 0.7, from.y, 14, tint, { speed: 4, up: 4, size: 0.18 }); }
    else play(f.power === itemOf("freeze") ? "break" : f.power === itemOf("egg") ? "boo" : f.power === itemOf("heavy") ? "boom" : "dash", own * 0.9, 1);
    if (f.to === me) { F.shake(0.4); play("down"); }
    if (f.to) this.actors.get(f.to)?.body.act("hit");
  }
  /** Where the cup is, as an arrow at your own ball when it is outside of the picture. */
  far(p: Point): number { return this.world ? farFrom(this.world.hole, p.x, p.y) : 0; }
}
const pick = (p: Player): Ball => ({ x: p.x, y: p.y, vx: 0, vy: 0, t: p.t, shots: p.shots, wet: 0, sunk: false, bx: p.bx, by: p.by, ...effectsOf(p) });
