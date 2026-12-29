import * as THREE from "three";
import { obstacleTurn } from "../geometry.ts";
import { gridOf, wallBetween, type Grid } from "../grid.ts";
import { buildLevel, buildObstacles, sized } from "../level.ts";
import { TILE, type Barrier, type Bomb, type Bullet, type Fx, type GameState, type Obstacle, type Player } from "../schema.ts";
import type { Free } from "../../../core/client/game-hud.ts";
import type { Content } from "../spec.ts";
import { BOMB_R, BULLET_R } from "../config.ts";
import { play } from "../../../core/client/audio.ts";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { software } from "../../../core/client/device.ts";
import { Effects, Ribbon } from "../../../core/client/effects.ts";
import { Feel } from "../../../core/client/feel.ts";
import { gunKind, type Body } from "../../../core/client/look.ts";
import { Studio } from "../../../core/client/studio.ts";
import { fighter, type Mood } from "./actor.ts";
import { Arena } from "./arena.ts";
import { ModernGhost } from "./ghost.ts";
import { Marks } from "../../../core/client/marks.ts";
import { Beams, Bubbles, Chunks, Fire, Impacts, Rings, Shots, behindPeople, Heard } from "./juice.ts";
import { outline, outlineFor } from "./outline.ts";
import { Rooms } from "./rooms.ts";
import { Props, type BombProp, type Prop, type ObstacleProp } from "./props.ts";
import { STAR_FALL, doomTimes, leaderOf } from "../stakes.ts";
import { rescueLanding } from "../move.ts";
import { buildOf } from "./select.ts";
import { THEMES, themeOf, type Theme } from "./themes.ts";
import { debris, smash } from "./sounds.ts";
import { World } from "./world.ts";

interface Ghost { ok: boolean; ready: boolean }
export type WallGhost = Ghost & { x: number; y: number; a: number; len: number };
export type DashGhost = Ghost & { to: { x: number; y: number } };

/** Somebody on their way down: the picture goes on after the rules are done with them. */
interface Drop { t: number; x: number; y: number; vx: number; vy: number; dir: number; by: string; gone: boolean; saved: boolean }
interface Actor { look: Body; mood: Mood | null; line: { on: boolean; dispose(): void } | null; drop: Drop | null; crown: number; star: number; slam: number; key: string; color: string; aim: number; flash: number; kick: number; x: number; y: number; vx: number; vy: number; alive: boolean; ribbon: Ribbon; puff: number; step: number; tile: number; giant: number; grow: number; pop: number }

/** Seconds that the edge glows before it goes. */
const WARN = 2.6;
/** Characters are drawn a little bigger than they are, so that you see who is who. */
const BIG = 1.32;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = (v: number) => { v = clamp(v); return v * v * (3 - 2 * v); };

/** Draws the match. It only reads the state of the game and never changes it. */
export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.5, 400);
  readonly studio: Studio; readonly arena: Arena; readonly fx: Effects; readonly feel = new Feel();
  readonly world: World;
  /** Enemies behind a wall, in modes where you only see what is in view. */
  readonly hidden = new Set<string>();
  /** Height above the ground where name and damage are shown. */
  plateOf(id: string): number { const a = this.actors.get(id); return 2.15 * (1 + (a?.grow ?? 0) * 0.8) + (id === this.leader ? 0.5 : 0); }
  /** Who wears the crown. */
  leader = "";
  /** 0..1: how close the next part of the edge is to going down. */
  doom = 0;
  /** Are you standing on it? */
  warned = false;
  theme: Theme = THEMES.meadow;
  private mobile = false;
  private seen: Uint8Array | null = null; private lookAgain = 0;
  /** How far the level reaches from the middle, and which ring is the last one. */
  private size = { x: 0, y: 0, r: 16, ring: 8, inner: 0 };
  private grid: Grid = gridOf(undefined);
  private actors = new Map<string, Actor>();
  private bullets = new Map<string, { b: Bullet; age: number; rocket: THREE.Object3D | null; puff: number }>();
  private bombs = new Map<string, BombProp>();
  private walls = new Map<string, { look: Prop; age: number; hp: number; shake: number }>();
  private obstacles = new Map<string, { look: ObstacleProp; key: string; x: number; y: number; age: number; hp: number; shake: number; drop: number }>();
  private focus = new THREE.Vector3(); private far = { height: 16, back: 12, yaw: 0 }; private fresh = true;
  /** TV follows a fighter without borrowing their inputs, markers or targeting. */
  follow: string | null = null;
  private levelKey = ""; private levelSeen: unknown = null; private dressed = 0; private base: ArrayLike<number> = []; private tileCache: ArrayLike<number> = [];
  private props = new Props(this.scene); private rooms = new Rooms(this.scene); private heard: Heard; private chunks: Chunks; private shots: Shots; private rings: Rings; private beams: Beams; private fire: Fire; private hits: Impacts; private bubbles: Bubbles; private marks: Marks;
  private later: { t: number; go: () => void }[] = [];
  private time = 0; private thaw = 0;
  private box = new THREE.BoxGeometry(1, 1, 1);
  private ringGeo = new THREE.RingGeometry(0.94, 1, 64).rotateX(-Math.PI / 2);
  private marker = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.9, depthWrite: false }));
  private wallGhost = new THREE.Mesh(this.box, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
  readonly steer = new THREE.Vector2();
  private dashPath: DashGhost | null = null;
  private landing: { x: number; y: number } | null = null;
  get canSave(): boolean { return !!this.landing; }
  private saving = new Set<string>();
  private ray = new THREE.Raycaster(); private aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.5); private hitPoint = new THREE.Vector3(); private v = new THREE.Vector3(); private v2 = new THREE.Vector2();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.studio = new Studio(this.renderer, this.scene, this.camera, "day", { below: "clouds" });
    this.arena = new Arena(this.scene); this.world = new World(this.scene); this.fx = new Effects(this.scene);
    // Without a film that holds back what is too bright, light on light would turn white.
    if (software) { const glow = this.fx.glow.bind(this.fx); this.fx.glow = (x, y, z, size, color, time, power = 1.6) => glow(x, y, z, size * 0.6, color, time, power * 0.22); }
    this.chunks = new Chunks(this.scene); this.shots = new Shots(this.scene); this.rings = new Rings(this.scene); this.beams = new Beams(this.scene); this.fire = new Fire(this.scene); this.hits = new Impacts(this.scene); this.bubbles = new Bubbles(this.scene); this.marks = new Marks(this.scene); this.heard = new Heard(this.scene);
    // Smoke and light never cover a person.
    const soft = (this.fx as unknown as { softMesh?: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> }).softMesh; if (soft) behindPeople(soft.material);
    this.chunks.ground = (x, z) => this.onFloor(x, z);
    this.props.fittings.terrain = (x, z) => this.tileCache[this.grid.at(x, z)] ?? TILE.GONE;
    this.scene.add(this.marker, this.wallGhost); for (const m of [this.marker, this.wallGhost]) m.renderOrder = 4;
    this.setGhosts(null, null); this.marker.visible = false;
    this.arena.onDrop = (x, y) => {
      const seen = this.near(x, y) > 0.2; if (!seen) return;
      this.fx.smoke(x, -0.3, y, 3, this.theme.dust, { speed: 1.8, up: 1.4, size: 0.85, life: 0.9, alpha: 0.75 });
      this.chunks.add(x, -0.2, y, 4, this.theme.rock[1], { size: 0.34, speed: 2.4, up: 3.5, spread: 0.8 });
      if (this.theme.id === "lava") this.fx.glow(x, -1, y, 2.6, this.theme.glow, 0.5, 1.2);
    };
    this.arena.onSink = (x, y) => {
      if (this.near(x, y) < 0.1) return; const s = this.theme.sea;
      if (this.theme.id === "lava") { this.fx.glow(x, s + 1, y, 5, "#ffb03a", 0.7, 2.2); this.fx.burst(x, s + 0.5, y, 9, "#ff8a2a", { speed: 5, up: 13, size: 0.5, life: 1.1, glow: 2.6 }); this.fx.smoke(x, s + 1, y, 3, "#5a2a28", { speed: 1, up: 3, size: 2, life: 1.4 }); }
      else if (this.theme.id !== "city") this.fx.smoke(x, s, y, 4, this.theme.puff, { speed: 2.4, up: 2, size: 2.1, life: 1.3, alpha: 0.8 });
    };
    this.resize(); addEventListener("resize", () => this.resize());
  }
  private resize(): void { this.camera.aspect = innerWidth / Math.max(1, innerHeight); this.camera.updateProjectionMatrix(); this.renderer.setSize(innerWidth, innerHeight, false); this.studio.resize(innerWidth, innerHeight, this.mobile); outlineFor(innerWidth, innerHeight); }
  /** Lighter rendering for phones. */
  setMobile(on: boolean): void { this.mobile = on; this.resize(); }
  /** Call every frame with the milliseconds since the last one. Lowers the quality when frames keep coming late. */
  pace(ms: number): void { this.studio.pace(ms); const q = this.studio.film.step + (this.mobile ? 1 : 0); if (q !== this.quality) { this.quality = q; this.world.fine(q); this.arena.fine(q < 4); } }
  quality = 0;
  private onFloor(x: number, z: number): boolean { const i = this.grid.at(x, z); return i >= 0 && this.tileCache[i] !== TILE.GONE; }
  private near(x: number, y: number): number { return Math.max(0, 1 - Math.hypot(x - this.focus.x, y - this.focus.z) / 24); }
  private drop(v: { obj: THREE.Object3D; dispose(): void }): void { this.scene.remove(v.obj); v.dispose(); }
  /** Everything that was flying or standing around goes at once, because the next picture is of another game: practice, or the match after it. */
  wipe(): void {
    this.props.fittings.clear();
    for (const v of this.bullets.values()) if (v.rocket) this.scene.remove(v.rocket);
    for (const v of this.bombs.values()) this.drop(v);
    for (const v of [...this.walls.values(), ...this.obstacles.values()]) this.drop(v.look);
    for (const a of this.actors.values()) this.undress(a);
    this.bullets.clear(); this.bombs.clear(); this.walls.clear(); this.obstacles.clear(); this.actors.clear(); this.saving.clear();
    this.later = []; this.landing = null; this.fresh = true; this.wide = 1; this.pull.x = this.pull.y = 0; this.lean.t = 9; this.rim.t = 0; this.fx.trauma = 0; this.finish = 9; this.wasPlaying = false;
  }
  private after(t: number, go: () => void): void { this.later.push({ t, go }); }

  /** Shows where a dragged bomb would land. */
  setTarget(at: { x: number; y: number } | null, radius: number): void { this.marker.visible = !!at; if (at) { this.marker.position.set(at.x, 0.07, at.y); this.marker.scale.setScalar(radius); } }

  /** See-through previews of a wall, and of a dash as a line with its direction and distance. Red means it will not work or you would fall. */
  setGhosts(wall: WallGhost | null, dash: DashGhost | null): void {
    const paint = (m: THREE.MeshBasicMaterial, g: Ghost) => { m.color.set(g.ok ? "#ffffff" : "#ff3b3b"); m.opacity = g.ready ? 0.7 : 0.35; };
    this.wallGhost.visible = !!wall;
    if (wall) { paint(this.wallGhost.material, wall); this.wallGhost.position.set(wall.x, 0.575, wall.y); this.wallGhost.rotation.y = -wall.a; this.wallGhost.scale.set(0.4, 1.15, wall.len); }
    this.dashPath = dash;
  }

  /** Keep the route home visible for the whole rescue window. */
  private guide(state: GameState, content: Content, me: string, aimAt: { x: number; y: number }): void {
    this.landing = null;
    const a = this.actors.get(me), p = state.players.get(me);
    if (!a || !p?.alive || state.phase !== "playing") return;
    const C = content.classes[p.cls], R = content.world.main;
    if (p.air > 0 && p.dashCd <= 0 && p.fall < R.edgeSave && C && this.grid.kind === "hex") {
      const angle = this.steer.lengthSq() > 0.01 ? this.steer.angle() : Math.atan2(aimAt.y - p.y, aimAt.x - p.x);
      this.landing = rescueLanding(p.x, p.y, Math.cos(angle), Math.sin(angle), C.dashTime * C.dashSpeed, this.grid, this.tileCache);
    }
    const dash = this.dashPath, target = this.landing ?? dash?.to;
    if (target) {
      const color = this.landing ? "#5affde" : dash?.ok ? "#ffffff" : "#ff3629", alpha = this.landing || dash?.ready ? 1 : 0.4;
      this.marks.line(a.x, a.y, target.x, target.y, color, { width: 0.32, alpha, y: 0.12 });
      this.marks.ring(target.x, target.y, 0.56, color, { width: 0.16, alpha, y: 0.12 });
      return;
    }
    if (p.fall > 0 || p.dashT > 0) return;
    // A red landing ring warns before a blind keyboard dash. A deliberate leap is still possible.
    if (!this.mobile && p.dashCd <= 0 && C && this.grid.kind === "hex") {
      const angle = this.steer.lengthSq() > 0.01 ? this.steer.angle() : a.aim, reach = C.dashTime * C.dashSpeed;
      const tx = a.x + Math.cos(angle) * reach, ty = a.y + Math.sin(angle) * reach;
      const tile = this.grid.at(tx, ty);
      if (tile < 0 || this.tileCache[tile] >= TILE.FALLING) this.marks.ring(tx, ty, 0.54, "#ff3629", { width: 0.18, y: 0.12 });
    }
    if (p.giant <= 0) {
      const x = Math.cos(a.aim), y = Math.sin(a.aim);
      this.marks.line(a.x + x, a.y + y, a.x + x * 2.45, a.y + y * 2.45, "#ffffff", { width: 0.22, alpha: 0.92, y: 0.15 });
    }
    // Even when the star drops outside the camera, let everybody race for it.
    if (state.star) {
      const dx = state.starX - a.x, dy = state.starY - a.y, d = Math.hypot(dx, dy);
      if (d > 5) this.marks.line(a.x + dx / d * 2, a.y + dy / d * 2, a.x + dx / d * 4, a.y + dy / d * 4, "#ffbf14", { width: 0.38, y: 0.16 });
    }
  }

  /** The point on the play field under the cursor. */
  pointAt(ndcX: number, ndcY: number): { x: number; y: number } { this.ray.setFromCamera(this.v2.set(ndcX, ndcY), this.camera); this.ray.ray.intersectPlane(this.aimPlane, this.hitPoint); return { x: this.hitPoint.x, y: this.hitPoint.z }; }
  toScreen(x: number, h: number, y: number): { x: number; y: number } { const v = this.v.set(x, h, y).project(this.camera); return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight }; }
  /** Where somebody is on the picture, which waits for a moment after a big hit. */
  spot(id: string): { x: number; y: number } | null { const a = this.actors.get(id); return a ?? null; }

  private dress(state: GameState, content: Content): void {
    const chosen = content.levels[state.level]; if (!chosen) return; const level = sized(chosen, state.few);
    if (level === this.levelSeen) return; this.levelSeen = level;
    const key = JSON.stringify(level); if (key === this.levelKey) return;
    this.props.fittings.clear();
    this.levelKey = key; this.dressed++; this.grid = gridOf(level);
    const base = (this.base = buildLevel(level)), s = (this.size = { x: 0, y: 0, r: 4, ring: 0, inner: 99 }), T = this.grid.tiles;
    T.forEach((t, i) => { if (base[i] === TILE.GONE) return; s.x = Math.max(s.x, Math.abs(t.x)); s.y = Math.max(s.y, Math.abs(t.y)); s.r = Math.max(s.r, Math.hypot(t.x, t.y) + 1); s.ring = Math.max(s.ring, t.ring); s.inner = Math.min(s.inner, t.ring); });
    this.theme = themeOf(level); const t = this.theme;
    this.studio.set(t.mood, { look: t.look, grade: t.grade, below: t.below, depth: t.depth });
    // Rock hangs deepest below the middle.
    const taken = buildObstacles(level, content.obstacles); this.rooms.set(this.grid, base, t.id, (i) => taken.has(i)); this.arena.wallLight = (i) => this.rooms.wall(this.grid, i);
    this.arena.dress(this.grid, t, level.floorColor, level.wallColor, (i) => (base[i] === TILE.GONE ? 0 : 0.5 + 0.75 * (1 - Math.min(1, Math.hypot(T[i].x, T[i].y) / s.r))));
    this.world.set(t, s.r); this.fresh = true;
    for (const [id, v] of this.obstacles) { this.drop(v.look); this.obstacles.delete(id); }
  }

  /** Where everybody stands in the lobby: in rows at the edge that is closest to you, with you in the middle. */
  readonly stage = new Map<string, { x: number; y: number; aim: number; back: boolean }>(); private stageKey = ""; private row = { z: 0, w: 4, rows: 1 };
  private line(state: GameState, content: Content, me: string): void {
    const ids = [me, ...[...state.players.keys()].filter((id) => id !== me)], tall = innerWidth / innerHeight < 0.8, key = `${ids.join()}${this.dressed}${tall}${state.obstacles.size}${[...state.players.values()].map((p) => p.team).join("")}`; if (key === this.stageKey) return; this.stageKey = key; this.stage.clear();
    if (content.modes[state.mode]?.teams >= 2) ids.sort((a, b) => state.players.get(a)!.team - state.players.get(b)!.team);
    const per = tall ? 3 : 4, gap = 1.75, rows = Math.ceil(ids.length / per), front = Math.min(per, ids.length), G = this.grid, list = [...state.obstacles.values()];
    const free = (x: number, y: number) => { const i = G.at(x, y); return this.grid.kind === "square" ? y <= this.size.y - rows + 1 : i >= 0 && this.base[i] !== TILE.GONE && list.every((o) => Math.hypot(o.x - x, o.y - y) > o.r + 0.5); };
    let best = -1, z = 0; for (let y = this.size.y + 1; y > -this.size.y; y -= 0.25) { let n = 0; for (let r = 0; r < rows; r++) for (let i = 0; i < front; i++) if (free((i - (front - 1) / 2) * gap, y - r * 2)) n++; if (n > best) { best = n; z = y; } if (n === rows * front) break; }
    ids.forEach((id, i) => {
      const r = Math.floor(i / per), many = Math.min(per, ids.length - r * per), k = i % per, slots = Array.from({ length: many }, (_, j) => j - (many - 1) / 2), side = (content.modes[state.mode]?.teams >= 2 ? slots : slots.sort((a, b) => Math.abs(a) - Math.abs(b)))[k]; let x = side * gap + (r % 2 && many === per ? gap * 0.5 : 0), y = z - r * 2;
      if (!free(x, y)) { let near = 1e9, tx = x, ty = y; for (let j = 0; j < G.tiles.length; j++) { const t = G.tiles[j], d = Math.hypot(t.x - x, t.y - y); if (d < near && free(t.x, t.y) && [...this.stage.values()].every((s) => Math.hypot(s.x - t.x, s.y - t.y) > 1.3)) { near = d; tx = t.x; ty = t.y; } } x = tx; y = ty; }
      this.stage.set(id, { x, y, back: r > 0, aim: Math.PI / 2 - x * 0.06 });
    });
    this.row = { z, w: (front - 1) * gap + (rows > 1 ? gap * 0.5 : 0) + 1.7, rows }; this.platform(this.grid.kind === "square");
  }
  /** Between walls nobody would see them, so there they stand on a platform at the front. */
  stageHigh = 0; private podium: THREE.Group | null = null;
  private platform(on: boolean): void {
    this.stageHigh = on ? 1.75 : 0; if (this.podium) { this.scene.remove(this.podium); this.podium.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); this.podium = null; } if (!on) return;
    const R = this.row, w = R.w + 1.4, d = R.rows * 2 + 0.6, G = new THREE.Group(), base = new THREE.Mesh(new THREE.BoxGeometry(w, 1.6, d), new THREE.MeshStandardMaterial({ color: "#2b2f66", roughness: 0.5, metalness: 0.3 })), top = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, 0.1, d - 0.2), new THREE.MeshStandardMaterial({ color: "#4a53a8", roughness: 0.35, metalness: 0.4 })), line = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.07, d + 0.06), new THREE.MeshStandardMaterial({ color: "#101428", emissive: this.theme.id === "city" ? "#3df0ff" : "#ffd84a", emissiveIntensity: 1.6 }));
    base.position.y = 0.8; line.position.y = 1.56; top.position.y = 1.7; for (const m of [base, top, line]) m.receiveShadow = true; base.castShadow = true; G.add(base, top, line); G.position.set(0, 0, R.z - R.rows + 0.9); this.scene.add(G); this.podium = G;
  }
  update(state: GameState, content: Content, me: string, pos: (p: Player) => { x: number; y: number; aim: number }, aimAt: { x: number; y: number }, real: number, overview = false): void {
    this.ending(state, real);
    const V = content.view.main, dt = this.feel.step(real) * (this.finishing ? 0.16 : 1), still = dt < real * 0.5; this.time += dt; this.thaw = still ? 0.12 : Math.max(0, this.thaw - real);
    this.dress(state, content); this.tileCache = state.tiles as unknown as ArrayLike<number>; this.fx.amount = V.particles;
    if (state.phase === "lobby") { this.line(state, content, me); pos = (p) => p === state.players.get(me) ? this.stage.get(me)! : this.stage.get([...state.players].find(([, q]) => q === p)?.[0] ?? "") ?? { x: p.x, y: p.y, aim: p.aim }; }
    else if (this.podium) { this.platform(false); this.stageKey = ""; }
    this.lookAround(state, content, me, pos, dt); this.edge(state, content, this.follow ?? me);
    this.arena.update(this.grid, this.tileCache, dt);
    this.drawPlayers(state, content, me, pos, dt, still); this.drawBullets(state, content, dt); this.drawBombs(state, content); this.guide(state, content, me, aimAt); this.drawStakes(state, content, dt); this.drawWalls(state, dt); this.drawObstacles(state, content, dt); this.props.draw(this.focus.x, this.focus.z, state.phase === "lobby" ? 99 : 26, dt); this.rooms.update(dt); { const a = this.actors.get(me), p = state.players.get(me); this.heard.update(dt, a?.x ?? 0, a?.y ?? 0, !!p?.alive); }
    for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; if ((l.t -= dt) <= 0) { this.later.splice(i, 1); l.go(); } }
    this.shots.end(); this.rings.end(); this.bubbles.end(); this.marks.draw(); this.beams.update(dt); this.fire.update(dt); this.hits.update(dt); this.chunks.update(dt); this.fx.update(dt);
    this.shoot(state, content, this.follow ?? me, aimAt, real, overview);
    this.world.update(dt, this.focus.x, this.focus.z);
    this.studio.look(this.focus.x, 0, this.focus.z, overview ? 22 : clamp(this.far.height * 1.05, 14, 24)); this.studio.render(real);
  }

  /** Every tile that is about to go glows before it does. */
  private times: Float32Array | null = null; private timesKey = "";
  private edge(state: GameState, content: Content, me: string): void {
    const m = content.modes[state.mode]; this.doom = 0; this.warned = false;
    if (state.phase !== "playing" || !m || m.crumbleAfter <= 0) return this.arena.setDoom(null, 0, 1);
    const key = `${this.dressed}${state.mode} ${state.keep} ${state.edge}${m.crumbleBy}${m.crumbleEvery}${m.timeLimit}`; if (key !== this.timesKey) { this.timesKey = key; this.times = doomTimes(m, this.grid.tiles, this.base, state.keep, state.edge); }
    const T = this.times!, now = state.timer, self = state.players.get(me), a = this.actors.get(me), i = a ? this.grid.at(a.x, a.y) : -1;
    this.doom = clamp(1 - (T[i] - now) / WARN); this.warned = this.doom > 0.15 && !!self?.alive && self.fall === 0; this.arena.setDoom(T, now, WARN);
  }

  /** The last blow: for a moment after the end the picture nearly stands still, close to where the last one went down. */
  private finish = 9; private wasPlaying = false; private lastFall = { x: 0, y: 0, at: -9 };
  /** Seconds that the last moment is shown before the word FINISH. */
  private static readonly LAST = 0.95;
  get finishing(): boolean { return this.finish < View.LAST; }
  private ending(state: GameState, real: number): void {
    if (state.phase === "playing") { this.wasPlaying = true; this.finish = 9; return; }
    if (state.phase === "results" && this.wasPlaying) { this.finish = 0; if (this.time - this.lastFall.at > 3) { const best = this.winnerOf(state); if (best) this.lastFall = { x: best.x, y: best.y, at: this.time }; } }
    this.wasPlaying = false; this.finish += real;
  }
  private winnerOf(state: GameState): Actor | undefined { for (const [id, p] of state.players) if (state.winner.startsWith(`${p.name} wins`) && this.actors.get(id)?.look.obj.visible) return this.actors.get(id); return undefined; }

  /** The camera leans over to a knockout for a moment. */
  private lean = { x: 0, y: 0, t: 9, k: 0 }; private pull = { x: 0, y: 0 }; private wide = 1; private rim = { x: 0, y: 0, k: 0, t: 0 };
  private toward(x: number, y: number, k: number): void { this.lean = { x, y, t: 0, k }; }
  /** The nearest place where the floor ends, looked up ten times a second. */
  private nearEdge(x: number, y: number, dt: number): void {
    const R = this.rim; R.t -= dt; if (R.t > 0) return; R.t = 0.1; let best = 8.5, bx = 0, by = 0; R.k = 0; const T = this.grid.tiles;
    for (let i = 0; i < T.length; i++) { if (this.tileCache[i] !== TILE.GONE) continue; const d = Math.hypot(T[i].x - x, T[i].y - y); if (d < best) { best = d; bx = T[i].x; by = T[i].y; } }
    if (best < 8.5) { R.x = bx; R.y = by; R.k = clamp((8.5 - best) / 4); }
  }
  private shoot(state: GameState, content: Content, me: string, aimAt: { x: number; y: number }, dt: number, overview: boolean): void {
    const V = content.view.main, self = state.players.get(me), a = this.actors.get(me), aspect = innerWidth / Math.max(1, innerHeight), F = this.focus, G = this.far, tall = aspect < 0.8;
    // On phones, move back so that the view is still wide enough.
    const back0 = tall ? Math.min(1.95, 1.06 / aspect) : this.mobile ? 1.24 : Math.max(1, 1.12 / aspect); let x = F.x, z = F.z, y = 0, height = V.height * back0, back = V.tilt * back0, yaw = 0, speed = V.follow, wide = 1; this.lean.t += dt;
    const party = state.phase === "lobby";
    if (party) {
      // Everybody from the front, large, with the island behind them. The cards of the menu lie on both sides.
      const R = this.row, room = tall ? 0.94 : this.mobile && innerHeight < 520 ? 0.4 : clamp(1 - 640 / innerWidth, 0.4, 0.66), d = Math.max(tall ? 9 : 7.6, (R.w * (tall ? 1.16 : 1)) / room / (0.728 * aspect)) + (R.rows - 1) * 0.8, lift = 0.2 + R.rows * 0.055 + (this.stageHigh ? 0.12 : 0);
      x = Math.sin(this.time * 0.25) * 0.25; z = R.z - (R.rows - 1) * 0.9; y = 1.05 + (R.rows - 1) * 0.2 + this.stageHigh; height = d * Math.sin(lift); back = d * Math.cos(lift); yaw = Math.sin(this.time * 0.21) * 0.07; speed = 5;
    } else if (overview) { const r = this.size.r; height = r * 0.95 * Math.max(1, 1 / aspect); back = r * 1.75 * Math.max(1, 1 / aspect); x = 0; z = 0; y = -1; yaw = this.time * 0.07; speed = 3; }
    else if (this.finishing) { x = this.lastFall.x * 0.94; z = this.lastFall.y * 0.94; height *= 0.6; back *= 0.66; speed = 9; }
    else if (state.phase === "results") {
      // The winner, from close by.
      const best = this.winnerOf(state) ?? (a?.look.obj.visible ? a : undefined); if (best) { x = best.x; z = best.y; } height *= 0.52; back *= 0.72; y = 0.6; yaw = Math.sin(this.time * 0.35) * 0.35; speed = 3;
    } else if (a && this.landing) {
      // Frame both ends of a rescue instead of zooming into the void.
      x = (a.x + this.landing.x) / 2; z = (a.y + this.landing.y) / 2;
      wide = 1.15; speed = 13;
    } else if (a?.drop && !self?.ghost) {
      // You see yourself go over the edge, and then who is still there.
      const d = a.drop, by = d.by ? this.actors.get(d.by) : undefined, back2 = smooth((d.t - 0.5) / 0.35), hx = by && !by.drop ? by.x : d.x * 0.5, hz = by && !by.drop ? by.y : d.y * 0.5;
      x = d.x * 0.93 + (hx - d.x * 0.93) * back2; z = d.y * 0.93 + (hz - d.y * 0.93) * back2; wide = 0.9 + 0.15 * back2; speed = 7;
    } else if (a && self?.alive && self.fall === 0) {
      const dx = aimAt.x - a.x, dy = aimAt.y - a.y, d = Math.hypot(dx, dy) || 1, r = Math.min(d, 14) * V.lookAhead; x = a.x + (dx / d) * r; z = a.y + (dy / d) * r;
      // Yourself, the three or four who are closest, and the nearest edge. Further apart means further away.
      let n = 1.5, ox = 0, oz = 0, far = 0, crowd = 0;
      for (const [id, o] of this.actors) if (o !== a && o.look.obj.visible && !o.drop && state.players.get(id)?.alive) { const e = Math.hypot(o.x - a.x, o.y - a.y), w = clamp((17 - e) / 9); crowd++; n += w * 0.7; ox += w * 0.7 * (o.x - a.x); oz += w * 0.7 * (o.y - a.y); far = Math.max(far, w * Math.min(e, 14)); }
      this.nearEdge(a.x, a.y, dt); const E = this.rim; n += E.k * 0.7; ox += E.k * 0.7 * (E.x - a.x); oz += E.k * 0.7 * (E.y - a.y);
      // All of it together never takes you far from the middle.
      const P = this.pull, k = 1 - Math.exp(-3 * dt), most = tall ? 1.5 : 3.2; P.x += (clamp(x - a.x + (ox / n) * V.lean * 2, -most, most) - P.x) * k; P.y += (clamp(z - a.y + (oz / n) * V.lean * 2, -1.9, 1.9) - P.y) * k; x = a.x + P.x; z = a.y + P.y;
      wide = 1 + clamp((far - 6) / 8) * 0.26 + clamp((crowd - 4) / 6) * 0.09; if (a.grow > 0.3) wide += 0.08;
      // Show more of the far edge in a crowd, but keep the fighters large in a duel.
      if (this.grid.kind === "hex") {
        const busy = clamp((crowd - 4) / 6);
        height *= 1 - busy * 0.07; back *= 1 + busy * 0.25;
        if (self.dashT > 0 || Math.hypot(self.vx, self.vy) > 10) speed = Math.max(speed, 16);
      }
    } else if (a && self?.ghost) {
      // A ghost stays over what is left of the island.
      const r = Math.hypot(a.x, a.y) || 1, most = this.size.r * 0.75, k = Math.min(1, most / r); x = a.x * k * 0.8; z = a.y * k * 0.8; wide = 1.2; speed = 5;
    } else if (self && !self.alive) { x *= 0.6; z *= 0.6; wide = 1.12; speed *= 0.3; if (self.maxHp > 0 && a) { x = F.x; z = F.z; } }
    if (this.follow && state.phase === "playing") {
      // A low, slow arc keeps the fighters' faces in view between knockouts.
      yaw = Math.sin(this.time * 0.22) * 0.26;
      height *= 0.82; back *= 1.16; speed = Math.min(7, speed);
    }
    if (!overview && this.lean.t < 0.75 && !a?.drop) { const L = this.lean, k = Math.sin(clamp(L.t / 0.75) * Math.PI) * L.k; x += (L.x - x) * k; z += (L.y - z) * k; wide *= 1 - 0.35 * k; speed = 9; }
    this.wide += (wide - this.wide) * (1 - Math.exp(-(wide < this.wide ? 3 : 1.8) * dt)); if (!overview && state.phase !== "results") { height *= this.wide; back *= this.wide; }
    if (!overview && this.grid.kind === "square" && state.phase !== "results") {
      // Close to the outer walls, show the level rather than what is around it.
      const halfY = height * 0.42, halfX = halfY * aspect, stay = (v: number, size: number, half: number) => { const most = Math.max(0, size + 3 - half); return clamp(v, -most, most); }; x = stay(x, this.size.x, halfX); z = stay(z, this.size.y, halfY);
    }
    // Before the start you fly in over the edge, and see where you are. On an upright phone the middle of the level would leave you out of the picture.
    if (state.phase === "countdown") { const s = smooth((state.timer - 0.35) / 2.5); height += (this.size.r * 0.62 - height) * s; back += (this.size.r * 1.75 - back) * s; const off = s * (aspect < 1 ? 0.2 : 1); x *= 1 - off; z *= 1 - off; yaw = -0.75 * s; y = -1.5 * s; speed = 14; }
    // Next to the card that everybody knows you see your own fighter, and then the picture slides back to the middle.
    const B = this.beside, near = state.phase === "countdown" && a ? this.free : null;
    if (near) { x = a!.x; z = a!.y; y = 0.4; yaw = 0; const far = clamp(0.5 / near.h, 1, 2.2); height = 4.6 * far; back = 7.4 * far; speed = 14; if (!B.on) this.fresh = true; }
    B.on = !!near; const out = Math.exp(-6 * dt); B.x = near ? near.x + near.w / 2 - 0.5 : B.x * out; B.y = near ? near.y + near.h / 2 - 0.5 : B.y * out; if (Math.abs(B.x) + Math.abs(B.y) < 0.002) B.x = B.y = 0;
    if (this.fresh || party !== this.wasParty) { this.fresh = false; this.wasParty = party; F.set(x, y, z); Object.assign(G, { height, back, yaw }); }
    const k = 1 - Math.exp(-speed * dt), slow = 1 - Math.exp(-Math.min(speed, 6) * dt); F.x += (x - F.x) * k; F.z += (z - F.z) * k; F.y += (y - F.y) * k; G.height += (height - G.height) * slow; G.back += (back - G.back) * slow; G.yaw += Math.atan2(Math.sin(yaw - G.yaw), Math.cos(yaw - G.yaw)) * slow;
    // A respawn across the map or another player's KO should never pan you off screen.
    if (!overview && state.phase === "playing" && a && (self?.ghost && !a.drop || self?.alive && this.grid.kind === "hex")) {
      const span = Math.hypot(G.height, G.back);
      const side = span * Math.min(0.24, aspect * 0.17), depth = span * 0.17;
      F.x = clamp(F.x, a.x - side, a.x + side); F.z = clamp(F.z, a.y - depth, a.y + depth);
    }
    const shake = this.fx.trauma ** 2 * (this.landing ? 0.12 : 0.48) * V.shake, t = performance.now() / 1000, sx = Math.sin(t * 61) * shake, sy = Math.cos(t * 53) * shake, C = this.camera;
    // Upright, thumbs cover the lower half: the picture moves up.
    const up = party ? (tall ? 0.235 : 0.02) : tall && !overview && !this.follow && state.phase === "playing" ? 0.09 : -B.y, left = party && !tall ? 0.03 : -B.x, shift = `${up} ${left} ${innerWidth} ${innerHeight}`;
    if (shift !== this.shifted) { this.shifted = shift; if (up || left) C.setViewOffset(innerWidth, innerHeight, innerWidth * left, innerHeight * up, innerWidth, innerHeight); else C.clearViewOffset(); }
    C.position.set(F.x + Math.sin(G.yaw) * G.back + sx, F.y + G.height, F.z + Math.cos(G.yaw) * G.back + sy); C.lookAt(F.x + sx, F.y, F.z + sy); C.rotateZ(Math.sin(t * 47) * shake * 0.035);
    this.feel.aim(C, Math.hypot(G.height, G.back)); C.updateMatrixWorld();
  }
  private shifted = ""; private wasParty = false; private beside = { x: 0, y: 0, on: false };
  /** The part of the screen that the card leaves free, when it is there. */
  free: Free | null = null;

  /** Works out what you and your teammates can see. Whoever is watching sees everything. */
  private lookAround(state: GameState, content: Content, me: string, pos: (p: Player) => { x: number; y: number }, dt: number): void {
    this.hidden.clear();
    const mode = content.modes[state.mode], self = state.players.get(me), tiles = state.tiles as unknown as ArrayLike<number>, team = mode?.teams >= 2;
    const eyes = [...state.players.values()].filter((p) => p.alive && p.fall === 0 && (p === self || (team && p.team === self?.team))).map(pos);
    if (!mode?.sight || !self?.inGame || !eyes.length || state.phase === "lobby" || state.phase === "results") { this.seen = null; this.lookAgain = 0; return this.arena.setSeen(null); }
    for (const [id, p] of state.players) {
      if (p === self || (team && p.team === self.team)) continue;
      // Half a shoulder around the corner is enough.
      const at = pos(p), r = content.world.main.playerRadius * 0.7;
      if (!eyes.some((e) => { const d = Math.hypot(at.x - e.x, at.y - e.y) || 1, sx = (-(at.y - e.y) / d) * r, sy = ((at.x - e.x) / d) * r; return [0, 1, -1].some((k) => !wallBetween(this.grid, tiles, e.x, e.y, at.x + sx * k, at.y + sy * k)); })) this.hidden.add(id);
    }
    this.lookAgain -= dt;
    if (this.lookAgain > 0) return;
    this.lookAgain = 0.08;
    this.seen ??= new Uint8Array(this.grid.tiles.length);
    if (this.seen.length !== this.grid.tiles.length) this.seen = new Uint8Array(this.grid.tiles.length);
    this.grid.tiles.forEach((t, i) => {
      // Walls stay light, so that the building is easy to read.
      this.seen![i] = +(tiles[i] === TILE.WALL || eyes.some((e) => !wallBetween(this.grid, tiles, e.x, e.y, t.x, t.y)));
    });
    this.arena.setSeen(this.seen);
  }

  private drawPlayers(state: GameState, content: Content, me: string, pos: (p: Player) => { x: number; y: number; aim: number }, dt: number, still: boolean): void {
    for (const [id, a] of this.actors) if (!state.players.has(id)) { this.undress(a); this.actors.delete(id); this.saving.delete(id); }
    const R = content.world.main, unit = R.playerRadius / 0.5, size = unit * BIG, F = this.fx, live = state.phase === "playing";
    for (const [id, p] of state.players) {
      let a = this.actors.get(id);
      const C = content.classes[p.cls], gun = content.weapons[C?.primary ?? ""], skin = skinOf(content, p), color = colorOf(p), kind = gunKind(gun), ghost = p.ghost && (!a?.drop || a.drop.gone), key = color + (ghost ? "ghost" : `${kind}${gun?.color}${JSON.stringify(skin)}`);
      if (a?.key !== key) {
        if (a) this.undress(a);
        const look = ghost ? new ModernGhost(color, id === me) : fighter(color, skin, kind, gun?.color), old = a;
        a = { aim: p.aim, x: p.x, y: p.y, vx: 0, vy: 0, alive: false, puff: 0, step: 0, tile: -1, giant: 0, grow: 0, pop: 0, crown: 0, star: 0, slam: 0, drop: null, ...(old ?? {}), look, mood: "mood" in look ? (look.mood as Mood) : null, line: null, key, color, flash: 0, kick: 0, ribbon: new Ribbon(color, 0.75, software ? 8 : 22, 1.5) };
        if (ghost) a.drop = null; else if (id === me) a.line = outline(look.obj, color);
        a.ribbon.strength = 0; this.scene.add(a.look.obj, a.ribbon.obj); this.actors.set(id, a);
      }
      const spawned = p.alive && !a.alive; a.alive = p.alive; a.star = Math.max(0, a.star - dt);
      if (spawned || p.ghost && !a.drop) { if (a.drop) a.drop = null; }
      else if (p.alive && p.fall > 0 && !a.drop) { const v = Math.hypot(a.vx, a.vy) || 1, k = Math.min(v, 9) / v; a.drop = { t: 0, x: a.x, y: a.y, vx: a.vx * k, vy: a.vy * k, dir: Math.random() < 0.5 ? -1 : 1, by: "", gone: false, saved: false }; }
      else if (p.alive && p.fall === 0 && a.drop) { this.saving.add(id); a.drop = null; }
      if (!live || !p.alive || spawned || p.fall > 0) this.saving.delete(id);
      const shown = (p.alive || p.ghost || !!(a.drop && !a.drop.gone)) && !this.hidden.has(id); a.look.obj.visible = shown;
      if (a.drop) { this.fall(a, p, id, me, pos, dt, size * buildOf(C), content, shown); continue; }
      if (!p.alive && !p.ghost) { a.ribbon.strength = 0; a.ribbon.cut(); continue; }
      const at = pos(p), O = a.look.obj; O.quaternion.identity(); O.scale.setScalar(1);
      if (spawned) { a.look.act("spawn"); a.x = at.x; a.y = at.y; a.grow = a.pop = 0; a.ribbon.cut(); if (live && shown) { this.beams.add(at.x, at.y, color, 0.8, 0.5, -0.2); F.ring(at.x, at.y, 1.7, color, 0.45); F.dust(at.x, at.y, 6, { color: this.theme.dust, speed: 3 }); this.arena.press(at.x, at.y, 3); } }
      // After a freeze everybody catches up, instead of jumping.
      const catchUp = still || this.finishing || this.thaw > 0 || this.follow ? 1 - Math.exp(-dt * 38) : 1, nx = a.x + (at.x - a.x) * catchUp, ny = a.y + (at.y - a.y) * catchUp, vx = (nx - a.x) / Math.max(dt, 1e-3), vy = (ny - a.y) / Math.max(dt, 1e-3), v = Math.hypot(vx, vy);
      if (this.saving.has(id) && p.dashT <= 0 && p.air <= 0 && this.onFloor(p.x, p.y)) {
        this.saving.delete(id); this.saved({ x: nx, y: ny }, id === me);
      }
      a.x = nx; a.y = ny; a.vx += (vx - a.vx) * 0.6; a.vy += (vy - a.vy) * 0.6;
      let turn = at.aim - a.aim; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); a.aim += id === me ? turn : turn * Math.min(1, dt * 18);
      a.flash = Math.max(0, a.flash - dt * 7); a.kick += (0 - a.kick) * Math.min(1, dt * 16);
      const huge = p.giant > 0 && p.alive, dashing = p.dashT > 0, floor = state.phase === "lobby" && this.stageHigh ? this.stageHigh : p.ghost ? 0 : this.arena.heightAt(nx, ny), wide = unit * (1 + a.grow * 0.8);
      a.pop += ((huge ? 1 : 0) - a.grow) * 260 * dt - a.pop * Math.min(1, 13 * dt); a.grow = Math.max(-0.2, a.grow + a.pop * dt);
      if (huge) this.giant(a, p, R, floor, dt, shown); else if (a.mood) { a.mood.fists = 0; a.slam = 0; }
      if (a.mood) { a.mood.panic = 0; a.mood.raise += ((p.slam > 0 ? 1 : 0) - a.mood.raise) * Math.min(1, dt * (p.slam > 0 ? 14 : 34)); a.crown = id === this.leader ? Math.min(1, a.crown + dt * 4) : 0; a.mood.crown = a.crown; }
      O.position.set(nx, floor, ny);
      a.look.pose({ dt, vx, vy, aim: a.aim, dashing, dashDir: Math.atan2(p.dashY, p.dashX), fall: 0, flash: a.flash, kick: a.kick, size: size * buildOf(C) * (1 + a.grow * 0.8), reloading: (p.a?.reload ?? 0) > 0, cheer: state.phase === "lobby" && p.ready && !p.bot && !p.host || state.phase === "results" && !this.finishing && state.winner !== "Draw" && p.alive, weapon: content.weapons[p.a?.weapon ?? ""] });
      if (a.line) a.line.on = shown && state.phase !== "lobby" && state.phase !== "results";
      if (!shown || p.ghost) { a.ribbon.strength = 0; a.ribbon.cut(); continue; }
      if (live && id === this.follow) this.marks.ring(nx, ny, 1.06 * wide, "#ffffff", { y: floor + 0.07, width: 0.08 });
      // Nobody can hurt you in here. It flickers before it is gone.
      if (p.shield > 0 && state.phase !== "lobby") this.bubbles.add(nx, floor + 0.95 * wide, ny, 1.25 * wide, color, p.shield > 0.5 || Math.sin(p.shield * 60) > 0 ? 1 : 0.35);

      // The faster somebody flies, the wider the trail.
      const fast = dashing ? 0.7 : clamp((v - 8.5) / 8); a.ribbon.strength = huge ? Math.max(fast, 0.4) : fast; a.ribbon.add(nx, 0.6, ny); if (fast < 0.02) a.ribbon.cut();
      a.puff -= dt * (dashing ? 34 : fast > 0.25 ? 20 * fast : 0); if (a.puff < 0) { a.puff = 1; F.dust(nx, ny, 1, { color: this.theme.dust, size: 0.55, life: 0.6, y: floor }); }
      // Feet: dust, and a floor that gives way a little.
      const tile = this.grid.at(nx, ny); if (tile !== a.tile) { a.tile = tile; if (v > 2) this.arena.press(nx, ny, 0.45); }
      a.step += v * dt; if (a.step > (huge ? 1.7 : 1.5)) { a.step = 0; if (huge && v > 1.5) { const near = this.near(nx, ny); this.arena.press(nx, ny, 3.4); this.arena.wave(nx, ny, 3, 1.4); F.shake(0.13 * near); F.dust(nx, ny, 5, { color: this.theme.dust, speed: 2.6, size: 0.55, life: 0.5, y: floor }); play("boom", near * 0.28, 0.3); } else if (v > 4 && !dashing) F.dust(nx - vx * 0.05, ny - vy * 0.05, 1, { color: this.theme.dust, size: 0.3, life: 0.4, y: floor }); }
      const left = huge && (p.giant > 1.5 || Math.sin(p.giant * 22) > -0.2); this.rings.add(nx, floor, ny, unit * (1 + a.grow * 0.9), huge ? "#ffd23a" : color, huge ? (left ? clamp(p.giant / Math.max(0.1, R.giantTime)) : 0) : p.maxHp > 0 ? clamp(1 - p.hp / p.maxHp) : clamp(p.dmg / 150), id === me, a.aim, state.phase === "lobby" ? 0.6 : 1, huge);
    }
  }
  private undress(a: Actor): void { a.line?.dispose(); this.drop(a.look); a.ribbon.dispose(); }

  /** Fists, a glow, and the place where they come down. */
  private giant(a: Actor, p: Player, R: Content["world"]["main"], floor: number, dt: number, shown: boolean): void {
    const end = p.giant < 1.5; if (a.mood) a.mood.fists = Math.min(1, a.mood.fists + dt * 5); a.flash = Math.max(a.flash, end ? 0.35 * Math.max(0, Math.sin(p.giant * 22)) : 0.05);
    a.giant -= dt; if (a.giant < 0 && shown) { a.giant = 0.06; this.fx.sparks(a.x + (Math.random() - 0.5) * 1.6, 0.2 + Math.random() * 1.8, a.y + (Math.random() - 0.5) * 1.6, 1, "#ffd84a", { speed: 0.6, up: 3.5, life: 0.6, size: 0.06, glow: 3 }); }
    if (shown) this.shots.light(a.x, a.y, 3.4, "#ffb52e");
    if (p.slam > 0 && shown) this.marks.spot(a.x, a.y, R.slamReach, "#ff4a2a", 1 - p.slam / Math.max(0.05, R.slamWindup), { y: floor, width: 0.16 });
  }
  /** A dash brought them back. */
  private saved(a: { x: number; y: number }, mine: boolean): void {
    const n = this.near(a.x, a.y); if (n <= 0) return;
    this.arena.wave(a.x, a.y, 3.5, 2); this.fx.ring(a.x, a.y, 2, "#51ffdf", 0.35); this.fx.sparks(a.x, 0.6, a.y, 14, "#d8fbff", { speed: 6, up: 5, life: 0.4 }); if (mine) { this.feel.punch(0.35); play("dash", 1); } this.onSave(a, mine);
  }
  /** Somebody saved themselves at the last moment. */
  onSave: (a: { x: number; y: number }, mine: boolean) => void = () => {};

  /** Over the edge: they hang in the air for a moment, wave, and then become small. */
  private fall(a: Actor, p: Player, id: string, me: string, pos: (p: Player) => { x: number; y: number }, dt: number, size: number, content: Content, shown: boolean): void {
    const D = a.drop!, O = a.look.obj; D.t += dt; if (a.line) a.line.on = false;
    // As long as a dash can still save them, they are where the rules say. After that they fly on by themselves.
    if (p.alive && p.fall < content.world.main.edgeSave) { const at = pos(p), k = 1 - Math.exp(-dt * 30); D.x += (at.x - D.x) * k; D.y += (at.y - D.y) * k; } else { const slow = Math.exp(-D.t * 2.2); D.x += D.vx * slow * dt; D.y += D.vy * slow * dt; }
    a.x = D.x; a.y = D.y;
    const down = Math.max(0, D.t - Math.max(0.38, Math.min(content.world.main.edgeSave, content.world.main.fallTime))), h = 0.75 * Math.sin(Math.min(1, D.t / 0.22) * Math.PI / 2) - 23 * down * down, turn = Math.PI / 2 - a.aim, tilt = Math.min(1, D.t * 6), end = Math.max(-19, this.theme.sea);
    a.aim += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 14); a.flash = Math.max(0, a.flash - dt * 7);
    if (a.mood) { a.mood.panic = Math.min(1, a.mood.panic + dt * 12); a.mood.raise = 0; a.mood.fists = 0; a.mood.crown = a.crown; }
    a.look.pose({ dt, vx: 0, vy: 0, aim: a.aim, dashing: false, dashDir: 0, fall: 0, air: true, flash: a.flash, kick: 0, size: size * (1 + a.grow * 0.8), reloading: false, cheer: false, weapon: content.weapons[p.a?.weapon ?? ""] });
    // Their face turns up to you. They tumble around their middle and not around their feet.
    const s = (1 + 0.16 * Math.sin(Math.min(1, D.t / 0.38) * Math.PI)) * (1 - 0.45 * clamp(down / 0.75)), mid = 0.85 * size * (1 + a.grow * 0.8); this.e.set(-0.8 * tilt, 0, D.dir * (Math.sin(D.t * 10) * 0.22 + down * 6.5)); O.quaternion.setFromEuler(this.e); O.scale.setScalar(s);
    this.v.set(0, mid * s, 0).applyQuaternion(O.quaternion); O.position.set(D.x - this.v.x, h + mid - this.v.y, D.y - this.v.z);
    if (!shown) { a.ribbon.strength = 0; a.ribbon.cut(); } else { a.ribbon.strength = D.t < 0.4 ? 1 : 1 - 0.5 * clamp(down / 0.6); a.ribbon.add(D.x, h + mid, D.y); }
    if (h < end && !D.gone) { D.gone = true; O.visible = false; a.ribbon.strength = 0; a.ribbon.cut(); this.sunk(D, a.color, id === me); }
  }
  private e = new THREE.Euler();
  /** They reach the clouds, the lava or the street. */
  private sunk(d: Drop, color: string, mine: boolean): void {
    const n = Math.max(this.near(d.x, d.y), mine || d.by !== "" && this.actors.get(d.by)?.line ? 0.8 : 0), F = this.fx, y = Math.max(-19, this.theme.sea) + 0.6; if (n < 0.1) return;
    if (this.theme.id === "lava") { F.burst(d.x, y, d.y, 16, "#ff8a2a", { speed: 6, up: 16, size: 0.6, life: 1.1, glow: 2.6 }); F.glow(d.x, y, d.y, 6, "#ffb03a", 0.6, 2.2); F.smoke(d.x, y, d.y, 4, "#5a2a28", { speed: 1.4, up: 4, size: 2, life: 1.2 }); }
    else F.smoke(d.x, y, d.y, 9, this.theme.puff, { speed: 5, up: 4, size: 1.7, life: 0.9, alpha: 0.95 });
    F.star(d.x, y + 1, d.y, 2.6, color, 0.32); F.glow(d.x, y + 1, d.y, 5, color, 0.35, 2); F.sparks(d.x, y + 1, d.y, 18, color, { speed: 7, up: 13, life: 0.7, size: 0.08, glow: 3 }); play("boom", n * 0.55, 0.4);
  }

  /** The giant star: a beam shows where it comes down, then it turns above the floor. */
  private star: ReturnType<Props["star"]> | null = null; private starAge = 0; private starRing = 0;
  private drawStakes(state: GameState, content: Content, dt: number): void {
    const s = state.star; this.starAge = s > 0 ? this.starAge + dt : 0;
    if (s !== 0 && !this.star) { this.star = this.props.star(); this.scene.add(this.star.obj); }
    if (this.star) this.star.obj.visible = s !== 0;
    if (s !== 0) {
      const o = this.star!.obj, x = state.starX, y = state.starY, u = s < 0 ? clamp(1 + s / STAR_FALL) : 1, high = s < 0 ? 22 * (1 - u * u) : Math.abs(Math.sin(Math.min(this.starAge * 7, Math.PI * 2))) * Math.max(0, 1 - this.starAge / 0.9) * 1.4 + Math.sin(this.time * 2.6) * 0.12, floor = this.arena.heightAt(x, y);
      o.position.set(x, floor + 1.15 + high, y); o.rotation.set(0, s < 0 ? this.time * 9 : this.time * 2.1, s < 0 ? this.time * 2 : 0); o.scale.setScalar(s < 0 ? 1.15 : 1 + 0.35 * Math.max(0, 1 - this.starAge * 4) + 0.05 * Math.sin(this.time * 5));
      this.shots.light(x, y, 2.4 + 1.6 * u, "#ffb52e"); this.beams.hold(x, y, "#ffc23a", s < 0 ? 0.5 + 0.4 * u : 0.62, 17);
      this.starRing -= dt; if (this.starRing < 0) { this.starRing = s < 0 ? 0.42 : 0.9; this.fx.ring(x, y, s < 0 ? 3.4 - 1.6 * u : 2, "#ffd84a", 0.5); }
      if (Math.random() < dt * 26) this.fx.sparks(x + (Math.random() - 0.5) * 1.2, floor + 0.6 + high + Math.random(), y + (Math.random() - 0.5) * 1.2, 1, "#ffe27a", { speed: 0.5, up: s < 0 ? 6 : 2, life: 0.7, size: 0.055, glow: 3 });
    }
    this.leader = leaderOf(state, content.modes[state.mode]);
  }

  private drawBullets(state: GameState, content: Content, dt: number): void {
    for (const [id, v] of this.bullets) if (!state.bullets.get(id)) { if (v.rocket) this.scene.remove(v.rocket); this.bullets.delete(id); }
    for (const [id, b] of state.bullets) {
      let v = this.bullets.get(id); const w = content.weapons[b.weapon];
      if (!v) { const rocket = w?.blastRadius > 0 ? this.props.rocket(w.color, w.size) : null; v = { b, age: 0, rocket, puff: 0 }; if (rocket) { rocket.rotation.y = -Math.atan2(b.vy, b.vx); this.scene.add(rocket); } this.bullets.set(id, v); }
      else v.age += dt;
      if (v.rocket) v.rocket.visible = v.age > 0;
      if (v.age <= 0) continue;
      const x = b.x + b.vx * v.age, y = b.y + b.vy * v.age, speed = Math.hypot(b.vx, b.vy), a = Math.atan2(b.vy, b.vx), r = BULLET_R * (w?.size ?? 1), color = w?.color ?? "#ffffff";
      if (v.rocket) { v.rocket.position.set(x, 0.72, y); v.rocket.rotation.x += dt * 9; v.puff -= dt * 42; if (v.puff < 0) { v.puff = 1; this.fx.smoke(x - Math.cos(a) * 0.7, 0.72, y - Math.sin(a) * 0.7, 1, "#e9e4f2", { speed: 0.5, up: 0.6, size: 0.42, life: 0.55, alpha: 0.7 }); } this.shots.add(x - Math.cos(a) * 0.6, 0.72, y - Math.sin(a) * 0.6, a, 0.7, 0.4, "#ff9a3a"); }
      else { const big = clamp((w?.knock ?? 1) / 4, 0.25, 1); this.shots.add(x, 0.7, y, a, clamp(speed * 0.03 * (0.7 + big), 0.5, 2.6), 0.16 + r * 0.7 + big * 0.12, color); }
    }
  }

  private drawBombs(state: GameState, content: Content): void {
    for (const [id, v] of this.bombs) if (!state.bombs.get(id)) { this.drop(v); this.bombs.delete(id); }
    for (const [id, b] of state.bombs as Iterable<[string, Bomb]>) {
      let v = this.bombs.get(id);
      const w = content.weapons[b.weapon];
      if (!v) {
        v = this.props.bomb(colorOf(state.players.get(b.owner)), w);
        this.scene.add(v.obj); this.bombs.set(id, v);
      }
      v.obj.position.set(b.x, 0, b.y);
      v.set(b.z + BOMB_R, b.fuse);
      // One shared draw call for every fuse. The fill catches the rim at detonation.
      const fill = 1 - b.fuse / Math.max(0.01, w?.fuse ?? 1);
      if (w?.blastRadius) this.marks.spot(b.x, b.y, w.blastRadius, fill > 0.65 ? "#ff3021" : "#ff8e27", fill, { width: 0.14, y: 0.08, alpha: 0.85 });
    }
  }

  private drawWalls(state: GameState, dt: number): void {
    for (const [id, v] of this.walls) if (!state.barriers.get(id)) { this.drop(v.look); this.walls.delete(id); }
    for (const [id, b] of state.barriers as Iterable<[string, Barrier]>) {
      let v = this.walls.get(id);
      if (!v) {
        v = { look: this.props.shield(colorOf(state.players.get(b.owner)), b.len), age: 0, hp: b.hp, shake: 0 };
        v.look.obj.position.set(b.x, 0, b.y);
        v.look.obj.rotation.y = -b.a;
        this.scene.add(v.look.obj);
        this.walls.set(id, v);
      }
      v.age += dt;
      if (b.hp < v.hp) { v.hp = b.hp; v.shake = 1; }
      v.shake = Math.max(0, v.shake - dt * 7);
      v.look.set(Math.min(1, v.age / 0.2), Math.max(0, b.hp / b.maxHp), v.shake, b.life < 1.5 && Math.sin(b.life * 18) > 0);
    }
  }

  private drawObstacles(state: GameState, content: Content, dt: number): void {
    if (state.phase === "lobby" || state.phase === "countdown") this.props.fittings.clear();
    for (const [id, v] of this.obstacles) {
      if (state.obstacles.get(id)) continue;
      // Without floor it falls, otherwise it was broken or the level changed.
      if (state.tiles[this.grid.at(v.x, v.y)] === TILE.GONE && v.drop < 1.3) { v.drop += dt; v.look.obj.position.y = -14 * v.drop * v.drop; v.look.obj.rotation.x += dt * 1.6; v.look.obj.rotation.z += dt * 1.1; continue; }
      this.drop(v.look);
      this.obstacles.delete(id);
    }
    for (const [id, o] of state.obstacles as Iterable<[string, Obstacle]>) {
      const def = content.obstacles[o.kind];
      if (!def) continue;
      const key = o.kind + def.look + def.color + def.size + def.height;
      let v = this.obstacles.get(id);
      if (v && v.key !== key) { this.drop(v.look); v = undefined; }
      if (!v) {
        v = { look: this.props.make(def, o.chipped), key, x: o.x, y: o.y, age: 0, hp: o.hp, shake: 0, drop: 0 };
        v.look.obj.position.set(o.x, 0, o.y);
        // Slightly turned, so that rows don't look like copies.
        v.look.obj.rotation.y = obstacleTurn(def.look, o.x, o.y);
        this.scene.add(v.look.obj);
        this.obstacles.set(id, v);
      }
      v.age += dt;
      if (v.look.chip(o.chipped) || o.hp < v.hp) { v.hp = o.hp; v.shake = 1; }
      v.shake = Math.max(0, v.shake - dt * 6);
      v.look.obj.position.y = this.arena.heightAt(o.x, o.y);
      v.look.set(Math.min(1, v.age / 0.3), o.hp, v.shake, false);
    }
  }

  /** Particles, freeze, camera and sound for something that just happened. */
  event(f: Fx, state: GameState, content: Content, me: string): void {
    const at = "x" in f ? f : (() => { const a = this.actors.get(f.id); return { x: a?.x ?? 0, y: a?.y ?? 0 }; })(), near = this.near(at.x, at.y), mine = "id" in f && f.id === me, F = this.fx, actor = "id" in f ? this.actors.get(f.id) : undefined, T = this.theme, feel = this.feel;
    if (f.k === "smash" && near && content.obstacles[f.kind]) {
      this.props.smash(content.obstacles[f.kind], f.x, f.y, this.arena.heightAt(f.x, f.y), f.chipped);
    }
    switch (f.k) {
      case "shot": {
        const w = content.weapons[f.w], heavy = w ? clamp(Math.sqrt(w.knock * w.pellets), 0.6, 2.4) : 1, color = w?.color ?? "#fff", c = Math.cos(f.a), s = Math.sin(f.a), x = at.x + c * 1.15, y = at.y + s * 1.15;
        if (actor) { actor.kick = 1; actor.look.act("shot"); }
        // A shot that you hear but don't see: from where?
        if (!mine && this.hidden.has(f.id)) { const a = this.actors.get(me); if (a) this.heard.add(Math.atan2(at.y - a.y, at.x - a.x), Math.hypot(at.x - a.x, at.y - a.y)); }
        if (near <= 0) break;
        F.glow(x, 0.8, y, 0.75 + heavy * 0.55, color, 0.09, 2.4); F.star(x, 0.8, y, 0.3 + heavy * 0.24, color, 0.07); F.sparks(x, 0.75, y, 2 + heavy * 2.5, color, { a: f.a, cone: 0.8, speed: 9, up: 2, life: 0.18, size: 0.045 });
        if (heavy > 1.2) F.smoke(x, 0.75, y, 2, "#e7e2ee", { a: f.a, cone: 0.7, speed: 2.6, up: 0.8, size: 0.42, life: 0.4, alpha: 0.6 });
        if (mine) { F.shake(0.05 * heavy); feel.kick(-c, -s, 0.035 * heavy); }
        play("shot", mine ? 1 : near * 0.6, heavy, w); break;
      }
      case "hit": {
        // Three sizes. A bullet is a spark where it lands. A heavy hit is a small burst behind them. And when nothing but air is where they go, it is a whole star.
        const p = clamp(f.power / 7), by = f.by === me && !mine, own = mine || by, from = state.players.get(f.by), color = colorOf(from ?? state.players.get(f.id)), c = Math.cos(f.a), s = Math.sin(f.a), x = at.x - c * 0.42, y = at.y - s * 0.42, off = !!f.off && (actor?.star ?? 0) <= 0 && f.power > 1;
        if (actor) { actor.flash = f.power > 0.8 ? 1 : 0.45; if (f.power > 0.8) actor.look.act("hit"); if (off) actor.star = 0.5; }
        if (near > 0) {
          if (off) {
            this.hits.add(at.x, 1, at.y, 2.7, color, 0.26); F.glow(at.x, 0.8, at.y, 4.2, color, 0.24, 1.7); F.ring(at.x, at.y, 3.4, color, 0.34); F.sparks(x, 0.9, y, 26, "#fff0b0", { a: f.a, cone: 1.5, speed: 14, up: 6, life: 0.5, size: 0.075 });
            F.burst(at.x, 0.8, at.y, 12, color, { a: f.a, cone: 1.2, speed: 11, up: 6, size: 0.22, glow: 1.2 }); F.dust(at.x, at.y, 9, { color: T.dust, a: f.a + Math.PI, cone: 2.2, speed: 6, size: 0.7 }); this.arena.wave(at.x, at.y, 5, 3);
          } else if (f.power > 1.1) {
            this.hits.add(x, 0.95, y, 0.72 + p * 0.45, color, 0.13); F.sparks(x, 0.9, y, 6 + p * 12, "#fff0b0", { a: f.a, cone: 1.4, speed: 7 + p * 6, up: 3.5, life: 0.28, size: 0.05 }); if (f.power > 2.2) { this.arena.press(at.x, at.y, 1 + p * 3); F.dust(at.x, at.y, 4, { color: T.dust, a: f.a + Math.PI, cone: 2, speed: 3.5, size: 0.5 }); }
          } else { F.star(x, 0.95, y, 0.2, color, 0.08); F.sparks(x, 0.9, y, 3, color, { a: f.a + Math.PI, cone: 1.8, speed: 5, up: 3, life: 0.18, size: 0.04 }); }
        }
        if (off && own) { feel.hit(0.09); feel.kick(c, s, mine ? 0.5 : 0.3); feel.punch(0.5); F.shake(0.4); if (by) this.toward(at.x + c * 2.4, at.y + s * 2.4, 0.32); play("smash", 0.7); }
        else if (own) { if (f.power > 1.6) feel.hit(0.02 + p * 0.05); feel.kick(c, s, (mine ? 0.07 : 0.03) + p * 0.3); F.shake(mine ? 0.06 + p * 0.4 : p * 0.22); }
        else if (off) F.shake(0.16 * near); else if (p > 0.5) F.shake(p * 0.14 * near);
        play("hit", own ? 1 : near * 0.6, off ? Math.max(6, f.power) : f.power); break;
      }
      // Bullets bounce off a giant.
      case "shrug": if (near > 0) { F.star(at.x - Math.cos(f.a) * 0.9, 1.5, at.y - Math.sin(f.a) * 0.9, 0.26, "#ffe27a", 0.08); F.sparks(at.x - Math.cos(f.a) * 0.9, 1.4, at.y - Math.sin(f.a) * 0.9, 4, "#ffe27a", { a: f.a + Math.PI, cone: 1.6, speed: 7, up: 4, life: 0.25, size: 0.05 }); debris("chip", near * 0.8); } break;
      case "boom": {
        this.fire.add(at.x, 0.5, at.y, f.r * 0.8, "#ff9a2e"); F.glow(at.x, 0.8, at.y, f.r * 2.4, "#ffb14a", 0.32, 2.2); this.hits.add(at.x, 0.8, at.y, f.r * 1.35, "#ff8a1e", 0.16); F.ring(at.x, at.y, f.r * 1.4, "#fff0d0", 0.42, 0.06, 1.6); F.sparks(at.x, 0.5, at.y, 26, "#ffc861", { speed: f.r * 4.8, up: f.r * 3.8, life: 0.7, size: 0.065, glow: 3 }); F.dust(at.x, at.y, 9, { color: T.dust, speed: f.r * 3, size: 0.8 }); this.arena.wave(at.x, at.y, f.r * 2.6, 3.4); this.chunks.add(at.x, 0.2, at.y, 7, T.rock[1], { size: 0.3, speed: 6.5, up: 8, spread: 0.8 }); F.shake(0.4 * near); if (near > 0.5) feel.punch(0.25 * near); play("boom", near * 0.85, f.r / 2.6); break;
      }
      case "chip": F.sparks(at.x, 0.7, at.y, 5, "#ffe9b8", { a: f.a + Math.PI, cone: 1.8, speed: 5, life: 0.25 }); F.burst(at.x, 0.6, at.y, 2, "#e8ecf8", { speed: 3, size: 0.1, life: 0.3 }); debris("chip", near * 0.8); break;
      case "wall": F.dust(at.x, at.y, 5, { color: T.dust, speed: 2.4 }); this.arena.press(at.x, at.y, 2); debris("wall", near); break;
      case "break": F.glow(at.x, 0.7, at.y, 2.2, "#cfe4ff", 0.2); this.chunks.add(at.x, 0.4, at.y, 8, "#5a6190", { size: 0.24, speed: 5, up: 6, spread: 0.9 }); F.sparks(at.x, 0.7, at.y, 14, "#cfe4ff", { speed: 7, up: 5 }); debris("break", near * 0.8); break;
      case "smash": {
        const o = content.obstacles[f.kind], h = o?.height ?? 1, wood = o?.look === "crate"; this.chunks.add(at.x, h * 0.3, at.y, wood ? 11 : 9, o?.color ?? "#cfd6ea", { size: wood ? 0.3 : 0.36, long: wood ? 3 : undefined, speed: 6, up: 8, spread: 0.6 });
        F.smoke(at.x, h * 0.4, at.y, 6, wood ? "#e2c79c" : T.dust, { speed: 2.4, up: 1.4, size: 0.9, life: 0.7 }); F.burst(at.x, h * 0.5, at.y, 10, o?.color ?? "#cfd6ea", { speed: 6, up: 6, size: 0.18, life: 0.6 }); this.arena.press(at.x, at.y, 2.5); F.shake(0.2 * near);
        smash(o?.look, near); break;
      }
      case "fizzle": F.smoke(at.x, -0.5, at.y, 2, T.dust, { size: 0.5 }); break;
      case "dash": F.dust(at.x, at.y, 7, { color: T.dust, a: f.a + Math.PI, cone: 1.3, speed: 5, size: 0.55 }); this.arena.press(at.x, at.y, 1.6); if (mine) feel.kick(Math.cos(f.a), Math.sin(f.a), 0.09); play("dash", mine ? 1 : near * 0.6); break;
      case "boo": {
        const color = colorOf(state.players.get(f.id)); actor?.look.act("shot"); F.flash(f.x, f.y, f.r, color, 0.3); F.ring(f.x, f.y, f.r, "#ffffff", 0.35);
        for (const id of f.to) { const a = this.actors.get(id); if (a) { a.flash = 1; a.look.act("hit"); } }
        if (f.to.includes(me)) F.shake(0.3); play("boo", mine || f.to.includes(me) ? 1 : near * 0.7); break;
      }
      case "throw": actor?.look.act("throw"); play("throw", mine ? 1 : near * 0.6); break;
      case "down": {
        const color = colorOf(state.players.get(f.id)), seen = near > 0 && !this.hidden.has(f.id);
        if (seen) { this.beams.add(at.x, at.y, color, 1.1, 0.6, -0.3); this.hits.add(at.x, 0.9, at.y, 2.6, color, 0.26); F.glow(at.x, 0.8, at.y, 4, color, 0.35, 2); F.burst(at.x, 0.8, at.y, 24, color, { a: f.a, cone: 2.4, speed: 9, up: 6, size: 0.26, life: 0.8, glow: 1.3 }); F.smoke(at.x, 0.5, at.y, 8, "#f3edf8", { speed: 3, size: 0.9, life: 0.7 }); F.ring(at.x, at.y, 2.4, color, 0.4); }
        if (mine) { F.shake(0.6); feel.hit(0.1); } else if (f.by === me) { F.shake(0.3); feel.hit(0.07); feel.punch(0.5); }
        play("smash", mine || f.by === me ? 0.8 : near * 0.6); if (mine) play("down"); else if (f.by === me) play("ko"); break;
      }
      case "star": F.flash(f.x, f.y, 2.4, "#ffd84a", 0.5); play("win", 0.35); break;
      case "giant": {
        F.glow(at.x, 1, at.y, 6, "#ffc23a", 0.5, 2.6); this.hits.add(at.x, 1, at.y, 3.4, "#ffb52e", 0.34); F.ring(at.x, at.y, 4.6, "#ffd84a", 0.55); F.confetti(at.x, 1, at.y, 24, { up: 9, speed: 5, colors: ["#ffd84a", "#ffffff", "#ff9a2e"] }); this.arena.wave(at.x, at.y, 6, 4);
        F.shake(0.4 * Math.max(near, mine ? 1 : 0)); if (mine) { feel.hit(0.14); feel.punch(0.9); } play("win", 0.8); play("boom", 0.6 * near, 0.6); break;
      }
      case "stomp": { const big = f.r > 2.5; F.ring(at.x, at.y, f.r * 1.25, "#ffd84a", 0.42, 0.08, 1.7); F.ring(at.x, at.y, f.r * 0.8, "#ffffff", 0.3); F.dust(at.x, at.y, big ? 20 : 10, { color: T.dust, speed: big ? 10 : 6, size: 0.85 }); this.arena.wave(at.x, at.y, f.r * 1.9, big ? 6 : 3); this.chunks.add(at.x, 0.2, at.y, big ? 10 : 5, T.rock[1], { size: 0.32, speed: 6, up: 8, spread: 1 }); F.shake((big ? 0.6 : 0.3) * near); if (near > 0.4 && big) { feel.hit(0.05); feel.punch(0.4 * near); } debris("stomp", (big ? 1 : 0.5) * near, big ? 0.86 : 1.15); break; }
      case "bonus": if (mine) play("ko", 0.7); break;
      case "fall": {
        const by = f.by === me && !mine; if (actor?.drop) actor.drop.by = f.by === f.id ? "" : f.by; this.lastFall = { x: at.x, y: at.y, at: this.time };
        play("fall", mine ? 1 : Math.max(near, by ? 0.7 : 0) * 0.8); if (mine) play("down");
        if (by) {
          this.toward(at.x, at.y, 0.3);
          this.beams.add(at.x, at.y, colorOf(state.players.get(f.id)), 1.25, 0.68, -8);
          F.sparks(at.x, 0.6, at.y, 20, "#ffde64", { speed: 5, up: 9, life: 0.5 });
        } break;
      }
    }
  }
}
