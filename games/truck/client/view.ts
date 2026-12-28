import * as THREE from "three";
import { colorOf } from "../../../core/client/character.ts";
import { Effects } from "../../../core/client/effects.ts";
import { Feel } from "../../../core/client/feel.ts";
import { LOOKS, type Look } from "../../../core/client/light.ts";
import type { Mood } from "../../../core/client/film.ts";
import { Studio } from "../../../core/client/studio.ts";
import { countryOf, TRAILER, type Country } from "../country.ts";
import { backNow, into, loop, type Step } from "../approach.ts";
import { boxAt } from "../drive.ts";
import type { Fx, Player, TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { ChaseCamera } from "./camera.ts";
import { Many, glowing } from "./shapes.ts";
import { Trucks, type Spot } from "./trucks.ts";
import { World, yardColor } from "./world.ts";

export type Pos = (id: string, p: Player) => Spot;
/** The light of each kind of shift. The country is big, so the haze begins far away. */
const LIGHT: Record<string, { mood: Mood; look: Partial<Look> }> = {
  dusk: { mood: "dusk", look: { hazeFrom: 150, hazeTo: 620, power: 3.7 } },
  rush: { mood: "dusk", look: { hazeFrom: 150, hazeTo: 640, key: "#ffd9a6", power: 4, from: [0.7, 0.6, 0.2], top: "#4f74c4", mid: "#e58f8f", horizon: "#ffd9a0", haze: "#f3bb97" } },
  night: { mood: "night", look: { hazeFrom: 90, hazeTo: 460, fill: 1.35, power: 2.3 } },
  storm: { mood: "night", look: { hazeFrom: 50, hazeTo: 300, key: "#c9d4e6", power: 1.8, fill: 1.7, stars: 0, moon: 0, clouds: 1, top: "#2a3348", mid: "#4a566c", horizon: "#7c8698", low: "#3c4658", haze: "#68738a" } },
};
const M = new THREE.Matrix4(), T = new THREE.Matrix4(), Z = new THREE.Matrix4(), S = new THREE.Matrix4(), V = new THREE.Vector3(), B = new THREE.Sphere();

export class View {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(62, 1, 0.5, 1600);
  readonly studio: Studio; readonly fx: Effects; readonly feel = new Feel(); readonly trucks = new Trucks(); readonly chase = new ChaseCamera();
  country: Country | null = null; world: World | null = null;
  /** The way to go, or null. Set by the page. */
  goal: { depot: number; color: string } | null = null;
  touch = false;
  /** The bay to back into now, or -1 when there is still some driving to do. */
  backing = -1;
  private plan: { bay: number; way: Step[]; at: number; depot: number } | null = null;
  private made = ""; private light = ""; private frustum = new THREE.Frustum(); private t = 0; private w = 0; private h = 0; private puff = 0;
  private arrows: Many; private bay: THREE.Mesh; private bayLook = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, depthWrite: false });
  private beams: { x: number; y: number }[] = []; private firstBeam = -1;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.studio = new Studio(this.renderer, this.scene, this.camera, "dusk", { look: LIGHT.dusk.look, grade: { tilt: 0 } }); this.light = "dusk";
    this.fx = new Effects(this.scene);
    const s = new THREE.Shape([[-1.1, -1.3], [0.1, 0], [-1.1, 1.3], [0, 1.3], [1.3, 0], [0, -1.3]].map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.getAttribute("position").count * 3).fill(1), 3));
    this.arrows = new Many(g, glowing(1.25), 16, false);
    this.bay = new THREE.Mesh(new THREE.PlaneGeometry(14, 4.4).rotateX(-Math.PI / 2), this.bayLook); this.bay.visible = false; this.bay.renderOrder = 2;
    this.scene.add(this.trucks.obj, this.arrows.mesh, this.bay);
  }

  update(state: TruckState, content: Content, me: string, pos: Pos, gas: number, dt: number, wide: boolean): void {
    const level = content.levels[state.level] ?? Object.values(content.levels)[0], key = JSON.stringify(level), VIEW = content.view.main;
    this.studio.pace(dt * 1000);
    dt = this.feel.step(dt); this.t += dt;
    if (key !== this.made) {
      this.made = key; this.world?.dispose();
      this.country = countryOf(level); this.world = new World(this.country, level, LOOKS.dusk); this.scene.add(this.world.obj); this.chase.cut();
      this.firstBeam = -1;
    }
    const C = this.country!;
    if (state.weather !== this.light && LIGHT[state.weather]) { this.light = state.weather; const l = LIGHT[this.light]; this.studio.set(l.mood, { look: l.look, grade: { tilt: 0 } }); }
    if (this.w !== innerWidth || this.h !== innerHeight) { this.w = innerWidth; this.h = innerHeight; this.camera.aspect = this.w / Math.max(1, this.h); this.camera.updateProjectionMatrix(); this.studio.resize(this.w, this.h, this.touch); }
    const p = state.players.get(me), s = p?.inGame ? pos(me, p) : null;
    if (s && p && !wide) this.chase.update(this.camera, C, s, { tow: !!p.tow, gas, stun: p.stun > 0, near: VIEW.near, fov: VIEW.fov, side: 0 }, dt);
    else { const d = C.depots[0], at = s ?? { x: d?.x ?? C.w / 2, y: d?.y ?? C.d / 2 }; this.chase.tour(this.camera, C, at.x, at.y, this.t, 24, 10); }
    this.feel.aim(this.camera);
    const q = this.fx.trauma * VIEW.shake; if (q > 0) { this.camera.position.x += Math.sin(this.t * 71) * q * q * 0.5; this.camera.position.y += Math.sin(this.t * 83) * q * q * 0.4; }
    this.camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(M.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    const seen = (x: number, y: number, r: number) => { B.center.set(x, C.height(x, y) + 2, y); B.radius = r; return this.frustum.intersectsSphere(B) && Math.hypot(x - this.camera.position.x, y - this.camera.position.z) < 420; };
    this.trucks.update(state, content, C, pos, dt, seen);
    this.road(C, s, p, state); this.beam(state, C, pos); this.dust(state, C, pos, dt); this.fx.update(dt);
    const f = s ?? { x: this.camera.position.x, y: this.camera.position.z };
    this.studio.look(f.x, C.height(f.x, f.y), f.y, 34);
    this.studio.render(dt);
  }

  /** Arrows on the road to where you have to go. In the yard they go around until your tail is in front of a bay, and then backwards into it. */
  private road(C: Country, s: Spot | null, p: Player | undefined, state: TruckState): void {
    this.bay.visible = false;
    const goal = this.goal;
    if (!s || !goal || !p?.tow) { this.plan = null; this.backing = -1; }
    if (s && goal) {
      const D = C.depots[goal.depot], away = Math.hypot(D.x - s.x, D.y - s.y), yard = !!p?.tow && (away < 44 || (away < 62 && (!!this.plan || this.backing >= 0 || C.guide(s.x, s.y, s.dir, goal.depot, 1).left < 60)));
      if (yard) this.inYard(C, s, p!, state, goal.depot); else {
        this.plan = null; this.backing = -1;
        const run = (this.t * 7) % 9;
        for (let i = 0; i < 9; i++) {
          const g = C.guide(s.x, s.y, s.dir, goal.depot, 13 + i * 9 + run, 0);
          if (g.left <= 0) break;
          this.arrow(C, g, Math.min(1, i + run / 9, (8 - i) + (1 - run / 9)), goal.color);
        }
      }
    }
    this.arrows.end();
  }
  private inYard(C: Country, s: Spot, p: Player, state: TruckState, depot: number): void {
    const run = this.t * 1.6 % 1, D = C.depots[depot];
    this.backing = backNow(s, C, depot, this.backing >= 0);
    let bay = this.backing;
    if (bay >= 0) { this.plan = null; into(s, C, depot, bay).forEach((q, i) => { if (i < 12) this.arrow(C, q, 0.62 + 0.2 * Math.max(0, 1 - Math.abs(((i / 4) % 1) - run) * 3), "#7dff8f"); }); }
    else {
      const near = (q: Step) => Math.hypot(q.x - s.x, q.y - s.y);
      if (this.plan) { let n = this.plan.at; while (n < this.plan.way.length - 1 && near(this.plan.way[n + 1]) < near(this.plan.way[n]) + 0.5) n++; this.plan.at = n; }
      // A new plan when you went another way.
      if (!this.plan || this.plan.depot !== depot || near(this.plan.way[this.plan.at]) > 6 || (this.plan.at >= this.plan.way.length - 1 && s.v > 0)) {
        const taken = new Set<number>(); for (const q of state.players.values()) if (q !== p && q.dock >= 0 && state.trailers.get(q.trailer)?.to === depot) taken.add(q.dock);
        const l = loop(C, depot, s, taken); this.plan = l && { ...l, at: 0, depot };
      }
      if (this.plan) { bay = this.plan.bay; const { way, at } = this.plan; for (let i = at + 2, n = 0; i < way.length && n < 14; i += 2, n++) this.arrow(C, way[i], 0.8 + 0.25 * Math.max(0, 1 - Math.abs(((n / 5) % 1) - run) * 3), this.goal!.color); }
    }
    if (bay < 0) return;
    const k = D.docks[bay], good = p.grade / 100;
    this.bay.visible = true; this.bay.position.set(k.x + Math.cos(k.a) * 7.2, D.h + 0.14, k.y + Math.sin(k.a) * 7.2); this.bay.rotation.y = -k.a;
    this.bayLook.color.setHSL(p.grade ? 0.02 + good * good * 0.34 : 0.14, 0.95, 0.55); this.bayLook.opacity = 0.32 + 0.18 * Math.sin(this.t * 6);
  }
  private arrow(C: Country, g: Step, size: number, color: string): void {
    const h = C.height(g.x, g.y), slope = Math.atan2(C.height(g.x + g.dx * 2, g.y + g.dy * 2) - C.height(g.x - g.dx * 2, g.y - g.dy * 2), 4);
    this.arrows.put(M.makeTranslation(g.x, h + 0.17, g.y).multiply(T.makeRotationY(-Math.atan2(g.dy, g.dx))).multiply(Z.makeRotationZ(slope)).multiply(S.makeScale(1.15 * size, 1, 1.15 * size)), color);
  }
  /** The light of the headlamps on the road, for everybody. */
  private beam(state: TruckState, C: Country, pos: Pos): void {
    const L = this.world!.lamps;
    if (this.firstBeam < 0) { this.firstBeam = 0; for (let i = 0; i < 24; i++) { const n = L.add({ x: 0, y: -90, z: 0, color: "#fff0c8", size: 0 }); if (!i) this.firstBeam = n; } }
    const dark = state.weather === "night" ? 1 : state.weather === "storm" ? 0.8 : 0.3;
    let n = 0;
    for (const [id, p] of state.players) {
      if (!p.inGame || n >= 24) continue;
      const s = pos(id, p), c = Math.cos(s.dir), z = Math.sin(s.dir);
      for (const [ahead, pool] of [[11, 8], [21, 13]]) { const x = s.x + c * ahead, y = s.y + z * ahead, h = C.height(x, y); L.set(this.firstBeam + n++, { x, y: h + 1, z: y, color: "#fff0c8", size: 0, pool, floor: h + 0.2, power: dark * (pool < 10 ? 0.9 : 0.55) }); }
    }
    for (; n < 24; n++) L.set(this.firstBeam + n, { x: 0, y: -90, z: 0, color: "#000000", size: 0 });
    void this.beams;
  }
  private dust(state: TruckState, C: Country, pos: Pos, dt: number): void {
    this.puff += dt;
    if (this.puff < 0.06) return;
    this.puff = 0;
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const s = pos(id, p);
      if (Math.hypot(s.x - this.camera.position.x, s.y - this.camera.position.z) > 130) continue;
      const g = C.ground(s.x, s.y), h = g.h, fast = Math.abs(s.v), c = Math.cos(s.dir), z = Math.sin(s.dir), wheel = p.tow ? boxAt(s, -TRAILER.axle) : { x: s.x, y: s.y };
      if (g.ford && fast > 3) this.fx.burst(s.x + c * 3, h + 0.4, s.y + z * 3, 5, "#bfe6f2", { speed: 5, up: 4, size: 0.3 });
      else if ((!g.hard || (g.road >= 0 && g.depot < 0 && C.roads[g.road].kind === "dirt")) && fast > 5) this.fx.dust(wheel.x, wheel.y, 1, { color: "#d8b98c", y: h, size: 1.5, alpha: 0.5 });
      else if (Math.abs(p.u) > 1.3 || (p.slip > 0 && fast > 4)) this.fx.dust(s.x, s.y, 1, { color: "#e8e2ea", y: h, size: 1.1, alpha: 0.5 });
      if (s.burn) for (const side of [1, -1]) this.fx.sparks(s.x + c * 1.35 - z * side, h + 3.9, s.y + z * 1.35 + c * side, 2, "#ffb347", { speed: 4, up: 3, size: 0.22 });
    }
    for (const q of state.spills.values()) if (Math.random() < 0.05) this.fx.dust(q.x, q.y, 1, { color: "#f7c08a", y: C.height(q.x, q.y), size: 0.8, alpha: 0.4 });
  }

  event(f: Fx, me: string): void {
    const C = this.country;
    if (!C) return;
    const h = C.height(f.x, f.y), mine = f.id === me || ("by" in f && f.by === me), F = this.fx;
    if (f.k === "bump" || f.k === "crash") { F.star(f.x, h + 1.6, f.y, 1 + f.n * 0.14); F.sparks(f.x, h + 1.2, f.y, Math.min(16, 4 + f.n)); if (mine) { F.shake(Math.min(0.55, 0.15 + f.n * 0.03)); if (f.n > 7) this.feel.hit(0.05); } }
    else if (f.k === "boink") { F.star(f.x, h + 1.2, f.y, 2); F.burst(f.x, h + 1.6, f.y, 7, "#b06a3c", { speed: 6, up: 6, size: 0.4 }); if (mine) F.shake(0.2); }
    else if (f.k === "hitch") { F.ring(f.x, f.y, 4, "#ffffff", 0.4, h + 0.2); F.dust(f.x, f.y, 5, { y: h, size: 1.4 }); if (mine) F.shake(0.2); }
    else if (f.k === "drop" || f.k === "unhook") F.dust(f.x, f.y, 5, { y: h, size: 1.5 });
    else if (f.k === "steal") { F.ring(f.x, f.y, 7, "#ff5a4f", 0.5, h + 0.2); F.star(f.x, h + 2.5, f.y, 3); if (mine) { F.shake(0.4); this.feel.hit(0.09); } }
    else if (f.k === "wake") F.burst(f.x, h + 4, f.y, 12, "#ffffff", { speed: 5, up: 5, size: 0.35 });
    else if (f.k === "tumble") F.burst(f.x, h + 3, f.y, 7, "#ff8fb0", { speed: 4, up: 4, size: 0.5 });
    else if (f.k === "bang") { F.boom(f.x, h + 3, f.y, 3.2); F.confetti(f.x, h + 4, f.y, 26); if (mine) F.shake(0.4); }
    else if (f.k === "splash") { F.burst(f.x, 0.4, f.y, 34, "#bfe6f2", { speed: 9, up: 9, size: 0.5 }); F.ring(f.x, f.y, 7, "#ffffff", 0.7, 0.1); }
    else if (f.k === "back") F.ring(f.x, f.y, 5, "#8fe0ff", 0.5, h + 0.3);
    else if (f.k === "paid") { F.ring(f.x, f.y, f.grade >= 90 ? 9 : 5, f.grade >= 90 ? "#ffd34d" : "#7dff8f", 0.6, h + 0.2); F.confetti(f.x, h + 3, f.y, f.grade >= 90 ? 90 : f.grade >= 62 ? 40 : 14); if (mine) { F.shake(0.18); this.feel.punch(0.4); } }
    else if (f.k === "gold") { F.boom(f.x, h + 2, f.y, 3, "#ffd34d"); }
  }
  /** Where something in the world is on the screen, or null when it is behind you. */
  screen(x: number, y: number, up: number): { x: number; y: number; far: number } | null {
    const C = this.country; if (!C) return null;
    V.set(x, C.height(x, y) + up, y); const far = V.distanceTo(this.camera.position); V.project(this.camera);
    return V.z > 1 ? null : { x: ((V.x + 1) / 2) * innerWidth, y: ((1 - V.y) / 2) * innerHeight, far };
  }
}
export { colorOf, yardColor };
