import * as THREE from "three";
import { colorOf } from "../../../core/client/character.ts";
import { Effects } from "../../../core/client/effects.ts";
import { Feel } from "../../../core/client/feel.ts";
import { Studio } from "../../../core/client/studio.ts";
import { countryOf, type Country } from "../country.ts";
import { backNow, into, loop, type Step } from "../approach.ts";
import { better, type Fx, type Player, type TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { openAt } from "./clear.ts";
import { ChaseCamera } from "./camera.ts";
import { CoinRows } from "./coins.ts";
import { Daylight } from "./daylight.ts";
import { Dockhand, Taker, type Sign } from "./dockhand.ts";
import type { Body } from "./flock.ts";
import { Cabin } from "./motor.ts";
import { Rain } from "./rain.ts";
import { Show } from "./show.ts";
import { hearDock, hearProp } from "./sounds.ts";
import { Beacon, Trail, type Dot } from "./trail.ts";
import { Trucks, type Spot } from "./trucks.ts";
import { World, yardColor } from "./world.ts";

export type Pos = (id: string, p: Player) => Spot;
const M = new THREE.Matrix4(), V = new THREE.Vector3(), B = new THREE.Sphere();

export class View {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(62, 1, 0.5, 1600);
  readonly studio: Studio; readonly fx: Effects; readonly feel = new Feel(); readonly trucks = new Trucks(); readonly chase: ChaseCamera;
  country: Country | null = null; world: World | null = null;
  /** The way to go, or null. Set by the page. */
  goal: { depot: number; color: string } | null = null;
  /** Somebody to rob, in practice: the arrows go there. */
  prey: Spot | null = null;
  touch = false;
  /** The bay to back into now, or -1 when there is still some driving to do. */
  backing = -1;
  private plan: { bay: number; way: Step[]; at: number; depot: number } | null = null;
  /** 0 is day and 1 is dark, for lamps and windows. */
  get night(): number { return this.day.night; }
  readonly day: Daylight; private rain = new Rain(); readonly cabin = new Cabin(); private turn = -1; private bodies: Body[] = [];
  private made = ""; private frustum = new THREE.Frustum(); private t = 0; private w = 0; private h = 0;
  private trail = new Trail(); private beacon = new Beacon(); private bay: THREE.Mesh; private bayLook = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, depthWrite: false });
  /** Dust, sparks, headlamps, and what flies off a truck. */
  readonly show: Show;
  private readonly coins = new CoinRows();
  /** Shows you the way in, and what to say. Set by the page. */ readonly dockhand = new Dockhand(); private taker = new Taker(); hand: Sign | null = null;

  /** The TV uses its own framing while keeping the same checks for walls and roofs. */
  constructor(canvas: HTMLCanvasElement, chase = new ChaseCamera()) {
    this.chase = chase;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.studio = new Studio(this.renderer, this.scene, this.camera, "dusk", { look: Daylight.start, grade: { tilt: 0 } }); this.day = new Daylight(this.studio);
    this.fx = new Effects(this.scene); this.show = new Show(this.scene, this.camera, this.fx, this.feel, this.trucks); this.chase.parked = this.trucks.parked;
    this.bay = new THREE.Mesh(new THREE.PlaneGeometry(14, 4.4).rotateX(-Math.PI / 2), this.bayLook); this.bay.visible = false; this.bay.renderOrder = 2;
    this.show.arrivals.onSound = hearDock; this.scene.add(this.dockhand.obj, this.taker.obj, this.coins.many.mesh, this.trucks.obj, this.trail.mesh, this.beacon.mesh, this.bay, this.rain.obj);
  }

  update(state: TruckState, content: Content, me: string, pos: Pos, gas: number, dt: number, wide: boolean): void {
    const level = content.levels[state.level] ?? Object.values(content.levels)[0], key = JSON.stringify(level), VIEW = content.view.main;
    this.studio.pace(dt * 1000);
    dt = this.feel.step(dt); this.t += dt;
    if (key !== this.made) {
      this.made = key; this.world?.dispose();
      this.country = countryOf(level); this.world = new World(this.country, level, this.day.look); this.scene.add(this.world.obj); this.turn = -1; this.world.flock.onHit = (kind, x, y, mine) => this.bump(kind, x, y, mine); this.chase.cut();
    }
    const C = this.country!;
    const mode = content.modes[state.mode], rest = state.stage === "rest" ? 1 - state.clock / Math.max(1, mode?.rest ?? 9) : 0;
    this.day.update(state.weather, state.stage === "shift" ? 1 - state.clock / Math.max(1, mode?.shift ?? 120) : 1, state.next, Math.max(0, Math.min(1, rest)), dt);
    if (this.turn !== this.day.turn) { this.turn = this.day.turn; this.world!.light(this.day.look, this.day.night, this.day.wet); }
    if (this.w !== innerWidth || this.h !== innerHeight) { this.w = innerWidth; this.h = innerHeight; this.camera.aspect = this.w / Math.max(1, this.h); this.camera.updateProjectionMatrix(); this.studio.resize(this.w, this.h, this.touch); }
    const p = state.players.get(me), s = p?.inGame ? pos(me, p) : null;
    const shop = state.stage === "rest" && state.phase === "playing" && !wide && (mode?.rest ?? 9) - state.clock > 1.4; if (!shop) this.chase.level(this.camera);
    if (s && p && shop) this.chase.shop(this.camera, C, s, this.t);
    else if (s && p && !wide) this.chase.update(this.camera, C, s, { tow: !!p.tow, gas, near: VIEW.near, fov: VIEW.fov, came: this.show.arrivals.mine, tall: this.trucks.tall(state, p), yard: !!this.goal && !!p.tow && (!!this.plan || this.backing >= 0) && C.ground(s.x, s.y).depot === this.goal.depot }, dt);
    else if (state.phase === "results" && this.winner(state)) { const [id, w] = this.winner(state)!; if (!this.over) { this.over = this.t; this.show.crown(id); } this.chase.hail(this.camera, C, pos(id, w), !!w.tow, this.t - this.over); }
    else { const d = C.depots[0], at = s ?? { x: d?.x ?? C.w / 2, y: d?.y ?? C.d / 2 }; this.chase.tour(this.camera, C, at.x, at.y, this.t, 24, 10); }
    if (state.phase !== "results") this.over = 0;
    const roof = this.chase.door; openAt(roof.x, roof.h, roof.y, s && !wide && !shop ? roof.k : 0);
    this.feel.aim(this.camera);
    const q = this.fx.trauma * VIEW.shake; if (q > 0) { this.camera.position.x += Math.sin(this.t * 27) * q * q * 0.26; this.camera.position.y += Math.sin(this.t * 23 + 1) * q * q * 0.2; }
    this.camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(M.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    const seen = (x: number, y: number, r: number) => { B.center.set(x, C.height(x, y) + 2, y); B.radius = r; return this.frustum.intersectsSphere(B) && Math.hypot(x - this.camera.position.x, y - this.camera.position.z) < 420; };
    this.trucks.touch = this.touch; this.trucks.after = (dt, seen) => this.show.arrivals.update(state, C, this.fx, this.show.debris, this.feel, dt, seen); this.trucks.update(state, content, C, pos, dt, seen); this.cabin.flash ??= () => this.rain.flash; this.cabin.update(state, content, C, this.trucks, this.camera, me, dt);
    this.road(C, s, p, state); if (state.stage === "rest") this.bay.visible = this.trail.mesh.visible = this.beacon.mesh.visible = false; this.dockhand.update(this.goal && p?.tow ? this.hand ?? (this.plan ? { depot: this.goal.depot, bay: this.plan.bay, what: "come", way: 0 } : null) : null, C, content, dt); this.taker.update(content, dt); this.show.night = this.trucks.night = this.day.night; this.show.wet = this.trucks.wet = this.day.wet; this.show.update(state, content, C, pos, me, dt); this.fx.update(dt);
    const f = s ?? { x: this.camera.position.x, y: this.camera.position.z };
    this.beside(state, C, pos, me, f, dt); this.coins.update(state, C, f.x, f.y, this.t);
    // Shadows mostly in front of you, because that is where you look.
    const ahead = s ? 14 * (1 - this.chase.above) : 0, lx = f.x + (s ? Math.cos(s.dir) * ahead : 0), ly = f.y + (s ? Math.sin(s.dir) * ahead : 0);
    this.studio.look(lx, C.height(f.x, f.y), ly, 40);
    this.studio.render(dt);
  }

  /** Since when it is over, and who the last picture is about. */ private over = 0;
  private winner(state: TruckState): [string, Player] | undefined { return [...state.players].filter(([, p]) => p.inGame).sort((a, b) => better(a[1], b[1]))[0]; }
  /** How long the end still belongs to the truck of whoever won. An evening of several games goes on sooner. */ get hailing(): boolean { return this.over > 0 && this.t - this.over < (document.body.classList.contains("round") ? 1.4 : 2.3); }

  /** Everything beside the road, the rain, and lightning. Trucks and trailers knock things over. */
  private beside(state: TruckState, C: Country, pos: Pos, me: string, f: { x: number; y: number }, dt: number): void {
    const B = this.bodies; B.length = 0;
    for (const [id, p] of state.players) {
      if (!p.inGame || p.back > 0) continue;
      const s = pos(id, p), vx = Math.cos(s.dir) * s.v, vy = Math.sin(s.dir) * s.v, mine = id === me; B.push({ x: s.x + Math.cos(s.dir) * 2, y: s.y + Math.sin(s.dir) * 2, r: 1.5, vx, vy, mine }, { x: s.x - Math.cos(s.dir), y: s.y - Math.sin(s.dir), r: 1.5, vx, vy, mine });
      if (p.tow) for (const back of [3, 6, 9]) B.push({ x: s.x - Math.cos(s.tail) * back, y: s.y - Math.sin(s.tail) * back, r: 1.5, vx: Math.cos(s.tail) * s.v, vy: Math.sin(s.tail) * s.v, mine });
    }
    this.world!.update(this.camera.position, this.frustum, f, B, state.cams, (id) => { const q = state.players.get(id); return q ? colorOf(q) : "#8d92a8"; }, dt);
    this.rain.update(this.camera.position, this.day.wet, state.wind, C.height(f.x, f.y), dt);
    this.studio.film.grade.exposure = this.day.exposure * (1 + this.rain.flash * 0.7);
  }
  private bump(kind: string, x: number, y: number, mine: boolean): void {
    const near = Math.max(0, 1 - Math.hypot(x - this.camera.position.x, y - this.camera.position.z) / 90); if (near <= 0) return;
    if (mine && kind !== "tree" && kind !== "cow" && kind !== "sheep") this.feel.punch(0.12);
    hearProp(kind, near * (mine ? 1 : 0.5));
  }

  /** Arrows on the road to where you have to go. In the yard they go around until your tail is in front of a bay, and then backwards into it. */
  private road(C: Country, s: Spot | null, p: Player | undefined, state: TruckState): void {
    this.bay.visible = this.trail.mesh.visible = this.beacon.mesh.visible = false;
    const goal = this.goal;
    if (!s || !goal || !p?.tow) { this.plan = null; this.backing = -1; }
    if (s && this.prey && !(this.show.arrivals.mine >= 0 && this.show.arrivals.mine < 1.2)) { this.hunt(C, s, this.prey); return; }
    // First look at what you brought.
    if (s && goal && !(this.show.arrivals.mine >= 0 && this.show.arrivals.mine < 1.2 && !p?.tow)) {
      const D = C.depots[goal.depot], away = Math.hypot(D.x - s.x, D.y - s.y), yard = !!p?.tow && (away < 44 || (away < 62 && (!!this.plan || this.backing >= 0 || C.guide(s.x, s.y, s.dir, goal.depot, 1).left < 60)));
      if (yard) this.inYard(C, s, p!, state, goal.depot); else {
        this.plan = null; this.backing = -1; this.beacon.set(C, goal.depot, goal.color, s);
        const c = Math.cos(s.dir), z = Math.sin(s.dir), g = C.guide(s.x, s.y, s.dir, goal.depot, 14, 0), T = this.trail; T.begin();
        // The wrong way: first the way around, to the side where the road is.
        if (g.dx * c + g.dy * z < -0.3 && Math.abs(s.v) < 14) {
          const side = Math.sign((g.x - s.x) * -z + (g.y - s.y) * c) || 1, R = 8, dot: Dot = { x: 0, y: 0, dx: 0, dy: 0 };
          for (let i = 0; i <= 26; i++) { const a = Math.min(Math.PI, Math.max(0, (i - 3) / 14) * Math.PI), on = i < 3 ? i * 1.6 - 5 : i > 17 ? -(i - 17) * 2 : 0, u = 9 + Math.sin(a) * R + on, v = side * (1 - Math.cos(a)) * R, h = side * a, dc = Math.cos(h), ds = Math.sin(h); dot.x = s.x + c * u - z * v; dot.y = s.y + z * u + c * v; dot.dx = c * dc - z * ds; dot.dy = z * dc + c * ds; T.put(C, dot, 2.6); }
          T.end("#ffe14a", 2.6, 9, 1, this.t * 9);
        } else {
          const way: Dot[] = []; for (let i = 0; i < 36; i++) { const q = C.guide(s.x, s.y, s.dir, goal.depot, 7 + i * 2.6, 0); if (q.left <= 0 || (i > 2 && Math.hypot(q.x - D.x, q.y - D.y) < 20)) break; way.push(q); }
          T.bend(C, way, 2.9);
          T.end("#ffe14a", 2.9, 13, 0, this.t * 10);
        }
      }
    }
  }
  /** Arrows to somebody you can rob, that end next to the trailer. */
  private hunt(C: Country, s: Spot, q: Spot): void {
    const c = Math.cos(q.dir), z = Math.sin(q.dir), side = Math.sign((s.y - q.y) * c - (s.x - q.x) * z) || 1, x = q.x - c * 3 - z * side * 4.6, y = q.y - z * 3 + c * side * 4.6, far = Math.hypot(x - s.x, y - s.y), k = Math.min(18, far * 0.5), ax = s.x + Math.cos(s.dir) * k, ay = s.y + Math.sin(s.dir) * k, way: Dot[] = [], n = Math.min(34, Math.floor(far / 2)), T = this.trail; T.begin();
    for (let i = 0; i <= n; i++) { const f = Math.min(1, (4 + ((far - 4) * i) / Math.max(1, n)) / far), g = 1 - f; way.push({ x: g * g * s.x + 2 * g * f * ax + f * f * x, y: g * g * s.y + 2 * g * f * ay + f * f * y, dx: c, dy: z }); }
    if (far > 7) T.bend(C, way, 2.4); T.end("#ffe14a", 2.4, 9, 1, this.t * 9);
  }
  private inYard(C: Country, s: Spot, p: Player, state: TruckState, depot: number): void {
    const D = C.depots[depot];
    this.backing = backNow(s, C, depot, this.backing >= 0);
    let bay = this.backing;
    if (bay >= 0) { this.plan = null; const T = this.trail; T.begin(); for (const q of into(s, C, depot, bay)) T.put(C, q, 1.9); T.end("#6dff86", 1.9, 6.5, 1, this.t * 6); }
    else {
      const near = (q: Step) => Math.hypot(q.x - s.x, q.y - s.y);
      if (this.plan) { let n = this.plan.at; while (n < this.plan.way.length - 1 && near(this.plan.way[n + 1]) < near(this.plan.way[n]) + 0.5) n++; this.plan.at = n; }
      // A new plan when you went another way.
      if (!this.plan || this.plan.depot !== depot || near(this.plan.way[this.plan.at]) > 6 || (this.plan.at >= this.plan.way.length - 1 && s.v > 0)) {
        const taken = new Set<number>(); for (const q of state.players.values()) if (q !== p && q.dock >= 0 && state.trailers.get(q.trailer)?.to === depot) taken.add(q.dock);
        const l = loop(C, depot, s, taken); this.plan = l && { ...l, at: 0, depot };
      }
      if (this.plan) { bay = this.plan.bay; const { way, at } = this.plan, T = this.trail; T.begin(); for (let i = at + (this.chase.above > 0.5 ? 1 : 3); i < way.length && i < at + 34; i++) T.put(C, way[i], 2.4); T.end("#ffe14a", 2.4, 8, 1, this.t * 7); }
    }
    if (bay < 0) return;
    const k = D.docks[bay], good = p.grade / 100;
    this.bay.visible = true; this.bay.position.set(k.x + Math.cos(k.a) * 7.2, D.h + 0.14, k.y + Math.sin(k.a) * 7.2); this.bay.rotation.y = -k.a;
    this.bayLook.color.setHSL(p.grade ? 0.02 + good * good * 0.34 : 0.14, 0.95, 0.55); this.bayLook.opacity = 0.32 + 0.18 * Math.sin(this.t * 6);
  }
  event(f: Fx, me: string): void { if (!this.country) return; if (f.k === "paid" && f.id === me && f.grade !== -1) { this.dockhand.judge(f.grade >= 62); if (f.grade > 0) this.taker.start(this.country, f.depot, f.x, f.y, f.left < 0.5); } if (f.k === "flash") this.world?.flash(f.x, f.y); this.show.event(f, me, this.country); }
  /** Where something in the world is on the screen, or null when it is behind you. */
  screen(x: number, y: number, up: number): { x: number; y: number; far: number } | null {
    const C = this.country; if (!C) return null;
    V.set(x, C.height(x, y) + up, y); const far = V.distanceTo(this.camera.position); V.project(this.camera);
    return V.z > 1 ? null : { x: ((V.x + 1) / 2) * innerWidth, y: ((1 - V.y) / 2) * innerHeight, far };
  }
}
export { colorOf, yardColor };
