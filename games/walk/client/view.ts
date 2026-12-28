import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { filmSamples, software, solid } from "../../../core/client/device.ts";
import { Effects } from "../../../core/client/effects.ts";
import { Feel } from "../../../core/client/feel.ts";
import type { Look } from "../../../core/client/light.ts";
import { feet } from "../../../core/client/nature.ts";
import { Studio } from "../../../core/client/studio.ts";
import { BEAT, offBeat, type Mover } from "../move.ts";
import { SPLIT, choices, finish, parts, spot, within } from "../road.ts";
import { CAR, CROW, FAN, type Fx, type Player, type Thing, type WalkState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { AIR, Air } from "./air.ts";
import { Bus } from "./bus.ts";
import { Crowd } from "./crowd.ts";
import { CHIPS, COUNTER, CUT, DONE, Finale, HIT, SLAM, SLOW, TURN, type Role } from "./finale.ts";
import { Hero, type HeroPose } from "./hero.ts";
import { Land } from "./land.ts";
import { VIEW, behind } from "./lens.ts";
import type { Path } from "./path.ts";
import { Beams, Street } from "./night.ts";
import { Car, Crow, hose, move, thing } from "./props.ts";
import { release } from "./release.ts";
import { drawn, paint } from "./shapes.ts";
import { tone, type ToneName } from "./sounds.ts";

export interface Place { x: number; y: number; z: number; aim: number }
interface Actor {
  id: string; key: string; hero: Hero; crow: Crow | null; car: Car | null; hose?: THREE.Group; form: number;
  x: number; y: number; z: number; aim: number; speed: number; flash: number;
  /** Since when they lie on the ground, and which way they went. */
  fell: number; way: number; low: number;
  /** On the way into the bus. */
  gone: number; from: THREE.Vector3; cheer: number;
  /** Seconds until the next breath that you can see. */
  breath: number; stride: number; grip: THREE.Vector3;
}
const LOW = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() };
const ease01 = (t: number) => { const k = near01(t); return k * k * (3 - 2 * k); };
/** Much too big, in both hands. */
function kebab(scene: THREE.Object3D): THREE.InstancedMesh {
  const g: THREE.BufferGeometry[] = [], add = (q: THREE.BufferGeometry, color: string, x: number, y: number, z: number, tilt = 0) => { const p = q.toNonIndexed(), c = new THREE.Color(color), n = p.attributes.position.count, a = new Float32Array(n * 3); p.deleteAttribute("uv"); for (let i = 0; i < n; i++) c.toArray(a, i * 3); p.setAttribute("color", new THREE.BufferAttribute(a, 3)); if (tilt) p.rotateZ(tilt); p.translate(x, y, z); g.push(p); };
  add(new THREE.ConeGeometry(0.26, 0.5, 12).rotateX(Math.PI), "#e9b46a", 0, 0, 0); add(new THREE.CylinderGeometry(0.22, 0.17, 0.26, 12), "#f4f1ea", 0, -0.1, 0); add(new THREE.CylinderGeometry(0.225, 0.2, 0.06, 12), "#d8443c", 0, -0.06, 0);
  for (let i = 0; i < 9; i++) add(new THREE.BoxGeometry(0.17, 0.05, 0.1), i % 3 ? "#8a4524" : "#6d3318", Math.cos(i * 2.4) * 0.13, 0.27 + (i % 3) * 0.05, Math.sin(i * 2.4) * 0.13, i);
  for (let i = 0; i < 6; i++) add(new THREE.SphereGeometry(0.075, 7, 5), i % 2 ? "#7cc04a" : "#e8483a", Math.cos(i * 1.05) * 0.19, 0.25, Math.sin(i * 1.05) * 0.19); for (let i = 0; i < 3; i++) add(new THREE.SphereGeometry(0.06, 7, 5), "#fff8e8", Math.cos(i * 2.1) * 0.1, 0.4, Math.sin(i * 2.1) * 0.1);
  const m = new THREE.InstancedMesh(mergeGeometries(g), solid({ color: "#ffffff", vertexColors: true, roughness: 0.6 }), 4); m.frustumCulled = false; m.castShadow = true; m.count = 0; scene.add(m); return m;
}
const TURN_ = new THREE.Matrix4();
const X_ = (first: Place | null, at: number) => (first ? first.x : at);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const now = () => performance.now() / 1000;
const near01 = (v: number) => Math.max(0, Math.min(1, v));

/** Draws the walk: people, bus, landscape and camera. */
export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(52, 1, 0.1, 700);
  readonly fx = new Effects(this.scene);
  readonly land = new Land(this.scene);
  readonly studio: Studio;
  readonly air = new Air(this.scene);
  readonly feel = new Feel();
  private street = new Street(this.scene); private beams = new Beams(this.scene); private crowd_ = new Crowd(this.scene); private finale = new Finale(this.scene); private steps = new Steps(this.scene); private kebab = kebab(this.scene);
  readonly bus = new Bus();
  private actors = new Map<string, Actor>();
  private things = new Map<string, { t: Thing; o: THREE.Object3D; x: number; y: number; speed: number }>();
  private lamp = new THREE.PointLight("#ffd28a", 0, 30, 1.25);
  private blobs: THREE.InstancedMesh;
  /** On the road around whoever the bus wants. */
  private wanted = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, map: drawn(256, (g) => {
      g.translate(128, 128);
      for (let i = 0; i < 12; i++) {
        g.rotate(Math.PI / 6);
        g.beginPath(); g.arc(0, 0, 100, -0.23, 0.23);
        g.strokeStyle = "#681f37"; g.lineWidth = 19; g.stroke();
        g.strokeStyle = i % 3 ? "#ff4439" : "#ffd15a"; g.lineWidth = 12; g.stroke();
        if (i % 3 === 0) {
          g.beginPath(); g.moveTo(112, 0); g.lineTo(126, -12); g.lineTo(126, 12); g.closePath();
          g.fillStyle = "#ff4439"; g.fill();
        }
      }
    }),
  }));
  private ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.7, 40).rotateX(-Math.PI / 2), paint("#ffffff", 0.75));
  stepNow = false;
  private sinceStep = 0;
  private beat = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2), paint("#ffd166", 0.9));
  private arrow = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, -0.45), new THREE.Vector2(0.55, 0), new THREE.Vector2(0, 0.45), new THREE.Vector2(0.14, 0)])).rotateX(-Math.PI / 2), paint("#ff8a5c", 0.95));
  private rain: THREE.LineSegments; private drops: Float32Array;
  private mobile = false;
  get quality(): number { return this.studio.film.step; }
  /** Seconds since the horn and since the doors opened, and since somebody won. */
  private honk = 9; private doors = 9; /** On a split road: the side of the bus, and how far from the middle it is. */ private lane = 1; private busY = 0; /** Is the snack bar close enough to end there? And what already happened there. */ private home = false; private beats = 0; private busAt = 0;
  /** A picture from the front, in the mirror: who, how long still, and how big. */
  private shot = { id: "", left: 0, big: 0 };
  /** The driver looks at you from the mirror, for a moment after he honked for you: how long still, and since when he may again. */
  private face = 0; private faced = -99; private hunted = false; private won = -1; private hissed = false; private puffs = 0; private crowd = 0;
  private jets: { x: number; y: number; way: number; left: number }[] = [];
  private streaks: THREE.LineSegments; private lines = new Float32Array(26 * 6);
  private state!: WalkState; private content!: Content; private me = "";
  /** Where everybody is on screen, for names and texts. */
  readonly spots = new Map<string, { x: number; y: number }>();
  private close: [number, string][] = []; private w2 = new THREE.Vector3();
  private m = new THREE.Matrix4(); private v = new THREE.Vector3(); private w = new THREE.Vector3();
  private eye = new THREE.Vector3(); private look = new THREE.Vector3(); private fresh = true; private road = "";
  private far = 0; private round = 0; private zoom = 50; private kind = 2; private calm = 0;
  /** The rear mirror: a small second picture of what is behind you. */
  private mirror = new THREE.PerspectiveCamera(31, 3.3, 0.1, 90); private glass: THREE.WebGLRenderTarget; private pane = new THREE.Scene(); private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private plate: THREE.Mesh; private wait = 0;
  mirrorOn = false; private threat = 0; /** In the last street with everybody still in it. */ private last = false;
  /** Draw calls of the last picture, for measuring. */
  calls = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: software, powerPreference: "high-performance" });
    this.studio = new Studio(this.renderer, this.scene, this.camera, "dusk", { grade: { tilt: 0.4 } });
    this.studio.film.depth = 24;
    this.blobs = new THREE.InstancedMesh(new THREE.CircleGeometry(0.5, 18).rotateX(-Math.PI / 2), paint("#140a1e", 0.34), 32);
    this.blobs.frustumCulled = false;
    this.drops = new Float32Array(420 * 6);
    const rain = new THREE.BufferGeometry(); rain.setAttribute("position", new THREE.BufferAttribute(this.drops, 3));
    const wind = new THREE.BufferGeometry(); wind.setAttribute("position", new THREE.BufferAttribute(this.lines, 3));
    this.streaks = new THREE.LineSegments(wind, new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.4, depthWrite: false })); this.streaks.frustumCulled = false; this.streaks.visible = false; this.scene.add(this.streaks);
    this.rain = new THREE.LineSegments(rain, new THREE.LineBasicMaterial({ color: "#c6d2ee", transparent: true, opacity: 0.42 })); this.rain.frustumCulled = false; this.rain.visible = false;
    this.glass = new THREE.WebGLRenderTarget(software ? 396 : 640, software ? 120 : 194, { samples: software ? 0 : filmSamples(2), type: software ? THREE.UnsignedByteType : THREE.HalfFloatType });
    this.plate = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ depthTest: false, transparent: true, uniforms: { map: { value: this.glass.texture }, red: { value: 0 }, turn: { value: 1 } }, vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying vec2 at; uniform sampler2D map; uniform float red, turn; void main() { vec2 p = abs(at - 0.5) * vec2(3.3, 1.0); vec2 q = max(p - vec2(1.65 - 0.3, 0.5 - 0.3), 0.0); float d = length(q) - 0.3; if (d > 0.0) discard; vec3 c = texture2D(map, vec2(mix(at.x, 1.0 - at.x, turn), at.y)).rgb; c = c * 1.25 / (1.0 + c * 0.35); gl_FragColor = vec4(mix(mix(vec3(0.003, 0.005, 0.03), vec3(1.0, 0.25, 0.2), red), c, smoothstep(-0.035, -0.05, d)), 1.0);\n#include <colorspace_fragment>\n}" }));
    this.pane.add(this.plate);
    this.scene.add(this.bus.obj, this.wanted, this.ring, this.beat, this.arrow, this.blobs, this.lamp, this.rain);
    addEventListener("resize", () => this.resize());
    this.resize();
  }

  setMobile(on: boolean): void {
    this.mobile = on;
    // Keep the rear view at its displayed size on small screens.
    const small = software || on;
    this.glass.setSize(small ? 396 : 640, small ? 120 : 194);
    this.resize();
  }
  get light(): boolean { return this.mobile || software || this.quality > 1; }
  private resize(): void {
    const w = innerWidth, h = Math.max(1, innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.studio.resize(w, h, this.mobile);
    this.shown = -1; this.placeMirror();
  }
  private shown = -1;
  /** Its place on the screen, in the middle at the top. */
  private placeMirror(): void {
    const w = innerWidth, h = Math.max(1, innerHeight), k = Math.max(this.threat, this.shot.big), size = Math.round(Math.min(h < 520 ? 205 : 300, w * 0.44) * (1 + Math.min(k, 1) * (h < 520 ? 0.2 : 0.3) + Math.max(0, k - 1) * 0.55) / 4) * 4;
    if (size === this.shown) return; this.shown = size;
    const high = size / 3.3;
    this.plate.scale.set((size / w) * 2, (high / h) * 2, 1); this.plate.position.set(0, 1 - ((this.top + high / 2) / h) * 2, 0);
    document.documentElement.style.setProperty("--mirror", `${Math.round(this.top + high)}px`);
  }
  private get top(): number { return innerWidth < 560 ? 72 : 10; }
  pace(ms: number): void { this.studio.pace(ms); }

  /** The winner first gets a moment in slow motion. */
  get homing(): boolean { return this.won >= 0 && this.home; } /** An arrow on the road, for whoever does not know yet how to walk. */ teach = false;
  get busy(): boolean { return this.won >= 0 && this.won < (this.home ? DONE : 3.3); }
  toScreen(p: THREE.Vector3): { x: number; y: number; behind: boolean } {
    const v = this.w.copy(p).project(this.camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight, behind: v.z > 1 };
  }
  /** From the road to the screen. */
  onScreen(x: number, y: number, h: number) { return this.toScreen(this.land.path.at(x, y, h, this.v)); }

  update(state: WalkState, content: Content, me: string, pos: (id: string, p: Player) => Place, own: Mover | null, steps: boolean, dt: number, overview: boolean): void {
    this.state = state; this.content = content; this.me = me;
    const W = content.world.main, V = content.view.main, L = content.levels[state.level] ?? Object.values(content.levels)[0], mode = content.modes[state.mode] ?? Object.values(content.modes)[0], now = performance.now() / 1000;
    const self = state.players.get(me), at = self?.inGame && (self.alive || self.form) ? pos(me, self) : { x: state.bus + 14, y: 0, z: 0, aim: 0 };
    this.fx.amount = V.particles;
    const road = `${state.seed} ${state.level}`;
    if (road !== this.road) { this.road = road; this.fresh = true; for (const v of this.things.values()) { release(v.o); v.o.removeFromParent(); } this.things.clear(); }
    if (state.phase === "results") { if (this.won < 0) { this.won = this.beats = 0; this.feel.hit(0.2); this.busAt = state.bus; } } else { this.won = -1; this.hissed = false; }
    const end = finish(state.route, W, mode), best = this.won >= 0 ? [...state.players].find(([, p]) => p.place === 1) : undefined, first = best ? pos(best[0], best[1]) : null, real = dt;
    if (first && this.won === 0) this.home = Math.abs(end - first.x) < 125;
    if (this.won >= 0) { this.won += dt; dt *= this.won < SLOW ? 0.38 : 1; }
    const X = first ? (this.home ? end : first.x) : at.x; this.far = X;
    this.land.update(state.seed, state.route, L, W, mode.stretch, first ? (this.home ? Math.max(first.x, end - 60) : first.x) : at.x, this.light, (part) => choices(L, state.seed, part), dt);
    const P = this.land.path, here = spot(state.route, W, X), dark = P.dark(X + 2, 7), start = (parts(state.route).length - 1) * W.part, soon = { ...here, u: here.u + 8 }, wet = within(soon, "storm", W) || within(soon, "rain", W) ? 1 : 0;
    // The sun is down halfway, and comes up again in the last stretch, right behind the snack bar.
    const late = X < start ? near01(X / start) * 0.76 : 0.76 + 0.24 * near01((X - start) / (mode.stretch * 0.86));
    this.honk += dt; this.doors += dt;
    dt = this.feel.step(dt);
    // The closer the bus, the bigger it gets in the mirror.
    // Keep an eye on the driver when he is close, even during the race to the counter.
    const gap = at.x - state.bus;
    if (gap < 6 || state.hunt > 0) this.shot.left = 0;
    const clear = gap >= (this.last ? 6 : 8);
    this.last = false;
    if (state.phase === "playing" && self?.alive && clear && !state.hunt) {
      for (const p of state.players.values()) if (p.inGame && p.alive && p.x > end - 62) this.last = true;
    }
    this.shot.left = Math.max(0, this.shot.left - real); this.face = Math.max(0, this.face - real); this.shot.big += ((this.face > 0 ? 2.9 : this.last ? 1.7 : this.shot.left > 0 ? 1.15 : 0) - this.shot.big) * Math.min(1, real * 9);
    const threat = self?.alive && state.phase === "playing" ? near01((15 - gap) / 11) : 0; this.threat += (threat - this.threat) * Math.min(1, real * 3); this.placeMirror();
    this.air.update(L, late, wet, dark, V.fog, this.camera.position, real);
    this.studio.rig.set(this.air.look as Look, false); this.studio.sky.set(this.air.look as Look);
    const G = this.studio.film.grade, night = AIR.night.value; G.bloom = 0.34 + night * 0.26; G.glowFrom = 1.35 - night * 0.3; G.exposure = 1.04 + night * 0.12; G.vignette = 0.2 + night * 0.12;
    this.blobs.visible = !this.studio.shadows;

    this.street.update(P, W, X, this.air.time, state.phase, dt, (n) => tone("tink", n * 0.5));
    this.crowd_.update(P, start, start + mode.stretch, W.half + W.verge, W.half, X, state.phase === "results", now, this.camera.position, this.light);
    this.beams.clear(); feet.clear(); this.end(P, state, end, W, first, at.x, now);
    this.drawThings(state, dt, now, dark);
    this.drawPlayers(state, content, pos, dt, now, steps);
    this.beams.done();
    this.drawBus(state, dt, now, wet, first, end); this.street.done();
    this.drawSelf(state, content, self, at, own, steps, now); this.steps.update(P, state, me, self, own, at, W, dt);
    this.drawRain(wet, state.wind, at, dt); this.drawWind(self, at, state, dt); this.drawJets(P, dt);
    const prey = state.phase === "playing" && state.hunt > 0 ? this.actors.get(state.prey) : undefined; this.wanted.visible = !!prey && prey.gone <= 0;
    if (prey) {
      // The target closes in as the horn sounds, then spins on the chase.
      const horn = content.bus.main.honk, winding = near01(state.hunt / horn);
      const turn = winding * Math.PI + Math.max(0, state.hunt - horn) * 1.8;
      P.at(prey.x, prey.y, 0.07, this.wanted.position);
      this.wanted.rotation.set(0, -P.turn(prey.x), Math.atan(P.h(prey.x + 0.5) - P.h(prey.x - 0.5)), "YZX");
      this.wanted.rotateY(turn);
      this.wanted.scale.setScalar(W.size * (1.08 + 0.4 * (1 - winding) + Math.sin(now * 7) * 0.06));
    }
    this.fx.update(dt);
    this.moveCamera(state, content, self, at, real, overview, now);
    this.feel.aim(this.camera, 9);
    P.at(first ? X : at.x + 5, 0, 0.5, this.v); this.studio.look(this.v.x, this.v.y, this.v.z, this.light ? 13 : 19);
    this.renderer.setRenderTarget(null);
    this.drawMirror(state, self, at, real, overview);
    this.studio.render(real);
    this.calls = this.renderer.info.render.calls;
    if (this.mirrorOn) { this.renderer.autoClear = false; this.renderer.render(this.pane, this.flat); this.renderer.autoClear = true; }
    this.close.length = 0; for (const [id, a] of this.actors) { const p = state.players.get(id); if (id !== me && p?.alive) this.close.push([Math.hypot(a.x - at.x, a.y - at.y) - (p.down > 0 || p.arm === me || state.prey === id ? 50 : 0), id]); } this.close.sort((a, b) => a[0] - b[0]);
    for (const [id, a] of this.actors) {
      if (id !== me && !this.close.slice(0, 2).some((c) => c[1] === id)) { this.spots.delete(id); continue; }
      const p = state.players.get(id)!, up = p.form === CROW ? 0.7 : p.form === CAR ? 2.1 : a.low > 0.5 ? 1 : (state.things.has(p.by) ? 1.55 : 1.75) * W.size;
      if (!p.inGame || this.won >= 0 || (!p.alive && !p.form)) { this.spots.delete(id); continue; }
      const s = this.toScreen(this.v.copy(a.hero.obj.position).setY(a.hero.obj.position.y + up));
      if (s.behind || s.x < -30 || s.x > innerWidth + 30 || this.v.distanceTo(this.camera.position) > 60) this.spots.delete(id); else this.spots.set(id, s);
    }
  }

  private drawMirror(state: WalkState, self: Player | undefined, at: Place, dt: number, overview: boolean): void {
    // He honks for you: his face, big, with a finger at you.
    const hunt = state.hunt > 0; if (hunt && !this.hunted && self?.alive && (state.prey === this.me || at.x - state.bus < 9) && now() - this.faced > 24) { this.face = 1.35; this.faced = now(); this.wait = 0; } this.hunted = hunt; this.bus.point(this.face > 0);
    const on = !overview && !!self?.alive && at.x - state.bus > 0.8 && state.phase === "playing" && this.quality < 4 && !document.body.classList.contains("dark");
    this.mirrorOn = on;
    if (!on) return;
    if ((this.wait -= dt) <= 0) {
      this.wait = this.light ? (hunt || at.x - state.bus < 6 ? 0.075 : 0.12) : 0.05;
      const P = this.land.path, shadow = this.renderer.shadowMap.autoUpdate;
      // The driver himself, or somebody from the front, or what is behind you. In the last street it is who walks in front.
      const face = this.face > 0; let lead: Actor | undefined; if (this.last && !face) for (const [id, p] of state.players) if (p.inGame && p.alive) { const a = this.actors.get(id); if (a && (!lead || a.x > lead.x)) lead = a; }
      const who = lead ?? (this.shot.left > 0 ? this.actors.get(this.shot.id) : undefined), M = (this.plate.material as THREE.ShaderMaterial).uniforms, fov = face ? 30 : lead ? 34 : who ? 40 : 31; M.turn.value = who || face ? 0 : 1; if (this.mirror.fov !== fov) { this.mirror.fov = fov; this.mirror.updateProjectionMatrix(); }
      if (face) { P.at(state.bus + 1.5, this.busY - 0.1, 2.5, this.mirror.position); this.mirror.lookAt(P.at(state.bus - 1.1, this.busY - 0.42, 2.34, this.w)); }
      else if (lead) { P.at(lead.x + 5, lead.y * 0.4 + 0.5, 0.75, this.mirror.position); this.mirror.lookAt(P.at(lead.x - 2, lead.y * 0.6, 1.25, this.w)); }
      else if (who) { P.at(who.x + 4.6, who.y * 0.7 + 0.7, 1.9, this.mirror.position); this.mirror.lookAt(P.at(who.x - 0.8, who.y * 0.9, 0.95, this.w)); }
      else {
        const room = Math.max(0, 5 - (at.x - state.bus)), focus = near01(room / 3);
        P.at(at.x + 0.6 + room, lerp(at.y * 0.8, this.busY, focus), 2.5, this.mirror.position);
        this.mirror.lookAt(P.at(lerp(at.x - 9, state.bus, focus), lerp(at.y * 0.3, this.busY, focus), lerp(1.1, 1.85, focus), this.w));
      }
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.setRenderTarget(this.glass); this.renderer.render(this.scene, this.mirror); this.renderer.setRenderTarget(null);
      this.renderer.shadowMap.autoUpdate = shadow;
    }
    const gap = at.x - state.bus;
    (this.plate.material as THREE.ShaderMaterial).uniforms.red.value = this.face > 0 ? 1 : this.shot.left > 0 || this.last ? 0 : gap < 6 || (state.hunt > 0 && gap < 12) ? 0.5 + 0.5 * Math.sin(performance.now() / 70) : 0;
  }

  private drawBus(state: WalkState, dt: number, now: number, rain: number, first: Place | null, end: number): void {
    const o = this.bus.obj, P = this.land.path, night = AIR.night.value;
    // In the last picture it fills the background, and then it waits outside.
    if (first) { this.busAt = !this.home ? this.busAt + (first.x - 4.6 - this.busAt) * Math.min(1, this.won * 0.2 + dt * 4) : this.won > CUT ? end - 15 : end - 16 + 7.8 * (1 - (1 - near01(this.won / 1.2)) ** 2); }
    const bus = first ? this.busAt : state.bus; const b = spot(state.route, this.content!.world.main, bus), LP = this.content!.world.main.part; if (b.kind === "fork" && state.side) this.lane = state.side; const by = b.kind === "fork" ? this.lane * 1.95 * ease01((b.u - SPLIT[0] * LP + 9) / 9) * ease01((SPLIT[1] * LP + 11 - b.u) / 9) : 0; this.busY = by;
    P.at(bus, by, 0, o.position); o.rotation.set(0, -P.turn(bus - 3), Math.atan2(P.h(bus) - P.h(bus - 7), 7), "YZX");
    this.bus.passengers([...state.players.values()].filter((p) => p.inGame && !p.alive).map((p) => colorOf(p)));
    let near: Player | null = null; for (const p of state.players.values()) if (p.inGame && p.alive && (!near || p.x < near.x)) near = p;
    const gap = near ? near.x - bus : 20;
    this.bus.update({ speed: state.phase === "playing" ? state.busV : 0, angry: state.angry > 0, close: near01(1 - (gap - 1) / 11), rain, door: this.doors < 1.3 || (state.phase === "playing" && within(spot(state.route, this.content.world.main, state.bus), "stop", this.content.world.main) && state.busV < 0.5), horn: this.honk, hunt: state.hunt > 0 || (!!first && this.won < CUT), bend: P.turn(state.bus + 1) - P.turn(state.bus - 1), at: near ? this.w.set(gap, 0, near.y) : null, night }, dt, now);
    for (const z of [-0.9, 0.9]) { P.at(bus + 0.2, by + z, 1.08, this.v); this.street.extra(this.v.x, this.v.y, this.v.z, "#ffd68a", 1.1 + night * 1.5, 0, 0, 0.5 + night * 0.5); }
    P.at(bus - 4.5, by, 0, this.v); this.street.extra(this.v.x, this.v.y + 1.4, this.v.z, "#ffb25e", 0.01, 7, this.v.y, night * 0.4);
    // Cold air: it breathes. Out of the grille when it waits, out of its back when it drives.
    if ((this.puffs -= dt) < 0 && this.won < 0) {
      this.puffs = gap < 5 ? 0.16 : 0.34; const a = P.turn(bus);
      P.at(bus + 0.3, by + (Math.random() - 0.5) * 1.2, 0.55, this.v); this.fx.smoke(this.v.x, this.v.y, this.v.z, 1, "#cdd3ea", { a, cone: 0.7, speed: 1.6 + this.bus.light.intensity * 0.01, up: 0.7, size: 0.5, life: 1.1, alpha: 0.16 + night * 0.1 });
      P.at(bus - 9.3, by + 0.8, 0.4, this.v); this.fx.smoke(this.v.x, this.v.y, this.v.z, 1, "#6d6a7c", { a: a + Math.PI, cone: 0.4, speed: 1.4, up: 0.8, size: 0.6, life: 1.4, alpha: 0.3 });
    }
  }

  private drawThings(state: WalkState, dt: number, now: number, dark: number): void {
    const P = this.land.path;
    let lit = false;
    for (const [id, v] of this.things) if (state.things.get(id) !== v.t) { release(v.o); v.o.removeFromParent(); this.things.delete(id); }
    for (const [id, t] of state.things as Iterable<[string, Thing]>) {
      let v = this.things.get(id);
      if (!v) { v = { t, o: thing(t), x: t.x, y: t.y, speed: 0 }; this.things.set(id, v); this.scene.add(v.o); }
      const k = Math.hypot(t.x - v.x, t.y - v.y) > 4 ? 1 : 1 - Math.exp(-20 * dt), x = v.x, y = v.y;
      v.x += (t.x - v.x) * k; v.y += (t.y - v.y) * k;
      v.speed += (Math.min(9, Math.hypot(v.x - x, v.y - y) / Math.max(dt, 1e-3)) - v.speed) * Math.min(1, dt * 8);
      v.o.visible = Math.abs(t.x - this.far) < 110 && !(this.won >= 0 && (!this.home || t.x > this.far - 22));
      if (!v.o.visible) continue;
      const float = t.kind === "water" || t.kind === "food" ? 0.12 + Math.sin(now * 2.4 + t.x) * 0.07 : 0, off = Math.abs(v.y) > 6 ? P.land(v.x, v.y) : 0;
      P.at(v.x, v.y, t.z + float + off, v.o.position);
      v.o.rotation.set(0, -P.turn(v.x) - t.a + (float ? now * 0.9 : 0), 0);
      if (t.kind === "train") { P.at(t.x, 0, 0, v.o.position); v.o.rotation.y = -P.turn(t.x); if (t.n === 2) { P.at(t.x, t.y + 3, 1.4, this.v); this.street.extra(this.v.x, this.v.y, this.v.z, "#fff0c8", 5, 9, P.h(t.x), 1.2); if (Math.abs(t.y - 30) < 60) this.fx.shake(dt * 1.6); } else if (t.n) for (const s of [-1, 1]) { P.at(t.x - 2.8, s * 4.75, 2.35, this.v); if (Math.sin(now * 8) * s > 0) this.street.extra(this.v.x, this.v.y, this.v.z, "#ff2a1a", 1.6, 4, P.h(t.x), 1); } }
      if (t.kind === "van") { v.o.rotation.y = -P.turn(t.x); P.at(t.x - 0.2, t.y - 1.9, 1.9, this.v); this.street.extra(this.v.x, this.v.y, this.v.z, "#ffb04a", 3.2, 5.5, P.h(t.x), 0.75); if (t.n && Math.random() < dt * 5) { P.at(t.x - 0.7, t.y - 0.4, 3.4, this.v); this.fx.smoke(this.v.x, this.v.y, this.v.z, 1, "#e8dcd0", { speed: 0.3, up: 1.1, size: 0.5, life: 1.6, alpha: 0.28 }); } }
      if (t.kind === "coffee") { v.o.rotation.y = -P.turn(t.x); if (Math.random() < dt * 3) { P.at(t.x, t.y, 1.35, this.v); this.fx.smoke(this.v.x, this.v.y, this.v.z, 1, "#fff4e6", { speed: 0.1, up: 0.7, size: 0.16, life: 1, alpha: 0.4 }); } P.at(t.x, t.y, 1.1, this.v); this.street.extra(this.v.x, this.v.y, this.v.z, "#ffcf7a", 0.7); }
      if (t.kind === "bike") { P.at(t.x + 0.8, t.y, 0.86, this.v); this.street.extra(this.v.x, this.v.y, this.v.z, "#fff0c0", 0.7, 2.6, P.h(t.x), 0.6); }
      if (t.kind === "umbrella" && t.owner) v.o.position.y -= 0.1;
      if (t.kind === "piano" && t.n) v.o.rotation.z = Math.sin(now * 15) * 0.015;
      if (t.kind === "dog" && t.owner) v.o.rotation.y += Math.sin(now * 22) * 0.25;
      move(t, v.o, v.speed, now);
      if (t.kind === "lamp") { lit = true; this.lamp.position.copy(v.o.position); this.lamp.position.y += 0.9; }
    }
    this.lamp.intensity = lit ? 14 + dark * 50 + Math.sin(now * 11) * 2 : 0;
  }

  private drawPlayers(state: WalkState, content: Content, pos: (id: string, p: Player) => Place, dt: number, now: number, _steps: boolean): void {
    const night = AIR.night.value, over = state.phase === "results", W = content.world.main;
    const size = content.world.main.size, P = this.land.path;
    let blobs = 0, extra = 0; this.kebab.count = 0; const many = [...state.players.values()].filter((p) => p.inGame).length, door = finish(state.route, W, content.modes[state.mode] ?? Object.values(content.modes)[0]), top = over ? [...state.players].find(([, p]) => p.place === 1) : undefined, best = top ? pos(top[0], top[1]) : null;
    for (const [id, a] of this.actors) if (!state.players.has(id)) { this.dropActor(a); this.actors.delete(id); }
    for (const [id, p] of state.players) {
      const skin = skinOf(content, p), key = colorOf(p) + JSON.stringify(skin);
      let a = this.actors.get(id);
      if (a?.key !== key) {
        if (a) this.dropActor(a);
        a = { hero: new Hero(colorOf(p), skin), crow: null, car: null, form: p.form, id, key, x: p.x, y: p.y, z: p.z, aim: p.aim, speed: 0, flash: 0, fell: 0, way: 1, low: 0, gone: 0, from: new THREE.Vector3(), cheer: 0, breath: Math.random() * 2, stride: 0, grip: new THREE.Vector3() };
        this.scene.add(a.hero.obj);
        this.actors.set(id, a);
      }
      // At the end everybody has a place of their own: nobody stands in front of the winner, and no toy car either.
      let at = pos(id, p), role: Role | null = null; const hero = a.hero, o = hero.obj;
      if (best && p.inGame) {
        if (p.place === 1) role = this.finale.winner(this.won, best.x, best.y, door, this.home); else { const i = extra++; if (this.won > CUT) role = this.finale.friend(i, many, this.won, best.x + SLOW * 0.75, best.y, door, this.home); else if (!p.alive) { o.visible = false; if (a.crow) a.crow.obj.visible = false; if (a.car) a.car.obj.visible = false; continue; } }
        if (role) { if (a.crow) a.crow.obj.visible = false; if (a.car) a.car.obj.visible = false; if (a.hose) a.hose.visible = false; a.gone = 0; at = { x: role.x, y: role.y, z: 0, aim: role.aim }; if (Math.abs(role.x - a.x) > 3) { a.x = role.x; a.y = role.y; a.aim = role.aim; a.low = a.fell = 0; } }
      }
      if (Math.hypot(at.x - a.x, at.y - a.y) > 6) { a.x = at.x; a.y = at.y; }
      const speed = Math.hypot(at.x - a.x, at.y - a.y) / Math.max(dt, 1e-3);
      a.speed += (Math.min(12, speed) - a.speed) * Math.min(1, dt * 12);
      a.x = at.x; a.y = at.y; a.z = at.z; a.stride += a.speed * dt;
      const turn = Math.atan2(Math.sin(at.aim - a.aim), Math.cos(at.aim - a.aim));
      a.aim += turn * Math.min(1, dt * 12);
      a.flash = Math.max(0, a.flash - dt * 4);
      a.form = p.form;
      const flying = !role && p.inGame && !p.alive && p.form === CROW, driving = !role && p.inGame && !p.alive && p.form === CAR, fan = !role && p.inGame && !p.alive && p.form === FAN;
      if (flying) a.crow ??= this.add(new Crow(colorOf(p))); if (driving) a.car ??= this.add(new Car(colorOf(p)));
      if (a.crow) a.crow.obj.visible = flying && a.gone <= 0; if (a.car) a.car.obj.visible = driving;
      o.visible = (p.inGame && p.alive) || !!role || a.gone > 0 || driving || fan;
      hero.simple(!role && id !== this.me && Math.abs(at.x - this.far) > (this.light ? 7 : 20));
      const heading = P.turn(at.x) + a.aim, pose: HeroPose = { dt, speed: a.speed, aim: heading, size, flash: Math.max(a.flash, p.alive && p.safe > 0.9 && Math.sin(now * 20) > 0.4 ? 0.35 : 0), body: "stand" };
      P.at(at.x, at.y, at.z, this.v);
      if (a.gone > 0) {
        // Through the door of the bus, head first.
        a.gone += dt;
        const u = near01(a.gone / 0.75), door = P.at(state.bus - 1, 1.2, 1.5, this.w);
        o.position.lerpVectors(a.from, door, u); o.position.y += Math.sin(u * Math.PI) * 2.4; o.scale.setScalar(1 - u * 0.75);
        pose.body = "fall"; pose.limp = 1; pose.lean = a.gone * 9; pose.speed = 0;
        hero.pose(pose);
        if (u >= 1) { a.gone = 0; o.scale.setScalar(1); }
        continue;
      }
      o.position.copy(this.v);
      if (p.inGame && p.alive && Math.abs(at.y) > 3) feet.add(this.v.x, this.v.y, this.v.z, 0.7);
      if (flying) { const c = a.crow!.obj, q = this.sky(at, P); P.at(q.x, q.y, q.z + near01(Math.min(at.x - state.bus + 10.4, state.bus + 1.6 - at.x)) * 1.25, this.v); c.position.copy(this.v); c.rotation.set(0, -heading, 0); c.rotation.x = Math.max(-0.5, Math.min(0.5, p.s * 0.09)); a.crow!.update(now + a.way, near01(p.v / 9)); if (blobs < 32) this.blobs.setMatrixAt(blobs++, this.m.makeScale(0.6, 1, 0.6).setPosition(this.v.x, P.h(at.x) + 0.04, this.v.z)); continue; }
      if (driving) { const c = a.car!.obj; c.position.copy(this.v); c.rotation.set(0, -heading, 0); a.car!.update(now); o.position.y += 0.35; pose.body = "sit"; pose.arms = "hold"; pose.speed = 0; o.visible = false; hero.pose(pose); continue; }
      if (fan && !a.hose) { a.hose = hose(); this.scene.add(a.hose); } if (a.hose) a.hose.visible = fan;
      if (fan) { const s = at.y > 0 ? -1 : 1; P.at(at.x + 0.75, at.y, Math.max(0, P.land(at.x + 0.75, at.y)), a.hose!.position); a.hose!.rotation.y = -P.turn(at.x) - s * Math.PI / 2; o.position.y += Math.max(0, P.land(at.x, at.y)); pose.body = "cheer"; pose.speed = 0; hero.pose(pose); if (blobs < 32) this.blobs.setMatrixAt(blobs++, this.m.makeScale(1, 1, 1).setPosition(o.position.x, o.position.y + 0.04, o.position.z)); continue; }
      if (role) {
        o.visible = true; a.low = a.fell = 0; pose.speed = role.speed; pose.tired = 0;
        if (role.cheer) pose.body = "cheer";
        if (p.place === 1 && this.won > CUT && this.home) {
          if (this.won > COUNTER && this.won < CHIPS) { const down = near01((this.won - SLAM + 0.12) / 0.12); pose.hands = P.at(role.x + 0.55, role.y, 1.75 - down * 0.62, a.grip); pose.lean = 0.06 + down * 0.1; }
          else if (this.won >= CHIPS && this.won < TURN + 0.4) { pose.eat = true; }
        }
        hero.pose(pose); if (p.place === 1) this.hold(hero, role, P);
        if (blobs < 32) this.blobs.setMatrixAt(blobs++, this.m.makeScale(size, 1, size).setPosition(this.v.x, P.h(at.x) + 0.045, this.v.z)); continue;
      }
      if (!p.alive) continue;
      // ---- walking, wobbling and falling
      const won = false;
      if (p.down > 0 && !won) { a.fell += dt; } else if (a.fell > 0) { a.fell = 0; hero.act("land"); }
      const flat = p.down > 0 && !won ? near01(a.fell * 3.4) : 0;
      a.low += (flat - a.low) * Math.min(1, dt * (flat ? 14 : 7));
      pose.roll = p.tilt * 0.5 * (1 - a.low) + a.low * a.way * 0.5;
      if (p.down > 0) { pose.body = "fall"; pose.speed = 0; pose.limp = at.z > 0.15 ? 1 : near01(p.down * 0.7) * 0.55; pose.lean = at.z > 0.3 ? 0.9 + a.fell * 5.5 : 1.45; pose.lying = a.low; }
      else if (Math.abs(p.tilt) > 0.55) pose.arms = "up";
      else if (p.load > 0 || p.arm) pose.arms = p.arm ? undefined : "hold";
      // Not everybody is tired in the same way, but everybody is.
      pose.tired = won || p.by ? 0 : near01((74 - p.legs) / 66); pose.slope = (P.h(at.x + 0.4) - P.h(at.x - 0.4)) / 0.8;
      // Arm in arm: one arm around a shoulder, the other one around a back, and leaning on each other.
      const other = p.arm ? this.actors.get(p.arm) : undefined, op = other && state.players.get(p.arm);
      if (other && op?.alive && Math.hypot(other.x - a.x, other.y - a.y) < 1.7) {
        const side = other.y > a.y ? 1 : -1, over = id < p.arm; other.hero.shoulder(side > 0 ? 0 : 1, a.grip);
        if (over) a.grip.y += 0.04; else { a.grip.y -= 0.2 * size; a.grip.x -= Math.cos(heading) * 0.14; a.grip.z -= Math.sin(heading) * 0.14; }
        a.grip.x += -Math.sin(heading) * side * (over ? 0.16 : 0.05); a.grip.z += Math.cos(heading) * side * (over ? 0.16 : 0.05);
        pose.friend = { side, at: a.grip, over }; const close = Math.max(0, Math.hypot(other.x - a.x, other.y - a.y) - 0.62) / 2;
        o.position.x += -Math.sin(heading) * side * close; o.position.z += Math.cos(heading) * side * close; pose.roll = (pose.roll ?? 0) + side * 0.09;
        // In the same step.
        if (!over) { const d = other.hero.phase - hero.phase; hero.phase += Math.atan2(Math.sin(d * Math.PI * 2), Math.cos(d * Math.PI * 2)) / (Math.PI * 2) * Math.min(1, dt * 4); }
      }
      if (state.things.has(p.by)) { pose.body = "sit"; pose.arms = "hold"; pose.speed = 0; pose.lean = 0.12; }
      else if (p.by) { pose.body = "sit"; pose.arms = "hold"; pose.speed = 0; pose.lean = 0.35; }
      if (p.eat > 0) pose.eat = true;
      if (!p.by && !p.down && !p.arm && W.surge > 0 && p.groove >= 2 && P.kind(at.x) === "last") pose.lean = 0.13 * near01(p.vx / W.surge);
      hero.pose(pose); hero.seen(id === this.me && p.down <= 0);
      if (p.eat > 0 && this.kebab.count < 4) { hero.mouth(this.w); const k = (0.75 + Math.min(1, p.eat / 6) * 0.4) * size; this.m.makeRotationZ(-0.35).premultiply(TURN_.makeRotationY(-pose.aim)).scale(this.w2.setScalar(k)).setPosition(this.w.x + Math.cos(pose.aim) * 0.06, this.w.y - 0.16 * size, this.w.z + Math.sin(pose.aim) * 0.06); this.kebab.setMatrixAt(this.kebab.count++, this.m); this.kebab.instanceMatrix.needsUpdate = true; }
      if (!over && !p.by) if (!this.busY || at.y * this.busY > 0 || P.split(at.x) < 0.3) this.beams.add(P, state.bus, at.x, at.y, this.busY, (0.4 + night * 0.6) * (1 - P.dark(at.x) * 0.3), (hero.phase < 0.5 ? 1 : -1) * hero.open * 1.6, pose.arms === "up" || pose.body === "cheer" ? 1 : 0, size * (1 - a.low * 0.7));
      if ((a.breath -= dt) < 0 && !over && Math.abs(at.x - this.far) < 22) {
        a.breath = 0.75 + p.legs * 0.012 + Math.random() * 0.2; const hx = Math.cos(heading), hz = Math.sin(heading);
        if (night > 0.35 && p.down <= 0) this.fx.smoke(this.v.x + hx * 0.45, this.v.y + 1.42 * size, this.v.z + hz * 0.45, 1, "#dfe6ff", { a: heading, cone: 0.3, speed: 1 + a.speed * 0.5, up: 0.35, size: 0.26, life: 0.9, alpha: 0.34 });
        if (p.legs < 32 && p.down <= 0) this.fx.burst(this.v.x, this.v.y + 1.7 * size, this.v.z, 2, "#a9dcff", { speed: 1.4, up: 2.4, size: 0.09, life: 0.5 });
      }
      if (blobs < 32 && !p.by) { const s = size * (1 + a.low * 0.4); this.blobs.setMatrixAt(blobs++, this.m.makeScale(s, 1, s).setPosition(this.v.x, P.h(at.x) + 0.045, this.v.z)); }
    }
    this.blobs.count = blobs; this.blobs.instanceMatrix.needsUpdate = true;
  }
  /** The chips in the winner's hand, and the ribbon. */
  private hold(hero: Hero, role: Role, P: Path): void {
    const c = this.finale.chips; c.visible = this.home && this.won > CHIPS - 0.35; if (!c.visible) return;
    if (this.won < CHIPS) { const k = near01((this.won - CHIPS + 0.35) / 0.3); P.at(role.x + 0.95 - k * 0.2, role.y + 0.5 * (1 - k), 1.36, c.position); } else { hero.mouth(c.position); c.position.y += 0.1; }
    c.rotation.set(0, this.won * 0.8, 0);
  }
  private end(P: Path, state: WalkState, end: number, W: Content["world"]["main"], first: Place | null, at: number, now: number): void {
    const t = this.won, run = first && this.home ? this.finale.winner(Math.min(t, SLOW), first.x, first.y, end, true) : null, hit = run ? { x: run.x, y: run.y } : null; if (!first) this.finale.chips.visible = false;
    this.finale.update(P, end, W.half, first ? first.x : at, hit, t, now, this.camera.position.distanceToSquared(P.at(end - 40, 0, 0, this.v)) < this.camera.position.distanceToSquared(P.at(end + 40, 0, 0, this.w)) ? end - 1 : end + 1); void state;
    if (Math.abs(X_(first, at) - end) < 45 && Math.random() < 0.12) { P.at(end + 7.7, -5 + Math.floor(Math.random() * 4) * 1.25, 1.6, this.v); this.fx.smoke(this.v.x, this.v.y, this.v.z, 1, "#fff0dc", { speed: 0.2, up: 0.9, size: 0.4, life: 1.2, alpha: 0.22 }); }
    if (t < 0) return;
    const beat = (n: number, when: number) => { if (this.beats < n && t >= when) { this.beats = n; return true; } return false; };
    if (this.home && !this.hissed && t > 1.1) { this.hissed = true; this.doors = -0.9; tone("hiss", 1); P.at(end - 8.4, 1.7, 0.5, this.v); this.fx.smoke(this.v.x, this.v.y, this.v.z, 8, "#e6e9f6", { speed: 2.2, up: 0.5, size: 0.7, life: 1, alpha: 0.45 }); }
    if (beat(1, this.home ? HIT : 0) && first) { const x = this.home ? end : first.x + 0.6, y0 = run ? run.y : first.y; this.fx.shake(0.35); for (const s of [-1.2, 0, 1.2]) { P.at(x, y0 + s, 1.6, this.v); this.fx.burst(this.v.x, this.v.y, this.v.z, 16, s ? "#ffd34d" : "#ff5a4f", { speed: 5, up: 5, size: 0.17, life: 1.3 }); } tone("horn", 0.5); }
    if (this.home && beat(2, SLAM)) { P.at(end + 4.4, 1.4, 1.25, this.v); this.fx.shake(0.5); this.fx.star(this.v.x, this.v.y, this.v.z, 0.7); this.fx.burst(this.v.x, this.v.y, this.v.z, 10, "#ffcf4a", { speed: 3, up: 4, size: 0.09, life: 0.6 }); tone("thud", 1); tone("card", 0.5); }
    if (this.home && beat(3, CHIPS)) { P.at(end + 3.9, 1.4, 1.7, this.v); this.fx.smoke(this.v.x, this.v.y, this.v.z, 3, "#fff4e6", { speed: 0.3, up: 0.9, size: 0.2, life: 1, alpha: 0.28 }); tone("news", 0.8); tone("eat", 0.7); }
    if (beat(4, this.home ? TURN + 0.35 : 2)) for (let i = 0; i < 6; i++) { P.at((this.home ? end + 2.2 : first!.x), (i - 2.5) * 1.3, 2.6, this.v); this.fx.burst(this.v.x, this.v.y, this.v.z, 9, ["#ffd34d", "#ff5a8c", "#8ae0ff"][i % 3], { speed: 4, up: 6, size: 0.15, life: 1.6 }); }
  }
  private add<T extends { obj: THREE.Object3D }>(o: T): T { this.scene.add(o.obj); return o; }
  /** Water from the garden hoses, in a bow over the road, from side to side. */
  private drawJets(P: Path, dt: number): void {
    for (let i = this.jets.length - 1; i >= 0; i--) {
      const j = this.jets[i]; j.left -= dt; if (j.left <= 0) { this.jets.splice(i, 1); continue; }
      const swing = Math.sin(j.left * 8) * 0.34, z0 = Math.max(0, P.land(j.x, j.y)) + 1.25;
      for (let k = 0; k < 7; k++) { const u = Math.min(1, (k + Math.random()) / 7), d = u * 7.4; if (u * 0.3 > 1.1 - j.left) continue; P.at(j.x + 0.75 + d * swing, j.y + j.way * (0.8 + d), Math.max(0.05, z0 + u * 3.1 - u * u * 4.3), this.v); this.fx.burst(this.v.x, this.v.y, this.v.z, u > 0.9 ? 3 : 1, k % 3 ? "#bfe4ff" : "#ffffff", { speed: 0.25 + u * 0.9, up: u > 0.9 ? 2 : 0.2, size: 0.13 + u * 0.12, life: 0.28 }); }
    }
  }
  private dropActor(a: Actor): void { a.hero.obj.removeFromParent(); a.hero.dispose(); a.crow?.obj.removeFromParent(); a.car?.obj.removeFromParent(); a.hose?.removeFromParent(); }

  /** The ring under your feet, the beat, and which way to step when you lean over. */
  private drawSelf(state: WalkState, content: Content, self: Player | undefined, at: Place, own: Mover | null, steps: boolean, now: number): void {
    const W = content.world.main, P = this.land.path, on = !!self?.inGame && self.alive && state.phase !== "lobby" && state.phase !== "results", turn = -P.turn(at.x), tiltUp = Math.atan2(P.h(at.x + 0.5) - P.h(at.x - 0.5), 1);
    this.stepNow = false;
    this.ring.visible = on; this.beat.visible = on && steps && self!.down <= 0 && state.phase === "playing" && !self!.by; this.arrow.visible = false;
    if (self?.inGame && !self.alive && self.form === CROW) { this.ring.visible = true; P.at(at.x + 1, at.y, 0.06, this.ring.position); this.ring.scale.setScalar(0.8); return; }
    if (!on || !own) return;
    const set = (o: THREE.Object3D, x: number, y: number, up: number) => { P.at(x, y, up, o.position); o.rotation.set(0, turn, tiltUp, "YZX"); };
    set(this.ring, at.x, at.y, 0.055); this.ring.scale.setScalar(W.size * (1 + own.groove * 0.03));
    // Green between the others, red when you break the wind for everybody.
    (this.ring.material as THREE.MeshBasicMaterial).color.set(self!.lead > 8 ? "#ff8a5c" : self!.near > 1 ? "#8dffb0" : "#ffffff");
    if (this.beat.visible) {
      // One contraction per beat. Hold at the foot ring throughout the timing window.
      const off = offBeat(own.stride, W), open = Math.abs(off) < BEAT;
      const k = open ? 0 : ((off < 0 ? -off : 1 - off) - BEAT) / (1 - 2 * BEAT);
      this.stepNow = open && own.missed > W.beat * 0.6;
      set(this.beat, at.x, at.y, 0.065);
      this.beat.scale.setScalar(this.ring.scale.x * 0.75 + W.size * k);
      const m = this.beat.material;
      m.opacity = this.stepNow ? 1 : open ? 0 : 0.68 * (1 - k * k);
      m.color.set(this.stepNow ? "#fff6bf" : "#ffc541");
      if (own.groove && own.missed < this.sinceStep && own.missed < W.beat * 0.3) {
        const rush = W.surge > 0 && own.groove >= 2 && own.vx > 0.4 * W.surge && P.kind(at.x) === "last";
        P.at(at.x - 0.25, at.y, 0.16, this.v);
        this.fx.burst(this.v.x, this.v.y, this.v.z, rush ? 12 : 5, "#ffda48", {
          a: Math.PI + P.turn(at.x), cone: rush ? 0.65 : 2, speed: rush ? 5 : 2, up: 1.8, size: 0.13, life: 0.32,
        });
      }
    }
    this.sinceStep = own.missed;
    if (this.teach) { const a = this.arrow, u = (now * 0.9) % 1; a.visible = true; set(a, at.x + 1.5 + u * 1.5, at.y, 0.1); a.scale.setScalar(1.9); (a.material as THREE.MeshBasicMaterial).color.set("#ffd34d"); (a.material as THREE.MeshBasicMaterial).opacity = Math.sin(u * Math.PI); } else (this.arrow.material as THREE.MeshBasicMaterial).opacity = 0.95;
    if (Math.abs(own.tilt) > 0.33 && self!.down <= 0) {
      const s = Math.sign(own.tilt), a = this.arrow; a.visible = true;
      set(a, at.x + 0.1, at.y + s * (0.95 + Math.sin(now * 14) * 0.1), 0.1); a.rotateY(s > 0 ? -Math.PI / 2 : Math.PI / 2); a.scale.setScalar(1 + (Math.abs(own.tilt) - 0.33) * 0.9);
      (a.material as THREE.MeshBasicMaterial).color.set(Math.abs(own.tilt) > 0.68 ? "#ff4a3a" : "#ffb04a");
    }
  }

  private drawRain(storm: number, wind: number, at: Place, dt: number): void {
    this.rain.visible = storm > 0;
    if (!storm) return;
    const c = this.eye, n = this.light ? 200 : 420, d = this.drops, right = this.v.set(-Math.sin(this.land.path.turn(at.x)), 0, Math.cos(this.land.path.turn(at.x)));
    for (let i = 0; i < n; i++) {
      const k = i * 6;
      if (d[k + 1] < c.y - 8 || !d[k + 1]) { d[k] = c.x + (Math.random() - 0.5) * 34; d[k + 1] = c.y + Math.random() * 12 - 2; d[k + 2] = c.z + (Math.random() - 0.5) * 34; }
      d[k] += right.x * wind * 14 * dt; d[k + 2] += right.z * wind * 14 * dt; d[k + 1] -= 21 * dt;
      d[k + 3] = d[k] - right.x * wind * 0.5; d[k + 4] = d[k + 1] + 0.62; d[k + 5] = d[k + 2] - right.z * wind * 0.5;
    }
    this.rain.geometry.setDrawRange(0, n * 2); this.rain.geometry.attributes.position.needsUpdate = true;
  }

  /** Alone in front you catch all the wind, and you see it. */
  private drawWind(self: Player | undefined, at: Place, state: WalkState, dt: number): void {
    const much = self?.alive && state.phase === "playing" ? near01((self.lead - 6) / 10) : 0; this.crowd += (much - this.crowd) * Math.min(1, dt * 3);
    this.streaks.visible = this.crowd > 0.05; if (!this.streaks.visible) return;
    const d = this.lines, P = this.land.path, o = this.v, a = P.turn(at.x), cx = Math.cos(a), cz = Math.sin(a); P.at(at.x, at.y, 0, o);
    for (let i = 0; i < 26; i++) { const k = i * 6, far = (d[k] - o.x) * cx + (d[k + 2] - o.z) * cz; if (far < -5 || far > 12 || !d[k + 1]) { const f = 4 + Math.random() * 7, s = (Math.random() - 0.5) * 4.4; d[k] = o.x + cx * f - cz * s; d[k + 1] = o.y + 0.3 + Math.random() * 2; d[k + 2] = o.z + cz * f + cx * s; } const v = 15 * dt; d[k] -= cx * v; d[k + 2] -= cz * v; d[k + 3] = d[k] + cx * 1.3; d[k + 4] = d[k + 1]; d[k + 5] = d[k + 2] + cz * 1.3; }
    (this.streaks.material as THREE.LineBasicMaterial).opacity = this.crowd * 0.42; this.streaks.geometry.attributes.position.needsUpdate = true;
  }

  private moveCamera(state: WalkState, content: Content, self: Player | undefined, at: Place, dt: number, overview: boolean, now: number): void {
    const V = content.view.main, P = this.land.path, aspect = this.camera.aspect, tall = aspect < 1, C = this.camera, eye = this.v, look = this.w;
    const W = content.world.main, start = (parts(state.route).length - 1) * W.part, end = finish(state.route, W, content.modes[state.mode] ?? Object.values(content.modes)[0]), race = self?.alive ? near01((at.x - start) / 40) : 0;
    let quick = V.follow, fov = tall ? 66 : 50;
    if (overview || state.phase === "countdown") {
      // From the front: everybody in the evening sun, and the bus behind them.
      const u = state.phase === "countdown" ? near01(1 - (state.timer - 0.4) / 2.2) : 0, t = Math.sin(now * 0.14) * 1.6;
      // Seen from the first one, because how far away the bus starts differs per mode.
      let first = -Infinity; for (const p of state.players.values()) if (p.inGame && p.alive) first = Math.max(first, p.x);
      if (first === -Infinity) first = state.bus + 22;
      P.at(first + 7.6 + (tall ? 6 : 0), -3.4 + t, 1.75 + (tall ? 0.8 : 0), eye); P.at(first - 10, 0.3, 1.75 - (tall ? 0.5 : 0), look); if (!u) fov = tall ? 60 : 38;
      if (u > 0) { const k = u * u * (3 - 2 * u), a = P.at(at.x - V.back - (tall ? 3.4 : 2), at.y * 0.7, V.height + (tall ? 1.6 : 0.5), new THREE.Vector3()), b = P.at(at.x + 5, at.y * 0.5, tall ? 0.2 : 0.4, new THREE.Vector3()), up = Math.sin(k * Math.PI) * 5; eye.lerp(a, k); eye.y += up; eye.addScaledVector(new THREE.Vector3(-Math.sin(P.turn(at.x)), 0, Math.cos(P.turn(at.x))), Math.sin(k * Math.PI) * (tall ? 6 : 9)); look.lerp(b, k); look.lerp(P.at(at.x, at.y, 1, new THREE.Vector3()), Math.sin(k * Math.PI) * 0.7); }
      quick = 30;
    } else if (state.phase === "results") {
      const best = [...state.players].find(([, p]) => p.place === 1), w = best ? this.actors.get(best[0]) : null, x = w?.x ?? at.x, y = w?.y ?? at.y, t = this.won;
      if (t < CUT || !this.home) {
        // From the front, as low as a knee: a face, a ribbon, and the lights of the bus behind it.
        if (this.home) { const k = ease01(t / 2.4); P.at(end + (tall ? 4.4 : 3.5) - k * 0.2, 0.9 - k * 0.5 + y * 0.3, 0.62 + k * 0.25, eye); P.at(end - 1.6, y * 0.4, tall ? 1.5 : 1.36, look); fov = tall ? 62 : 50 - k * 5; quick = 60; if (t < 0.12) { this.eye.copy(eye); this.look.copy(look); this.zoom = fov; } }
        else { const k = Math.min(1, t / 6), late = near01((t - CUT) / 0.8); const to = x + (tall ? 4.6 : 3.5) + k * 0.8 + late * 2.2, room = this.home ? Math.min(to, end + 3.7) : to; P.at(room, y * 0.8 + 0.75 - k * 0.6, 0.55 + late * 0.8, eye); P.at(x - 1.4, y * 0.85, (tall ? 1.35 : 1.42) + late * 0.15, look); fov = (tall ? 60 : 47) + Math.min(14, (to - room) * 7);
        quick = t < 0.02 || this.fresh ? 60 : 12; if (t < 0.12) { this.eye.copy(eye); this.look.copy(look); this.zoom = fov; } }
      } else if (t < TURN - 0.05) {
        // Over the shoulder at the counter.
        P.at(end + 1.5 + (t - CUT) * 0.2, tall ? -0.6 : -0.9, 1.8, eye); P.at(end + 4.5, 1.45, 1.35, look); fov = tall ? 62 : 48; quick = 8; if (t < CUT + 0.12) { this.eye.copy(eye); this.look.copy(look); this.zoom = fov; }
      } else {
        const a = Math.sin(now * 0.3) * 0.7; P.at(end - (tall ? 5.8 : 4.4), 1 + a, 1, eye); P.at(end + 3, 0.9, tall ? 2.6 : 2.35, look); fov = tall ? 64 : 52; quick = 5;
      }
    } else if (self && !self.alive && self.form === FAN) {
      const s = Math.sign(at.y) || 1; P.at(at.x + 5.5, at.y + s * 2.2, 3.8, eye); eye.y = Math.max(eye.y, P.h(at.x) + P.land(at.x + 5, at.y + s * 2) + 2); P.at(at.x - 8, 0, 0.7, look);
    } else {
      // Behind you, over the edge of the roof of the bus when it is close. See lens.ts.
      const crow = self && !self.alive && self.form === CROW, dark = P.dark(at.x - 3, 6), with_ = !state.side || at.y * state.side > 0, wide = Math.min(1, P.split(at.x - 4) / 3);
      if (crow) at = this.sky(at, P);
      const walk = VIEW.walk(aspect, race, V), far = crow ? 4.2 + 2.4 * near01((at.x - state.bus) / 5) : walk.back - (self && !self.alive ? 1.6 : 0), gap = with_ ? at.x - state.bus : Infinity;
      const lens = crow ? { back: far, high: at.z + 3.1, down: tall ? 0.52 : 0.45, fov: tall ? 66 : 54 } : behind(gap, far, walk.high, walk.fov, walk.feet, P.h(state.bus - 1) - P.h(at.x), lerp(9, VIEW.vault, Math.min(1, dark * 2)));
      const x = at.x - lens.back, y = lerp(at.y * (0.72 + 0.18 * wide), Math.max(-2, Math.min(2, at.y * 0.72)), dark);
      P.at(x, y, 0, eye); eye.y = Math.max(P.h(at.x) + lens.high, P.h(x) + P.land(x, y) + 1.9); P.at(x + 10, at.y * (0.5 + 0.4 * wide), 0, look); look.y = eye.y - Math.tan(lens.down) * 10; fov = lens.fov;
      quick = 14;
    }
    // From one kind of picture to another it takes its time, and after that it stays with you.
    const kind = state.phase === "results" ? 3 : overview || state.phase === "countdown" ? 2 : self?.alive ? 0 : 1; if (kind !== this.kind) { this.kind = kind; this.calm = kind < 2 ? 1 : 0; } this.calm = Math.max(0, this.calm - dt / 0.9); if (kind < 2) quick = lerp(quick, 3.5, this.calm);
    const k = this.fresh ? 1 : 1 - Math.exp(-quick * dt);
    if (this.fresh || this.eye.distanceTo(eye) > 60) { this.eye.copy(eye); this.look.copy(look); this.fresh = false; }
    this.eye.lerp(eye, k); this.look.lerp(look, k);
    const shake = this.fx.trauma ** 2 * 0.5 * V.shake;
    this.zoom += (fov - this.zoom) * (this.fresh ? 1 : Math.min(1, dt * 4)); if (Math.abs(C.fov - this.zoom) > 0.02) { C.fov = this.zoom; C.updateProjectionMatrix(); }
    C.position.copy(this.eye); C.position.x += Math.sin(now * 61) * shake; C.position.y += Math.cos(now * 53) * shake;
    C.lookAt(this.look);
    C.updateMatrixWorld();
  }

  /** Where a crow is to be seen: in a tunnel it flies between the walls, and in front of the bus. */
  private sky(at: Place, P: Path): Place { const k = Math.min(1, P.dark(at.x, 5) * 1.6), w = 2.7; return k > 0 ? { ...at, y: lerp(at.y, Math.max(-w, Math.min(w, at.y)), k) } : at; }
  private film(id: string, seconds: number): void { if (this.shot.left > 0 || this.threat > 0.75) return; this.shot.id = id; this.shot.left = seconds; this.wait = 0; }
  private near(x: number): number { return near01(1 - Math.abs(x - this.far) / 26); }
  /** Particles, shake and sound of an effect. */
  event(f: Fx): void {
    if (!this.state || !this.land.path) return;
    const F = this.fx, P = this.land.path;
    if (f.k === "news") { tone(f.good ? "news" : "bad", 0.6); return; }
    if (f.k === "say") return;
    const a = this.actors.get(f.id), mine = f.id === this.me || ("to" in f && f.to === this.me), loud = mine ? 1 : this.near(f.x) * 0.65, p = P.at(f.x, f.y, 0.5, new THREE.Vector3()), t = (n: ToneName, g = 1) => tone(n, loud * g);
    const c = colorOf(this.state.players.get(f.id)), puff = (n: number, color: string, o: object = {}, up = 0) => F.burst(p.x, p.y + up, p.z, n, color, { speed: 3, up: 3, size: 0.2, life: 0.6, ...o });
    if (mine && (f.k === "card" || f.k === "out")) { F.shake(0.9); this.feel.hit(0.12); this.feel.punch(0.6); navigator.vibrate?.(150); }
    if (f.k === "card" || f.k === "spared") this.honk = 0;
    // The best picture is from the front. Whatever just happened there is in the mirror for a moment.
    if ((f.k === "card" || f.k === "heart" || f.k === "betray" || (f.k === "do" && f.what === "up")) && !mine || (f.k === "do" && f.what === "arm" && mine)) this.film(f.k === "betray" ? f.to : f.id, 1.6);
    if (f.k === "out") { this.doors = 0; P.at(this.state.bus + 0.1, 1.2, 1, this.w); F.smoke(this.w.x, this.w.y, this.w.z, 9, "#e6e9f6", { speed: 2.4, up: 0.8, size: 0.8, life: 0.8, alpha: 0.5 }); }
    if (f.k === "card") { puff(16, "#ffd23c", { speed: 5, up: 6 }, 1); t("horn", 0.9); t("thud"); t("card"); if (a) a.flash = 1; return; }
    if (f.k === "spared") { puff(14, "#ff8fb0", { gravity: -1, speed: 2 }, 1); t("horn", 0.5); t("heart"); return; }
    if (f.k === "heart") { puff(9, "#ff8fb0", { gravity: -2, speed: 1.6, up: 2 }, 1.2); t("heart", 0.8); return; }
    if (f.k === "betray") { puff(10, "#8fe06a", { gravity: -1, speed: 2 }, 1.4); t("snake"); return; }
    if (f.k === "out") { if (a) { a.gone = 0.001; a.from.copy(a.hero.obj.position); } tone("door", 0.9); tone("out", mine ? 1 : 0.7); puff(18, c, { speed: 5, up: 6 }); return; }
    if (f.k === "back") { a?.hero.act("back"); tone("door", 0.8); tone("news", 0.6); puff(18, c, { speed: 4, up: 5 }); return; }
    if (f.k !== "do") return;
    switch (f.what) {
      case "fall": puff(7, "#c9b59a"); F.dust(p.x, p.z, 6, { y: p.y - 0.4 }); if (this.near(f.x) > 0.5) F.star(p.x, p.y + 0.9, p.z, 0.7); t("thud"); if (a) { a.fell = 0; a.way = f.n || 1; } if (mine) { F.shake(0.45); this.feel.hit(0.06); } break;
      case "push": a?.hero.act("throw"); t("push"); if (f.to) { const b = this.actors.get(f.to); if (mine) { this.feel.hit(0.05); const w = P.turn(f.x) + Math.PI / 2; this.feel.kick(Math.cos(w) * f.n, Math.sin(w) * f.n, 0.25); } F.star(p.x, p.y + 0.6, p.z, 0.55, "#ffffff"); if (b) { b.flash = 0.7; b.hero.act("hit"); } puff(5, "#ffffff"); } break;
      case "trip": case "throw": a?.hero.act("throw"); t("trip"); puff(7, "#ffffff"); break;
      case "up": t("up"); puff(6, "#9dffb0", { gravity: 0 }, 0.8); break;
      case "arm": t("arm"); break; case "loose": t("loose", 0.6); break; case "lift": t("lift"); break;
      case "take": t("take"); puff(7, f.n ? "#f2b33c" : "#8fd8ff", { gravity: 4 }); break;
      case "drink": case "share": t("drink"); puff(8, "#8fd8ff", { gravity: 6 }, 1); break;
      case "splash": F.burst(p.x, p.y - 1, p.z, 34, "#a9c4f0", { speed: 5, up: 11, size: 0.3, life: 0.9 }); t("splash"); if (mine) F.shake(0.4); break;
      case "slip": t("slip"); puff(6, "#ffd93c"); break;
      case "hole": t("hole"); puff(5, "#8b8594"); if (mine) F.shake(0.35); break;
      case "bump": t("push", 0.4); break;
      case "bark": t("bark", 0.8); break; case "bite": t("bite"); puff(5, "#a8692e"); break; case "shoo": t(f.n ? "loose" : "yelp", 0.7); break;
      case "fly": t("caw"); t("lift"); puff(12, "#2b2833", { gravity: 1.5, speed: 2.4 }, 1.6); break;
      case "blind": tone("caw", 1); tone("hiss", 0.8); puff(22, "#2b2833", { gravity: 2, speed: 4 }, 2.3); if (this.near(f.x) > 0.4) F.shake(0.3); break;
      case "caw": case "drop": t("caw"); puff(4, "#2b2833", { gravity: 2 }, 2.4); break; case "peel": t("caw", 0.8); break;
      case "horn": if (!f.id) this.honk = 0; tone("horn", f.n === 2 ? 1 : loud * 0.8); break;
      case "crash": puff(20, f.id ? "#ffffff" : "#5a3346", { speed: 7, up: 7, size: 0.3 }); t(f.id ? "thud" : "piano"); if (!f.id) tone("piano", 0.9); if (mine) F.shake(0.8); break;
      case "five": t("five"); puff(9, "#ffe08a", { gravity: 0 }, 1.2); break;
      case "hose": { this.jets.push({ x: f.x, y: f.y, way: f.y > 0 ? -1 : 1, left: 1.1 }); t("splash", 0.8); break; }
      case "form": t("caw", 0.5); break; case "lamp": t("take"); break; case "gate": tone("gate", 0.7); break;
      case "together": puff(4, "#ffe08a", { gravity: -1, speed: 1.4, size: 0.12 }, 0.2); if (mine) t("together", 0.5); break;
      case "moo": t("moo", 0.8); break;
      case "stumble": t("push", 0.6); a?.hero.act("hit"); F.dust(p.x, p.z, 4, { y: p.y - 0.4 }); puff(3, "#8a7a6a"); if (mine) { F.shake(0.25); } break;
      case "bells": tone("bells", 0.9 * Math.max(0.3, this.near(f.x))); break;
      case "train": tone("train", 1); break; case "open": tone("gate", 0.5); break;
      case "coffee": t("drink"); t("good"); puff(10, "#ffd9a0", { gravity: -1, speed: 1.6 }, 0.9); break;
      case "grab": t("eat"); t("push"); puff(8, "#f2b33c", { gravity: 5, speed: 2.5 }, 1); a?.hero.act("throw"); break;
      case "kebab": t("eat"); t("heart", 0.6); puff(12, "#f2b33c", { gravity: 5, speed: 2.5 }, 1); a?.hero.act("throw"); break;
      case "umbrella": t("open"); break; case "bike": case "ring": t("ring"); break;
    }
  }
}
/** Your last steps on the road: grey, and gold for as long as you walk on the beat. */
class Steps {
  private mesh: THREE.InstancedMesh; private n = 0; private was = -1; private o = new THREE.Object3D(); private v = new THREE.Vector3(); private c = new THREE.Color(); private born = new Float32Array(24).fill(-99); private good = new Float32Array(24); private t = 0;
  constructor(scene: THREE.Object3D) {
    const map = drawn(64, (g) => { g.fillStyle = "#fff"; g.beginPath(); g.ellipse(24, 32, 17, 11, 0, 0, 7); g.fill(); for (const [x, y, r] of [[46, 23, 6], [50, 32, 5], [48, 40, 4.5], [43, 46, 4]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.5, 0.34).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 24); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
    this.o.scale.setScalar(0); this.o.updateMatrix(); for (let i = 0; i < 24; i++) { this.mesh.setMatrixAt(i, this.o.matrix); this.mesh.setColorAt(i, this.c.set("#000")); } scene.add(this.mesh);
  }
  update(P: Path, state: WalkState, _me: string, self: Player | undefined, own: { stride: number; groove: number } | null, at: Place, W: Content["world"]["main"], dt: number): void {
    this.t += dt; const on = !!self?.alive && !!own && state.phase === "playing" && !self.by && self.down <= 0; this.mesh.visible = state.phase === "playing";
    const k = own ? Math.floor((own.stride / W.beat) * 2) : 0;
    if (on && k !== this.was) { this.was = k; const i = this.n++ % 24, s = k % 2 ? 1 : -1; P.at(at.x - 0.05, at.y + s * 0.15, 0.035, this.v); this.o.position.copy(this.v); this.o.rotation.set(0, -P.turn(at.x) - at.aim, 0); this.o.scale.set(1, 1, s); this.o.updateMatrix(); this.mesh.setMatrixAt(i, this.o.matrix); this.mesh.instanceMatrix.needsUpdate = true; this.born[i] = this.t; this.good[i] = own!.groove; }
    for (let i = 0; i < 24; i++) { const a = near01(1 - (this.t - this.born[i]) / 3.2), g = this.good[i]; this.mesh.setColorAt(i, this.c.setRGB(0.12, 0.12, 0.15).lerp(GOLD, g / 5).multiplyScalar(a * (g ? 1 : 0.6))); } this.mesh.instanceColor!.needsUpdate = true;
  }
}
const GOLD = new THREE.Color(1.5, 0.95, 0.25);
