import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { play } from "../../../core/client/audio.ts";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { software } from "../../../core/client/device.ts";
import { Effects } from "../../../core/client/effects.ts";
import { ModernBody } from "../../../core/client/models.ts";
import { roomAt } from "../deck.ts";
import { EYE } from "../move.ts";
import { C, H } from "../parts.ts";
import { HOME, homeAt, placeAt } from "../home.ts";
import { FIRST_PLACE, PLACES } from "../places.ts";
import type { Fx, Player, Ship, ShipState } from "../schema.ts";
import type { Content, LevelDef } from "../spec.ts";
import { lastColor } from "../toys.ts";
import { isSeat, pieceOf } from "../pieces.ts";
import { GAZE, drawMirrors } from "./bridge.ts";
import { Display } from "./showpiece.ts";
import { Chase } from "./chase.ts";
import { LAMPS, felted, weave } from "./craft.ts";
import { Doll } from "./doll.ts";
import { heightAt, highOf, levelOf, overOthers } from "./depth.ts";
import { FloorShade, type Shade } from "./floor.ts";
import { calls, war } from "./war.ts";
import { EveningView } from "./evening.ts";
import { MomentsView } from "./moments.ts";
import { Swat } from "./swat.ts";
import { GloveView, stars } from "./glove.ts";
import { FIRE, cyl, dot, free, fuse, group, level, mesh, random, ring, seal, shadows, FLEET, SPACE, STEMS } from "./kit.ts";
import { packs } from "./models.ts";
import { thingKey, thingView } from "./pieces.ts";
import { HomesView, colorOfHome } from "./home.ts";
import { Suds, driveVan } from "./outings.ts";
import { placeView, type PlaceView } from "./places.ts";
import { FarShip, NearShip } from "./ship.ts";
import { SUN, Sky } from "./sky.ts";
import { engines, note, plop, slap } from "./sounds.ts";
import { VIEWER, WIND } from "./nature.ts";
import { STUCK } from "./stickers.ts";
import { dressUp, spotOn, type Spot } from "./worn.ts";

export interface At { x: number; y: number; z: number; aim: number; pitch: number }
export interface Orbit { yaw: number; pitch: number; far: number; x: number; y: number; z: number; /** For the camera behind a ship that flies. */ fov?: number; roll?: number; /** Surface normal for a close look on a planet. */ up?: [number, number, number] }
/** Where a ship is drawn. `h` is how high it flies, `up` how far it rises above ships that wait, and `pitch` how much its nose points up. */
interface Soft { x: number; y: number; a: number; h: number; up: number; pitch: number }
interface Loose { far: FarShip; rope: THREE.Group; line: THREE.Mesh; spin: number }
interface Actor { pal: Display; body: ModernBody; obj: THREE.Group; key: string; x: number; y: number; z: number; held: THREE.Object3D | null; kind: string; color: string; stars: THREE.Group | null; dizzy: number }
const PIANO = [262, 294, 330, 349, 392, 440, 494, 523];

/** A narrow lens for looking at a whole ship, so that round things stay round at the edge of the screen. */
const LENS = 36;
const BALL = new THREE.Vector3();
/** Draws the ships. It only reads the game and never changes it. Your own ship is always in the middle, and space turns around it. */
export class ShipView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.05, 700);
  readonly fx: Effects;
  readonly near = new NearShip();
  /** The planet of everybody. */
  readonly homes = new HomesView();
  private atHome = false;
  /** What you build on and stick things to: the ship, or the planet where you are. */
  get work(): NearShip { return this.atHome ? this.homes.near : this.near; }
  /** Looks at the ship from outside, for the menu and for building. */
  orbit: Orbit | null = null;
  /** The camera behind the ship, for whoever flies it. `flies` says that `orbit` comes from there. */
  readonly chase = new Chase();
  flies = false;
  /** 0 to 1 while the captain leaves through the window. */
  leap = 0;
  private trails: THREE.LineSegments;
  /** How much of the top of the screen is covered while you build from outside. */
  shade = 0;
  private shaded = 0;
  /** How far the middle of the picture moves to stay next to the tray, in pixels. */
  planetOffset = 0;
  /** The ship from above without its roof, for choosing rooms. */
  doll!: Doll;
  /** Shows the round yellow buttons on the walls. */
  pluses = false;
  /** Somebody builds on a planet, so its pieces stay loose. */
  builds = false;
  /** Milliseconds that drawing takes on the processor, and the shapes in the picture. */
  cost = 0;
  /** The sky with its stars. The race and the scrapyard borrow it. */
  readonly space = new THREE.Group();
  private heaven: Sky;
  private dust: THREE.Points;
  private sun = new THREE.DirectionalLight("#ffe2b8", 3.6);
  private rim = new THREE.DirectionalLight("#7fa0ff", software ? 0 : 0.9);
  private hemi = new THREE.HemisphereLight("#b9c8ff", "#5a4a78", 1.15);
  private party = new THREE.PointLight("#ff5fa2", 0, 7);
  private far = new Map<string, FarShip>();
  private wrecks = new Map<string, Loose>();
  private places: PlaceView[] = [];
  private modern = "";
  private actors = new Map<string, Actor>();
  private hand = new THREE.Group();
  private gloves = new Map<string, GloveView>();
  private tilt = 0;
  private handKind = "";
  private time = 0;
  private eye = new THREE.Vector3();
  private quality = 0;
  private gaps: number[] = [];
  private mobile = false;
  private level = "";
  private keys = 0;
  private bob = 0;
  /** A short nod of the camera, for a slap. */
  private punch = 0;
  private boost = 0;
  /** Where the ships are drawn: a little behind the server, so that they fly smoothly. */
  private soft = new Map<string, Soft>();
  private flash = document.getElementById("wink")!;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !software, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = !software;
    this.renderer.toneMapping = software ? THREE.NoToneMapping : THREE.NeutralToneMapping;
    this.sun.castShadow = !software;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.mapSize.setScalar(matchMedia("(pointer: coarse)").matches ? 1024 : 2048);
    this.sun.shadow.radius = 2.5;
    const s = this.sun.shadow.camera;
    s.left = s.bottom = -9; s.right = s.top = 9; s.near = 1; s.far = 60;
    if (!software) {
      const reflect = () => {
        const room = new RoomEnvironment(), p = new THREE.PMREMGenerator(this.renderer);
        const baked = p.fromScene(room, 0.04);
        this.scene.environment = baked.texture;
        room.dispose(); p.dispose();
        return baked;
      };
      this.scene.environmentIntensity = 0.5;
      let environment = reflect();
      // Both the room reflections and the static floor shadows live only on the GPU.
      canvas.addEventListener("webglcontextlost", () => environment.dispose());
      canvas.addEventListener("webglcontextrestored", () => {
        environment = reflect();
        this.near.darkens = 2;
      });
    } else this.hemi.intensity = 2.6;
    weave(this.renderer);
    this.heaven = new Sky(this.renderer);
    const r = random(9), g = new THREE.BufferGeometry(), p = new Float32Array(260 * 3);
    for (let i = 0; i < 260; i++) p.set([r() * 60, r() * 26 - 11, r() * 60], i * 3);
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    this.dust = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.09, color: "#dfe6ff", transparent: true, opacity: 0.7, depthWrite: false, map: dot() }));
    this.dust.frustumCulled = false;
    const tg = new THREE.BufferGeometry(); tg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(260 * 6), 3)); tg.setAttribute("color", new THREE.BufferAttribute(Float32Array.from({ length: 260 * 6 }, (_, i) => (i % 6 < 3 ? 1 : 0)), 3));
    this.trails = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: "#bcd4ff", vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); this.trails.frustumCulled = false;
    this.space.add(this.heaven.obj, this.dust, this.trails);
    this.camera.add(this.hand);
    this.hand.position.set(0.3, -0.26, -0.55);
    this.scene.add(this.camera, this.space, this.near.obj, this.homes.obj, this.hemi, this.rim, this.sun, this.sun.target, this.party);
    this.near.obj.add(this.moments.obj, this.evening.obj);
    this.fx = new Effects(this.scene);
    this.doll = new Doll(this.near); this.scene.add(this.doll.sky); for (const l of [this.hemi, this.rim, this.sun]) l.layers.enable(1);
    this.doll.dust = (x, z) => { for (let i = 0; i < 16; i++) { const a = i * 0.3927; this.fx.smoke(x + Math.cos(a) * 1.5, 0.15, z + Math.sin(a) * 1.5, 2, "#fff0d6", { a, cone: 0.5, speed: 2.4, up: 0.5, size: 0.42, life: 0.7, alpha: 0.5, glow: 0.4 }); } };
    // A sticker hits the wall: a ring of dust, and a nudge.
    this.near.thump = this.homes.near.thump = (at, right, up, n, half, far) => {
      const N = Math.round(9 + half * 14), r = right.clone().normalize(), u = up.clone().normalize(), d = new THREE.Vector3(), p = new THREE.Vector3();
      for (let i = 0; i < N; i++) {
        const a = (i / N) * 6.283, speed = 1 + half * 1.2; p.copy(at).addScaledVector(right, Math.cos(a) * 0.8).addScaledVector(up, Math.sin(a) * 0.8).addScaledVector(n, 0.05); d.copy(r).multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a)).addScaledVector(n, 0.25);
        this.fx.smoke(p.x, p.y, p.z, 1, "#fff3df", { a: Math.atan2(d.z, d.x), cone: 0.2, speed: speed * Math.hypot(d.x, d.z), up: d.y * speed, size: 0.07 + half * 0.13, life: 0.4, alpha: 0.34, glow: 0.45 });
      }
      this.swats.lands(at);
      if (far < 6) this.punch = Math.min(0.03, 0.007 + half * 0.03);
    };
    this.homes.burst = (p) => this.fx.burst(p.x, p.y, p.z, 12, "#ffffff", { speed: 2, size: 0.08, life: 0.4 });
    addEventListener("resize", () => this.resize());
    this.resize();
  }
  /** Nobody looks: no sound of engines either. */
  hush(): void { engines(0); this.boost = 0; this.gaps = []; }
  setMobile(on: boolean): void { this.mobile = on; this.resize(); }
  private resize(): void {
    let ratio = Math.min(this.mobile ? 1.5 : 2, devicePixelRatio) * [1, 0.8, 0.65, 0.5][this.quality];
    // Drawing on the processor only goes with few points.
    if (software) ratio = Math.min(ratio, Math.sqrt([260_000, 160_000, 90_000, 50_000][this.quality] / (innerWidth * Math.max(1, innerHeight))));
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / Math.max(1, innerHeight);
    this.sun.castShadow = !software && this.quality < 2;
  }
  /** Things in the distance that would be a few pixels big are not drawn at all. */
  private small: { m: THREE.Mesh; r: number }[] = [];
  private listed = 0;
  private turn = 0;
  private thin(dt: number): void {
    if ((this.listed -= dt) <= 0) {
      this.listed = 1.5; this.small.length = 0;
      const add = (o: THREE.Object3D) => { const m = o as THREE.Mesh; if (!m.isMesh || !m.geometry || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); this.small.push({ m, r: m.geometry.boundingSphere!.radius }); };
      for (const p of this.places) p.obj.traverse(add);
      for (const f of this.far.values()) f.obj.traverse((o) => { o.userData.ship = true; add(o); });
      this.homes.obj.traverse(add);
    }
    const e = this.camera.position, k = 0.0065 * Math.tan((this.camera.fov * Math.PI) / 360) * [1, 1.4, 2, 3][this.quality];
    // A sixth of them every frame.
    this.turn = (this.turn + 1) % 6; let made = false; const glance = (this.orbit || this.atHome ? 1 : 1.6) * (this.mobile ? 1.5 : 1);
    for (let i = this.turn; i < this.small.length; i += 6) { const { m, r } = this.small[i], w = m.matrixWorld.elements, d = Math.hypot(w[12] - e.x, w[13] - e.y, w[14] - e.z), size = r * Math.hypot(w[0], w[1], w[2]); m.layers.mask = d > 12 && size < d * k * 2 ? 0 : 1; if (!made && m.layers.mask) made = level(m, (d - r * 0.6) * glance, m.userData.stems ? STEMS : m.userData.ship ? FLEET : SPACE); }
    if (!made) this.near.detail(e, !this.orbit && !this.atHome, software ? 2 : this.mobile ? 1 : 0);
  }
  /** Call every frame with the milliseconds since the last one. Lowers the quality when this device cannot keep up. */
  pace(ms: number): void {
    if (ms > 1000 || document.hidden) { this.gaps = []; return; }
    this.gaps.push(ms);
    if (this.gaps.length < 100) return;
    const usual = this.gaps.sort((a, b) => a - b)[50];
    this.gaps = [];
    if (usual > (software ? 40 : 20) && this.quality < 3) { this.quality++; this.resize(); }
  }

  // ---------------------------------------------------------------- every frame

  private suds = new Suds();
  private flown(id: string, s: Ship, dt: number, state: ShipState): Soft {
    let q = this.soft.get(id);
    if (!q || Math.hypot(q.x - s.x, q.y - s.y) > 12) this.soft.set(id, (q = { x: s.x, y: s.y, a: s.a, h: heightAt(s.x, s.y, state), up: 0, pitch: 0 }));
    const k = 1 - Math.exp(-dt * 16), da = Math.atan2(Math.sin(s.a - q.a), Math.cos(s.a - q.a)), dx = (s.x - q.x) * k, dy = (s.y - q.y) * k, old = q.h + q.up;
    q.x += dx; q.y += dy; q.a += da * k;
    q.h = heightAt(q.x, q.y, state); q.up += (overOthers(s) - q.up) * (1 - Math.exp(-dt * 1.7));
    // The nose points where it goes, up or down.
    const far = Math.hypot(dx, dy), rise = far > 0.01 ? Math.atan2(q.h + q.up - old, far) : 0; q.pitch += (Math.max(-0.7, Math.min(0.7, rise)) * 0.85 - q.pitch) * (1 - Math.exp(-dt * 2.4));
    return q;
  }
  update(state: ShipState, content: Content, me: string, at: (id: string, p: Player) => At, dt: number): void {
    const start = performance.now(), self = state.players.get(me)!, id = state.ships.has(self.ship) ? self.ship : me, ship = state.ships.get(id);
    this.time += dt; STUCK.time.value = FIRE.value = this.time;
    const level = content.levels[state.level] ?? Object.values(content.levels)[0];
    this.sky(level);
    if (!ship) return;
    driveVan(state, dt);
    this.atHome = self.on >= HOME;
    const on = this.orbit && !this.atHome ? 0 : self.on, place = placeAt(state, on) ?? null, mine = at(me, self), wink = this.shown !== `${id},${on}`;
    if (wink) this.wink(`${id},${on}`);
    // Where the middle of the picture is in space, and which way it points.
    const own = this.flown(id, ship, dt, state), ax = place?.x ?? own.x, ay = place?.y ?? own.y, aa = place ? 0 : own.a, level0 = place ? levelOf(on) : own.h + own.up, high = (place ? place.r * 0.55 - 1 : 0) - level0, ca = Math.cos(aa), sa = Math.sin(aa);
    const put = (o: THREE.Object3D, x: number, y: number, z: number, a: number) => { const dx = x - ax, dy = y - ay; o.position.set(dx * ca - dy * sa, z + high, dx * sa + dy * ca); o.rotation.y = a - aa; };

    this.brief(state, content, me, id);
    this.aim(self, ship, mine, place !== null, dt, content.view.main.fov);
    for (const s of this.near.lifted) if (![...state.players.values()].some((p) => p.ship === id && !p.on && String(p.seat) === s)) this.near.lifted.delete(s);
    for (const p of state.players.values()) if (p.alive && p.ship === id && p.seat && !p.on && isSeat(ship.pieces.get(String(p.seat))?.what ?? "")) this.near.lifted.add(String(p.seat));
    put(this.near.obj, own.x, own.y, own.h + own.up, own.a); if (!this.flies) this.chase.stop(); this.near.obj.rotation.z = this.near.obj.rotation.x = 0; if (this.flies) { this.near.obj.rotation.z = this.chase.lean; this.near.obj.rotation.x = -Math.min(0.09, this.chase.speed * 0.006) - own.pitch; this.near.obj.position.y += Math.sin(this.time * 1.1) * 0.12; } this.near.outside = !!this.orbit || !!place;
    this.near.title = state.players.get(id)?.name || state.names.get(id) || "";
    this.near.update(ship, id, this.colorOfShip(state, id, ship), { t: this.time, engines: ship.burn, note: (hz, time, type, to) => note(hz, time, type, to), last: () => this.last(state) }, this.orbit || place ? null : this.eye, this.spray, dt, this.pluses && !place, this.pluses || !!this.orbit);

    if (!this.places.length || this.modern !== packs()) { for (const p of this.places) free(p.obj); this.modern = packs(); this.places = PLACES.map((_, i) => placeView(i)); this.scene.add(...this.places.map((p) => p.obj)); }
    this.places.forEach((p, i) => {
      put(p.obj, PLACES[i].x, PLACES[i].y, highOf(i) - PLACES[i].r * 0.55 + 1, 0); shadows(p.obj, place === PLACES[i]); p.see(p.obj.position.distanceTo(this.camera.position)); p.obj.visible = !this.blocks(p.obj.position, PLACES[i].r);
      p.tick(dt, this.time, place === PLACES[i] ? new THREE.Vector3(mine.x, mine.z, mine.y) : null, state);
    });
    this.suds.update(state, this.time, (k) => (k === id && this.near.obj.visible ? this.near.obj : this.far.get(k)?.obj), this.scene);
    if (place?.solids.some((s) => s.hot)) this.scorch(state, on, place.solids, me);
    this.near.names = state.names;
    let may = this.homes.update({ state, dt, t: this.time, may: !this.near.busy, builds: this.builds, inspect: !!this.orbit?.up, on: this.atHome ? on : 0, goes: ship.goes, x: ax, y: ay, eye: this.eye, put, spray: this.spray, last: () => this.last(state) });
    if (place && !this.orbit) this.few(state, on); if (this.orbit && !this.atHome) this.homes.balls(state, (o, r) => { if (this.blocks(o.position, r)) o.visible = false; });
    this.skies(state);
    for (const [k, f] of this.far) if (!state.ships.has(k) || (k === id && !(place && !this.orbit))) { f.dispose(); f.obj.removeFromParent(); this.far.delete(k); }
    for (const [k, s] of state.ships) {
      // From a planet your own ship is just one of the ships up there.
      if (k === id && !(place && !this.orbit)) continue;
      let f = this.far.get(k);
      if (!f) { this.far.set(k, (f = new FarShip())); this.scene.add(f.obj); }
      const q = this.flown(k, s, dt, state);
      put(f.obj, q.x, q.y, q.h + q.up, q.a); f.obj.visible = !this.blocks(f.obj.position, 6); f.obj.rotation.order = "YXZ"; f.obj.rotation.x = -q.pitch;
      if (f.update(s, this.colorOfShip(state, k, s), this.time, dt, may, state.names, state.players.get(k)?.name || state.names.get(k))) may = false;
    }
    this.near.obj.visible = !this.far.has(id) || !this.far.get(id)!.obj.children.length;
    for (const [k, w] of this.wrecks) if (!state.wrecks.has(k)) { w.far.dispose(); w.far.obj.removeFromParent(); w.rope.removeFromParent(); this.wrecks.delete(k); this.soft.delete(k); }
    for (const [k, s] of state.wrecks) {
      let w = this.wrecks.get(k);
      if (!w) {
        const line = mesh(cyl(0.05, 0.05, 1, 8), "#e2b36b"), hook = group(mesh(ring(0.34, 0.09, 18), "#c3cad8"), mesh(ring(0.2, 0.07, 14), "#c3cad8", [0, -0.45, 0]));
        fuse(hook);
        this.wrecks.set(k, (w = { far: new FarShip(), rope: group(line, hook), line, spin: 0 }));
        this.scene.add(w.far.obj, w.rope);
      }
      const q = this.flown(k, s, dt, state), o = w.far.obj, from = s.hook === id ? this.near.obj : this.far.get(s.hook)?.obj;
      put(o, q.x, q.y, q.h, q.a);
      // It turns over slowly, until somebody has it on a rope.
      w.spin += ((from ? 0 : 1) - w.spin) * Math.min(1, dt * 2);
      o.rotation.x = Math.sin(this.time * 0.9) * 0.45 * w.spin; o.rotation.z = Math.cos(this.time * 0.7) * 0.4 * w.spin; o.position.y += Math.sin(this.time * 1.3) * 0.4 * w.spin;
      if (w.far.update(s, colorOf({ color: s.color, team: 0 }), this.time, dt, may, state.names)) may = false;
      w.rope.visible = !!from;
      if (from) {
        const a = from.position.clone().add(new THREE.Vector3(0, 3.3, 0)), b = o.position.clone().add(new THREE.Vector3(0, 2.2, 0)), out = b.clone().sub(a).setY(0);
        // From the edge of the roof, so that it does not hang in front of the pilot.
        a.addScaledVector(out, Math.min(0.5, 4.2 / (out.length() || 1)));
        const d = b.clone().sub(a), l = d.length() || 1;
        b.addScaledVector(d, -Math.min(0.5, 1.7 / l)); w.rope.position.copy(b);
        w.rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l));
        w.line.scale.y = Math.max(0.1, l - 2.4); w.line.position.y = -w.line.scale.y / 2 - 0.6;
      }
    }
    this.blow(own, aa, ship.burn);
    this.crowd(state, content, me, id, on, at, dt);
    this.piano(state, id, ship);
    const under = place && !this.orbit ? (this.atHome ? this.homes.near.obj : this.places[on - 1]?.obj) : null; this.ground = under && place ? { at: under.position, r: place.r } : null;
    this.lights(ship, mine, !!place, -aa);
    // All lamps ask for you while it is your turn in the war.
    const pulse = calls() ? 0.5 + 0.5 * Math.sin(this.time * 2.6) : 0; this.asks += (pulse - this.asks) * Math.min(1, dt * 5);
    LAMPS.call.value.setRGB(1, 0.62, 0.2).multiplyScalar(this.asks * 0.55);
    this.near.obj.updateMatrixWorld(); LAMPS.at.value.copy(this.near.obj.matrixWorld).invert();
    this.near.beams.obj.visible = !place && !this.orbit;
    if (!place) this.near.beams.update(this.time, this.beam, this.camera.position);
    this.heaven.update(dt, this.camera, this.scene, -aa);
    LAMPS.time.value = this.time; const roll = LAMPS.wipe.value; if (roll.w > 0) { roll.z += dt * (2.2 + roll.z * 3); if (roll.z > 3.1) roll.w = 0; }
    { const B = LAMPS.balls.value; let n = 0; if (!place) for (const r of ship.rooms.values()) if (n < 4 && (r.part === "disco" || r.theme === 4)) B[n++].set(r.x * C, 2.32, r.y * C, 1); if (n < 4) B[n].w = 0; }
    this.evening.update(state, ship, place || this.flies || !this.near.deck ? null : { x: self.x - this.near.deck.ox, y: self.y }, dt, war.away);
    LAMPS.dim.value = (1 - 0.72 * Math.min(1, this.leap * 2.4)) * (1 - 0.76 * this.evening.on); if (this.evening.on) { const k = 1 - 0.5 * this.evening.on; this.scene.environmentIntensity *= k; this.hemi.intensity *= k; this.sun.intensity *= k; }
    if (this.leap > 0) engines((this.boost = 0.6 + this.leap * 2.6)); else engines(ship.burn && !place && (!this.orbit || this.flies) ? (this.boost = Math.max(0.6, this.boost - dt * 0.3)) : (this.boost = 0));
    this.moments.obj.visible = !place; this.moments.update(ship, place || this.orbit ? null : this.eye, dt);
    this.fx.update(dt);
    drawMirrors(this.renderer, this.scene.environment);
    if (!place && !this.orbit) this.shade2(self, ship, mine, me, dt);
    this.thin(dt); VIEWER.copy(this.camera.position);
    if (!place) this.moments.shoot(this.renderer, this.scene, (on) => { const a = this.actors.get(me); if (a) a.obj.visible = on || !!this.orbit || this.back > 0.12; this.hand.visible = !on; });
    // Inside nearly everything that throws a shadow stands still, so those need not be new for every picture.
    this.renderer.shadowMap.autoUpdate = false; this.renderer.shadowMap.needsUpdate = ++this.drawn % ((place || this.orbit ? 1 : 3) + (this.mobile ? 1 : 0)) === 0;
    if (this.doll.open && this.orbit) {
      const cam = this.camera, r = this.renderer; cam.updateMatrixWorld(); const others = [...this.places.map((p) => p.obj), this.homes.obj, ...[...this.far.values()].map((f) => f.obj)]; for (const o of others) o.visible = false; this.doll.cut(cam); r.render(this.scene, cam); for (const o of others) o.visible = true;
      // What comes down from the sky is whole, and in front of everything.
      cam.updateProjectionMatrix(); if (this.doll.sky.children.length) { const back = this.scene.background; this.scene.background = null; r.autoClear = false; r.clearDepth(); cam.layers.set(1); r.render(this.scene, cam); this.scene.background = back; cam.layers.set(0); r.autoClear = true; }
    } else this.renderer.render(this.scene, this.camera); seal(this.renderer);
    this.cost += (performance.now() - start - this.cost) * 0.05;
  }
  /** Whose face is on the cake. Until somebody came last, it is the owner of the ship. */
  private last(state: ShipState): { name: string; color: string; title: string } {
    const id = state.last || this.near.owner;
    return { name: state.players.get(id)?.name || state.names.get(id) || "Somebody", color: colorOf({ color: lastColor(state, id), team: 0 }), title: state.last ? "Last place" : "Cake of" };
  }
  private asks = 0; private looks = 0;
  /** Tells the bridge whose ship this is and what they won. */
  private brief(state: ShipState, content: Content, me: string, id: string): void {
    const self = state.players.get(me)!, h = state.homes.get(id), color = colorOf(self), skin = skinOf(content, self), key = `${color}|${JSON.stringify(skin)}`;
    if (war.you.key !== key) war.you = { color, skin, key, worn: null };
    war.you.worn = self.worn;
    war.home = h;
    war.owner = state.players.get(id)?.name || state.names.get(id) || ""; war.color = this.colorOfShip(state, id, state.ships.get(id)!);
    if (!war.map && this.time > this.looks) {
      this.looks = this.time + 1; war.folk = [...state.homes].map(([k, q]) => { const p = state.players.get(k); return { name: p?.name || q.name, color: colorOfHome(q), here: !!p?.alive, you: k === me }; });
      war.folkKey = war.folk.map((p) => `${p.name}${p.color}${p.here}`).join();
    }
    const rev = `${id}|${h?.rev}|${h?.pieces.size}`;
    if (rev === war.wonKey) return;
    war.wonKey = rev; war.won = h ? [...h.pieces].filter(([, p]) => pieceOf(p.what).war).map(([k, p]) => ({ what: p.what, text: h.words.get(k) ?? "" })) : [];
  }
  private shown = "";
  /** Closes the picture for a moment when you go somewhere else. */
  private wink(to: string): void {
    if (this.shown) { this.flash.classList.remove("go"); void this.flash.offsetWidth; this.flash.classList.add("go"); }
    this.shown = to;
    for (const a of this.actors.values()) a.x = NaN;
  }
  colorOfShip(state: ShipState, id: string, ship: Ship): string { const p = state.players.get(id); return colorOf(p ?? { color: ship.color, team: 0 }); }
  /** The same sky for the race and the scrapyard. */
  heavens(dt: number, camera: THREE.PerspectiveCamera, scene: THREE.Scene): void { this.dust.visible = false; this.heaven.update(dt, camera, scene, 0); }
  /** Gives the sky the colours of a level. */
  sky(l: LevelDef): void {
    if (this.level === JSON.stringify(l)) return;
    this.level = JSON.stringify(l);
    this.heaven.colors(l);
  }

  /** Puts the camera where your eyes are. */
  private aim(self: Player, ship: Ship, m: At, away: boolean, dt: number, fov: number): void {
    const cam = this.camera, up = new THREE.Vector3(0, 1, 0), tallK = innerWidth > innerHeight ? 1 : 1.25, lens = this.orbit && !this.orbit.fov && !this.doll.open && !this.atHome, wide = lens ? LENS * tallK : this.orbit?.fov ? this.orbit.fov * tallK : Math.min(innerWidth > innerHeight ? 120 : 95, fov * tallK * (away ? 0.86 : 1)) + 26 * Math.max(0, this.leap - 0.35);
    if (cam.fov !== wide) cam.fov = wide;
    // What covers the top of the screen moves the middle of the picture down.
    this.shaded = this.orbit && !this.atHome ? this.shaded + (this.shade - this.shaded) * Math.min(1, dt * 9) : 0;
    if (this.doll.open && this.orbit) cam.setViewOffset(innerWidth, innerHeight, -this.doll.aside.x, -this.doll.aside.y, innerWidth, innerHeight); else if (this.orbit && this.atHome) cam.setViewOffset(innerWidth, innerHeight, 0, -this.planetOffset, innerWidth, innerHeight); else if (this.shaded > 1) cam.setViewOffset(innerWidth, innerHeight, 0, -this.shaded / 2, innerWidth, innerHeight); else if (cam.view?.enabled) cam.clearViewOffset();
    cam.updateProjectionMatrix();
    cam.up.copy(up);
    if (this.orbit) {
      const o = this.orbit, c = Math.cos(o.pitch), far = lens ? (o.far * Math.tan((Math.min(innerWidth > innerHeight ? 120 : 95, fov * tallK) * Math.PI) / 360)) / Math.tan((wide * Math.PI) / 360) : o.far;
      cam.position.set(o.x + Math.cos(o.yaw) * c * far, o.z + Math.sin(o.pitch) * far, o.y + Math.sin(o.yaw) * c * far);
      if (o.up) cam.up.set(o.up[0], o.up[2], o.up[1]);
      cam.lookAt(o.x, o.z, o.y);
      if (o.roll) cam.rotateZ(o.roll);
      return;
    }
    if (away) {
      const u = new THREE.Vector3(m.x, m.z, m.y), l = u.length() || 1, f = new THREE.Vector3(self.fx, self.fz, self.fy), look = new THREE.Vector3();
      u.divideScalar(l);
      f.addScaledVector(u, -f.dot(u)).normalize();
      // To the right of it, the same way as the rules do it: up cross forwards, with y and z swapped.
      const r = new THREE.Vector3().crossVectors(f, u), c = Math.cos(m.aim), s = Math.sin(m.aim), p = Math.cos(m.pitch);
      look.addScaledVector(f, c * p).addScaledVector(r, s * p).addScaledVector(u, Math.sin(m.pitch));
      cam.position.copy(u).multiplyScalar(l + (self.seat ? 1 : EYE));
      cam.up.copy(u);
      cam.lookAt(look.add(cam.position));
      this.eye.copy(cam.position);
      return;
    }
    const speed = self.seat || self.tumble || self.held ? 0 : Math.hypot(self.vx, self.vy);
    this.bob += dt * speed * 3.2;
    const x = m.x - ship.slot * 100, z = self.seat ? m.z + 1.02 + this.near.liftOf(self.seat) * 1.12 : m.z + EYE + (self.ground ? Math.sin(this.bob) * 0.018 * Math.min(1, speed / 3) : 0), c = Math.cos(m.pitch);
    cam.position.set(x, z, m.y);
    cam.lookAt(x + Math.cos(m.aim) * c, z + Math.sin(m.pitch), m.y + Math.sin(m.aim) * c);
    this.shoulder(cam, x, m.y, m.aim, dt);
    // The world swings a little while you fly through the air, but never so far that it makes you sick.
    this.tilt += ((self.tumble ? Math.sin(this.time * 6) * 0.22 : self.held ? Math.sin(this.time * 4) * 0.07 : 0) - this.tilt) * Math.min(1, dt * 7);
    if (Math.abs(this.tilt) > 0.002) cam.rotateZ(this.tilt);
    if (this.punch > 0.0005) { cam.rotateX(-this.punch); this.punch *= Math.exp(-dt * 16); }
    // Out through the window: first a little back into the chair, and then faster and faster.
    if (this.leap > 0) { const k = this.leap, go = k < 0.3 ? -0.1 * Math.sin((k / 0.3) * Math.PI * 0.5) : -0.1 + 15 * ((k - 0.3) / 0.7) ** 3, sh = 0.006 * k * (k < 0.9 ? 1 : 0); cam.translateZ(-go); cam.position.y += go > 0.4 ? Math.min(0.5, (go - 0.4) * 0.2) : 0; cam.position.x += Math.sin(this.time * 71) * sh; cam.position.y += Math.sin(this.time * 59) * sh; }
    GAZE.from.copy(cam.position); cam.getWorldDirection(GAZE.to).add(cam.position);
    // In a room that hangs in the air you hang there too.
    const lift = this.near.carried(x, m.y);
    if (lift) { cam.position.applyMatrix4(lift); cam.quaternion.premultiply(new THREE.Quaternion().setFromRotationMatrix(lift)); }
    this.eye.copy(cam.position);
  }
  /** Dust that stays where it is in space, so you see how fast you go. */
  private blow(ship: { x: number; y: number }, a: number, fast: boolean): void {
    const p = this.dust.geometry.attributes.position, base = (this.dust.userData.at ??= Float32Array.from(p.array as Float32Array)) as Float32Array, c = Math.cos(a), s = Math.sin(a), wrap = (v: number) => ((v % 60) + 60) % 60 - 30;
    for (let i = 0; i < p.count; i++) { const x = wrap(base[i * 3] - ship.x), y = wrap(base[i * 3 + 2] - ship.y), h = base[i * 3 + 1], near = Math.hypot(x, y) < 9 && h > -2 && h < 6; p.setXYZ(i, x * c - y * s, near ? -40 : h, x * s + y * c); }
    p.needsUpdate = true;
    this.dust.visible = !this.atHome && (!this.orbit || fast || this.flies);
    // Fast enough, and every speck draws a line behind it.
    const v = this.flies ? this.chase.speed : 0, tail = Math.min(5, v * 0.16), m = this.trails.material as THREE.LineBasicMaterial; m.opacity = Math.max(0, Math.min(0.75, (v - 3) * 0.08)); this.trails.visible = m.opacity > 0.01;
    if (this.trails.visible) { const q = this.trails.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); q.setXYZ(i * 2, x, y, z); q.setXYZ(i * 2 + 1, x, y, z - tail); } q.needsUpdate = true; }
  }
  /** Which way the sun is, seen from the ship. */
  private beam = new THREE.Vector3();
  private lights(ship: Ship, m: At, away: boolean, turn: number): void {
    this.beam.copy(SUN).applyAxisAngle(this.camera.up.set(0, 1, 0), turn);
    const t = this.sun.target.position, x = away ? m.x : m.x - ship.slot * 100, y = away ? m.z : 0, z = m.y;
    if (this.orbit) t.set(this.orbit.x, 0, this.orbit.y); if (!this.orbit) t.set(Math.round(x * 2) / 2, y, Math.round(z * 2) / 2);
    this.sun.position.copy(t).add(away ? new THREE.Vector3(m.x, m.z, m.y).normalize().multiplyScalar(22).add(new THREE.Vector3(9, 6, 5)) : this.beam.clone().multiplyScalar(26));
    this.rim.position.copy(this.beam).multiplyScalar(-1).setY(0.35);
    // Looking at a whole planet, the light comes from behind you.
    if (this.orbit && away) this.sun.position.copy(this.camera.position).setLength(32).add(new THREE.Vector3(6, 12, 4));
    if (away) WIND.sun.value.copy(this.sun.position).sub(t).normalize(); else WIND.sun.value.copy(this.beam);
    // Seen from space every planet has a night side. Where you stand it is day.
    WIND.night.value = away ? 0 : 1; const out = this.orbit && !away && !this.doll.open; this.hemi.intensity = (software ? 2.6 : 1.15) * (out && !software ? 0.42 : 1); this.scene.environmentIntensity = out ? 0.36 : 0.5;
    // One lamp for all disco balls: the closest one has it.
    const r = !away && !this.orbit && this.near.deck ? roomAt(this.near.deck, x, z)?.[1] : undefined, on = r?.part === "disco";
    const fire = this.atHome && away ? this.homes.fire() : null;
    this.party.intensity = on ? 9 : fire ? 13 + Math.sin(this.time * 11) * 2 + Math.sin(this.time * 27) * 1.5 : 0;
    const jet = this.orbit && !away ? this.near.flame : null; if (jet && jet.power > 0.2) { this.party.position.set(jet.at.x, jet.at.y + 0.3, jet.at.z - 0.6).applyQuaternion(this.near.obj.quaternion); this.party.intensity = (jet.power - 0.16) * (60 + Math.sin(this.time * 31) * 12); this.party.distance = 15; this.party.color.set("#ff8a3a"); } else this.party.distance = 7;
    if (fire) { this.party.position.copy(fire); this.party.color.set("#ff9a45"); }
    if (on) { this.party.position.set(r!.x * C, 1.9, r!.y * C); this.party.color.set(["#ff5fa2", "#ffd166", "#4cc9f0", "#80ed99", "#c77dff"][Math.floor(this.time * 2.2) % 5]); }
  }

  /** Bits of paper, glowing sparks or smoke, out of anything in a ship or on a planet. */
  private spray = (p: THREE.Vector3, n: number, c: string, how: { speed?: number; fire?: boolean; smoke?: boolean }): void => { if (how.fire) this.fx.sparks(p.x, p.y, p.z, n, c, how); else if (how.smoke) this.fx.smoke(p.x, p.y, p.z, n, c, how); else this.fx.burst(p.x, p.y, p.z, n, c, how); };
  /** Does this come between you and your ship while you look at it from outside? Then it is not drawn for a moment. */
  private blocks(at: THREE.Vector3, r: number): boolean {
    if (!this.orbit || this.atHome) return false;
    const e = this.camera.position; if (e.distanceTo(at) < r + 4) return true;
    const l = e.length() || 1, t = -((at.x - e.x) * e.x + (at.y - e.y) * e.y + (at.z - e.z) * e.z) / l; if (t < -r || t > l - 7) return false;
    const k = Math.max(0, t) / l, x = at.x - e.x * (1 - k), y = at.y - e.y * (1 - k), z = at.z - e.z * (1 - k); return x * x + y * y + z * z < (r + 2.5) ** 2;
  }
  /** From the ground only the two largest planets hang in the sky, so that it stays a sky. */
  private few(state: ShipState, on: number): void {
    const eye = this.camera.position, list = this.largest; list.length = 0;
    this.places.forEach((p, i) => { if (i + 1 !== on) list.push({ o: p.obj, k: PLACES[i].r / Math.max(1, p.obj.position.distanceTo(eye)) }); });
    const home = homeAt(state, on)?.id; this.homes.each((k, o) => { if (k !== home && o.visible) list.push({ o, k: 13 / Math.max(1, o.position.distanceTo(eye)) }); });
    list.sort((p, q) => q.k - p.k); list.forEach((e, i) => { if (i > 1) e.o.visible = false; });
  }
  private largest: { o: THREE.Object3D; k: number }[] = [];
  /** Tells the air around you which planets hang in it. */
  private skies(state: ShipState): void {
    WIND.inside.value = this.atHome ? 1 : 0; if (!this.atHome) return;
    const list = WIND.balls.value, eye = this.camera.position; let n = 0;
    const add = (o: THREE.Object3D, r: number) => { if (!o.visible) return; o.getWorldPosition(BALL); const k = r / BALL.distanceTo(eye); if (k < 0.03) return; let i = n; if (n < 8) n++; else { let low = k; i = -1; for (let q = 0; q < 8; q++) { const v = list[q], s = v.w / Math.hypot(v.x - eye.x, v.y - eye.y, v.z - eye.z); if (s < low) { low = s; i = q; } } } if (i >= 0) list[i].set(BALL.x, BALL.y, BALL.z, r); };
    this.places.forEach((p, i) => add(p.obj, PLACES[i].r)); this.homes.balls(state, add); if (n < 8) list[n].w = 0;
  }

  private readonly floor = new FloorShade();
  private spots: Shade[] = [];
  private settles = 0; private drawn = 0;
  readonly evening = new EveningView((p, n, c, how) => this.spray(p, n, c, how as never));
  readonly moments = new MomentsView((p, n, c, how) => this.spray(p, n, c, how as never));
  /** The shadows on the floors of the ship. */
  private shade2(self: Player, ship: Ship, mine: At, me: string, dt: number): void {
    const near = this.near, list = this.spots; list.length = 0;
    if (near.darkens === 2) { near.darkens = 1; this.settles = 0.9; this.floor.bake(this.renderer, near.obj); } else if (near.darkens === 1 && (this.settles -= dt) < 0) { near.darkens = 0; this.floor.bake(this.renderer, near.obj); }
    if (!self.seat) list.push({ x: mine.x - ship.slot * 100, z: mine.y, r: 0.3, up: mine.z, tall: 1.5 });
    for (const [k, a] of this.actors) if (k !== me && a.obj.visible) list.push({ x: a.obj.position.x, z: a.obj.position.z, r: 0.3, up: Math.max(0, a.obj.position.y), tall: 1.55 });
    near.spots(list); this.floor.move(this.renderer, list, near.toward);
  }
  /** Whoever touches a fire yelps, and smokes a little. */
  private burnt = new Map<string, number>();
  private scorch(state: ShipState, on: number, solids: readonly { at: readonly number[]; r: number; hot?: boolean }[], me: string): void {
    for (const s of solids) if (s.hot) for (const [k, p] of state.players) {
      if (p.on !== on || p.seat || p.vz < 1.4 || (this.burnt.get(k) ?? 0) > this.time) continue;
      const l = Math.hypot(p.x, p.y, p.z) || 1, off = Math.acos(Math.min(1, (p.x * s.at[0] + p.y * s.at[1] + p.z * s.at[2]) / l)) * l;
      if (off > s.r + 0.75) continue;
      this.burnt.set(k, this.time + 0.7);
      const h = 1 + 0.35 / l, x = p.x * h, y = p.z * h, z = p.y * h, far = this.camera.position.distanceTo(new THREE.Vector3(x, y, z)), near = 1 / (1 + far * 0.15);
      this.fx.smoke(x, y, z, 9, "#4b4650", { speed: 0.7, up: 1.6, size: 0.4, life: 1.1, gravity: -0.6 }); this.fx.burst(x, y, z, 14, "#ffb347", { speed: 2.6, size: 0.09, life: 0.6 });
      note(620, 0.1, "triangle", 1250, near * 1.5); setTimeout(() => note(1250, 0.22, "triangle", 480, near * 1.5), 90); note(1900, 0.35, "square", 900, near * 0.25);
      if (k === me) this.punch = 0.05;
    }
  }

  // ---------------------------------------------------------------- people

  private friend = new Display("pal", this.camera);
  private crowd(state: ShipState, content: Content, me: string, id: string, on: number, at: (id: string, p: Player) => At, dt: number): void {
    const self = state.players.get(me)!, ship = state.ships.get(id)!, here = new Set<string>();
    for (const [k, p] of state.players) {
      if (!p.alive || p.ship !== id && !(on && p.on === on) || p.on !== on || (k === me && !this.orbit && this.back < 0.12 && !this.moments.poses)) continue;
      here.add(k);
      const color = colorOf(p.paint ? { color: p.paint - 1, team: 0 } : p), skin = skinOf(content, p), key = `${color}|${JSON.stringify(skin)}`, q = at(k, p);
      let a = this.actors.get(k);
      if (a?.key !== key) {
        if (a) { free(a.pal.obj); a.body.dispose(); a.obj.removeFromParent(); }
        const body = new ModernBody(color, skin), obj = new THREE.Group();
        obj.add(body.obj); felted(body.obj);
        this.scene.add(obj);
        this.actors.set(k, (a = { pal: new Display("pal", obj, [0, 0, 0], 0.39), body, obj, key, x: NaN, y: 0, z: 0, held: null, kind: "", color, stars: null, dizzy: 0 }));
      }
      const moved = Number.isNaN(a.x) ? [0, 0] : [(q.x - a.x) / Math.max(dt, 0.001), (q.y - a.y) / Math.max(dt, 0.001)];
      a.x = q.x; a.y = q.y; a.z = q.z;
      const pose = { dt, vx: p.seat ? 0 : on ? p.vx : moved[0], vy: p.seat ? 0 : on ? p.vy : moved[1], aim: p.aim, dashing: false, dashDir: 0, fall: 0, flash: 0, kick: 0, reloading: false, cheer: p.dance, air: !p.ground && !p.seat, size: 1 };
      // You turn around and are glad to be home, before the camera goes to your eyes.
      if (k === me && this.greet === 1) { pose.aim = Math.atan2(this.eye.z - q.y, this.eye.x - (q.x - ship.slot * 100)); pose.cheer = true; }
      a.body.pose(pose as never);
      dressUp(a.body.obj, p.worn);
      const gun = (a.body as unknown as { gun: THREE.Object3D | null }).gun;
      if (gun) gun.visible = false;
      if (on) {
        // Standing on a planet: up is away from its middle.
        const u = new THREE.Vector3(q.x, q.z, q.y).normalize(), f = new THREE.Vector3(p.fx, p.fz, p.fy);
        f.addScaledVector(u, -f.dot(u)).normalize();
        a.obj.position.set(q.x, q.z, q.y).addScaledVector(u, p.seat ? -0.42 : 0);
        // Three.js x is where aim 0 points to, z is to the right of it.
        a.obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, u, new THREE.Vector3().crossVectors(f, u)));
      } else { a.obj.position.set(q.x - ship.slot * 100, q.z - (p.seat ? 0.12 : 0) + this.near.liftOf(p.seat), q.y); a.obj.quaternion.identity(); const lift = this.near.carried(a.obj.position.x, q.y); if (lift) { a.obj.position.applyMatrix4(lift); a.obj.quaternion.setFromRotationMatrix(lift); } else if (this.flies) { a.obj.position.applyEuler(this.near.obj.rotation).add(this.near.obj.position); a.obj.quaternion.setFromEuler(this.near.obj.rotation); } }
      // Whoever flies through the air turns over and over, and whoever hangs in a glove kicks.
      if (p.tumble || p.held) {
        const u = new THREE.Vector3(0, 1, 0).applyQuaternion(a.obj.quaternion), mid = a.obj.position.clone().addScaledVector(u, 0.85);
        const turn = p.tumble ? new THREE.Quaternion().setFromEuler(new THREE.Euler(this.time * 7, 0, this.time * 9)) : new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(this.time * 13) * 0.16, Math.sin(this.time * 7) * 0.3, Math.cos(this.time * 11) * 0.16));
        a.obj.quaternion.multiply(turn);
        a.obj.position.copy(mid).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(a.obj.quaternion), -0.85);
      }
      a.dizzy = p.tumble ? 2.4 : a.dizzy - dt;
      const sees = a.dizzy > 0 && !p.tumble;
      if (sees && !a.stars) a.obj.add((a.stars = stars()));
      if (a.stars) { a.stars.visible = sees; a.stars.position.y = 1.95; a.stars.rotation.y = this.time * 5; }
      // Somebody right in front of your nose would fill the whole screen.
      a.obj.visible = !!this.orbit || Math.hypot(a.obj.position.x - this.eye.x, a.obj.position.z - this.eye.z) > (k === me ? 0.5 : 0.72) || on > 0;
      // With a wall close behind you there is no room to stand back, and then your own head would be in the way.
      if (k === me && !this.orbit && this.back > 0.01) a.obj.visible = this.shows;
      const t = p.holds ? ship.things.get(p.holds)?.kind ?? "" : "";
      if ((t && thingKey(t)) !== a.kind) { a.held?.removeFromParent(); a.held = t ? thingView(t) : null; a.kind = t && thingKey(t); if (a.held) a.obj.add(a.held); }
      if (a.pal.tick(state.homes.get(k), this.time)) {
        const side = pose.aim - Math.PI / 2, t = this.time + p.color, gap = 0.57 + Math.sin(t * 1.7) * 0.04;
        a.pal.obj.position.set(Math.cos(side) * gap, 1.23 + Math.sin(t * 3.2) * 0.09, Math.sin(side) * gap);
        a.pal.obj.rotation.y = -side + Math.sin(t * 1.65) * 0.37;
      }
      a.held?.position.set(Math.cos(p.aim) * 0.42 - Math.sin(p.aim) * 0.2, 0.95, Math.sin(p.aim) * 0.42 + Math.cos(p.aim) * 0.2);
    }
    for (const [k, a] of this.actors) if (!here.has(k)) { free(a.pal.obj); a.body.dispose(); a.obj.removeFromParent(); this.actors.delete(k); }
    // When looking through your own eyes, a companion flies just to the side of your hand.
    const pal = this.friend.obj, cam = this.camera;
    pal.visible = !here.has(me) && !this.orbit && !self.seat && !self.held && !self.tumble;
    if (pal.visible && this.friend.tick(state.homes.get(me), this.time)) {
      const height = Math.tan(cam.fov * Math.PI / 360) * 0.55, width = height * cam.aspect;
      pal.position.set(width * (-0.66 + Math.sin(this.time * 2) * 0.037), height * (-0.42 + Math.sin(this.time * 3.1) * 0.052), -0.55);
      pal.scale.setScalar(Math.min(height, width) * 0.38);
      pal.rotation.set(-0.2, 0.59 + Math.sin(this.time * 1.6) * 0.29, 0);
    }
    const mine = !this.orbit && self.holds ? ship.things.get(self.holds)?.kind ?? "" : "";
    if ((mine && thingKey(mine)) !== this.handKind) { this.handKind = mine && thingKey(mine); this.hand.clear(); if (mine) { const o = thingView(mine); o.scale.setScalar(0.8); this.hand.add(o); } }
    this.grips(state, me, here, dt); this.swats.tick(this.camera, dt);
    this.hand.rotation.set(0.2, 0.5 + Math.sin(this.time * 1.4) * 0.05, 0);
  }
  /** You are making something: the camera steps back, so that you see yourself do it. 0 is your own eyes, 1 is over your shoulder. */
  private back = 0;
  /** The same step back, for a moment, when you come in: from 1 to 0. */
  greet = 0;
  private room2 = 1; private hand2 = 1; private side2 = 1;
  makes = false;
  private shows = false;
  private readonly swats = new Swat();
  /** Your glove slaps something on a wall. */
  swat(color: string, at: THREE.Vector3, n: THREE.Vector3, half: number): void { this.swats.go(this.scene, color, at, n, half); }
  /** Steps back over your right shoulder, as far as the walls let it. */
  private shoulder(cam: THREE.PerspectiveCamera, x: number, y: number, aim: number, dt: number): void {
    const want = this.makes ? 1 : 0; this.back = this.greet || this.back + (want - this.back) * Math.min(1, dt * 7);
    LAMPS.near.value = this.back * 0.6;
    if (this.back < 0.01) { this.shows = false; return; }
    const tall = innerHeight > innerWidth, fx = Math.cos(aim), fy = Math.sin(aim), away = tall ? 1.9 : 1.95, side = tall ? 0.34 : 1.2, up = tall ? 0.8 : 0.5, d = this.near.deck, free = (k: number, s: number, m: number): boolean => { const px = x - fx * away * k - fy * s * k, py = y - fy * away * k + fx * s * k; return !d || (!!roomAt(d, px + m, py + m) && !!roomAt(d, px - m, py + m) && !!roomAt(d, px + m, py - m) && !!roomAt(d, px - m, py - m)); }, deep = (s: number, m: number): number => { let k = 1; while (k > 0.05 && !free(k, s, m)) k -= 0.05; return k; };
    // Walls, posts and tall things like the roof of the shed all cover the picture. So look from a few places, over both shoulders, and take the one that sees furthest to all sides.
    const tall2 = d ? [...d.blocks.filter((b) => b.low < 1.4 && b.h > 1.2 && Math.hypot(b.x - x, b.y - y) < 5).map((b) => [b.x, b.y, b.r + 0.25]), ...d.posts.filter(([u, v]) => Math.hypot(u - x, v - y) < 5).map(([u, v]) => [u, v, 0.24])] : [];
    const shut = (px: number, py: number): boolean => !!d && !roomAt(d, px, py) || tall2.some(([u, v, r]) => Math.hypot(u - px, v - py) < r);
    const back = (s: number): number => { let k = deep(s, 0.2); while (k > 0 && shut(x - fx * away * k - fy * s * k, y - fy * away * k + fx * s * k)) k -= 0.05; return Math.max(0, k); };
    const sees = (s: number): number => { const k = back(s), px = x - fx * away * k - fy * s * k, py = y - fy * away * k + fx * s * k; let n = 0; for (let j = -3; j <= 3; j++) { const q = aim + j * 0.25, u = Math.cos(q), v = Math.sin(q); let l = 0.2; while (l < 2.6 && !shut(px + u * l, py + v * l)) l += 0.2; n += l / 2.6 / 7; } return n * (k < 0.5 ? 0.3 : 0.6 + 0.4 * k); };
    let most = sees(this.side2 * side) + 0.12; if (d) for (const s of [1, -1, 0.6, -0.6]) { const n = sees(s * side); if (n > most) { most = n; this.side2 = s; } }
    this.hand2 += (this.side2 - this.hand2) * Math.min(1, dt * 5);
    // With hardly any room behind you, your own eyes see more.
    const over = side * this.hand2; let k = back(over); if (k < 0.5) k = 0;
    this.room2 += (k - this.room2) * Math.min(1, dt * 9); const q = this.back * Math.min(this.room2, k + 0.08);
    cam.position.x += (-fx * away - fy * over) * q; cam.position.z += (-fy * away + fx * over) * q; cam.position.y = Math.min(H - 0.2, cam.position.y + up * q);
    cam.rotateX(-0.1 * q);
    const far = Math.hypot(cam.position.x - x, cam.position.z - y), room = far > (this.shows ? 1.6 : 1.8) && Math.abs(over) > side * 0.5 * k; this.shows = room;
  }
  /** Everybody who has something in their glove, or just missed. */
  private grips(state: ShipState, me: string, here: Set<string>, dt: number): void {
    for (const [k, g] of this.gloves) {
      const p = state.players.get(k), mine = k === me && !this.orbit, a = this.actors.get(k);
      if (!p || (!mine && !here.has(k)) || (!p.glove && !g.busy)) { g.dispose(); this.gloves.delete(k); }
      else {
        const turn = a?.obj.quaternion ?? new THREE.Quaternion(), up = mine ? this.camera.up.clone() : new THREE.Vector3(0, 1, 0).applyQuaternion(turn), side = new THREE.Vector3(-Math.sin(p.aim) * 0.3 + Math.cos(p.aim) * 0.2, 0.95, Math.cos(p.aim) * 0.3 + Math.sin(p.aim) * 0.2).applyQuaternion(turn);
        const from = mine ? this.camera.localToWorld(new THREE.Vector3(0.42, -0.5, -0.35)) : side.add(a!.obj.position), q = this.actors.get(p.grip);
        let to: THREE.Vector3 | null = null;
        if (p.grip) to = p.grip === me && !this.orbit ? this.eye.clone().addScaledVector(up, -0.85) : q ? new THREE.Vector3(0, 0.85, 0).applyQuaternion(q.obj.quaternion).add(q.obj.position) : null;
        else if (p.glove) to = mine ? this.camera.localToWorld(new THREE.Vector3(0.3, -0.24, -0.85)) : a?.held ? a.obj.localToWorld(a.held.position.clone()) : null;
        g.update(from, to, up, p.grip ? 0.54 : p.glove ? (mine ? 0.26 : 0.34) : 0.5, dt);
      }
    }
    for (const [k, p] of state.players) if (p.glove && !this.gloves.has(k) && (here.has(k) || (k === me && !this.orbit))) this.glove(k, p);
  }
  private glove(id: string, p: Player): GloveView {
    const color = colorOf(p.paint ? { color: p.paint - 1, team: 0 } : p);
    let g = this.gloves.get(id);
    if (g?.color !== color) { g?.dispose(); this.gloves.set(id, (g = new GloveView(color))); this.scene.add(g.obj); }
    return g;
  }
  /** A finger points at something, for the map on the bridge. */
  touchAt(x: number, y: number): void { GAZE.touch.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(this.camera); GAZE.tap = 1; }
  /** Where the ship is drawn that you are on. */
  get where(): Soft { return this.soft.get(this.near.owner) ?? { x: 0, y: 0, a: 0, h: 0, up: 0, pitch: 0 }; }
  /** Who is at this place on the screen, closer than `far`, and where exactly. */
  person(x: number, y: number, far: number): (Spot & { id: string }) | null {
    const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.camera); r.far = Math.min(4, far);
    let best: (Spot & { id: string }) | null = null;
    for (const [id, a] of this.actors) { if (!a.obj.visible || r.ray.distanceToPoint(a.obj.localToWorld(new THREE.Vector3(0, 0.95, 0))) > 1.2) continue; const s = spotOn(a.body.obj, r); if (s && (!best || s.far < best.far)) best = { ...s, id }; }
    return best;
  }
  /** A new look: it rolls out of the middle over the walls, with soft puffs and scraps of cloth. */
  flashRoom(x: number, y: number): void {
    const o = this.near.obj.position, X = o.x + x * C, Z = o.z + y * C; LAMPS.wipe.value.set(x * C, y * C, 0, 1);
    for (let i = 0; i < 10; i++) { const a = i * 0.628; this.fx.smoke(X + Math.cos(a) * 0.5, o.y + 0.5 + (i % 3) * 0.7, Z + Math.sin(a) * 0.5, 1, ["#fff0d6", "#ffe0ec", "#dff1ff"][i % 3], { a, cone: 0.4, speed: 1.9, up: 0.3, size: 0.34, life: 0.9, alpha: 0.42, glow: 0.5 }); }
    this.fx.confetti(X, o.y + 1.3, Z, software ? 8 : 26, { speed: 2.4, up: 2.2, life: 1.5, size: 0.09, colors: ["#ff8fc7", "#ffd166", "#6fd3ff", "#9ff0a0", "#f6efe0"] });
    note(520, 0.12, "triangle", 780); setTimeout(() => note(780, 0.2, "triangle", 1170), 90);
  }
  /** Where the name of somebody goes on the screen, or null when you can't see it. */
  plate(id: string): THREE.Vector3 | null {
    const a = this.actors.get(id);
    if (!a) return null;
    const v = new THREE.Vector3(0, 1.95, 0).applyQuaternion(a.obj.quaternion).add(a.obj.position);
    return v.distanceTo(this.camera.position) > 22 ? null : this.screen(v);
  }
  shipPlate(id: string): THREE.Vector3 | null { const f = this.far.get(id); return f ? this.screen(new THREE.Vector3(0, 5.2, 0).add(f.obj.position)) : null; }
  wreckPlate(id: string): THREE.Vector3 | null { const w = this.wrecks.get(id); return w ? this.screen(new THREE.Vector3(0, 4.4, 0).add(w.far.obj.position)) : null; }
  placePlate(i: number): THREE.Vector3 | null { const p = this.places[i]; return p && (p.obj.visible || !this.ground) ? this.screen(new THREE.Vector3(0, PLACES[i].r + 3, 0).add(p.obj.position)) : null; }
  homePlate(id: string): THREE.Vector3 | null { const v = this.homes.above(id); return v && (!this.ground || this.homes.seen(id)) ? this.screen(v) : null; }
  screen(v: THREE.Vector3): THREE.Vector3 | null { return this.hidden(v) ? null : this.flat(v); }
  /** Is the ground that you stand on in the way? */
  private hidden(v: THREE.Vector3): boolean {
    const g = this.ground; if (!g) return false;
    const d = v.clone().sub(this.camera.position), o = this.camera.position.clone().sub(g.at), t = -o.dot(d.normalize());
    return t > 0 && t < v.distanceTo(this.camera.position) && o.addScaledVector(d, t).length() < g.r * 0.98;
  }
  private ground: { at: THREE.Vector3; r: number } | null = null;
  private flat(v: THREE.Vector3): THREE.Vector3 | null { const q = v.clone().project(this.camera); return q.z > 1 || Math.abs(q.x) > 1.05 || Math.abs(q.y) > 1.05 ? null : new THREE.Vector3(((q.x + 1) / 2) * innerWidth, ((1 - q.y) / 2) * innerHeight, v.distanceTo(this.camera.position)); }

  /** Everybody aboard hears who walks over the keys. */
  private piano(state: ShipState, id: string, ship: Ship): void {
    if (![...ship.rooms.values()].some((r) => r.part === "piano") && !this.keys) return;
    for (const [uid, p] of ship.pieces) {
      if (p.what !== "keys" || p.out) continue;
      const o = this.near.pieceObject(uid);
      if (!o) continue;
      let bits = 0;
      for (const q of state.players.values()) {
        if (!q.alive || q.ship !== id || q.on || q.z > 0.2 + p.z / 1000) continue;
        const v = o.worldToLocal(new THREE.Vector3(q.x - ship.slot * 100, 0, q.y)), i = Math.floor((C / 2 - v.x) / (C / 8));
        if (Math.abs(v.z) < 0.95 && i >= 0 && i < 8) bits |= 1 << i;
      }
      if (bits === this.keys) continue;
      PIANO.forEach((hz, i) => { if ((bits >> i) & 1 && !((this.keys >> i) & 1)) note(hz, 0.8, "triangle"); });
      this.keys = bits;
      this.near.press(uid, bits);
      return;
    }
  }

  // ---------------------------------------------------------------- what happened

  event(f: Fx, state: ShipState, me: string): void {
    const self = state.players.get(me)!, here = "ship" in f && f.ship === this.near.owner && (!self.on || !!this.orbit);
    if (f.k === "touch") { if (self.on === f.on) { this.places[f.on - 1]?.react(f.n, f.v); if (f.on < FIRST_PLACE) note(f.on === 5 ? 90 : f.on === 1 ? 400 : 620, 0.3, f.on === 5 ? "square" : "triangle", f.on === 5 ? 300 : 330); } return; }
    if (f.k === "home") { this.homes.event(f, self.on); return; }
    if (f.k === "party") { this.evening.event(f); return; }
    if (f.k === "moment") { if (here && !self.on) this.moments.event(f, state, me); return; }
    if (f.k === "wear") { const a = this.actors.get(f.id); if (f.id === me || a) slap(f.id === me ? 0 : 2, 0.2); if (a) this.fx.burst(a.obj.position.x, a.obj.position.y + 1.2, a.obj.position.z, 6, "#ffffff", { speed: 1.4, size: 0.05, life: 0.4 }); return; }
    if (f.k === "came") { if (f.id !== me && (here || (this.atHome && state.players.get(f.id)?.on === self.on))) { note(520, 0.1); note(780, 0.16); } return; }
    if (f.k === "throw") { play("throw", 0.5); return; }
    if (f.k === "glove" || f.k === "hurled" || f.k === "loose" || f.k === "bonk") {
      const p = state.players.get(f.id), a = this.actors.get(f.id);
      if (!p || (f.id !== me && !a)) return;
      if (f.k === "glove") {
        // Who grabs nothing sees the glove shoot out and come back.
        const c = Math.cos(p.pitch), to = f.id === me && !this.orbit ? this.camera.localToWorld(new THREE.Vector3(0, -0.1, -2.6)) : new THREE.Vector3(Math.cos(p.aim) * c * 2.4, 1.1 + Math.sin(p.pitch) * 2.4, Math.sin(p.aim) * c * 2.4).applyQuaternion(a!.obj.quaternion).add(a!.obj.position);
        this.glove(f.id, p).shoot(f.to ? null : to);
        note(180, 0.22, "triangle", f.to ? 620 : 320);
      } else if (f.k === "hurled") { play("throw", 0.8); note(700, 0.5, "triangle", 160); }
      else if (f.k === "loose") note(300, 0.2, "triangle", 700);
      else { note(150, 0.12, "square", 90); if (a) this.fx.burst(a.obj.position.x, a.obj.position.y + 1.3, a.obj.position.z, 12, "#ffd83d", { speed: 3, size: 0.1, life: 0.5 }); }
      return;
    }
    if (f.k === "knock" || f.k === "hook" || f.k === "snap") {
      const own = f.k === "knock" ? f.ship === this.near.owner || f.by === this.near.owner : f.k === "hook" && f.ship === this.near.owner, w = this.wrecks.get(f.id)?.far.obj.position;
      if (f.k === "knock") { play("smash", own ? 0.9 : 0.25); if (own && !this.orbit) this.tilt = 0.32; }
      else note(f.k === "hook" ? 300 : 500, 0.25, "triangle", f.k === "hook" ? 900 : 120);
      if (w) for (const c of ["#ffd166", "#ff7a45", "#c3cad8"]) this.fx.burst(w.x, w.y + 1.5, w.z, 22, c, { speed: 9, size: 0.3, life: 0.9 });
      return;
    }
    if (!here) return;
    if (f.k === "use") this.near.react(f);
    else if (f.k === "undo" || f.k === "clean") note(600, 0.09, "triangle", 300);
    else if (f.k === "put") { plop(0, 1); const o = this.near.pieceObject(String(f.id)); if (o) this.fx.burst(o.position.x, o.position.y, o.position.z, 12, "#ffffff", { speed: 2, size: 0.08, life: 0.4 }); }
    else if (f.k === "built" || f.k === "folded") { for (let i = 0; i < 4; i++) this.fx.burst(f.x * C + (i % 2 ? 1 : -1), 0.3 + i * 0.5, f.y * C + (i < 2 ? 1 : -1), 14, f.k === "built" ? "#ffd166" : "#c9d1dd", { speed: 3, size: 0.12, life: 0.6 }); play(f.k === "built" ? "wall" : "break", 0.7); }
    else if (f.k === "thump") { for (let i = 0; i < 8; i++) this.fx.burst(f.x * C + Math.cos(i * 0.785) * 1.7, 0, f.y * C + Math.sin(i * 0.785) * 1.7, 10, "#dfe5ee", { speed: 3, size: 0.2, life: 0.7 }); play("smash", 0.7); note(70, 0.4, "square", 40); if (!this.orbit) this.tilt = 0.12; }
    else if (f.k === "shaken") { this.fx.burst(0, 2, 0, 60, "#ffd166", { speed: 7, size: 0.14, life: 0.7 }); play("wall", 0.8); }
    else if (f.k === "egg") { this.fx.burst(f.x, f.z, f.y, 18, f.cake ? "#fffaf0" : "#fff3df", { speed: 3, size: 0.07, life: 0.5 }); this.fx.burst(f.x, f.z, f.y, f.cake ? 22 : 8, f.cake ? "#f2a7c3" : "#ffc02e", { speed: 2, size: 0.09, life: 0.6 }); play("smash", 0.35); }
    else if (f.k === "bump") play("wall", 0.6);
    else if (f.k === "landed") { note(330, 0.2, "triangle"); setTimeout(() => note(494, 0.35, "triangle"), 150); }
    else if (f.k === "left") note(300, 0.5, "triangle", 520);
  }
}
