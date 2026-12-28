import * as THREE from "three";
import { gridOf, wallBetween, type Grid } from "../grid.ts";
import { buildLevel } from "../level.ts";
import { TILE, type Barrier, type Bomb, type Bullet, type Fx, type GameState, type Obstacle, type Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { BOMB_R, BULLET_R } from "../config.ts";
import { play } from "../../../core/client/audio.ts";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { software } from "../../../core/client/device.ts";
import { Effects, Ribbon } from "../../../core/client/effects.ts";
import { Feel } from "../../../core/client/feel.ts";
import { gunKind, type Body } from "../../../core/client/look.ts";
import { Studio } from "../../../core/client/studio.ts";
import { fighter } from "./actor.ts";
import { Arena } from "./arena.ts";
import { ModernGhost } from "./ghost.ts";
import { Beams, Chunks, Fire, Impacts, Rings, Shots } from "./juice.ts";
import { Props, type BombProp, type Prop } from "./props.ts";
import { STAR_FALL, doomTimes, leaderOf } from "../stakes.ts";
import { buildOf } from "./select.ts";
import { THEMES, themeOf, type Theme } from "./themes.ts";
import { World } from "./world.ts";

interface Ghost { ok: boolean; ready: boolean }
export type WallGhost = Ghost & { x: number; y: number; a: number; len: number };
export type DashGhost = Ghost & { from: { x: number; y: number }; to: { x: number; y: number } };

interface Actor { look: Body; key: string; color: string; aim: number; flash: number; kick: number; x: number; y: number; vx: number; vy: number; alive: boolean; ribbon: Ribbon; puff: number; step: number; tile: number; giant: number; grow: number; pop: number }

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
  plateOf(id: string): number { const a = this.actors.get(id); return 2.15 * (1 + (a?.grow ?? 0) * 0.8) + (id === this.leader ? 0.62 : 0); }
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
  private bombs = new Map<string, { look: BombProp; ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> }>();
  private walls = new Map<string, { look: Prop; age: number; hp: number; shake: number }>();
  private obstacles = new Map<string, { look: Prop; key: string; x: number; y: number; age: number; hp: number; shake: number; drop: number }>();
  private focus = new THREE.Vector3(); private far = { height: 16, back: 12, yaw: 0 }; private fresh = true;
  private levelKey = ""; private levelSeen: unknown = null; private dressed = 0; private base: ArrayLike<number> = []; private tileCache: ArrayLike<number> = [];
  private props = new Props(); private chunks: Chunks; private shots: Shots; private rings: Rings; private beams: Beams; private fire: Fire; private hits: Impacts;
  private later: { t: number; go: () => void }[] = [];
  private time = 0; private thaw = 0;
  private box = new THREE.BoxGeometry(1, 1, 1);
  private ringGeo = new THREE.RingGeometry(0.94, 1, 64).rotateX(-Math.PI / 2);
  private marker = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.9, depthWrite: false }));
  private wallGhost = new THREE.Mesh(this.box, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
  private dashMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  private dashPath = new THREE.Mesh(this.box, this.dashMat);
  private ray = new THREE.Raycaster(); private aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.5); private hitPoint = new THREE.Vector3(); private v = new THREE.Vector3(); private v2 = new THREE.Vector2();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.studio = new Studio(this.renderer, this.scene, this.camera, "day", { below: "clouds" });
    this.arena = new Arena(this.scene); this.world = new World(this.scene); this.fx = new Effects(this.scene);
    // Without a film that holds back what is too bright, light on light would turn white.
    if (software) { const glow = this.fx.glow.bind(this.fx); this.fx.glow = (x, y, z, size, color, time, power = 1.6) => glow(x, y, z, size * 0.6, color, time, power * 0.22); }
    this.chunks = new Chunks(this.scene); this.shots = new Shots(this.scene); this.rings = new Rings(this.scene); this.beams = new Beams(this.scene); this.fire = new Fire(this.scene); this.hits = new Impacts(this.scene);
    this.chunks.ground = (x, z) => { const i = this.grid.at(x, z); return i >= 0 && this.tileCache[i] !== TILE.GONE; };
    this.scene.add(this.marker, this.wallGhost, this.dashPath); for (const m of [this.marker, this.wallGhost, this.dashPath]) m.renderOrder = 4;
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
  private resize(): void { this.camera.aspect = innerWidth / Math.max(1, innerHeight); this.camera.updateProjectionMatrix(); this.renderer.setSize(innerWidth, innerHeight, false); this.studio.resize(innerWidth, innerHeight, this.mobile); }
  /** Lighter rendering for phones. */
  setMobile(on: boolean): void { this.mobile = on; this.resize(); }
  /** Call every frame with the milliseconds since the last one. Lowers the quality when frames keep coming late. */
  pace(ms: number): void { this.studio.pace(ms); const q = this.studio.film.step + (this.mobile ? 1 : 0); if (q !== this.quality) { this.quality = q; this.world.fine(q); this.arena.fine(q < 4); } }
  quality = 0;
  private near(x: number, y: number): number { return Math.max(0, 1 - Math.hypot(x - this.focus.x, y - this.focus.z) / 24); }
  private drop(v: { obj: THREE.Object3D; dispose(): void }): void { this.scene.remove(v.obj); v.dispose(); }
  private dropRing(r: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>): void { this.scene.remove(r); r.material.dispose(); }
  private after(t: number, go: () => void): void { this.later.push({ t, go }); }

  /** Shows where a dragged bomb would land. */
  setTarget(at: { x: number; y: number } | null, radius: number): void { this.marker.visible = !!at; if (at) { this.marker.position.set(at.x, 0.07, at.y); this.marker.scale.setScalar(radius); } }

  /** See-through previews of a wall, and of a dash as a line with its direction and distance. Red means it will not work or you would fall. */
  setGhosts(wall: WallGhost | null, dash: DashGhost | null): void {
    const paint = (m: THREE.MeshBasicMaterial, g: Ghost) => { m.color.set(g.ok ? "#ffffff" : "#ff3b3b"); m.opacity = g.ready ? 0.7 : 0.35; };
    this.wallGhost.visible = !!wall;
    if (wall) { paint(this.wallGhost.material, wall); this.wallGhost.position.set(wall.x, 0.575, wall.y); this.wallGhost.rotation.y = -wall.a; this.wallGhost.scale.set(0.4, 1.15, wall.len); }
    this.dashPath.visible = !!dash;
    if (dash) { const { from, to } = dash, dx = to.x - from.x, dy = to.y - from.y; paint(this.dashMat, dash); this.dashPath.position.set(from.x + dx / 2, 0.06, from.y + dy / 2); this.dashPath.rotation.y = -Math.atan2(dy, dx); this.dashPath.scale.set(Math.max(0.01, Math.hypot(dx, dy)), 0.04, 0.3); }
  }

  /** The point on the play field under the cursor. */
  pointAt(ndcX: number, ndcY: number): { x: number; y: number } { this.ray.setFromCamera(this.v2.set(ndcX, ndcY), this.camera); this.ray.ray.intersectPlane(this.aimPlane, this.hitPoint); return { x: this.hitPoint.x, y: this.hitPoint.z }; }
  toScreen(x: number, h: number, y: number): { x: number; y: number } { const v = this.v.set(x, h, y).project(this.camera); return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight }; }
  /** Where somebody is on the picture, which waits for a moment after a big hit. */
  spot(id: string): { x: number; y: number } | null { const a = this.actors.get(id); return a ?? null; }

  private dress(state: GameState, content: Content): void {
    const level = content.levels[state.level]; if (!level) return;
    if (level === this.levelSeen) return; this.levelSeen = level;
    const key = JSON.stringify(level); if (key === this.levelKey) return;
    this.levelKey = key; this.dressed++; this.grid = gridOf(level);
    const base = (this.base = buildLevel(level)), s = (this.size = { x: 0, y: 0, r: 4, ring: 0, inner: 99 }), T = this.grid.tiles;
    T.forEach((t, i) => { if (base[i] === TILE.GONE) return; s.x = Math.max(s.x, Math.abs(t.x)); s.y = Math.max(s.y, Math.abs(t.y)); s.r = Math.max(s.r, Math.hypot(t.x, t.y) + 1); s.ring = Math.max(s.ring, t.ring); s.inner = Math.min(s.inner, t.ring); });
    this.theme = themeOf(level); const t = this.theme;
    this.studio.set(t.mood, { look: t.look, grade: t.grade, below: t.below, depth: t.depth });
    // Rock hangs deepest below the middle.
    this.arena.dress(this.grid, t, level.floorColor, level.wallColor, (i) => (base[i] === TILE.GONE ? 0 : 0.5 + 0.75 * (1 - Math.min(1, Math.hypot(T[i].x, T[i].y) / s.r))));
    this.world.set(t, s.r); this.fresh = true;
    for (const [id, v] of this.obstacles) { this.drop(v.look); this.obstacles.delete(id); }
  }

  update(state: GameState, content: Content, me: string, pos: (p: Player) => { x: number; y: number; aim: number }, aimAt: { x: number; y: number }, real: number, overview = false): void {
    const V = content.view.main, dt = this.feel.step(real), still = dt < real * 0.5; this.time += dt; this.thaw = still ? 0.12 : Math.max(0, this.thaw - real);
    this.dress(state, content); this.tileCache = state.tiles as unknown as ArrayLike<number>; this.fx.amount = V.particles;
    this.lookAround(state, content, me, pos, dt); this.edge(state, content, me);
    this.arena.update(this.grid, this.tileCache, dt);
    this.drawPlayers(state, content, me, pos, dt, still); this.drawBullets(state, content, dt); this.drawBombs(state, content); this.drawStakes(state, content, dt); this.drawWalls(state, dt); this.drawObstacles(state, content, dt);
    for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; if ((l.t -= dt) <= 0) { this.later.splice(i, 1); l.go(); } }
    this.shots.end(); this.rings.end(); this.beams.update(dt); this.fire.update(dt); this.hits.update(dt); this.chunks.update(dt); this.fx.update(dt);
    this.shoot(state, content, me, aimAt, real, overview);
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

  private near2 = { x: 0, y: 0 };
  private shoot(state: GameState, content: Content, me: string, aimAt: { x: number; y: number }, dt: number, overview: boolean): void {
    const V = content.view.main, self = state.players.get(me), a = this.actors.get(me), aspect = innerWidth / Math.max(1, innerHeight), F = this.focus, G = this.far;
    // On upright phones, move back so that the view is still wide enough.
    const wide = Math.min(1.62, Math.max(1, 1.12 / aspect)); let x = F.x, z = F.z, y = 0, height = V.height * wide, back = V.tilt * wide, yaw = 0, speed = V.follow;
    if (overview) { const r = this.size.r; height = r * 0.95 * Math.max(1, 1 / aspect); back = r * 1.75 * Math.max(1, 1 / aspect); x = 0; z = 0; y = -1; yaw = this.time * 0.07; speed = 3; }
    else if (state.phase === "results") {
      // The winner, from close by.
      let best: Actor | undefined; for (const [id, p] of state.players) if (state.winner.startsWith(`${p.name} wins`) && this.actors.get(id)?.look.obj.visible) { best = this.actors.get(id); break; }
      best ??= a?.look.obj.visible ? a : undefined; if (best) { x = best.x; z = best.y; } height *= 0.52; back *= 0.72; y = 0.6; yaw = Math.sin(this.time * 0.35) * 0.35; speed = 3;
    } else if (a && (self?.ghost || (self?.alive && self.fall === 0))) {
      const dx = aimAt.x - a.x, dy = aimAt.y - a.y, d = Math.hypot(dx, dy) || 1, r = Math.min(d, 14) * V.lookAhead; x = a.x + (dx / d) * r; z = a.y + (dy / d) * r;
      // Lean towards the others and the middle, so that the picture is full of arena and not of sky.
      let n = 1.2, ox = 0, oz = 0; for (const [id, o] of this.actors) if (o !== a && o.look.obj.visible) { const w = clamp(1.4 - Math.hypot(o.x - a.x, o.y - a.y) / 15); if (state.players.get(id)?.alive) { n += w; ox += w * o.x; oz += w * o.y; } }
      const lean = this.near2; lean.x += (clamp((ox / n - a.x) * V.lean, -2.8, 2.8) - lean.x) * (1 - Math.exp(-2 * dt)); lean.y += (clamp((oz / n - a.y) * V.lean, -2, 2) - lean.y) * (1 - Math.exp(-2 * dt)); x += lean.x; z += lean.y;
    } else if (a && self?.alive) { x = a.x; z = a.y; y = -Math.min(3, 6 * self.fall ** 2); x *= 0.72; z *= 0.7; speed = 5; }
    else if (self && !self.alive) { height *= self.maxHp > 0 ? 1.12 : 1.2; back *= 1.1; speed *= 0.3; if (self.maxHp <= 0 && !self.inGame) { x *= 0.6; z *= 0.6; } }
    if (!overview && this.grid.kind === "square" && state.phase !== "results") {
      // Close to the outer walls, show the level rather than what is around it.
      const halfY = height * 0.42, halfX = halfY * aspect, stay = (v: number, size: number, half: number) => { const most = Math.max(0, size + 3 - half); return clamp(v, -most, most); }; x = stay(x, this.size.x, halfX); z = stay(z, this.size.y, halfY);
    }
    // Before the start you fly in over the edge, and see where you are.
    if (state.phase === "countdown") { const s = smooth((state.timer - 0.35) / 2.5); height += (this.size.r * 0.62 - height) * s; back += (this.size.r * 1.75 - back) * s; x *= 1 - s; z *= 1 - s; yaw = -0.75 * s; y = -1.5 * s; speed = 14; }
    if (this.fresh) { this.fresh = false; F.set(x, y, z); Object.assign(G, { height, back, yaw }); }
    const k = 1 - Math.exp(-speed * dt), slow = 1 - Math.exp(-Math.min(speed, 5) * dt); F.x += (x - F.x) * k; F.z += (z - F.z) * k; F.y += (y - F.y) * k; G.height += (height - G.height) * slow; G.back += (back - G.back) * slow; G.yaw += Math.atan2(Math.sin(yaw - G.yaw), Math.cos(yaw - G.yaw)) * slow;
    const shake = this.fx.trauma ** 2 * 0.7 * V.shake, t = performance.now() / 1000, sx = Math.sin(t * 61) * shake, sy = Math.cos(t * 53) * shake, C = this.camera;
    C.position.set(F.x + Math.sin(G.yaw) * G.back + sx, F.y + G.height, F.z + Math.cos(G.yaw) * G.back + sy); C.lookAt(F.x + sx, F.y, F.z + sy); C.rotateZ(Math.sin(t * 47) * shake * 0.035);
    this.feel.aim(C, Math.hypot(G.height, G.back)); C.updateMatrixWorld();
  }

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
    for (const [id, a] of this.actors) if (!state.players.has(id)) { this.drop(a.look); a.ribbon.dispose(); this.actors.delete(id); }
    const unit = content.world.main.playerRadius / 0.5, size = unit * BIG, F = this.fx;
    for (const [id, p] of state.players) {
      let a = this.actors.get(id);
      const own = skinOf(content, p), skin = own.hat === "crown" && content.modes[state.mode]?.crown ? { ...own, hat: "helmet" as const } : own, color = colorOf(p), kind = gunKind(content.weapons[content.classes[p.cls]?.primary ?? ""]), key = color + (p.ghost ? "ghost" : kind + JSON.stringify(skin));
      if (a?.key !== key) {
        if (a) { this.drop(a.look); a.ribbon.dispose(); }
        a = { ...(a ?? { aim: p.aim, x: p.x, y: p.y, vx: 0, vy: 0, alive: false, puff: 0, step: 0, tile: -1, giant: 0, grow: 0, pop: 0 }), look: p.ghost ? new ModernGhost(color, id === me) : fighter(color, skin, kind, content.weapons[content.classes[p.cls]?.primary ?? ""]?.color), key, color, flash: 0, kick: 0, ribbon: new Ribbon(color, 0.62, software ? 8 : 20, 1.5) };
        a.ribbon.strength = 0; this.scene.add(a.look.obj, a.ribbon.obj); this.actors.set(id, a);
      }
      const shown = (p.alive || p.ghost) && !this.hidden.has(id); a.look.obj.visible = shown;
      const spawned = p.alive && !a.alive; a.alive = p.alive;
      if (!p.alive && !p.ghost) { a.ribbon.strength = 0; a.ribbon.cut(); continue; }
      const at = pos(p);
      if (spawned) { a.look.act("spawn"); a.x = at.x; a.y = at.y; a.ribbon.cut(); if (state.phase === "playing" && shown) { this.beams.add(at.x, at.y, color, 0.9, 0.5, -0.2); F.ring(at.x, at.y, 1.7, color, 0.45); F.dust(at.x, at.y, 6, { color: this.theme.dust, speed: 3 }); this.arena.press(at.x, at.y, 3); } }
      // After a freeze everybody catches up, instead of jumping.
      const catchUp = still ? 0 : this.thaw > 0 ? 1 - Math.exp(-dt * 38) : 1, nx = a.x + (at.x - a.x) * catchUp, ny = a.y + (at.y - a.y) * catchUp, vx = (nx - a.x) / Math.max(dt, 1e-3), vy = (ny - a.y) / Math.max(dt, 1e-3), v = Math.hypot(vx, vy);
      a.x = nx; a.y = ny; a.vx = vx; a.vy = vy;
      let turn = at.aim - a.aim; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); a.aim += id === me ? turn : turn * Math.min(1, dt * 18);
      a.flash = Math.max(p.shield > 0 ? 0.35 + 0.25 * Math.sin(performance.now() / 70) : 0, a.flash - dt * 6); a.kick += (0 - a.kick) * Math.min(1, dt * 16);
      const huge = p.giant > 0 && p.alive; a.pop += ((huge ? 1 : 0) - a.grow) * 260 * dt - a.pop * Math.min(1, 13 * dt); a.grow = Math.max(-0.2, a.grow + a.pop * dt); if (huge) { const end = p.giant < 1.6; a.flash = Math.max(a.flash, end ? 0.3 + 0.3 * Math.sin(this.time * 26) : 0.1 + 0.08 * Math.sin(this.time * 9)); a.giant -= dt; if (a.giant < 0 && shown) { a.giant = 0.05; F.sparks(nx + (Math.random() - 0.5) * 1.5, 0.2 + Math.random() * 1.6, ny + (Math.random() - 0.5) * 1.5, 1, "#ffd84a", { speed: 0.6, up: 3.5, life: 0.6, size: 0.06, glow: 3 }); } this.shots.light(nx, ny, 3.6, "#ffb52e"); }
      const dashing = p.dashT > 0, floor = p.fall > 0 || p.ghost ? 0 : this.arena.heightAt(nx, ny);
      a.look.obj.position.set(nx, floor, ny);
      a.look.pose({ dt, vx, vy, aim: a.aim, dashing, dashDir: Math.atan2(p.dashY, p.dashX), fall: p.fall, flash: a.flash, kick: a.kick, size: size * buildOf(content.classes[p.cls]) * (1 + a.grow * 0.8), reloading: (p.a?.reload ?? 0) > 0, cheer: state.phase === "results" && state.winner !== "Draw" && p.alive, weapon: content.weapons[p.a?.weapon ?? ""] });
      if (!shown || p.ghost) { a.ribbon.strength = 0; a.ribbon.cut(); continue; }

      // The faster somebody flies, the wider the trail.
      const fast = p.fall > 0 ? 0.8 : dashing ? 0.75 : clamp((v - 8.5) / 9); a.ribbon.strength = huge ? Math.max(fast, 0.45) : fast; a.ribbon.add(nx, p.fall > 0 ? 0.6 - 14 * p.fall ** 2 : 0.6, ny); if (fast < 0.02) a.ribbon.cut();
      a.puff -= dt * (dashing ? 34 : fast > 0.25 ? 20 * fast : 0); if (a.puff < 0 && p.fall === 0) { a.puff = 1; F.dust(nx, ny, 1, { color: this.theme.dust, size: 0.55, life: 0.6, y: floor }); }
      if (p.fall === 0) {
        // Feet: dust, and a floor that gives way a little.
        const tile = this.grid.at(nx, ny); if (tile !== a.tile) { a.tile = tile; if (v > 2) this.arena.press(nx, ny, 0.45); }
        a.step += v * dt; if (a.step > (huge ? 1.9 : 1.5)) { a.step = 0; if (huge && v > 2) { this.arena.press(nx, ny, 3); F.shake(0.07 * this.near(nx, ny)); F.dust(nx, ny, 4, { color: this.theme.dust, speed: 2.4, size: 0.5, life: 0.5, y: floor }); } else if (v > 4 && !dashing) F.dust(nx - vx * 0.05, ny - vy * 0.05, 1, { color: this.theme.dust, size: 0.3, life: 0.4, y: floor }); }
        this.rings.add(nx, floor, ny, unit * (1 + a.grow * 0.7), huge ? "#ffd23a" : color, p.maxHp > 0 ? clamp(1 - p.hp / p.maxHp) : clamp(p.dmg / 150), id === me, a.aim, state.phase === "lobby" ? 0.6 : 1);
      }
    }
  }

  /** The giant star: a beam shows where it comes down, then it turns above the floor. And the crown of whoever leads. */
  private star: ReturnType<Props["star"]> | null = null; private crownLook: ReturnType<Props["crown"]> | null = null; private starAge = 0; private starRing = 0; private crownPop = 0;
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
    const lead = leaderOf(state, content.modes[state.mode]); if (lead !== this.leader) { this.leader = lead; this.crownPop = 0; }
    const a = lead ? this.actors.get(lead) : undefined, on = !!a?.look.obj.visible && state.players.get(lead)?.fall === 0; if (on && !this.crownLook) { this.crownLook = this.props.crown(); this.scene.add(this.crownLook.obj); }
    if (this.crownLook) { const o = this.crownLook.obj; o.visible = on; if (on && a) { this.crownPop = Math.min(1, this.crownPop + dt * 2.6); const k = this.crownPop, g = k < 1 ? 1 + Math.sin(k * Math.PI) * 0.7 : 1; o.position.set(a.x, (2.2 + (1 - k) * 2) * (1 + a.grow * 0.8) + Math.sin(this.time * 3) * 0.06, a.y); o.rotation.set(0.14, this.time * 1.6, 0); o.scale.setScalar(g * (1 + a.grow * 0.5)); } }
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
    for (const [id, v] of this.bombs) if (!state.bombs.get(id)) { this.drop(v.look); this.dropRing(v.ring); this.bombs.delete(id); }
    for (const [id, b] of state.bombs as Iterable<[string, Bomb]>) {
      let v = this.bombs.get(id);
      const w = content.weapons[b.weapon];
      if (!v) {
        const color = colorOf(state.players.get(b.owner));
        v = { look: this.props.bomb(color, w), ring: new THREE.Mesh(this.ringGeo as THREE.BufferGeometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false })) };
        this.scene.add(v.look.obj, v.ring);
        this.bombs.set(id, v);
      }
      v.look.obj.position.set(b.x, 0, b.y);
      v.look.set(b.z + BOMB_R, b.fuse);
      v.ring.position.set(b.x, 0.07, b.y);
      v.ring.scale.setScalar(w?.blastRadius ?? 1);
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
        v = { look: this.props.make(def), key, x: o.x, y: o.y, age: 0, hp: o.hp, shake: 0, drop: 0 };
        v.look.obj.position.set(o.x, 0, o.y);
        // Slightly turned, so that rows don't look like copies.
        if (def.look !== "pillar") v.look.obj.rotation.y = def.look === "rock" ? o.x * 2.3 + o.y * 1.7 : Math.sin(o.x * 7.1 + o.y * 3.3) * 0.16;
        this.scene.add(v.look.obj);
        this.obstacles.set(id, v);
      }
      v.age += dt;
      if (o.hp < v.hp) { v.hp = o.hp; v.shake = 1; }
      v.shake = Math.max(0, v.shake - dt * 6);
      v.look.obj.position.y = this.arena.heightAt(o.x, o.y);
      v.look.set(Math.min(1, v.age / 0.3), o.hp, v.shake, false);
    }
  }

  /** Particles, freeze, camera and sound for something that just happened. */
  event(f: Fx, state: GameState, content: Content, me: string): void {
    const at = "x" in f ? f : (() => { const a = this.actors.get(f.id); return { x: a?.x ?? 0, y: a?.y ?? 0 }; })(), near = this.near(at.x, at.y), mine = "id" in f && f.id === me, F = this.fx, actor = "id" in f ? this.actors.get(f.id) : undefined, T = this.theme, feel = this.feel;
    switch (f.k) {
      case "shot": {
        const w = content.weapons[f.w], heavy = w ? clamp(Math.sqrt(w.knock * w.pellets), 0.6, 2.4) : 1, color = w?.color ?? "#fff", c = Math.cos(f.a), s = Math.sin(f.a), x = at.x + c * 1.15, y = at.y + s * 1.15;
        if (actor) { actor.kick = 1; actor.look.act("shot"); }
        if (near <= 0) break;
        F.glow(x, 0.8, y, 0.75 + heavy * 0.55, color, 0.09, 2.4); F.star(x, 0.8, y, 0.3 + heavy * 0.24, color, 0.07); F.sparks(x, 0.75, y, 2 + heavy * 2.5, color, { a: f.a, cone: 0.8, speed: 9, up: 2, life: 0.18, size: 0.045 });
        if (heavy > 1.2) F.smoke(x, 0.75, y, 2, "#e7e2ee", { a: f.a, cone: 0.7, speed: 2.6, up: 0.8, size: 0.42, life: 0.4, alpha: 0.6 });
        if (mine) { F.shake(0.05 * heavy); feel.kick(-c, -s, 0.035 * heavy); }
        play("shot", mine ? 1 : near * 0.6, heavy, w); break;
      }
      case "hit": {
        const p = clamp(f.power / 8), by = f.by === me && !mine, color = colorOf(state.players.get(f.id)), c = Math.cos(f.a), s = Math.sin(f.a);
        if (actor) { actor.flash = 1; if (f.power > 0.8) actor.look.act("hit"); }
        if (near > 0) {
          const x = at.x - c * 0.35, y = at.y - s * 0.35; F.sparks(x, 0.8, y, 4 + p * 26, "#fff0b0", { a: f.a, cone: 1.3 + p, speed: 6 + p * 9, up: 3 + p * 3, life: 0.3 + p * 0.25, size: 0.04 + p * 0.03 });
          if (f.power > 1.2) { this.hits.add(x, 0.9, y, 1 + p * 2, color, 0.17 + p * 0.13); F.glow(x, 0.8, y, 1.4 + p * 3.2, color, 0.16 + p * 0.15, 1.8); F.burst(x, 0.8, y, 4 + p * 14, color, { a: f.a, cone: 1.6, speed: 6 + p * 7, up: 5, size: 0.2, glow: 1.2 }); }
          if (f.power > 3) { F.ring(at.x, at.y, 1.5 + p * 2.2, "#ffffff", 0.3); this.arena.press(at.x, at.y, 1.5 + p * 4); F.dust(at.x, at.y, 5, { color: T.dust, a: f.a + Math.PI, cone: 2, speed: 3.5, size: 0.6 }); }
        }
        if (mine || by) { if (f.power > 1.2) feel.hit(0.025 + p * 0.1); feel.kick(c, s, (mine ? 0.1 : 0.05) + p * 0.42); if (p > 0.45) feel.punch(p * 0.6); F.shake(mine ? 0.12 + p * 0.5 : p * 0.3); }
        else if (p > 0.5) F.shake(p * 0.18 * near);
        play("hit", mine || by ? 1 : near * 0.6, f.power); break;
      }
      case "boom": {
        this.fire.add(at.x, 0.5, at.y, f.r * 0.8, "#ff9a2e"); F.glow(at.x, 0.8, at.y, f.r * 2.4, "#ffb14a", 0.32, 2.2); this.hits.add(at.x, 0.8, at.y, f.r * 1.35, "#ff8a1e", 0.16); F.ring(at.x, at.y, f.r * 1.4, "#fff0d0", 0.42, 0.06, 1.6); F.sparks(at.x, 0.5, at.y, 26, "#ffc861", { speed: f.r * 4.8, up: f.r * 3.8, life: 0.7, size: 0.065, glow: 3 }); F.dust(at.x, at.y, 9, { color: T.dust, speed: f.r * 3, size: 0.8 }); this.arena.wave(at.x, at.y, f.r * 2.6, 3.4); this.chunks.add(at.x, 0.2, at.y, 7, T.rock[1], { size: 0.3, speed: 6.5, up: 8, spread: 0.8 }); F.shake(0.4 * near); if (near > 0.5) feel.punch(0.25 * near); play("boom", near, f.r / 2.6); break;
      }
      case "chip": F.sparks(at.x, 0.7, at.y, 5, "#ffe9b8", { a: f.a + Math.PI, cone: 1.8, speed: 5, life: 0.25 }); F.burst(at.x, 0.6, at.y, 2, "#e8ecf8", { speed: 3, size: 0.1, life: 0.3 }); play("chip", near); break;
      case "wall": F.dust(at.x, at.y, 5, { color: T.dust, speed: 2.4 }); this.arena.press(at.x, at.y, 2); play("wall", near); break;
      case "break": F.glow(at.x, 0.7, at.y, 2.2, "#cfe4ff", 0.2); this.chunks.add(at.x, 0.4, at.y, 8, "#5a6190", { size: 0.24, speed: 5, up: 6, spread: 0.9 }); F.sparks(at.x, 0.7, at.y, 14, "#cfe4ff", { speed: 7, up: 5 }); play("break", near); break;
      case "smash": {
        const o = content.obstacles[f.kind], h = o?.height ?? 1, wood = o?.look === "crate"; this.chunks.add(at.x, h * 0.3, at.y, wood ? 11 : 9, o?.color ?? "#cfd6ea", { size: wood ? 0.3 : 0.36, long: wood ? 3 : undefined, speed: 6, up: 8, spread: 0.6 });
        F.smoke(at.x, h * 0.4, at.y, 6, wood ? "#e2c79c" : T.dust, { speed: 2.4, up: 1.4, size: 0.9, life: 0.7 }); F.burst(at.x, h * 0.5, at.y, 10, o?.color ?? "#cfd6ea", { speed: 6, up: 6, size: 0.18, life: 0.6 }); this.arena.press(at.x, at.y, 2.5); F.shake(0.2 * near); play("smash", near); break;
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
        play("smash", mine || f.by === me ? 0.8 : near * 0.6); if (f.by === me && !mine) play("ko"); break;
      }
      case "star": F.flash(f.x, f.y, 2.4, "#ffd84a", 0.5); play("win", 0.35); break;
      case "giant": {
        F.glow(at.x, 1, at.y, 6, "#ffc23a", 0.5, 2.6); this.hits.add(at.x, 1, at.y, 3.4, "#ffb52e", 0.34); F.ring(at.x, at.y, 4.6, "#ffd84a", 0.55); F.confetti(at.x, 1, at.y, 24, { up: 9, speed: 5, colors: ["#ffd84a", "#ffffff", "#ff9a2e"] }); this.arena.wave(at.x, at.y, 6, 4);
        F.shake(0.4 * Math.max(near, mine ? 1 : 0)); if (mine) { feel.hit(0.14); feel.punch(0.9); } play("win", 0.8); play("boom", 0.6 * near, 0.6); break;
      }
      case "stomp": F.ring(at.x, at.y, 3.8, "#ffd84a", 0.4); F.dust(at.x, at.y, 14, { color: T.dust, speed: 7, size: 0.75 }); this.arena.wave(at.x, at.y, 5.5, 4); this.chunks.add(at.x, 0.2, at.y, 7, T.rock[1], { size: 0.3, speed: 5, up: 7, spread: 0.9 }); F.shake(0.38 * near); play("boom", 0.55 * near, 0.5); break;
      case "bonus": if (mine) play("ko", 0.7); break;
      case "fall": {
        // First you hang there for a moment. Then a pillar of light comes out of the deep.
        const color = colorOf(state.players.get(f.id)), by = f.by === me && !mine; play("fall", mine ? 1 : near);
        if (by) { feel.hit(0.09); feel.punch(0.7); }
        if (near > 0 || mine) this.after(0.5, () => { const x = actor?.x ?? at.x, y = actor?.y ?? at.y; this.beams.add(x, y, color, 1.35, 0.75, -13); F.glow(x, 0, y, 5.5, color, 0.4, 2); F.ring(x, y, 4.2, color, 0.55, -0.4, 1.8); F.sparks(x, -1, y, 34, color, { speed: 7, up: 22, life: 0.9, size: 0.07, glow: 3 }); F.confetti(x, 0.5, y, 26, { up: 13, speed: 4, colors: [color, "#ffffff", color, "#ffe27a"] }); this.arena.wave(x, y, 6, 2.6); F.shake(mine ? 0.35 : 0.42 * Math.max(near, by ? 0.7 : 0)); play("boom", Math.max(near, by || mine ? 0.9 : 0) * 0.7, 0.7); });
        if (by) play("ko"); break;
      }
    }
  }
}
