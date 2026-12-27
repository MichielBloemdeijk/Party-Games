import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { TEAM_COLORS, colorOf, skinOf } from "../../../core/client/character.ts";
import { software } from "../../../core/client/device.ts";
import { Effects } from "../../../core/client/effects.ts";
import { Looks } from "../../../core/client/looks/index.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import { gripSpot } from "../body.ts";
import type { Ground } from "../ground.ts";
import { CAMERA_WIDE, cameraAim } from "../guards.ts";
import { onRoad } from "../place.ts";
import { CHASE, DIZZY, FLY, HELD, LOOK, type Fx, type Guard, type HeistState, type Loot, type Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { Building } from "./building.ts";
import { Hero, type HeroPose } from "./hero.ts";
import { G, drop, paint, sign, some } from "./shapes.ts";
import { BACK, SEATS, binModel, capModel, carModel, coneModel, cuffModel, lootModel } from "./things.ts";

export interface Spot { x: number; y: number; aim: number }
interface Actor { hero: Hero; key: string; x: number; y: number; h: number; aim: number; speed: number; flash: number; cuffs: THREE.Group; cap: THREE.Group; ring: THREE.Mesh }
interface Thing { l: Loot; obj: THREE.Group; kind: string; x: number; y: number; a: number; h: number; wob: number; speed: number }
interface Watch { hero: Hero; x: number; y: number; a: number; speed: number; cone: Cone; mark: THREE.Sprite }
interface Ride { obj: THREE.Group; s: number; side: number; tilt: number; pile: THREE.Group; things: number; color: string }

const PIXELS = [960 * 540, 800 * 450, 640 * 360], small = matchMedia("(pointer: coarse)").matches && Math.min(innerWidth, innerHeight) < 600;
const RAYS = 13;
/** The light that a guard or a camera sees by. It stops at walls. */
class Cone {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private at = new Float32Array((RAYS + 1) * 3);
  constructor(color: string) {
    const g = new THREE.BufferGeometry(), index: number[] = [];
    for (let i = 1; i < RAYS; i++) index.push(0, i + 1, i);
    g.setAttribute("position", new THREE.BufferAttribute(this.at, 3)); g.setIndex(index);
    this.mesh = new THREE.Mesh(g, paint(color, 0.26));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
  }
  set(ground: Ground, x: number, y: number, a: number, wide: number, far: number, color: string, opacity: number): void {
    const at = this.at;
    at[0] = x; at[1] = 0.05; at[2] = y;
    for (let i = 0; i < RAYS; i++) {
      const b = a + (i / (RAYS - 1) * 2 - 1) * wide, c = Math.cos(b), s = Math.sin(b);
      let d = 0.3;
      while (d < far && !ground.tall(x + c * d, y + s * d)) d += 0.25;
      at[i * 3 + 3] = x + c * Math.min(d, far); at[i * 3 + 4] = 0.05; at[i * 3 + 5] = y + s * Math.min(d, far);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.material.color.set(color); this.mesh.material.opacity = opacity;
  }
  free(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Draws the building from above, with everybody and everything in it. */
export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly looks: Looks;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(34, 1, 1, 200);
  /** The dark behind the street. A look brings a sky of its own, and that does not belong under the ground. */
  private far = new THREE.Mesh(new THREE.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ toneMapped: false }));
  readonly fx = new Effects(this.scene);
  /** Where everybody is on screen, for names. */
  readonly spots = new Map<string, { x: number; y: number }>();
  shake = 1;
  zoom = 17;
  /** Which part of the screen has text at the bottom, 0 to 1. The whole building is drawn above it. */
  below = 0;
  private building: Building | null = null;
  private made = "";
  private level = "";
  private actors = new Map<string, Actor>();
  private things = new Map<string, Thing>();
  private watch: Watch[] = [];
  private eyes: Cone[] = [];
  private rides: Ride[] = [];
  private bits = new Map<string, { obj: THREE.Object3D; x: number; y: number }>();
  private bins: { obj: THREE.Group; fall: number; a: number }[] = [];
  private sky = new THREE.HemisphereLight("#d6e2ff", "#5b5470", 1.5);
  private sun = new THREE.DirectionalLight("#ffe9c9", 2.3);
  private red = new THREE.PointLight("#ff2a2a", 0, 40, 0.6);
  private me = new THREE.Mesh(G.flat, paint("#ffffff", 0.95));
  private want = new THREE.Mesh(G.flat, paint("#ffd166", 0.95));
  private water = paint("#7fd4f2", 0.5);
  private blobs = new THREE.InstancedMesh(G.spot, paint("#0a0e22", 0.32), 80);
  private at = { x: 20, y: 17, zoom: 30 };
  private quality = 0;
  private pace = { frames: 0, time: -4, before: 0 };
  private now = 0;
  private m = new THREE.Matrix4();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !software });
    this.looks = new Looks(this.renderer);
    this.renderer.toneMapping = software ? THREE.NoToneMapping : THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = !software;
    this.scene.background = new THREE.Color("#141a2b");
    this.far.position.y = -0.4;
    this.scene.add(this.far);
    if (!software) {
      const p = new THREE.PMREMGenerator(this.renderer), room = new RoomEnvironment();
      this.scene.environment = p.fromScene(room, 0.04).texture; this.scene.environmentIntensity = 0.32;
      p.dispose(); room.dispose();
    }
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03; this.sun.shadow.mapSize.setScalar(2048);
    this.blobs.frustumCulled = false;
    this.me.renderOrder = this.want.renderOrder = 2;
    this.scene.add(this.sky, this.sun, this.sun.target, this.red, this.me, this.want, this.blobs);
  }

  // ---------------------------------------------------------------- how much is drawn

  /** Draws less when this device can't keep up, and goes back if that didn't help. */
  private keepUp(dt: number): void {
    const p = this.pace;
    if (p.before < 0) return;
    p.time += dt;
    // The first seconds are always slow.
    if (p.time < 0) return;
    p.frames++;
    if (p.time < 2) return;
    const each = p.time / p.frames;
    if (p.before && each > p.before * 0.92) { this.quality--; p.before = -1; } else if (each > 1 / 45 && this.quality < 2) { this.quality++; p.before = each; }
    p.frames = p.time = 0;
  }
  private ratio(): number { return software ? Math.min(1, Math.sqrt(PIXELS[this.quality] / Math.max(1, innerWidth * innerHeight))) : Math.min([small ? 1.5 : 2, small ? 1.25 : 1.5, 1][this.quality], devicePixelRatio); }

  toScreen(x: number, y: number, up: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, up, y).project(this.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }
  /** Where something is drawn, which is a moment behind where it is. */
  lootAt(id: string): { x: number; y: number } | null { const t = this.things.get(id); return t ?? null; }
  carAt(i: number): { x: number; y: number } { const r = this.rides[i], p = this.place; return r && p ? onRoad(p, r.s, r.side) : { x: 0, y: 0 }; }
  private get place() { return this.ground?.place; }
  private ground: Ground | null = null;

  /** Another building: everything new. */
  private build(ground: Ground, key: string, state: HeistState, content: Content): void {
    const level = content.levels[state.building] ?? Object.values(content.levels)[0];
    this.ground = ground;
    if (key === this.made && this.level === JSON.stringify(level)) return;
    this.made = key; this.level = JSON.stringify(level);
    if (this.building) { drop(this.building.obj); this.building.dispose(); }
    for (const t of this.things.values()) drop(t.obj);
    for (const w of this.watch) { w.hero.obj.removeFromParent(); w.hero.dispose(); w.cone.free(); w.mark.removeFromParent(); }
    for (const c of this.eyes) c.free();
    for (const r of this.rides) { drop(r.obj); }
    for (const b of this.bins) drop(b.obj);
    for (const b of this.bits.values()) drop(b.obj);
    this.things.clear(); this.bits.clear();
    this.building = new Building(ground.place, level);
    this.scene.add(this.building.obj);
    this.scene.background = new THREE.Color(level.outColor).multiplyScalar(0.45);
    this.far.material.color.copy(this.scene.background);
    this.watch = []; this.rides = [];
    this.eyes = ground.place.cameras.map(() => { const c = new Cone("#8fe0ff"); this.scene.add(c.mesh); return c; });
    this.bins = ground.place.bins.map((b) => { const at = onRoad(ground.place, b.s, b.side * 1.35), obj = binModel(); obj.position.set(at.x, 0, at.y); this.scene.add(obj); return { obj, fall: 0, a: at.a }; });
  }

  update(state: HeistState, content: Content, ground: Ground, key: string, me: string, pos: (id: string, p: Player) => Spot, dt: number, wide: boolean, clock: number): void {
    this.now += dt;
    this.build(ground, key, state, content);
    const B = this.building!, dark = state.dark > 0, alarm = state.stage === "alarm" || state.stage === "chase", self = state.players.get(me);
    B.doors.forEach((d, i) => { if (!d) return; const open = !(state.locks[i] > 0); d.visible = !open; if (!open) d.position.y = state.locks[i] < 100 && Math.random() < 0.3 ? 0.02 : 0; });
    ground.place.cameras.forEach((c, i) => {
      const a = cameraAim(c, clock), on = !dark && state.stage === "quiet";
      B.cameras[i].rotation.y = -a; this.eyes[i].mesh.visible = on;
      if (on) this.eyes[i].set(ground, c.x, c.y, a, CAMERA_WIDE, content.world.main.cameraSight, "#8fe0ff", 0.2);
    });
    B.phone.rotation.z = state.phone > content.world.main.phoneWait - 2 ? Math.sin(this.now * 60) * 0.05 : 0;
    this.drawCars(state, ground, dt);
    this.drawLoot(state, content, pos, dt);
    this.drawPeople(state, content, ground, me, pos, dt);
    this.drawGuards(state, content, ground, dt, dark);
    this.drawBits(state, dt);
    const k = 1 - Math.exp(-dt * 4);
    this.sky.intensity += ((dark ? 0.5 : 1.5) - this.sky.intensity) * k; this.sun.intensity += ((dark ? 0.35 : 2.3) - this.sun.intensity) * k;
    this.red.intensity = alarm && state.phase !== "lobby" ? Math.max(0, Math.sin(this.now * 5)) * 32 : 0;
    this.red.position.set(ground.place.w / 2, 5, ground.place.h / 2);
    this.move(state, ground, self ? this.actors.get(me) : undefined, dt, wide);
  }

  // ---------------------------------------------------------------- everything that moves

  private drawCars(state: HeistState, ground: Ground, dt: number): void {
    while (this.rides.length < state.cars.length) { const color = TEAM_COLORS[this.rides.length + 1], obj = carModel(color), pile = new THREE.Group(), c = state.cars[this.rides.length]; obj.add(pile); this.scene.add(obj); this.rides.push({ obj, s: c.s, side: c.side, tilt: 0, pile, things: 0, color }); }
    this.rides.forEach((r, i) => {
      const c = state.cars[i];
      if (!c) return;
      const k = Math.abs(c.s - r.s) > 5 ? 1 : 1 - Math.exp(-18 * dt);
      r.s += (c.s - r.s) * k; r.tilt += ((c.side - r.side) * 6 - r.tilt) * Math.min(1, dt * 8); r.side += (c.side - r.side) * k;
      const at = onRoad(ground.place, r.s, r.side);
      r.obj.position.set(at.x, c.gone ? Math.abs(Math.sin(this.now * 17 + i)) * 0.05 : 0, at.y);
      r.obj.rotation.set(0, -at.a, 0); r.obj.rotateX(r.tilt * 0.12);
      // The more there is in the back, the higher it gets.
      if (r.things !== c.things) {
        while (r.pile.children.length > c.things) drop(r.pile.children[r.pile.children.length - 1]);
        while (r.pile.children.length < Math.min(c.things, 14)) { const n = r.pile.children.length, m = new THREE.Mesh(n % 3 ? G.box : G.ball, LOADS[n % LOADS.length]); m.scale.setScalar(n % 3 ? 0.36 : 0.22); m.position.set(BACK.x - 0.35 + (n % 3) * 0.36, BACK.y + 0.17 + Math.floor(n / 6) * 0.33, (Math.floor(n / 3) % 2 - 0.5) * 0.62 + (some(n) - 0.5) * 0.15); m.rotation.y = some(n + 4) * 2; m.castShadow = true; r.pile.add(m); }
        r.things = c.things;
      }
      if (c.gone && Math.random() < dt * 24) this.fx.burst(at.x - Math.cos(at.a) * 2.1, 0.3, at.y - Math.sin(at.a) * 2.1, 1, "#9aa0b4", { speed: 1, up: 1.4, size: 0.3, life: 0.6, gravity: -1 });
      if (c.beep > 0 && Math.sin(this.now * 14) > 0.6) this.fx.burst(at.x + Math.cos(at.a) * 1.9, 0.6, at.y + Math.sin(at.a) * 1.9, 1, "#ffcf4a", { speed: 1.5, up: 1, size: 0.18, life: 0.25 });
    });
  }

  private drawLoot(state: HeistState, content: Content, pos: (id: string, p: Player) => Spot, dt: number): void {
    for (const [id, t] of this.things) if (state.loot.get(id) !== t.l) { drop(t.obj); this.things.delete(id); }
    const by = new Map<string, [string, Player]>();
    for (const e of state.players) if (e[1].hold) by.set(e[1].hold, e);
    for (const [id, l] of state.loot) {
      const d = content.loot[l.kind] ?? Object.values(content.loot)[0];
      let t = this.things.get(id);
      if (!t) { t = { l, obj: lootModel(d), kind: l.kind, x: l.x, y: l.y, a: l.a, h: 0, wob: 0, speed: 0 }; this.scene.add(t.obj); this.things.set(id, t); }
      const who = l.state === HELD && d.people <= 1 ? by.get(id) : undefined, was = { x: t.x, y: t.y };
      if (who) { const p = pos(...who); t.x = p.x + Math.cos(p.aim) * 0.42; t.y = p.y + Math.sin(p.aim) * 0.42; t.a = d.long > 1 ? p.aim - Math.PI / 2 : p.aim; } else {
        const k = Math.hypot(l.x - t.x, l.y - t.y) > 3 ? 1 : 1 - Math.exp(-24 * dt);
        t.x += (l.x - t.x) * k; t.y += (l.y - t.y) * k; t.a += turn(t.a, l.a) * k;
      }
      t.speed += (Math.min(9, Math.hypot(t.x - was.x, t.y - was.y) / Math.max(dt, 1e-3)) - t.speed) * Math.min(1, dt * 10);
      const up = l.state === FLY ? 0.75 : l.state === HELD ? (d.people > 1 ? 0.24 : 0.5) : 0;
      t.h += (up - t.h) * Math.min(1, dt * 12);
      t.wob = Math.max(0, t.wob - dt * 2.4);
      const sway = Math.min(1, t.speed / 3) * (l.state === HELD ? 1 : 0), alive = d.trick === "goose" && l.awake;
      t.obj.position.set(t.x, t.h + Math.abs(Math.sin(this.now * 9)) * 0.05 * sway + (alive && l.state !== HELD ? Math.abs(Math.sin(this.now * 11)) * 0.05 : 0), t.y);
      t.obj.rotation.set(Math.sin(this.now * 8.3) * 0.045 * sway + Math.sin(t.wob * 24) * 0.14 * t.wob, -t.a, Math.cos(this.now * 7.1) * 0.035 * sway + (alive ? Math.sin(this.now * 13) * 0.07 : 0), "YXZ");
      if (d.trick === "sleeper" && !t.obj.userData.guard) { const h = new Hero("#39497f", GUARD_SKIN), g = new THREE.Group(); h.wear(capModel()); h.pose({ dt: 0.1, speed: 0, aim: 0, size: 0.92, flash: 0, body: "fall" }); h.obj.rotation.set(0, 0, Math.PI / 2); h.obj.position.set(0.72, 0.68, 0.05); g.add(h.obj); t.obj.add(g); t.obj.userData.guard = g; }
      if (t.obj.userData.guard) { (t.obj.userData.guard as THREE.Group).visible = !l.awake; if (!l.awake && Math.random() < dt * 0.9) this.fx.burst(t.x, 1.1, t.y, 1, "#bcd4ff", { speed: 0.3, up: 1.6, size: 0.24, life: 1.2, gravity: 0 }); }
    }
  }

  /** Where somebody is drawn, with a hand on the piano, in a car or behind it. */
  private stand(p: Player, at: Spot, content: Content, state: HeistState): Spot & { h: number } {
    const place = this.ground!.place, l = p.hold ? state.loot.get(p.hold) : undefined, t = p.hold ? this.things.get(p.hold) : undefined;
    if (l && t) { const d = content.loot[l.kind]; if (d && d.people > 1) { const g = gripSpot({ x: t.x, y: t.y, a: t.a }, d.long / 2, d.wide / 2, p.grip); return { ...g, aim: at.aim, h: 0 }; } }
    const ride = this.rides[(p.seat || p.bumper) - 1];
    if (p.seat && ride) {
      const mates = [...state.players].filter(([, q]) => q.seat === p.seat).map(([, q]) => q), n = Math.min(mates.indexOf(p), 2), [u, v] = SEATS[Math.max(0, n)], c = onRoad(place, ride.s, ride.side), cos = Math.cos(c.a), sin = Math.sin(c.a);
      return { x: c.x + u * cos - v * sin, y: c.y + u * sin + v * cos, aim: c.a, h: 0.42 };
    }
    if (p.bumper && ride) { const c = onRoad(place, ride.s - Math.max(2.45, p.back), p.lean); return { x: c.x, y: c.y, aim: c.a, h: 0.12 + Math.abs(Math.sin(this.now * 13 + p.lean)) * 0.12 }; }
    return { ...at, h: 0 };
  }

  private drawPeople(state: HeistState, content: Content, ground: Ground, me: string, pos: (id: string, p: Player) => Spot, dt: number): void {
    let blobs = 0;
    this.me.visible = this.want.visible = false;
    this.spots.clear();
    for (const [id, a] of this.actors) if (!state.players.has(id)) this.dropActor(id, a);
    for (const [id, p] of state.players) {
      const skin = skinOf(content, p), key = colorOf(p) + JSON.stringify(skin);
      let a = this.actors.get(id);
      if (a?.key !== key) {
        if (a) this.dropActor(id, a);
        a = { hero: new Hero(colorOf(p), skin), key, x: p.x, y: p.y, h: 0, aim: p.aim, speed: 0, flash: 0, cuffs: cuffModel(), cap: capModel("#e0622a"), ring: new THREE.Mesh(G.flat, paint("#ffffff", 0.9)) };
        a.hero.gear.add(a.cuffs); a.hero.wear(a.cap); this.scene.add(a.hero.obj, a.ring); this.actors.set(id, a);
      }
      const at = this.stand(p, pos(id, p), content, state), hero = a.hero, shown = p.inGame && p.alive;
      hero.obj.visible = shown; a.ring.visible = shown && !p.seat && !p.bumper && state.phase !== "lobby";
      if (!shown) continue;
      const speed = Math.hypot(at.x - a.x, at.y - a.y) / Math.max(dt, 1e-3);
      a.speed += (Math.min(14, speed) - a.speed) * Math.min(1, dt * 14);
      a.x = at.x; a.y = at.y; a.h += (at.h - a.h) * Math.min(1, dt * 14);
      a.aim += turn(a.aim, at.aim) * Math.min(1, dt * 15);
      a.flash = Math.max(0, a.flash - dt * 5);
      const big = !!p.hold && (content.loot[state.loot.get(p.hold)?.kind ?? ""]?.people ?? 1) > 1, pose: HeroPose = { dt, speed: a.speed, aim: a.aim, size: 0.92, flash: Math.max(a.flash, p.safe > 0 ? 0.25 + 0.25 * Math.sin(this.now * 16) : 0), body: "stand" };
      if (p.hold) pose.arms = "hold";
      if (p.seat) { pose.body = "sit"; pose.speed = 0; if (state.stage === "chase") pose.arms = "up"; }
      if (p.bumper) { pose.body = "fall"; pose.arms = "hold"; pose.speed = 0; pose.lean = 0.9; pose.spin = Math.sin(this.now * 9) * 0.25; }
      if (p.cuffs > 0) { pose.body = "sit"; pose.speed = 0; pose.spin = Math.sin(this.now * 12) * 0.14; }
      if (p.stun > 0) pose.spin = Math.sin(this.now * 24) * 0.3;
      if (p.busy > 0) { pose.arms = "hold"; pose.lean = 0.25 + Math.sin(this.now * 18) * 0.06; }
      if ((state.stage === "tally" || state.phase === "results") && p.end === "seat") pose.body = p.seat ? "sit" : "cheer";
      if (big && a.speed > 0.4) pose.lean = 0.2;
      a.cuffs.visible = p.cuffs > 0; a.cap.visible = p.left;
      hero.obj.position.set(at.x, a.h - (p.cuffs > 0 ? 0.22 : 0), at.y);
      hero.pose(pose);
      a.ring.position.set(at.x, 0.03, at.y); a.ring.scale.setScalar(0.5);
      (a.ring.material as THREE.MeshBasicMaterial).color.set(p.left ? "#e0622a" : TEAM_COLORS[p.team] ?? "#ffffff");
      if (id === me && state.phase !== "lobby") { this.me.visible = !p.seat && !p.bumper; this.me.position.set(at.x, 0.035, at.y); this.me.scale.setScalar(0.66 + Math.sin(this.now * 5) * 0.025); }
      if (blobs < 80) this.blobs.setMatrixAt(blobs++, this.m.makeScale(0.42, 1, 0.42).setPosition(at.x, 0.022, at.y));
      this.spots.set(id, this.toScreen(at.x, at.y, a.h + 1.62));
    }
    for (const t of this.things.values()) if (blobs < 80 && t.h > 0.2) { const r = t.obj.position.y > 0.45 ? 0.3 : 0.75; this.blobs.setMatrixAt(blobs++, this.m.makeScale(r, 1, r).setPosition(t.x, 0.021, t.y)); }
    this.blobs.count = this.sun.castShadow ? 0 : blobs; this.blobs.instanceMatrix.needsUpdate = true;
    void ground;
  }
  /** Shows what the first button is about. */
  point(at: { x: number; y: number; r: number } | null): void { this.want.visible = !!at; if (at) { this.want.position.set(at.x, 0.04, at.y); this.want.scale.setScalar(at.r + Math.sin(this.now * 7) * 0.05); } }
  private dropActor(id: string, a: Actor): void { a.hero.obj.removeFromParent(); a.ring.removeFromParent(); (a.ring.material as THREE.Material).dispose(); a.hero.dispose(); this.actors.delete(id); }

  private drawGuards(state: HeistState, content: Content, ground: Ground, dt: number, dark: boolean): void {
    while (this.watch.length < state.guards.length) {
      const g = state.guards[this.watch.length] as Guard, hero = new Hero("#39497f", GUARD_SKIN), cone = new Cone("#fff2a8"), mark = new THREE.Sprite();
      hero.wear(capModel()); mark.scale.setScalar(0.85); mark.renderOrder = 6;
      this.scene.add(hero.obj, cone.mesh, mark); this.watch.push({ hero, x: g.x, y: g.y, a: g.a, speed: 0, cone, mark });
    }
    this.watch.forEach((w, i) => {
      const g = state.guards[i] as Guard | undefined, gone = !g || state.stage === "tally" || state.phase === "results";
      w.hero.obj.visible = !!g; w.cone.mesh.visible = !gone && g!.mood !== DIZZY; w.mark.visible = false;
      if (!g) return;
      const k = 1 - Math.exp(-18 * dt), was = { x: w.x, y: w.y };
      w.x += (g.x - w.x) * k; w.y += (g.y - w.y) * k; w.a += turn(w.a, g.a) * k;
      w.speed += (Math.hypot(w.x - was.x, w.y - was.y) / Math.max(dt, 1e-3) - w.speed) * Math.min(1, dt * 12);
      w.hero.obj.position.set(w.x, 0, w.y);
      w.hero.pose({ dt, speed: w.speed, aim: w.a, size: 1.02, flash: 0, body: "stand", ...(g.mood === DIZZY ? { spin: Math.sin(this.now * 5) * 0.8, lean: Math.sin(this.now * 7) * 0.3 } : g.mood === CHASE ? { arms: "hold" as const } : {}) });
      const R = content.world.main;
      if (w.cone.mesh.visible) w.cone.set(ground, w.x, w.y, w.a, R.guardWide, R.guardSight * (dark ? 0.42 : 1), g.mood === CHASE ? "#ff5a4a" : g.mood === LOOK || g.sure > 0.15 ? "#ffb13d" : "#fff2a8", g.mood === CHASE ? 0.42 : 0.27);
      const text = g.mood === CHASE ? "!" : g.mood === LOOK || g.sure > 0.2 ? "?" : g.mood === DIZZY ? "★" : "";
      if (text) { w.mark.visible = true; w.mark.material = sign(text, g.mood === CHASE ? "#ff5a4a" : g.mood === DIZZY ? "#ffe066" : "#ffd166"); w.mark.position.set(w.x + (g.mood === DIZZY ? Math.cos(this.now * 6) * 0.4 : 0), 2.05 + Math.sin(this.now * 8) * 0.06, w.y + (g.mood === DIZZY ? Math.sin(this.now * 6) * 0.3 : 0)); }
    });
  }

  private drawBits(state: HeistState, dt: number): void {
    for (const [id, b] of this.bits) if (!state.bits.has(id)) { drop(b.obj); this.bits.delete(id); }
    for (const [id, b] of state.bits) {
      let v = this.bits.get(id);
      if (!v) { const obj = b.kind === "water" ? new THREE.Mesh(G.spot, this.water) : coneModel(); if (b.kind === "water") obj.scale.set(b.r, 1, b.r * 0.86); this.scene.add(obj); this.bits.set(id, (v = { obj, x: b.x, y: b.y })); }
      const k = 1 - Math.exp(-26 * dt);
      v.x += (b.x - v.x) * k; v.y += (b.y - v.y) * k;
      v.obj.position.set(v.x, b.kind === "water" ? 0.026 : 0.7, v.y);
      if (b.kind !== "water") v.obj.rotation.set(this.now * 9, this.now * 4, 0);
    }
    this.bins.forEach((b, i) => { if (state.bins[i] && b.fall < 1) { b.fall = Math.min(1, b.fall + dt * 2.2); const s = b.fall; b.obj.position.x += Math.cos(b.a) * dt * 7 * (1 - s); b.obj.position.z += Math.sin(b.a) * dt * 7 * (1 - s); b.obj.position.y = Math.sin(s * Math.PI) * 1.6 + 0.25; b.obj.rotation.set(s * 7.85, -b.a, 0); } });
  }

  // ---------------------------------------------------------------- effects

  event(f: Fx): void {
    const e = this.fx;
    if (f.k === "bump") { const t = this.things.get(f.id); if (t) t.wob = 1; e.burst(f.x, 0.6, f.y, 6 + f.n * 10, "#e8dcc4", { speed: 4, size: 0.16 }); e.shake(0.12 + f.n * 0.14); }
    else if (f.k === "load") { e.burst(f.x, 0.9, f.y, 16 + Math.min(24, f.n), "#ffd84a", { speed: 4, up: 7, size: 0.17, life: 0.8 }); }
    else if (f.k === "heave") e.burst(f.x, 0.2, f.y, 8, "#ffffff", { speed: 4, size: 0.14, a: f.a + Math.PI, cone: 1.4 });
    else if (f.k === "shove" || f.k === "hit" || f.k === "bite") { e.burst(f.x, 0.9, f.y, 10, "#fff1b0", { speed: 5, size: 0.15 }); const a = this.actors.get(f.id); if (a && f.k === "shove") { a.flash = 1; a.hero.act("hit"); } }
    else if (f.k === "ram") { e.burst(f.x, 0.6, f.y, 14, "#a4683f", { speed: 5, size: 0.17 }); e.shake(0.2); }
    else if (f.k === "open") e.burst(f.x, 0.7, f.y, 14, "#ffe08a", { speed: 3, up: 5, size: 0.14 });
    else if (f.k === "splash") e.burst(f.x, 0.7, f.y, 18, "#7fd4f2", { speed: 4, up: 6, size: 0.17 });
    else if (f.k === "whistle") e.flash(f.x, f.y, 3, "#ffffff", 0.35, 1);
    else if (f.k === "camera") e.flash(f.x, f.y, 1.6, "#8fe0ff", 0.4, 0.5);
    else if (f.k === "throw" || f.k === "cone") this.actors.get(f.id)?.hero.act("throw");
    else if (f.k === "bin") { e.burst(f.x, 0.7, f.y, 18, "#b7a57a", { speed: 6, up: 6, size: 0.2 }); }
    else if (f.k === "fall") { e.burst(f.x, 0.3, f.y, 14, "#b9b3a8", { speed: 4, size: 0.2 }); this.actors.get(f.id)?.hero.act("land"); }
    else if (f.k === "caught") { e.burst(f.x, 1, f.y, 12, "#dfe6f5", { speed: 4, size: 0.14 }); }
    else if (f.k === "kick" || f.k === "pull") { e.burst(f.x, 0.8, f.y, 14, "#ffffff", { speed: 6, size: 0.16 }); e.shake(0.12); }
    else if (f.k === "alarm") e.shake(0.6);
    else if (f.k === "go") e.burst(f.x, 0.3, f.y, 26, "#8d93a8", { speed: 4, up: 2, size: 0.4, life: 0.9, gravity: -1 });
  }

  private move(state: HeistState, ground: Ground, a: Actor | undefined, dt: number, wide: boolean): void {
    const { w, h } = ground.place, shape = innerWidth / Math.max(1, innerHeight), all = Math.max((h + 1) * 0.93 / (1 - this.below), (w + 1) / shape), upright = Math.max(1, Math.min(1.65, 1 / shape)), chase = state.stage === "chase" && state.phase === "playing";
    const zoom = wide ? all : Math.min(all * 1.1, this.zoom * (small ? 0.86 : 1) * upright * (chase ? 1.25 : 1)), k = 1 - Math.exp(-dt * (wide ? 3.5 : 8));
    let x = w / 2, y = h / 2 + (wide ? all * this.below * 0.56 : 0);
    if (!wide && a) {
      // Not further over the edge than needed.
      const half = zoom / 2, side = half * shape;
      x = side * 2 > w + 4 ? w / 2 : Math.max(side - 2, Math.min(w + 2 - side, a.x)); y = half * 2 > h + 4 ? h / 2 : Math.max(half - 2.5, Math.min(h + 2.5 - half, a.y));
    }
    this.at.x += (x - this.at.x) * k; this.at.y += (y - this.at.y) * k; this.at.zoom += (zoom - this.at.zoom) * (1 - Math.exp(-dt * 4));
    this.fx.update(dt);
    this.keepUp(dt);
    const r = this.renderer, W = innerWidth, D = innerHeight;
    if (r.getPixelRatio() !== this.ratio()) r.setPixelRatio(this.ratio());
    this.sun.castShadow = !software && !small && this.quality < 1;
    if (r.domElement.width !== Math.floor(W * r.getPixelRatio()) || r.domElement.height !== Math.floor(D * r.getPixelRatio())) r.setSize(W, D, false);
    this.camera.aspect = W / D; this.camera.updateProjectionMatrix();
    const far = this.at.zoom / 2 / Math.tan(this.camera.fov / 2 * Math.PI / 180), shake = this.fx.trauma ** 2 * 0.5 * this.shake, jx = Math.sin(this.now * 71) * shake, jy = Math.cos(this.now * 57) * shake;
    this.camera.position.set(this.at.x + jx, far * 0.88, this.at.y + far * 0.475 + jy);
    this.camera.lookAt(this.at.x + jx, 0, this.at.y + jy);
    this.sun.position.set(this.at.x - 9, 22, this.at.y + 5); this.sun.target.position.set(this.at.x, 0, this.at.y);
    const s = Math.max(11, this.at.zoom * Math.max(0.62, shape * 0.56)), cam = this.sun.shadow.camera;
    if (Math.abs(cam.right - s) > 0.6) { Object.assign(cam, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 60 }); cam.updateProjectionMatrix(); }
    this.looks.use("heist");
    if (!this.looks.render(this.scene, this.camera, { focus: new THREE.Vector3(this.at.x, 0, this.at.y), me: a && !wide ? { x: a.x, y: 0.6, z: a.y, aim: a.aim } : null, sky: `#${(this.scene.background as THREE.Color).getHexString()}` })) r.render(this.scene, this.camera);
  }
}
const LOADS = ["#5f8f5a", "#c99a3b", "#4f7fc4", "#ffc93c", "#b0475a", "#c8ccd8"].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
/** Guards all wear the same. */
const GUARD_SKIN: SkinDef = { name: "Guard", shape: "capsule", face: "angry", hat: "none", accent: "#ffd24a", suit: "knight", cape: false, metal: false };
