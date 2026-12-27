import * as THREE from "three";
import type { Content } from "../spec.ts";
import { gridOf, wallBetween, type Grid } from "../grid.ts";
import { TILE, type Barrier, type Bomb, type Bullet, type Fx, type GameState, type Obstacle, type Player } from "../schema.ts";
import { play } from "../../../core/client/audio.ts";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import type { Body, BombLook, Look, Shot, Style, WallLook } from "./look.ts";
import { software } from "../../../core/client/device.ts";
import { ModernLook } from "./modern.ts";
import { RetroLook } from "./retro.ts";
import { BOMB_R } from "../config.ts";

interface Ghost { ok: boolean; ready: boolean }
export type WallGhost = Ghost & { x: number; y: number; a: number; len: number };
export type DashGhost = Ghost & { from: { x: number; y: number }; to: { x: number; y: number } };

interface Actor { look: Body; key: string; aim: number; flash: number; kick: number; x: number; y: number; alive: boolean }

/** Decides what is where. The current Look decides how it is drawn. It only reads game state and never changes it. */
export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  style: Style = "modern";
  look!: Look;
  private mobile = false;
  /** Enemies behind a wall, in modes where you only see what is in view. */
  readonly hidden = new Set<string>();
  private seen: Uint8Array | null = null;
  private lookAgain = 0;
  /** How far the level reaches from the middle. */
  private size = { x: 0, y: 0 };
  private sizeKey = "";
  private grid: Grid = gridOf(undefined);
  /** 0 is best, 3 is fastest. Drops by itself when this device cannot keep up. */
  quality = 0;
  private gaps: number[] = [];
  private span = 0;
  /** The quality each look ended up at, so switching back does not start over. */
  private best: Record<Style, number> = { modern: 0, retro: 0 };
  private refresh = 1000;
  private actors = new Map<string, Actor>();
  private bullets = new Map<string, { look: Shot; b: Bullet; age: number }>();
  private bombs = new Map<string, { look: BombLook; ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> }>();
  private walls = new Map<string, { look: WallLook; age: number; hp: number; shake: number }>();
  private obstacles = new Map<string, { look: WallLook; key: string; x: number; y: number; age: number; hp: number; shake: number; drop: number }>();
  private focus = new THREE.Vector3();
  private levelKey = "";
  private floor = "#8fa8c8";
  private box = new THREE.BoxGeometry(1, 1, 1);
  private ringGeo = new THREE.RingGeometry(0.95, 1, 48).rotateX(-Math.PI / 2);
  private selfRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.75, depthWrite: false }));
  private marker = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.9, depthWrite: false }));
  private wallGhost = new THREE.Mesh(this.box, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
  private dashMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  private dashPath = new THREE.Mesh(this.box, this.dashMat);
  private ray = new THREE.Raycaster();
  private aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.5);
  private hitPoint = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, style: Style) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !software });
    this.scene.add(this.selfRing, this.marker, this.wallGhost, this.dashPath);
    this.setGhosts(null, null);
    this.marker.visible = false;
    this.setStyle(style);
    addEventListener("resize", () => this.look.resize(this.mobile, this.quality));
  }

  get camera() { return this.look.camera; }
  get fx() { return this.look.fx; }

  /** Swaps the whole look. Everything on screen is rebuilt from the game state on the next frame. */
  setStyle(style: Style): void {
    if (this.look) {
      for (const a of this.actors.values()) this.drop(a.look);
      for (const v of this.bullets.values()) this.drop(v.look);
      for (const v of this.bombs.values()) { this.drop(v.look); this.dropRing(v.ring); }
      for (const v of [...this.walls.values(), ...this.obstacles.values()]) this.drop(v.look);
      for (const m of [this.actors, this.bullets, this.bombs, this.walls, this.obstacles]) m.clear();
      this.look.dispose();
    }
    this.style = style;
    this.quality = this.best[style];
    this.gaps = [];
    this.span = 0;
    this.levelKey = "";
    this.look = style === "retro" ? new RetroLook(this.renderer, this.scene) : new ModernLook(this.renderer, this.scene);
    this.look.arena.onDrop = (x, y) => this.fx.burst(x, -0.4, y, 5, this.floor, { speed: 3, up: 1, size: 0.22 });
    this.look.resize(this.mobile, this.quality);
  }
  private drop(v: { obj: THREE.Object3D; dispose(): void }): void { this.scene.remove(v.obj); v.dispose(); }
  private dropRing(r: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>): void { this.scene.remove(r); r.material.dispose(); }

  /** Call every frame with the milliseconds since the last one. Lowers the quality when frames keep coming late. */
  pace(ms: number): void {
    // A very long gap means the tab was hidden or something else blocked the browser.
    if (ms > 1000 || document.hidden) { this.gaps = []; this.span = 0; return; }
    this.gaps.push(ms);
    this.span += ms;
    // Judge after 120 frames, or sooner when they are so slow that waiting for 120 would take long.
    if (this.gaps.length < 120 && (this.span < 1500 || this.gaps.length < 5)) return;
    const s = this.gaps.sort((a, b) => a - b), usual = s[s.length >> 1];
    // The faster frames show how quickly this screen can refresh.
    this.refresh = Math.min(this.refresh, Math.max(4, s[s.length >> 2]));
    this.gaps = [];
    this.span = 0;
    if (this.quality < 3 && (usual > 19 || (!software && usual > 9 && usual > this.refresh * 1.45))) { this.quality++; this.best[this.style] = this.quality; this.look.resize(this.mobile, this.quality); }
  }

  /** Lighter rendering for phones. */
  setMobile(on: boolean): void { this.mobile = on; this.look.resize(on, this.quality); }

  /** Shows where a dragged bomb would land. */
  setTarget(at: { x: number; y: number } | null, radius: number): void {
    this.marker.visible = !!at;
    if (at) { this.marker.position.set(at.x, 0.06, at.y); this.marker.scale.setScalar(radius); }
  }

  /** See-through previews of a wall, and of a dash as a line with its direction and distance. Red means it will not work or you would fall. */
  setGhosts(wall: WallGhost | null, dash: DashGhost | null): void {
    const paint = (m: THREE.MeshBasicMaterial, g: Ghost) => { m.color.set(g.ok ? "#ffffff" : "#ff3b3b"); m.opacity = g.ready ? 0.75 : 0.35; };
    this.wallGhost.visible = !!wall;
    if (wall) {
      paint(this.wallGhost.material, wall);
      this.wallGhost.position.set(wall.x, 0.575, wall.y);
      this.wallGhost.rotation.y = -wall.a;
      this.wallGhost.scale.set(0.4, 1.15, wall.len);
    }
    this.dashPath.visible = !!dash;
    if (dash) {
      const { from, to } = dash, dx = to.x - from.x, dy = to.y - from.y;
      paint(this.dashMat, dash);
      this.dashPath.position.set(from.x + dx / 2, 0.05, from.y + dy / 2);
      this.dashPath.rotation.y = -Math.atan2(dy, dx);
      this.dashPath.scale.set(Math.max(0.01, Math.hypot(dx, dy)), 0.04, 0.3);
    }
  }

  /** The point on the play field under the cursor. */
  pointAt(ndcX: number, ndcY: number): { x: number; y: number } {
    this.ray.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    this.ray.ray.intersectPlane(this.aimPlane, this.hitPoint);
    return { x: this.hitPoint.x, y: this.hitPoint.z };
  }
  toScreen(x: number, h: number, y: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, h, y).project(this.camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }

  update(state: GameState, content: Content, me: string, pos: (p: Player) => { x: number; y: number; aim: number }, aimAt: { x: number; y: number }, dt: number, overview = false): void {
    const V = content.view.main, level = content.levels[state.level], key = `${level?.floorColor}|${level?.skyColor}|${level?.wallColor}`;
    if (level && key !== this.levelKey) { this.levelKey = key; this.floor = level.floorColor; this.look.level(level); }
    const sizeKey = [state.level, level?.map, level?.seed, level?.rings].join();
    if (sizeKey !== this.sizeKey) {
      this.sizeKey = sizeKey;
      this.size = { x: 0, y: 0 };
      gridOf(level).tiles.forEach((t, i) => { if (state.tiles[i] !== TILE.GONE) this.size = { x: Math.max(this.size.x, Math.abs(t.x)), y: Math.max(this.size.y, Math.abs(t.y)) }; });
    }
    this.fx.amount = V.particles;
    this.grid = gridOf(level);
    this.lookAround(state, content, me, pos, dt);
    this.look.arena.update(this.grid, state.tiles as unknown as ArrayLike<number>, dt);
    this.drawPlayers(state, content, me, pos, dt);
    this.drawBullets(state, content, dt);
    this.drawBombs(state, content);
    this.drawWalls(state, dt);
    this.drawObstacles(state, content, dt);
    this.fx.update(dt);

    // Camera
    const self = state.players.get(me), aspect = innerWidth / Math.max(1, innerHeight);
    let fx = 0, fy = 0;
    // On upright phones, move back so that the view is still wide enough.
    const wide = Math.min(1.7, Math.max(1, 1.05 / aspect));
    let height = V.height * wide;
    if (overview) {
      // Fit the whole level between the menu panels.
      let r = 4;
      this.grid.tiles.forEach((t, i) => { if (state.tiles[i] !== TILE.GONE) r = Math.max(r, Math.hypot(t.x, t.y) + 1); });
      const middle = innerWidth <= 860 ? 1 : Math.max(0.3, (innerWidth - 640) / innerWidth);
      height = r * Math.min(5, Math.max(2.7, 2.35 / (aspect * middle)));
    } else if (self?.ghost || (self?.alive && self.fall === 0)) {
      const p = pos(self), dx = aimAt.x - p.x, dy = aimAt.y - p.y, d = Math.hypot(dx, dy) || 1, r = Math.min(d, 16) * V.lookAhead;
      fx = p.x + (dx / d) * r; fy = p.y + (dy / d) * r;
    } else if (self && !self.alive && self.maxHp > 0) { fx = this.focus.x; fy = this.focus.z; height *= 1.15; }
    else if (self && !self.alive) height *= 1.25;
    else { fx = this.focus.x; fy = this.focus.z; }
    if (!overview && this.grid.kind === "square") {
      // Close to the outer walls, show the level rather than what is around it.
      const halfY = height * 0.45, halfX = halfY * aspect, stay = (v: number, size: number, half: number) => { const most = Math.max(0, size + 2.5 - half); return Math.max(-most, Math.min(most, v)); };
      fx = stay(fx, this.size.x, halfX); fy = stay(fy, this.size.y, halfY);
    }
    const k = 1 - Math.exp(-V.follow * (overview ? 0.35 : self?.alive ? 1 : self?.ghost ? 0.5 : 0.25) * dt);
    this.focus.x += (fx - this.focus.x) * k;
    this.focus.z += (fy - this.focus.z) * k;
    this.focus.y += (height - this.focus.y) * k;
    const shake = this.fx.trauma ** 2 * 0.8 * V.shake, t = performance.now() / 1000;
    this.look.aim(this.focus.x + Math.sin(t * 61) * shake, this.focus.z + Math.cos(t * 53) * shake, this.focus.y, V.tilt * (this.focus.y / V.height));
    this.look.render(dt);
  }

  /** Works out what you and your teammates can see. Whoever is watching sees everything. */
  private lookAround(state: GameState, content: Content, me: string, pos: (p: Player) => { x: number; y: number }, dt: number): void {
    this.hidden.clear();
    const mode = content.modes[state.mode], self = state.players.get(me), tiles = state.tiles as unknown as ArrayLike<number>, team = mode?.teams >= 2;
    const eyes = [...state.players.values()].filter((p) => p.alive && p.fall === 0 && (p === self || (team && p.team === self?.team))).map(pos);
    if (!mode?.sight || !self?.inGame || !eyes.length || state.phase === "lobby" || state.phase === "results") { this.seen = null; this.lookAgain = 0; return this.look.arena.setSeen(null); }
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
    this.look.arena.setSeen(this.seen);
  }

  private drawPlayers(state: GameState, content: Content, me: string, pos: (p: Player) => { x: number; y: number; aim: number }, dt: number): void {
    this.selfRing.visible = false;
    for (const [id, a] of this.actors) if (!state.players.has(id)) { this.drop(a.look); this.actors.delete(id); }
    for (const [id, p] of state.players) {
      let a = this.actors.get(id);
      const skin = skinOf(content, p), key = colorOf(p) + (p.ghost ? "ghost" : JSON.stringify(skin));
      if (a?.key !== key) {
        if (a) this.drop(a.look);
        a = { look: p.ghost ? this.look.ghost(colorOf(p), id === me) : this.look.body(colorOf(p), skin), key, aim: a?.aim ?? p.aim, flash: 0, kick: 0, x: a?.x ?? p.x, y: a?.y ?? p.y, alive: a?.alive ?? false };
        this.scene.add(a.look.obj);
        this.actors.set(id, a);
      }
      a.look.obj.visible = (p.alive || p.ghost) && !this.hidden.has(id);
      const spawned = p.alive && !a.alive;
      a.alive = p.alive;
      if (!p.alive && !p.ghost) continue;
      const at = pos(p);
      if (spawned) { a.look.act("spawn"); a.x = at.x; a.y = at.y; }
      const vx = (at.x - a.x) / Math.max(dt, 1e-3), vy = (at.y - a.y) / Math.max(dt, 1e-3);
      a.x = at.x; a.y = at.y;
      let turn = at.aim - a.aim;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      a.aim += id === me ? turn : turn * Math.min(1, dt * 18);
      a.flash = Math.max(p.shield > 0 ? 0.35 + 0.25 * Math.sin(performance.now() / 70) : 0, a.flash - dt * 6);
      a.kick += (0 - a.kick) * Math.min(1, dt * 16);

      const size = content.world.main.playerRadius / 0.5, dashing = p.dashT > 0;
      a.look.obj.position.set(at.x, 0, at.y);
      a.look.pose({
        dt, vx, vy, aim: a.aim, dashing, dashDir: Math.atan2(p.dashY, p.dashX), fall: p.fall, flash: a.flash, kick: a.kick, size,
        reloading: (p.a?.reload ?? 0) > 0, cheer: state.phase === "results", weapon: content.weapons[p.a?.weapon ?? ""],
      });
      if (dashing && a.look.obj.visible && Math.random() < dt * 70) this.fx.burst(at.x, 0.5, at.y, 1, colorOf(p), { speed: 0.5, up: 0.5, size: 0.4, life: 0.35, gravity: 0 });
      if (id === me && p.fall === 0) {
        this.selfRing.visible = true;
        this.selfRing.position.set(at.x, 0.03, at.y);
        this.selfRing.scale.setScalar(size);
      }
    }
  }

  private drawBullets(state: GameState, content: Content, dt: number): void {
    for (const [id, v] of this.bullets) if (!state.bullets.get(id)) { this.drop(v.look); this.bullets.delete(id); }
    for (const [id, b] of state.bullets) {
      let v = this.bullets.get(id);
      if (!v) {
        v = { look: this.look.shot(content.weapons[b.weapon], b.vx, b.vy), b, age: 0 };
        this.scene.add(v.look.obj);
        this.bullets.set(id, v);
      } else v.age += dt;
      v.look.obj.visible = v.age > 0;
      v.look.obj.position.set(b.x + b.vx * v.age, 0.62, b.y + b.vy * v.age);
    }
  }

  private drawBombs(state: GameState, content: Content): void {
    for (const [id, v] of this.bombs) if (!state.bombs.get(id)) { this.drop(v.look); this.dropRing(v.ring); this.bombs.delete(id); }
    for (const [id, b] of state.bombs as Iterable<[string, Bomb]>) {
      let v = this.bombs.get(id);
      const w = content.weapons[b.weapon];
      if (!v) {
        const color = colorOf(state.players.get(b.owner));
        v = { look: this.look.bomb(color, w), ring: new THREE.Mesh(this.ringGeo as THREE.BufferGeometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false })) };
        this.scene.add(v.look.obj, v.ring);
        this.bombs.set(id, v);
      }
      v.look.obj.position.set(b.x, 0, b.y);
      v.look.set(b.z + BOMB_R, b.fuse);
      v.ring.position.set(b.x, 0.04, b.y);
      v.ring.scale.setScalar(w?.blastRadius ?? 1);
    }
  }

  private drawWalls(state: GameState, dt: number): void {
    for (const [id, v] of this.walls) if (!state.barriers.get(id)) { this.drop(v.look); this.walls.delete(id); }
    for (const [id, b] of state.barriers as Iterable<[string, Barrier]>) {
      let v = this.walls.get(id);
      if (!v) {
        v = { look: this.look.wall(colorOf(state.players.get(b.owner)), b.len), age: 0, hp: b.hp, shake: 0 };
        v.look.obj.position.set(b.x, 0, b.y);
        v.look.obj.rotation.y = -b.a;
        this.scene.add(v.look.obj);
        this.walls.set(id, v);
      }
      v.age += dt;
      if (b.hp < v.hp) { v.hp = b.hp; v.shake = 1; }
      v.shake = Math.max(0, v.shake - dt * 7);
      v.look.set(Math.min(1, v.age / 0.12), Math.max(0, b.hp / b.maxHp), v.shake, b.life < 1.5 && Math.sin(b.life * 18) > 0);
    }
  }

  private drawObstacles(state: GameState, content: Content, dt: number): void {
    for (const [id, v] of this.obstacles) {
      if (state.obstacles.get(id)) continue;
      // Without floor it falls, otherwise it was broken or the level changed.
      if (state.tiles[this.grid.at(v.x, v.y)] === TILE.GONE && v.drop < 0.9) { v.drop += dt; v.look.obj.position.y = -14 * v.drop * v.drop; continue; }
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
        v = { look: this.look.obstacle(def), key, x: o.x, y: o.y, age: 0, hp: o.hp, shake: 0, drop: 0 };
        v.look.obj.position.set(o.x, 0, o.y);
        // Slightly turned, so that rows don't look like copies. The retro look draws its own angle.
        if (this.style === "modern" && def.look !== "pillar") v.look.obj.rotation.y = def.look === "rock" ? o.x * 2.3 + o.y * 1.7 : Math.sin(o.x * 7.1 + o.y * 3.3) * 0.16;
        this.scene.add(v.look.obj);
        this.obstacles.set(id, v);
      }
      v.age += dt;
      if (o.hp < v.hp) { v.hp = o.hp; v.shake = 1; }
      v.shake = Math.max(0, v.shake - dt * 6);
      v.look.set(Math.min(1, v.age / 0.18), o.hp, v.shake, false);
    }
  }

  /** Particles, shake and sound for a one-shot event. */
  event(f: Fx, state: GameState, content: Content, me: string): void {
    const at = "x" in f ? f : (() => { const a = this.actors.get(f.id); return { x: a?.x ?? 0, y: a?.y ?? 0 }; })();
    const near = Math.max(0, 1 - Math.hypot(at.x - this.focus.x, at.y - this.focus.z) / 26);
    const mine = "id" in f && f.id === me, F = this.fx, actor = "id" in f ? this.actors.get(f.id) : undefined;
    switch (f.k) {
      case "shot": {
        const w = content.weapons[f.w], heavy = w ? Math.max(0.6, Math.sqrt(w.knock * w.pellets)) : 1;
        if (actor) { actor.kick = 1; actor.look.act("shot"); }
        F.burst(at.x + Math.cos(f.a) * 0.95, 0.62, at.y + Math.sin(f.a) * 0.95, 3 * heavy, w?.color ?? "#fff", { a: f.a, cone: 0.9, speed: 7, up: 1.5, life: 0.16, size: 0.15 });
        if (mine) F.shake(0.08 * heavy);
        play("shot", mine ? 1 : near * 0.6, heavy, w);
        break;
      }
      case "hit": {
        if (actor) { actor.flash = 1; if (f.power > 0.8) actor.look.act("hit"); }
        F.burst(at.x, 0.7, at.y, 4 + f.power * 3, colorOf(state.players.get(f.id)), { a: f.a, cone: 1.6, speed: 5 + f.power * 2 });
        if (mine) F.shake(Math.min(0.7, 0.12 + f.power * 0.09));
        else if (f.by === me) F.shake(Math.min(0.35, f.power * 0.06));
        play("hit", mine || f.by === me ? 1 : near * 0.6, f.power);
        break;
      }
      case "boom": this.look.boom(at.x, at.y, f.r); F.shake(0.55 * near); play("boom", near, f.r / 2.6); break;
      case "chip": F.burst(at.x, 0.6, at.y, 3, "#e8ecf8", { speed: 3, size: 0.12, life: 0.3 }); play("chip", near); break;
      case "wall": play("wall", near); break;
      case "break": F.burst(at.x, 0.5, at.y, 18, "#cfd6ea", { speed: 5, size: 0.28, life: 0.6 }); play("break", near); break;
      case "smash": {
        const o = content.obstacles[f.kind], h = o?.height ?? 1;
        F.burst(at.x, h * 0.5, at.y, 14, o?.color ?? "#cfd6ea", { speed: 5.5, up: 5, size: 0.36, life: 0.75 });
        F.burst(at.x, h * 0.4, at.y, 10, "#e9dcc4", { speed: 3, up: 3, size: 0.2, life: 0.5 });
        F.shake(0.2 * near);
        play("smash", near);
        break;
      }
      case "fizzle": break;
      case "dash": F.burst(at.x, 0.2, at.y, 8, "#ffffff", { a: f.a + Math.PI, cone: 1, speed: 6, up: 1.5, life: 0.3 }); play("dash", mine ? 1 : near * 0.6); break;
      case "boo": {
        const color = colorOf(state.players.get(f.id));
        actor?.look.act("shot");
        F.flash(f.x, f.y, f.r, color, 0.3);
        for (let i = 0; i < 12; i++) F.burst(f.x, 0.6, f.y, 1, "#ffffff", { a: (i / 12) * Math.PI * 2, cone: 0.2, speed: f.r * 3.5, up: 0.5, size: 0.16, life: 0.35, gravity: 0 });
        for (const id of f.to) { const a = this.actors.get(id); if (a) { a.flash = 1; a.look.act("hit"); } }
        if (f.to.includes(me)) F.shake(0.3);
        play("boo", mine || f.to.includes(me) ? 1 : near * 0.7);
        break;
      }
      case "throw": actor?.look.act("throw"); play("throw", mine ? 1 : near * 0.6); break;
      case "down": {
        const color = colorOf(state.players.get(f.id)), seen = near > 0 && !this.hidden.has(f.id);
        if (seen) {
          F.burst(at.x, 0.7, at.y, 22, color, { a: f.a, cone: 2.4, speed: 8, up: 4, size: 0.3, life: 0.7 });
          F.burst(at.x, 0.6, at.y, 12, "#ffffff", { speed: 4, up: 3, size: 0.16, life: 0.45 });
          F.flash(at.x, at.y, 1.3, color, 0.35);
        }
        if (mine) F.shake(0.6); else if (f.by === me) F.shake(0.25);
        play("smash", mine || f.by === me ? 0.8 : near * 0.6);
        if (f.by === me && !mine) play("ko");
        break;
      }
      case "fall": if (mine) F.shake(0.4); play("fall", mine ? 1 : near); if (f.by === me && !mine) play("ko"); break;
    }
  }
}
