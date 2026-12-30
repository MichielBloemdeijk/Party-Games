import * as THREE from "three";
import { TEAM_COLORS, colorOf, skinOf } from "../../../core/client/character.ts";
import { software } from "../../../core/client/device.ts";
import { Effects } from "../../../core/client/effects.ts";
import { buzz, Feel } from "../../../core/client/feel.ts";
import { Lamps } from "../../../core/client/light.ts";
import { Studio } from "../../../core/client/studio.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import { gripSpot } from "../body.ts";
import { BLOCK, HALF } from "../getaway.ts";
import type { Ground } from "../ground.ts";
import { CAMERA_WIDE, cameraAim, guardSight, laserOn } from "../guards.ts";
import { DOOR, LANE, lap, onRoad, onWay, wayOut } from "../place.ts";
import { CHASE, DIZZY, FLY, HELD, LOOK, cargoOf, type Car, type Fx, type Guard, type HeistState, type Loot, type Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { Beam, Cone, Glints, Puffs, Rays, puddle } from "./beams.ts";
import { Building } from "./building.ts";
import { BACK, Ride, policeCar, roofLights } from "./cars.ts";
import { RoadGate } from "./road-gate.ts";
import { KeyStands } from "./keys.ts";
import { Finale } from "./finale.ts";
import { place as light } from "./glow.ts";
import { filmed } from "./street.ts";
import { Hero, type HeroPose } from "./hero.ts";
import { Mirror } from "./mirror.ts";
import { boot, hangs, pulled, pulls, type Stand } from "./scuffle.ts";
import { G, drop, paint, sign, some } from "./shapes.ts";
import type { Clear } from "./walls.ts";
import { binModel, blockModel, capModel, coneModel, cuffModel, lootModel } from "./things.ts";

export interface Spot { x: number; y: number; aim: number }
interface Actor { hero: Hero; key: string; x: number; y: number; h: number; /** From where it was to where it is now, in a moment. */ ox: number; oy: number; as: string; seat: [number, number]; kick: number; kickSide: number; toss: number; joy: number; aim: number; speed: number; flash: number; hop: number; step: number; cuffs: THREE.Group; cap: THREE.Group }
interface Thing { l: Loot; obj: THREE.Group; kind: string; x: number; y: number; a: number; h: number; wob: number; speed: number; tilt: number; lean: number }
interface Watch { hero: Hero; x: number; y: number; a: number; speed: number; cone: Cone; mark: THREE.Sprite; pop: number; mood: number }
interface Wheels { car: Ride; s: number; side: number; out: number; vault: number; tilt: number; /** Fades out after every pull, 1 to 0, and on which side of the car they pull. */ jerk: number; way: number; crew: string[]; pile: THREE.Group; cargo: string; falling: { o: THREE.Object3D; h: number; v: number; to: number }[] }
interface Cop { obj: THREE.Group; red: THREE.Mesh; blue: THREE.Mesh; x: number; y: number; a: number }

const small = matchMedia("(pointer: coarse)").matches && Math.min(innerWidth, innerHeight) < 600;
const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), ease = (k: number) => k * k * (3 - 2 * k), rad = Math.PI / 180;
/** The camera: what it looks at, how many metres are in the picture from top to bottom, how steep it looks down, and from which side. */
interface Shot { x: number; y: number; zoom: number; tilt: number; yaw: number }

/** Draws the building as a dollhouse at night, with everybody and everything in it. */
export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private keys?: KeyStands;
  private roadGate?: RoadGate;
  private readonly rivalTints: THREE.MeshBasicMaterial[] = [];
  private readonly obscuring = new Map<THREE.Mesh, THREE.Mesh["material"]>();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 1, 170);
  readonly fx = new Effects(this.scene);
  readonly feel = new Feel();
  readonly studio: Studio;
  /** Where everybody is on screen, for names. */
  readonly spots = new Map<string, { x: number; y: number }>();
  shake = 1;
  zoom = 14;
  private below = 0;
  /** Which car the scene at the end of the alarm is about. */
  stage = -1;
  /** Follow the action on TV without singling out one crew through the walls. */
  spectator = false;
  /** A fixed camera, for pictures. */
  fixed: Shot | null = null;
  private mirror = new Mirror();
  private building: Building | null = null;
  private made = ""; private level = "";
  private actors = new Map<string, Actor>();
  private things = new Map<string, Thing>();
  private watch: Watch[] = [];
  private eyes: Cone[] = [];
  private beams: Beam[] = [];
  private rides: Wheels[] = [];
  private cops: Cop[] = [];
  private bits = new Map<string, { obj: THREE.Object3D; x: number; y: number }>();
  private bins: { obj: THREE.Group; fall: number; a: number }[] = [];
  private rays = new Rays(); private glints = new Glints(); private puffs = new Puffs();
  private torches = new Lamps(24);
  private rings = new THREE.InstancedMesh(G.flat, paint("#ffffff", 0.95), 24);
  private me = new THREE.Mesh(G.flat, paint("#ffffff", 1));
  private want = new THREE.Mesh(G.flat, paint("#ffd166", 1));
  private point_ = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.32, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: "#ffd166", toneMapped: false }));
  private blobs = new THREE.InstancedMesh(G.spot, paint("#05060f", 0.34), 80);
  shot: Shot = { x: 20, y: 17, zoom: 30, tilt: 56, yaw: 0 };
  private cut = true;
  /** Something worth a closer look: the vault that opens. */
  private see = { x: 0, y: 0, t: 0 };
  private exitShot = false;
  private intro = 9; private before = "";
  private now = 0; private alarm = 0;
  private m = new THREE.Matrix4(); private v = new THREE.Vector3(); private c = new THREE.Color(); private haze = new THREE.Color("#0a0d1c");
  private ground: Ground | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.studio = new Studio(this.renderer, this.scene, this.camera, "night", {
      look: { key: "#fff1e2", power: 2.35, from: [-0.55, 1, 0.5], sky: "#cfd9ff", ground: "#6a5a62", fill: software ? 1.6 : 1.0, edge: "#a9c0ff", edgePower: 0.9, haze: "#161b38", hazeFrom: 46, hazeTo: 105, shine: 0.42 } as never,
      grade: { exposure: 1.06, vignette: 0.34, bloom: 0.62, tilt: 0.75, saturation: 1.1 } as never,
    });
    for (const l of [this.studio.rig.key, this.studio.rig.fill, this.studio.rig.back]) l.layers.enable(1);
    this.rings.frustumCulled = this.blobs.frustumCulled = false; this.rings.renderOrder = 2; this.blobs.renderOrder = 1;
    this.me.renderOrder = this.want.renderOrder = 3; this.torches.obj.traverse((o) => o.layers.enable(1));
    for (let i = 0; i < 24; i++) this.torches.add({ x: 0, y: -90, z: 0, color: "#ffffff", size: 0.01, pool: 0 });
    this.scene.add(this.me, this.want, this.point_, this.blobs, this.rings, this.rays.obj, this.glints.obj, this.puffs.obj, this.torches.obj);
  }

  toScreen(x: number, y: number, up: number): { x: number; y: number } {
    const v = this.v.set(x, up, y).project(this.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }
  /** Where something is drawn, which is a moment behind where it is. */
  lootAt(id: string): { x: number; y: number } | null { return this.things.get(id) ?? null; }
  carAt(i: number): { x: number; y: number; a: number } { const r = this.rides[i], p = this.ground?.place; if (this.fin) return this.finale!.car(Math.max(0, this.order.indexOf(i))); return r && p ? onWay(p, r.s, r.side, r.out) : { x: 0, y: 0, a: 0 }; }

  /** The end: over the bridge, next to each other. `order` has the cars that got away, the richest first. */
  private finale: Finale | null = null; private fin = false; private order: number[] = []; private jailed: string[] = [];
  private end(state: HeistState, dt: number): void {
    const on = (state.phase === "playing" && state.stage === "tally") || (state.phase === "results" && this.before !== ""), P = this.ground!.place;
    if (on && !this.fin) {
      this.finale ??= new Finale(P.w / 2, P.h / 2 + 300, this.mirror); if (!this.finale.obj.parent) this.scene.add(this.finale.obj);
      this.order = [...state.cars].map((c, i) => ({ c, i })).filter(({ c }) => c.gone).sort((a, b) => b.c.total - a.c.total).map(({ i }) => i);
      this.jailed = [...state.players].filter(([, p]) => p.inGame && !p.seat && !p.bumper).map(([id]) => id);
      this.finale.start(this.order.length, this.jailed.length); this.cut = true;
    } else if (!on && this.fin) this.cut = true;
    this.fin = on;
    if (this.finale) this.finale.step(dt, on, light.cops.value, this.now);
    this.building!.obj.visible = !on; for (const b of this.bins) b.obj.visible = !on; for (const b of this.beams) b.obj.visible = !on; for (const b of this.bits.values()) b.obj.visible = !on; for (const c of this.eyes) c.obj.visible &&= !on;
    if (on) for (const c of this.cops) c.obj.visible = false;
  }
  /** Another building: everything new. */
  /** Makes the building when it is another one. */
  build(ground: Ground, key: string, state: HeistState, content: Content): void {
    const level = content.levels[state.building] ?? Object.values(content.levels)[0], colors = [1, 2, 3, 4].map((t) => TEAM_COLORS[t]);
    this.ground = ground;
    if (key === this.made && this.level === JSON.stringify(level)) return;
    this.made = key; this.level = JSON.stringify(level); this.cut = true;
    this.building?.dispose();
    this.keys?.dispose();
    this.keys = new KeyStands(this.scene, [...state.cars].map(c => ({ x: c.keyX, y: c.keyY })));
    for (const t of this.things.values()) drop(t.obj);
    for (const w of this.watch) { w.hero.obj.removeFromParent(); w.hero.dispose(); w.cone.free(); w.mark.removeFromParent(); }
    for (const c of this.eyes) c.free();
    for (const b of this.beams) b.free();
    for (const r of this.rides) drop(r.car.obj);
    for (const c of this.cops) drop(c.obj);
    for (const b of this.blocks) drop(b.obj); this.blocks = [];
    for (const b of this.bins) drop(b.obj);
    for (const b of this.bits.values()) drop(b.obj);
    this.things.clear(); this.bits.clear(); this.cops = [];
    this.building = new Building(ground.place, level, state.building, this.mirror, colors);
    this.scene.add(this.building.obj);
    for (const i of state.broken) this.building.smash(i);
    this.watch = []; this.rides = [];
    this.eyes = ground.place.cameras.map(() => { const c = new Cone(1.7); this.scene.add(c.obj); return c; });
    this.beams = ground.place.lasers.map((l) => { const b = new Beam(l); this.scene.add(b.obj); return b; });
    this.bins = ground.place.bins.map((b) => { const at = onRoad(ground.place, b.s, b.side * HALF), obj = binModel(); obj.position.set(at.x, 0, at.y); obj.rotation.y = some(b.s) * 6; this.scene.add(obj); return { obj, fall: 0, a: at.a }; });
  }

  update(state: HeistState, content: Content, ground: Ground, key: string, me: string, pos: (id: string, p: Player) => Spot, real: number, wide: boolean, clock: number): void {
    // Things that move get slower with the rules, and stand still for a moment after a big hit.
    const dt = this.feel.step(real) * (state.slow || 1);
    this.now += dt;
    this.build(ground, key, state, content);
    const owner = state.players.get(me), locked = state.locks.some(n => n > 0);
    this.keys?.update(this.now, (i) => {
      const car = state.cars[i];
      return locked && !!car && car.keyX >= 0 && !car.hasKey && (!owner?.inGame || owner.team === i + 1)
        && (state.stage === "quiet" || state.stage === "alarm" || state.stage === "plan");
    });
    const B = this.building!, R = content.world.main, dark = state.dark > 0, live = state.phase === "playing", loud = live && (state.stage === "alarm" || state.stage === "door" || state.stage === "chase"), self = state.players.get(me), mine = self ? this.actors.get(me) : undefined, inside = !!mine && !wide && ground.inside(mine.x, mine.y);
    const near = (v: number, to: number, speed: number) => v + (to - v) * (1 - Math.exp(-dt * speed));
    this.alarm = near(this.alarm, loud ? 1 : 0, 3);
    // Without a graphics card no material knows about the alarm, so there the lamps themselves turn red.
    if (software) this.studio.rig.key.color.set("#fff1e2").lerp(this.c.set("#ff3a30"), this.alarm * (0.5 + 0.14 * Math.sin(this.now * 3.6)));
    light.alarm.value = this.alarm; light.mains.value = near(light.mains.value, dark ? 0 : 1 - this.alarm * (0.09 + 0.09 * Math.sin(this.now * 4.8)), 9); light.turn.value = this.now * 3.6;
    // What has to be clear of walls: where you are, or the car that everybody looks at.
    let clear: Clear | null = null; if (mine && !wide) { const fight = this.shot.tilt < 44, c = this.stage >= 0 ? this.carAt(this.stage) : mine; clear = { x: c.x, y: c.y, far: fight ? 7 : 3.1, wide: fight ? 4.5 : 1.5, all: false }; if (this.stage >= 0 && !(this.far && this.intro > 2)) clear = null; }
    for (const g of B.street.green) g.visible = this.stage < 0;
    { const c = this.carAt(Math.max(0, this.stage)), q = light.spot.value; q.z = near(q.z, this.stage >= 0 ? 1 : 0, 5); if (this.stage >= 0) { q.x = c.x; q.y = c.y; } q.w = 4.6; }
    B.step(dt, this.now, (n) => state.locks[n] ?? 0, wide, clear, wide ? 0.7 : 1);
    ground.place.cameras.forEach((c, i) => {
      const a = cameraAim(c, clock), on = !dark && live && state.stage === "quiet";
      B.cameras[i].rotation.y = -a; this.eyes[i].obj.visible = on && !wide;
      if (on && !wide) this.eyes[i].set(ground, c.x, c.y, a, CAMERA_WIDE, R.cameraSight, "#58c8ff", 0.62);
    });
    ground.place.lasers.forEach((l, i) => { const on = !dark && live && state.stage === "quiet"; this.beams[i].step(dt, on && laserOn(l, clock, R), on && laserOn(l, clock + 0.5, R), this.now); });
    B.phone.rotation.z = state.phone > R.phoneWait - 2 ? Math.sin(this.now * 60) * 0.05 : 0;
    this.end(state, dt);
    this.drawCars(state, content, ground, dt, loud);
    this.drawBlocks(loud && !this.fin, dt);
    const ride = state.cars[(self?.seat || self?.bumper || 0) - 1];
    if (ride?.gone) this.roadGate ??= new RoadGate(this.scene);
    this.roadGate?.update(loud && !wide ? ride : undefined, ground.place, this.now, dt);
    this.drawLoot(state, content, pos, dt, wide);
    this.drawPeople(state, content, this.spectator ? "" : me, pos, dt);
    this.drawGuards(state, content, ground, dt, wide);
    this.drawBits(state, dt); this.opening(dt);
    if (!this.fin) this.drawPolice(state, ground, dt, loud, content, self?.seat || self?.bumper || 0);
    this.rays.step(dt); this.glints.step(dt); this.puffs.step(dt); puddle.uniforms.now.value = this.now;
    if (Math.random() < dt * 14 && B.street.drains.length) { const d = B.street.drains[Math.floor(Math.random() * B.street.drains.length)]; this.puffs.add(d.x, 0.1, d.y, { up: 1.5, vx: 0.3, size: 1.1, life: 2.6, alpha: 0.3, wide: 0.5 }); }
    // Cars have separate gates and can pass through each other. Keep our own crew legible during a pass.
    try {
      if (self && ride?.gone && !this.fin && !wide) this.fadeTraffic(state, self.seat || self.bumper);
      this.move(state, ground, mine, self, dt, real, wide);
    } finally {
      for (const [mesh, material] of this.obscuring) mesh.material = material;
      this.obscuring.clear();
    }
    // Project with this frame's camera. The car can move a long way between frames.
    if (!this.fin && !(live && state.stage === "door")) {
      for (const [id, a] of this.actors) if (a.hero.obj.visible) this.spots.set(id, this.toScreen(a.x, a.y, a.hero.obj.position.y + 1.72));
    }
  }

  // ---------------------------------------------------------------- everything that moves

  /** Use the rival's team colour only while its body overlaps our lane. No changes to shared materials. */
  private fadeTraffic(state: HeistState, focus: number): void {
    const own = this.rides[focus - 1].car.obj, cos = Math.cos(own.rotation.y), sin = Math.sin(own.rotation.y);
    this.rides.forEach(({ car }, i) => {
      if (i + 1 === focus || !state.cars[i]?.gone) return;
      const p = car.obj.position, q = own.position, x = p.x - q.x, z = p.z - q.z;
      const apart = Math.max(Math.abs(x * cos - z * sin) / 4.6, Math.abs(x * sin + z * cos) / 1.85, Math.abs(p.y - q.y) / 2);
      if (apart >= 1) return;
      const tint = this.rivalTints[i] ??= new THREE.MeshBasicMaterial({ color: TEAM_COLORS[i + 1], transparent: true });
      tint.opacity = 0.1 + 0.28 * THREE.MathUtils.smoothstep(apart, 0.55, 1);
      const veil = (o: THREE.Object3D) => {
        if (!(o instanceof THREE.Mesh)) return;
        this.obscuring.set(o, o.material);
        o.material = tint;
      };
      car.obj.traverseVisible(veil);
      for (const [id, p] of state.players) if ((p.seat || p.bumper) === i + 1) this.actors.get(id)?.hero.obj.traverseVisible(veil);
    });
  }

  /** Keep existing models and take out the item actually stolen or spilled. The panel lists overflow beyond the 16 visible slots. */
  private packCar(r: Wheels, car: Car, content: Content): void {
    r.cargo = car.cargo;
    const pending = cargoOf(car).flatMap(([kind, count]) => content.loot[kind] ? Array<string>(count).fill(kind) : []);
    if (pending.length > 16) {
      pending.sort((a, b) => Number(this.prized(b)) - Number(this.prized(a)));
      pending.length = 16;
    }
    for (const g of [...r.pile.children]) {
      const match = pending.indexOf(g.userData.kind);
      if (match < 0) drop(g);
      else pending.splice(match, 1);
    }
    r.falling = r.falling.filter(f => f.o.parent === r.pile);
    const kept = r.pile.children.length;
    for (const kind of pending) {
      const d = content.loot[kind], model = lootModel(d), group = new THREE.Group();
      model.scale.setScalar(d.people > 1 ? (this.prized(kind) ? 1.45 : 1.05) / Math.max(d.long, d.wide, 1.3) : 0.78);
      group.userData.kind = kind;
      group.add(model);
      r.pile.add(group);
    }
    r.pile.children.forEach((g, n) => {
      const to = BACK.y + 0.05 + Math.floor(n / 4) * 0.36;
      g.position.set(BACK.x + (n % 2 ? 0.38 : -0.38) + (some(n + 2) - 0.5) * 0.12, to, (Math.floor(n / 2) % 2 ? 0.34 : -0.34) + (some(n) - 0.5) * 0.12);
      g.rotation.set((some(n + 7) - 0.5) * 0.3, some(n + 4) * 6, (some(n + 8) - 0.5) * 0.3);
      const falling = r.falling.find(f => f.o === g);
      if (falling) falling.to = to;
      else if (n >= kept && !this.cut) { g.position.y = to + 1.6; r.falling.push({ o: g, h: 1.6, v: 2.5, to }); }
    });
  }

  private drawCars(state: HeistState, content: Content, ground: Ground, dt: number, loud: boolean): void {
    const P = ground.place;
    while (this.rides.length < state.cars.length) { const n = this.rides.length, c = state.cars[n], car = new Ride(TEAM_COLORS[n + 1], n % 4, c.seats), pile = new THREE.Group(); car.body.add(pile); this.scene.add(car.obj); this.rides.push({ car, s: c.s, side: c.side, out: wayOut(P, P.cars[n]?.s ?? c.s), vault: 0, tilt: 0, jerk: 0, way: 1, crew: [], pile, cargo: "", falling: [] }); }
    this.rides.forEach((r, i) => {
      const c = state.cars[i];
      if (!c) return;
      // Crews can grow or shrink before the alarm sets the final seat count.
      if (r.car.seats !== c.seats) {
        const car = new Ride(TEAM_COLORS[i + 1], i % 4, c.seats);
        car.body.add(r.pile);
        drop(r.car.obj);
        this.scene.add(car.obj);
        r.car = car;
        r.crew = [];
      }
      r.out = c.out || (c.gone ? Infinity : wayOut(P, P.cars[i]?.s ?? c.s));
      const k = Math.abs(c.s - r.s) > 5 ? 1 : 1 - Math.exp(-18 * dt), alarm = !c.gone && state.stage === "alarm" && state.phase === "playing";
      r.s += (c.s - r.s) * k; r.tilt += ((c.side - r.side) * 6 - r.tilt) * Math.min(1, dt * 8); r.side += (c.side - r.side) * k;
      const at = this.carAt(i), o = r.car.obj; o.visible = !this.fin || this.order.includes(i);
      // Follow the same arc for wheels, loot, passengers and everybody on the bumper.
      const distance = r.s - r.out - BLOCK, flight = !this.fin && c.gone ? Math.max(0, Math.min(1, (distance + 1.8) / 8)) : 0;
      // Vault over occupied parking bays while a rival is still boarding. Finish the arc even if they leave.
      if (!c.gone || this.fin || r.s > r.vault + 7) r.vault = 0;
      if (c.gone && !r.vault && !this.fin && state.stage === "alarm") {
        const length = lap(P);
        for (const other of state.cars) if (!other.gone) {
          const ahead = ((other.s - r.s) % length + length) % length;
          if (ahead <= 7) { r.vault = r.s + ahead; break; }
        }
      }
      const jump = r.vault ? Math.max(0, Math.min(1, (r.s - r.vault + 7) / 14)) : 0;
      const height = 6.4 * flight * (1 - flight) + 10 * jump * (1 - jump);
      if (o.position.y > 0 && !height && !this.fin) {
        r.car.bump(4); this.fx.dust(at.x, at.y, 9); this.fx.sparks(at.x, 0.14, at.y, 10, "#ffd27a", { speed: 4, up: 2 });
      }
      o.position.set(at.x, height, at.y); o.rotation.set(0, -at.a, Math.sin((flight + jump) * 2 * Math.PI) * 0.24);
      const street = this.building!.street;
      street.beams[i].set(at.x, at.y, Math.cos(at.a), Math.sin(at.a));
      const pulse = 0.62 + 0.33 * Math.sin(this.now * 6.8 + i);
      street.power.setComponent(i, (c.gone ? 1 : c.beep > 0 ? pulse : this.alarm * pulse) / (1 + height));
      // Who sits where. Whoever is being pulled out sits next to that door.
      r.jerk = Math.max(0, r.jerk - dt * 2.4);
      let lead: Player | null = null; for (const p of state.players.values()) if (p.pulls === i + 1 && p.row === 0) lead = p;
      if (lead && r.car.tug === 0) { const v = (lead.y - at.y) * Math.cos(at.a) - (lead.x - at.x) * Math.sin(at.a); r.way = v >= 0 ? 1 : -1; }
      const now = [...state.players].filter(([, p]) => p.seat === i + 1).map(([id]) => id), n = r.car.seats;
      if (c.duo && c.driver && r.crew[0] !== c.driver) r.crew = [c.driver, now.find(id => id !== c.driver) ?? ""];
      if (now.length !== r.crew.filter(Boolean).length || now.some((id) => !r.crew.includes(id))) { r.crew = Array.from({ length: n }, (_, q) => (now.includes(r.crew[q]) ? r.crew[q] : "")); for (const id of now) if (!r.crew.includes(id)) { const q = r.crew.indexOf(""); if (q >= 0) r.crew[q] = id; } }
      if (c.who && lead) { const q = r.crew.indexOf(c.who), door = r.way > 0 ? Math.min(n, 3) - 1 : 0; if (q >= 0 && q !== door) { [r.crew[q], r.crew[door]] = [r.crew[door], r.crew[q]]; } }
      r.car.tug = c.who && c.tug > 0 && alarm ? r.way : 0;
      r.car.show((q) => !!r.crew[q], alarm, this.now);
      r.car.step(dt, alarm ? 1 : 0, alarm ? 0.35 + 0.65 * Math.min(1, now.length / n) : state.stage === "door" ? 1 : 0, c.gone ? 1 : 0, r.tilt + (loud ? Math.sin(this.now * 31 + i) * 0.02 : 0) + r.car.tug * c.tug * 0.5);
      o.updateWorldMatrix(true, true);
      if (r.cargo !== c.cargo) this.packCar(r, c, content);
      r.falling = r.falling.filter((f) => { f.v -= 22 * dt; f.h += f.v * dt; if (f.h < 0) { f.h = 0; if (f.v < -2.5) { r.car.bump(f.v * 0.35); f.v *= -0.35; } else { f.o.position.y = f.to; return false; } } f.o.position.y = f.to + f.h; return true; });
      const cos = Math.cos(at.a), sin = Math.sin(at.a);
      if (c.gone && height < 0.2) { if (Math.random() < dt * 40) this.puffs.add(at.x - cos * 2.1, 0.3, at.y - sin * 2.1, { up: 1.3, vx: -cos * 1.4, vz: -sin * 1.4, wide: 1, size: 1.1, life: 0.9, alpha: 0.6 }); if (Math.random() < dt * 20) this.fx.burst(at.x - cos * 1.2, 0.1, at.y - sin * 1.2, 1, "#9fc6e8", { speed: 3, up: 2.4, size: 0.12, life: 0.4 }); }
      else if (Math.random() < dt * (loud ? 16 : 5)) this.puffs.add(at.x - cos * 2.15 - sin * 0.55, 0.28, at.y - sin * 2.15 + cos * 0.55, { up: 0.6, vx: -cos * 1.3, vz: -sin * 1.3, wide: 0.3, size: loud ? 0.65 : 0.5, life: 1.1, alpha: 0.5 });
      if (c.beep > 0 && Math.sin(this.now * 14) > 0.6) for (const z of [-0.6, 0.6]) this.fx.glow(at.x + cos * 2 - sin * z, 0.8, at.y + sin * 2 + cos * z, 0.6, "#ffcf4a", 0.1, 0.6);
    });
  }

  private drawLoot(state: HeistState, content: Content, pos: (id: string, p: Player) => Spot, dt: number, wide: boolean): void {
    for (const [id, t] of this.things) if (state.loot.get(id) !== t.l) { drop(t.obj); this.things.delete(id); }
    const by = new Map<string, [string, Player]>(), hands = new Map<string, Player[]>();
    for (const e of state.players) if (e[1].hold) { by.set(e[1].hold, e); const h = hands.get(e[1].hold); if (h) h.push(e[1]); else hands.set(e[1].hold, [e[1]]); }
    for (const [id, l] of state.loot) {
      const d = content.loot[l.kind] ?? Object.values(content.loot)[0];
      let t = this.things.get(id);
      if (!t) { t = { l, obj: lootModel(d), kind: l.kind, x: l.x, y: l.y, a: l.a, h: 0, wob: 0, speed: 0, tilt: 0, lean: 0 }; this.scene.add(t.obj); this.things.set(id, t); }
      const big = d.people > 1, who = l.state === HELD && !big ? by.get(id) : undefined, was = { x: t.x, y: t.y }, holding = hands.get(id) ?? [], few = big && l.state === HELD && holding.length < d.people;
      if (who) { const p = pos(...who); t.x = p.x + Math.cos(p.aim) * 0.42; t.y = p.y + Math.sin(p.aim) * 0.42; t.a = d.long > 1 ? p.aim - Math.PI / 2 : p.aim; } else {
        const k = Math.hypot(l.x - t.x, l.y - t.y) > 3 ? 1 : 1 - Math.exp(-24 * dt);
        t.x += (l.x - t.x) * k; t.y += (l.y - t.y) * k; t.a += turn(t.a, l.a) * k;
      }
      t.speed += (Math.min(9, Math.hypot(t.x - was.x, t.y - was.y) / Math.max(dt, 1e-3)) - t.speed) * Math.min(1, dt * 10);
      const up = l.state === FLY ? 0.75 : l.state === HELD ? (few ? 0.09 : big ? 0.27 : 0.5) : 0;
      t.h += (up - t.h) * Math.min(1, dt * 12);
      t.wob = Math.max(0, t.wob - dt * 2.4);
      // With too few hands only one side comes up, and the other side scrapes over the floor.
      let tu = 0, tv = 0;
      if (few) { for (const p of holding) { const dx = p.x - t.x, dy = p.y - t.y, c = Math.cos(t.a), s = Math.sin(t.a); tu += (dx * c + dy * s) / d.long; tv += (dy * c - dx * s) / d.wide; } if (t.speed > 0.3 && Math.random() < dt * 14) { this.fx.dust(t.x - Math.cos(t.a) * tu * d.long * 0.6, t.y - Math.sin(t.a) * tu * d.long * 0.6, 1, { alpha: 0.35 }); } }
      t.tilt += (Math.max(-1, Math.min(1, tu)) * 0.16 - t.tilt) * Math.min(1, dt * 9); t.lean += (Math.max(-1, Math.min(1, tv)) * -0.16 - t.lean) * Math.min(1, dt * 9);
      const sway = Math.min(1, t.speed / 3) * (l.state === HELD ? 1 : 0), alive = d.trick === "goose" && l.awake, strain = big && l.state === HELD ? Math.sin(this.now * 37) * (few ? 0.012 : 0.006) : 0;
      t.obj.position.set(t.x, t.h + Math.abs(Math.sin(this.now * 9)) * 0.05 * sway + strain + (alive && l.state !== HELD ? Math.abs(Math.sin(this.now * 11)) * 0.05 : 0), t.y);
      t.obj.rotation.set(Math.sin(this.now * 8.3) * 0.045 * sway + Math.sin(t.wob * 24) * 0.14 * t.wob + t.lean, -t.a, Math.cos(this.now * 7.1) * 0.035 * sway + t.tilt + (alive ? Math.sin(this.now * 13) * 0.07 : 0), "YXZ");
      // Whoever carries it, sweats.
      if (big && l.state === HELD && t.speed > 0.4) for (const p of holding) if (Math.random() < dt * 2.4) this.fx.burst(p.x, 1.5, p.y, 1, "#9fdcff", { speed: 1.6, up: 3, size: 0.09, life: 0.45 });
      // It all glitters, so that you see from far away what is worth something.
      if (!wide && Math.random() < dt * (1.1 + l.value / 22)) this.glints.add(t.x + (Math.random() - 0.5) * d.long * 0.8, t.h + 0.25 + Math.random() * (big ? 0.8 : 0.45), t.y + (Math.random() - 0.5) * d.wide * 0.8, 0.7 + Math.random() * 0.6);
      if (d.trick === "sleeper" && !t.obj.userData.guard) { const h = new Hero("#39497f", GUARD_SKIN), g = new THREE.Group(); h.wear(capModel()); h.pose({ dt: 0.1, speed: 0, aim: 0, size: 0.92, flash: 0, body: "fall" }); h.obj.rotation.set(0, 0, Math.PI / 2); h.obj.position.set(0.72, 0.68, 0.05); g.add(h.obj); t.obj.add(g); t.obj.userData.guard = g; }
      if (t.obj.userData.guard) { (t.obj.userData.guard as THREE.Group).visible = !l.awake; if (!l.awake && Math.random() < dt * 0.9) this.fx.burst(t.x, 1.1, t.y, 1, "#bcd4ff", { speed: 0.3, up: 1.6, size: 0.24, life: 1.2, gravity: 0 }); }
    }
  }

  /** The big thing that everybody wants. */
  private prized(kind: string): boolean { return ["rex", "grand", "cake", "gold"].includes(kind); }

  /** Where somebody is drawn, and what he does there: with a hand on the piano, in a car, next to it or behind it. */
  private stand(id: string, p: Player, a: Actor, at: Spot, content: Content, state: HeistState, pose: HeroPose): Stand {
    const l = p.hold ? state.loot.get(p.hold) : undefined, t = p.hold ? this.things.get(p.hold) : undefined;
    if (l && t) { const d = content.loot[l.kind]; if (d && d.people > 1) { const g = gripSpot({ x: t.x, y: t.y, a: t.a }, d.long / 2, d.wide / 2, p.grip); return { ...g, aim: Math.atan2(t.y - g.y, t.x - g.x), h: 0 }; } }
    const car = (p.seat || p.bumper || p.pulls) - 1, r = this.rides[car], c = state.cars[car], alarm = state.stage === "alarm";
    if (this.fin) {
      const q = this.jailed.indexOf(id); pose.speed = 0;
      if (q >= 0) { const w = this.finale!.cage(q); pose.play = q % 2 ? "woe" : "bang"; pose.face = "cry"; return { ...w, aim: Math.PI / 2 - this.shot.yaw - 0.2, h: 0.74 }; }
      if (p.bumper && r) { a.seat[1] = Math.sin(this.now * 2.1 + car) * 0.7; return hangs(r.car, a.seat[1], this.now, pose); }
    }
    if (!r || !c) return { ...at, h: 0 };
    const o = r.car.obj, facing = -o.rotation.y;
    if (p.seat) {
      const q = Math.max(0, r.crew.indexOf(id)), to = r.car.places[q];
      if (a.as[0] !== "s") a.seat = [to[0], to[1]]; else { const k = Math.min(1, pose.dt * 9); a.seat[0] += (to[0] - a.seat[0]) * k; a.seat[1] += (to[1] - a.seat[1]) * k; }
      if (alarm && c.who === id && c.tug > 0) return pulled(r.car, a.seat, r.way, c.tug, r.jerk, pose);
      if (a.kick > 0) return boot(r.car, a.seat, a.kickSide, 1 - a.kick, pose);
      const w = r.car.body.localToWorld(new THREE.Vector3(a.seat[0], 0, a.seat[1])), scene = (this.stage === car && state.stage === "door") || this.fin;
      pose.body = "sit"; pose.speed = 0;
      if (scene) { pose.play = q ? "laugh" : "wave"; pose.face = "grin"; if (q && this.star) pose.right = this.star; }
      else if (a.toss > 0) { pose.play = "toss"; pose.k = 1 - a.toss; pose.face = "grit"; return { x: w.x, y: w.z, aim: facing + Math.PI, h: 0.56 }; }
      else if (alarm && c.who && c.tug > 0.05) { pose.play = "laugh"; pose.face = "grin"; }
      else if (q === 0) { pose.play = "wheel"; const g = (z: number) => r.car.body.localToWorld(new THREE.Vector3(0.66, 1.08, a.seat[1] + z)); pose.left = g(-0.16); pose.right = g(0.16); pose.face = c.gone ? "grit" : p.belt > 0.35 ? "calm" : "wide"; }
      else pose.face = c.gone ? "grin" : p.belt > 0.35 ? "grin" : "wide";
      return { x: w.x, y: w.z, aim: scene ? this.toCamera(facing) : facing, h: q < 3 ? 0.5 : 0.75 };
    }
    if (p.bumper) { const v = (p.y - o.position.z) * Math.cos(facing) - (p.x - o.position.x) * Math.sin(facing); a.seat[1] += (v - a.seat[1]) * Math.min(1, pose.dt * 12); return hangs(r.car, a.seat[1], this.now, pose); }
    if (!alarm) return { ...at, h: 0 };
    return pulls(r.car, r.way, c.tug, r.jerk, p.row, pose);
  }
  /** In a scene everybody turns a bit to the public. */
  private toCamera(a: number): number { return a + turn(a, Math.PI / 2 - this.shot.yaw) * 0.82; }
  /** Where the one without a seat stands, in the scene at the door. */
  private star: THREE.Vector3 | null = null; private stars = 0;

  private drawPeople(state: HeistState, content: Content, me: string, pos: (id: string, p: Player) => Spot, dt: number): void {
    let blobs = 0, rings = 0;
    this.me.visible = this.want.visible = this.point_.visible = false;
    this.spots.clear(); this.stars = 0; this.star = null;
    for (const [id, a] of this.actors) if (!state.players.has(id)) this.dropActor(id, a);
    const scene = state.stage === "door" && state.phase === "playing", mates = state.players.get(me)?.team;
    if (scene && this.stage >= 0) { const c = this.carAt(this.stage), y = this.doorYaw(this.stage); this.star = new THREE.Vector3(c.x + Math.sin(y) * 2.1 - Math.cos(y) * 0.6, 1, c.y + Math.cos(y) * 2.1 + Math.sin(y) * 0.6); }
    for (const [id, p] of state.players) {
      const skin = skinOf(content, p), key = colorOf(p) + JSON.stringify(skin);
      let a = this.actors.get(id);
      if (a?.key !== key) {
        if (a) this.dropActor(id, a);
        a = { hero: new Hero(colorOf(p), skin), key, x: p.x, y: p.y, h: 0, ox: 0, oy: 0, as: "", seat: [0, 0], kick: 0, kickSide: 1, toss: 0, joy: 0, aim: p.aim, speed: 0, flash: 0, hop: 0, step: 0, cuffs: cuffModel(), cap: capModel("#e0622a") };
        a.hero.gear.add(a.cuffs); a.hero.wear(a.cap); a.hero.simple(small); this.scene.add(a.hero.obj); this.actors.set(id, a);
      }
      const hero = a.hero, shown = p.inGame && p.alive;
      hero.obj.visible = shown;
      if (!shown) continue;
      const pose: HeroPose = { dt, speed: 0, aim: 0, size: 0.98, flash: 0, body: "stand" };
      a.flash = Math.max(0, a.flash - dt * 5); a.hop = Math.max(0, a.hop - dt * 2.4); a.kick = Math.max(0, a.kick - dt * 2.6); a.toss = Math.max(0, a.toss - dt * 2.4); a.joy = Math.max(0, a.joy - dt);
      let at = this.stand(id, p, a, pos(id, p), content, state, pose); const lost = scene && !p.seat && this.stage === p.team - 1, t = this.intro;
      if (scene && !p.seat && !lost && this.star && Math.hypot(at.x - this.star.x, at.y - this.star.z) < 3.2) { hero.obj.visible = false; continue; }
      if (lost && this.star && !this.far) {
        // The star of the scene stands in front of the door that just fell shut: bangs on it, cannot believe it, and falls on his knees.
        const y = this.doorYaw(this.stage), n = this.stars++, back = t < 1.05, k = ease(Math.max(0, Math.min(1, (t - 3) / 0.7)));
        at = { x: this.star.x + Math.cos(y) * n * 1.05 - (back ? Math.sin(y) * 0.72 : 0), y: this.star.z - Math.sin(y) * n * 1.05 - (back ? Math.cos(y) * 0.72 : 0), aim: Math.PI / 2 - y + (back ? Math.PI - 0.5 : -0.25), h: 0 };
        this.clear_(at, y, back ? 0.36 : 0.85);
        pose.play = back ? "bang" : t < 2.1 ? "woe" : "knees"; pose.k = k; pose.face = back ? "wide" : "cry"; pose.speed = 0;
        if (!back && Math.random() < dt * 16) this.fx.burst(at.x + Math.sin(y) * 0.3, 1.1 - (t > 2.1 ? 0.25 : 0), at.y + Math.cos(y) * 0.3, 1, "#8fdcff", { speed: 1.5, up: 2.6, size: 0.1, life: 0.6 });
      } else if (lost) { pose.play = "woe"; pose.face = "cry"; at.aim = Math.PI / 2 - this.shot.yaw; }
      // From one thing to the next without a jump: into a seat, out of it, on to the bumper.
      const as = scene || this.fin ? "x" : p.seat ? `s${p.seat}` : p.bumper ? "b" : p.pulls ? "p" : lost ? "l" : "";
      if (as !== a.as) { const far = Math.hypot(a.x - at.x, a.y - at.y); if (as !== "x" && a.as !== "x" && far < 5) { a.ox = a.x - at.x; a.oy = a.y - at.y; if (far > 0.8) a.hop = Math.max(a.hop, 0.8); } else a.ox = a.oy = 0; a.as = as; }
      const fade = Math.exp(-dt * 11); a.ox *= fade; a.oy *= fade; at.x += a.ox; at.y += a.oy;
      const speed = Math.hypot(at.x - a.x, at.y - a.y) / Math.max(dt, 1e-3);
      a.speed += (Math.min(14, speed) - a.speed) * Math.min(1, dt * 14);
      a.x = at.x; a.y = at.y; a.h += (at.h - a.h) * Math.min(1, dt * 14); a.aim += turn(a.aim, at.aim) * (as === "x" ? 1 : Math.min(1, dt * 15));
      if ((a.step += a.speed * dt) > 1.15 && !p.seat) { a.step = 0; if (a.speed > 5.5) this.fx.dust(a.x, a.y, 2, { alpha: 0.3 }); }
      const heavy = content.loot[state.loot.get(p.hold)?.kind ?? ""], big = !!p.hold && (heavy?.people ?? 1) > 1;
      pose.aim = a.aim; pose.flash = a.flash;
      if (!pose.play) {
        pose.speed = p.seat ? 0 : a.speed;
        if (p.hold) pose.arms = "hold";
        if (p.cuffs > 0) { pose.body = "sit"; pose.speed = 0; pose.spin = Math.sin(this.now * 12) * 0.14; pose.face = "cry"; }
        if (p.stun > 0) { pose.body = "fall"; pose.lean = 0.7; pose.spin = Math.sin(this.now * 24) * 0.3; pose.face = "wide"; }
        if (p.busy > 0) { pose.arms = "hold"; pose.lean = 0.25 + Math.sin(this.now * 18) * 0.06; pose.face = "grit"; }
        // Pulling means leaning back, and pushing leaning into it.
        if (big) pose.face = "grit";
        if (big && a.speed > 0.25) { const c = Math.cos(a.aim) * p.mx + Math.sin(a.aim) * p.my; pose.lean = (c < -0.1 ? -0.3 : 0.32) + Math.sin(this.now * 11 + a.x) * 0.05; pose.speed = Math.max(a.speed, 1.6); }
        if (a.joy > 0) { pose.arms = pose.arms ?? "up"; pose.face = "grin"; }
        if (p.left && p.stun <= 0) pose.face = "grit";
      }
      a.cuffs.visible = p.cuffs > 0; a.cap.visible = p.left;
      const ride = p.seat || p.bumper, lift = ride ? this.rides[ride - 1]?.car.obj.position.y ?? 0 : 0;
      const y = lift + a.h - (p.cuffs > 0 ? 0.22 : 0) + Math.sin(Math.min(1, a.hop) * Math.PI) * 0.5;
      hero.obj.position.set(at.x, y, at.y); hero.pose(pose);
      // Behind a wall you still see where you are, and where your crew is.
      hero.shine(scene || this.fin || p.seat || (id !== me && p.team !== mates) ? null : id === me ? "#ffffff" : TEAM_COLORS[p.team] ?? null);
      const ringed = !this.fin && !p.seat && !p.bumper && !p.pulls && state.phase !== "lobby" && !scene;
      if (ringed && rings < 24) { this.rings.setMatrixAt(rings, this.m.makeScale(0.5, 1, 0.5).setPosition(at.x, 0.03, at.y)); this.rings.setColorAt(rings++, this.c.set(p.left ? "#ff7a2a" : TEAM_COLORS[p.team] ?? "#ffffff")); }
      // Guards leave you alone for a moment: a ring that gets smaller.
      if (p.safe > 0 && rings < 24) { this.rings.setMatrixAt(rings, this.m.makeScale(0.62 + p.safe * 0.16, 1, 0.62 + p.safe * 0.16).setPosition(at.x, 0.04, at.y)); this.rings.setColorAt(rings++, this.c.set("#dff6ff")); }
      if (id === me && ringed) { this.me.visible = true; this.me.position.set(at.x, 0.036, at.y); this.me.scale.setScalar(0.66 + Math.sin(this.now * 5) * 0.03); }
      if (blobs < 80) this.blobs.setMatrixAt(blobs++, this.m.makeScale(0.46, 1, 0.46).setPosition(at.x, p.seat ? -1 : 0.024, at.y));
    }
    for (const t of this.things.values()) if (blobs < 80 && t.h > 0.05) { const d = content.loot[t.kind], r = d ? Math.max(d.long, d.wide) * 0.52 : 0.4; this.blobs.setMatrixAt(blobs++, this.m.makeScale(r, 1, r).setPosition(t.x, 0.022, t.y)); }
    this.blobs.count = blobs; this.blobs.instanceMatrix.needsUpdate = true;
    this.rings.count = rings; this.rings.instanceMatrix.needsUpdate = true; if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
  }
  /** Shows what the first button is about. */
  point(at: { x: number; y: number; r: number; up?: number } | null): void { this.want.visible = this.point_.visible = !!at; if (at) { this.want.position.set(at.x, 0.05, at.y); this.want.scale.setScalar(at.r + Math.sin(this.now * 7) * 0.05); this.point_.position.set(at.x, (at.up ?? 1.4) + Math.abs(Math.sin(this.now * 5)) * 0.18, at.y); this.point_.rotation.y = this.now * 3; } }
  private dropActor(id: string, a: Actor): void { a.hero.obj.removeFromParent(); a.hero.dispose(); this.actors.delete(id); }

  private drawGuards(state: HeistState, content: Content, ground: Ground, dt: number, wide: boolean): void {
    while (this.watch.length < state.guards.length) {
      const g = state.guards[this.watch.length] as Guard, hero = new Hero("#39497f", GUARD_SKIN), cone = new Cone(1.05), mark = new THREE.Sprite();
      hero.wear(capModel()); mark.renderOrder = 8; this.scene.add(hero.obj, cone.obj, mark);
      this.watch.push({ hero, x: g.x, y: g.y, a: g.a, speed: 0, cone, mark, pop: 0, mood: 0 });
    }
    this.watch.forEach((w, i) => {
      const g = state.guards[i] as Guard | undefined, gone = !g || state.stage === "tally" || state.stage === "door" || state.phase !== "playing";
      w.hero.obj.visible = !!g && !this.fin; w.cone.obj.visible = !gone && g!.mood !== DIZZY && !wide; w.mark.visible = false; if (this.fin) return;
      if (!g) return;
      const k = 1 - Math.exp(-18 * dt), was = { x: w.x, y: w.y };
      w.x += (g.x - w.x) * k; w.y += (g.y - w.y) * k; w.a += turn(w.a, g.a) * k;
      w.speed += (Math.hypot(w.x - was.x, w.y - was.y) / Math.max(dt, 1e-3) - w.speed) * Math.min(1, dt * 12);
      if (w.mood !== g.mood) { w.mood = g.mood; w.pop = 1; } w.pop = Math.max(0, w.pop - dt * 3.5);
      w.hero.obj.position.set(w.x, Math.sin(w.pop * Math.PI) * 0.3 * (g.mood === CHASE ? 1 : 0.4), w.y);
      w.hero.pose({ dt, speed: w.speed, aim: w.a, size: 1.1, flash: 0, body: "stand", ...(g.mood === DIZZY ? { spin: Math.sin(this.now * 5) * 0.8, lean: Math.sin(this.now * 7) * 0.3 } : { arms: "hold" as const, lean: g.mood === CHASE ? 0.24 : undefined }) });
      const R = content.world.main, sure = g.mood === CHASE ? 1 : g.sure;
      if (w.cone.obj.visible) w.cone.set(ground, w.x, w.y, w.a, R.guardWide, guardSight(R, state), g.mood === CHASE ? "#ff3524" : g.mood === LOOK || sure > 0.15 ? "#ff9a1f" : "#ffe08a", g.mood === CHASE ? 1.25 : 0.85);
      const text = g.mood === CHASE ? "!" : g.mood === LOOK || g.sure > 0.2 ? "?" : g.mood === DIZZY ? "★" : "";
      if (text && !gone) { w.mark.visible = true; w.mark.material = sign(text, g.mood === CHASE ? "#ff4a3a" : g.mood === DIZZY ? "#ffe066" : "#ffb52e"); w.mark.scale.setScalar((g.mood === CHASE ? 1.25 : 1) * (1 + w.pop * 0.8)); w.mark.position.set(w.x + (g.mood === DIZZY ? Math.cos(this.now * 6) * 0.4 : 0), 2.3 + Math.sin(this.now * 8) * 0.06, w.y + (g.mood === DIZZY ? Math.sin(this.now * 6) * 0.3 : 0)); }
      if (i < 24) this.torches.set(i, w.cone.obj.visible ? { x: w.x + Math.cos(w.a) * 0.55, y: 1.0, z: w.y + Math.sin(w.a) * 0.55, color: g.mood === CHASE ? "#ff6a4a" : "#fff0c0", size: 0.7, pool: 0 } : { x: 0, y: -90, z: 0, color: "#ffffff", size: 0.01, pool: 0 });
    });
  }

  private drawBits(state: HeistState, dt: number): void {
    for (const [id, b] of this.bits) if (!state.bits.has(id)) { drop(b.obj); this.bits.delete(id); }
    for (const [id, b] of state.bits) {
      let v = this.bits.get(id);
      if (!v) { const obj = b.kind === "water" ? new THREE.Mesh(G.spot, puddle) : coneModel(); if (b.kind === "water") obj.scale.set(b.r * 1.15, 1, b.r); this.scene.add(obj); this.bits.set(id, (v = { obj, x: b.x, y: b.y })); }
      const k = 1 - Math.exp(-26 * dt);
      v.x += (b.x - v.x) * k; v.y += (b.y - v.y) * k;
      v.obj.position.set(v.x, b.kind === "water" ? 0.026 : 0.7, v.y);
      if (b.kind !== "water") v.obj.rotation.set(this.now * 9, this.now * 4, 0);
    }
    this.bins.forEach((b, i) => { if (state.bins[i] && b.fall < 1) { b.fall = Math.min(1, b.fall + dt * 2.2); const s = b.fall; b.obj.position.x += Math.cos(b.a) * dt * 7 * (1 - s); b.obj.position.z += Math.sin(b.a) * dt * 7 * (1 - s); b.obj.position.y = Math.sin(s * Math.PI) * 1.6 + 0.25; b.obj.rotation.set(s * 7.85, -b.a, 0); } });
  }

  /** The police comes closer all the time that the alarm rings, and is there when the cars leave. */
  private drawPolice(state: HeistState, ground: Ground, dt: number, loud: boolean, content: Content, focus: number): void {
    const P = ground.place, on = loud || (state.stage === "tally" && state.phase === "playing"), many = 3;
    light.cops.value.forEach((c) => { c.z = 0; });
    if (!on) { for (const c of this.cops) c.obj.visible = false; return; }
    while (this.cops.length < many) { const obj = policeCar(), [red, blue] = roofLights(); obj.add(red, blue); this.scene.add(obj); this.cops.push({ obj, red, blue, x: 0, y: 0, a: 0 }); }
    const mode = content.modes[state.mode] ?? Object.values(content.modes)[0], left = state.stage === "alarm" ? state.clock : 0, gone = [...state.cars].map((c, i) => ({ c, i })).filter(({ c }) => c.gone);
    // There are three sets of headlights. Always give the crew on screen a pursuer.
    if (gone.length > many) gone.sort((a, b) => Number(b.i + 1 === focus) - Number(a.i + 1 === focus));
    this.cops.forEach((c, i) => {
      // They come in over the roads that lead out of town, and wait at a corner.
      const far = Math.max(0, left - 1.2 - i * 0.7) * 5.2, W = P.w - LANE, H = P.h - LANE, [x, y, a] = [[-far + 1.5 - 4, LANE, 0], [W, -far - 2, Math.PI / 2], [P.w + far + 2, H, Math.PI]][i];
      let at = { x: x + 0, y, a };
      if (gone.length) { const g = gone[i % gone.length], r = this.rides[g.i], row = Math.floor(i / gone.length); if (r) at = onWay(P, r.s - 4.6 - g.c.gap * 0.62 - row * 4.6 - Math.sin(this.now * 0.9 + i) * 0.3, r.side * 0.5 + Math.sin(this.now * 1.7 + i * 2) * 0.5, r.out); }
      const k = Math.hypot(at.x - c.x, at.y - c.y) > 26 ? 1 : 1 - Math.exp(-dt * 5);
      c.x += (at.x - c.x) * k; c.y += (at.y - c.y) * k; c.a += turn(c.a, at.a) * k;
      c.obj.visible = true; c.obj.position.set(c.x, Math.abs(Math.sin(this.now * 14 + i)) * 0.03, c.y); c.obj.rotation.y = -c.a;
      const wave = Math.sin(this.now * 8 + i * 1.7), blue = wave > 0, flash = 0.35 + 0.65 * Math.abs(wave);
      c.red.visible = !blue && flash > 0.5; c.blue.visible = blue && flash > 0.5;
      const v = light.cops.value[i], s = 0.62 * Math.max(0.2, 1 - left / Math.max(10, mode.getaway)); v.set(Math.max(-3, Math.min(P.w + 3, c.x)), Math.max(-3, Math.min(P.h + 3, c.y)), flash * (0.35 + s * 1.15), 0.5 + wave * 0.5);
      this.fx.glow(c.x, 1.5, c.y, 2.6 * flash, blue ? "#2f6bff" : "#ff2a3c", 0.03, 1.4);
    });
  }

  // ---------------------------------------------------------------- effects

  event(f: Fx, me: string, state: HeistState): void {
    if (f.k === "say") return;
    const e = this.fx, F = this.feel, self = this.actors.get(me), far = self ? Math.hypot(f.x - self.x, f.y - self.y) : 0, close = Math.max(0, 1 - far / 11), dx = Math.cos(f.a), dy = Math.sin(f.a), mine = f.id === me;
    const a = this.actors.get(f.id);
    switch (f.k) {
      case "bump": { const t = this.things.get(f.id); if (t) t.wob = 1; e.dust(f.x, f.y, 4); e.burst(f.x, 0.6, f.y, 6 + f.n * 10, "#e8dcc4", { speed: 4, size: 0.14 }); e.shake((0.1 + f.n * 0.14) * close); break; }
      case "load": {
        const team = Number(f.id) - 1; this.rides[team]?.car.bump(3);
        e.sparks(f.x, 1, f.y, 8 + Math.min(16, f.n / 2), "#ffd84a", { speed: 4, up: 6 }); e.ring(f.x, f.y, 1.8, "#ffd84a", 0.45); e.glow(f.x, 1, f.y, 1.1, "#ffc83d", 0.3, 0.5); this.glints.add(f.x, 1.2, f.y, 2.6); if (team + 1 === state.players.get(me)?.team) F.punch(Math.min(0.5, 0.12 + f.n / 120)); break;
      }
      case "master": {
        if (state.players.get(me)?.team === f.n || !self) {
          e.sparks(f.x, 1, f.y, 13, "#ffd34d", { speed: 3, up: 5 });
          e.ring(f.x, f.y, 1.6, "#ffd34d", 0.4);
        }
        break;
      }
      case "guard": e.ring(f.x, f.y, 2.3, "#65dfff", 0.32); break;
      case "saved": e.sparks(f.x, 1.2, f.y, 12, "#81ffb6", { speed: 3, up: 4 }); break;
      case "shortcut": if (mine) this.cut = true; e.dust(f.x, f.y, 9); e.ring(f.x, f.y, 1.7, "#ffd34d", 0.45); break;
      case "grab": e.dust(f.x, f.y, 3); break;
      case "drop": e.dust(f.x, f.y, 5); break;
      case "catch": this.smack(f.x, 1.1, f.y, 0.6); break;
      case "heave": e.dust(f.x, f.y, 6, { a: f.a + Math.PI, cone: 1.2 } as never); if (close) F.kick(dx, dy, 0.16 * close); break;
      case "shove": case "hit": case "bite": {
        if (f.k === "hit" && f.n === 4) { this.smack(f.x, 0.7, f.y, 1.4); this.rides[Number(f.id) - 1]?.car.bump(12); if (state.players.get(me)?.seat === Number(f.id)) { F.hit(0.1); e.shake(0.6); } break; }
        this.smack(f.x, 1.0, f.y, 1);
        if (mine) buzz(60);
        if (a && f.k === "shove") { a.flash = 1; a.hero.act("hit"); a.hop = 0.5; }
        if (close > 0.45) { F.hit(mine ? 0.09 : 0.045); F.kick(dx, dy, 0.4 * close); e.shake(0.12 * close); } break;
      }
      case "ram": if (f.id === "car") e.sparks(f.x, 0.6, f.y, 26, "#ffd27a", { speed: 6, up: 4 }); e.burst(f.x, 0.8, f.y, 14, "#a4683f", { speed: 5, size: 0.16 }); e.dust(f.x, f.y, 5); e.shake(0.3 * close); if (close > 0.5) F.hit(0.07); break;
      case "smash": {
        const b = this.building?.smash(Number(f.id)); e.burst(f.x, 0.6, f.y, 20, b?.tones.wood ?? "#a4683f", { speed: 6, up: 5, size: 0.2, a: f.a, cone: 2.4 } as never); e.confetti(f.x, 0.9, f.y, 12, { colors: ["#f8f4e8", "#efe6d0", "#ffffff"], speed: 3, up: 4 } as never); e.dust(f.x, f.y, 8);
        if (b?.name) { // The big piece of the room. Everybody hears that.
          for (let i = 0; i < 5; i++) { const x = b.x + (some(i) - 0.5) * 2.4, y = b.y + (some(i + 5) - 0.5) * 1.6; e.burst(x, 0.8, y, 16, b.tones.wood, { speed: 7, up: 7, size: 0.26, a: f.a, cone: 3 } as never); e.dust(x, y, 7); }
          e.ring(b.x, b.y, 3.4, "#b98f5a", 0.35); e.shake(0.35 * close); if (close > 0.5) F.hit(0.12); this.wrecked = b.name;
        }
        e.shake(0.4 * close); if (close > 0.5) { F.hit(0.07); F.kick(dx, dy, 0.5 * close); } break;
      }
      case "laser": this.beams[Number(f.id)]?.hit(); e.sparks(f.x, 0.9, f.y, 22, "#ff5a4a", { speed: 4 }); e.ring(f.x, f.y, 6, "#ff3b30", 0.6, 0.06, 0.6); if (mine) { F.hit(0.08); e.shake(0.35); } break;
      case "open": {
        if (f.n === DOOR.VAULT) { if (close > 0.4) this.see = { x: f.x, y: f.y, t: 3.1 }; this.building?.unlock(f.x, f.y); this.vault = { x: f.x, y: f.y, t: 0, close }; }
        else { e.sparks(f.x, 0.9, f.y, 14, "#ffe08a", { speed: 3, up: 4 }); e.dust(f.x, f.y, 4); } break;
      }
      case "splash": e.burst(f.x, 0.7, f.y, 18, "#7fd4f2", { speed: 4, up: 6, size: 0.16 }); break;
      case "whistle": e.ring(f.x, f.y, f.n === 2 ? 3 : 7, f.n === 2 ? "#ffd166" : "#dff0ff", 0.55, 0.1, 0.35); e.ring(f.x, f.y, f.n === 2 ? 2 : 4, "#ffffff", 0.4, 0.1, 0.3); if (a) a.hop = 0.5; break;
      case "camera": e.glow(f.x, 1, f.y, 4, "#8fe0ff", 0.4); e.ring(f.x, f.y, 3, "#8fe0ff"); if (mine) e.shake(0.25); break;
      case "throw": case "cone": a?.hero.act("throw"); break;
      case "bin": e.burst(f.x, 0.7, f.y, 18, "#b7a57a", { speed: 6, up: 6, size: 0.2 }); e.shake(0.25 * close); break;
      case "fall": e.dust(f.x, f.y, 8); a?.hero.act("land"); if (mine) { F.hit(0.12); e.shake(0.5); } break;
      case "caught": this.smack(f.x, 1.2, f.y, 0.8); e.burst(f.x, 1, f.y, 12, "#dfe6f5", { speed: 4, size: 0.13 }); if (mine) { F.hit(0.14); F.punch(0.6); e.shake(0.4); } break;
      case "free": e.sparks(f.x, 1, f.y, 14, "#dfe6f5"); if (a) a.hop = 0.6; break;
      case "sit": { const c = this.rides[f.n - 1]; if (mine && state.cars[f.n - 1]?.gone) this.cut = true; c?.car.bump(6); e.dust(f.x, f.y, 5); if (a) { a.hop = 1; a.joy = 1; } break; }
      case "kick": case "pull": {
        const c = this.rides[f.n - 1]; this.smack(f.x, 1.1, f.y, 1.3); e.dust(f.x, f.y, 7); c?.car.bump(f.k === "pull" ? 9 : 5);
        if (a && f.k === "pull") { a.hop = 1; a.flash = 0.7; }
        if (a && f.k === "kick" && c) { a.kick = 1; const o = c.car.obj.rotation.y; a.kickSide = Math.sin(f.a) * Math.cos(o) + Math.cos(f.a) * Math.sin(o) >= 0 ? 1 : -1; }
        if (close > 0.3) { F.hit(0.12); F.kick(dx, dy, 0.8 * close); e.shake(0.4 * close); } break;
      }
      case "tug": { const v = this.actors.get(f.id), n = state.players.get(f.id)?.seat ?? 0, r = this.rides[n - 1]; if (!r) break; r.jerk = 1; r.car.bump(r.way * (4 + f.a * 1.5)); if (v) { e.dust(v.x - 0, v.y, 2, { alpha: 0.3 }); e.burst(v.x, 1.5, v.y, 3, "#9fdcff", { speed: 2.4, up: 3, size: 0.1, life: 0.5 }); } if (close > 0.35) e.shake((0.08 + f.n * 0.12) * close); break; }
      case "belt": if (a) a.joy = 0.6; e.ring(f.x, f.y, 1.4, "#5dff9a", 0.4); e.sparks(f.x, 1.2, f.y, 8, "#5dff9a", { speed: 2.5, up: 4 }); break;
      case "junk": { const r = this.rides[f.n - 1]; if (a) a.toss = 1; if (r) { const o = r.car.obj, k = -o.rotation.y, x = o.position.x - Math.cos(k) * 3.4, y = o.position.z - Math.sin(k) * 3.4; e.burst(x, 1.4, y, 12, ["#ffd84a", "#ff7a5a", "#8fdcff", "#c79a63"][Math.floor(this.now * 7) % 4], { speed: 5, up: 4, size: 0.24, life: 0.8, a: k + Math.PI, cone: 1 } as never); e.sparks(x - Math.cos(k) * 1.6, 0.6, y - Math.sin(k) * 1.6, 14, "#ffd27a", { speed: 5, up: 4 }); r.car.bump(3); } break; }
      case "spill": this.rides[Number(f.id) - 1]?.car.bump(8); e.burst(f.x, 0.8, f.y, 12, "#ffd84a", { speed: 4, up: 6, size: 0.16 }); this.glints.add(f.x, 0.8, f.y, 2.2); break;
      case "block": this.breakBlock(f.x, f.y, f.a); e.burst(f.x, 0.8, f.y, 30, "#ff8a3a", { speed: 9, up: 7, size: 0.24, a: f.a, cone: 1.6 } as never); e.sparks(f.x, 0.6, f.y, 30, "#ffd27a", { speed: 8, up: 5 }); e.dust(f.x, f.y, 10); e.shake(0.5 * close); break;
      case "prize": if (f.n) { e.confetti(f.x, 1.4, f.y, 40, { speed: 6, up: 8 } as never); e.ring(f.x, f.y, 4, "#ffd45a", 0.7, 0.06, 0.6); this.glints.add(f.x, 1.6, f.y, 3); } else { e.sparks(f.x, 1.2, f.y, 24, "#ffd45a", { speed: 5, up: 6 }); e.ring(f.x, f.y, 3, "#ffd45a", 0.6); } break;
      case "gate": e.ring(f.x, f.y, 3.2, "#66ffc3", 0.35, 0.08); break;
      case "cover": e.ring(f.x, f.y, 3.5, "#60d9ff", 0.5, 0.08); break;
      case "clear": e.sparks(f.x, 0.6, f.y, 18, "#79ffcb", { speed: 4, up: 3 }); if (state.players.get(me)?.seat === Number(f.id)) buzz(35); break;
      case "closed":
      case "crash": this.smack(f.x, 0.75, f.y, 1.4); this.rides[Number(f.id) - 1]?.car.bump(10); if (state.players.get(me)?.seat === Number(f.id)) { buzz(110); e.shake(0.35); } break;
      case "alarm": e.shake(0.8); F.hit(0.12); break;
      case "shut": e.shake(0.3); for (const r of this.rides) r.car.bump(4); break;
      case "go": this.puffs.add(f.x, 0.3, f.y, { n: 24, wide: 5, up: 1.6, size: 1.7, life: 1.4, alpha: 0.7 }); break;
    }
  }
  /** Where two things meet: thin sparks and a bit of dust, never something that covers a face. */
  private smack(x: number, h: number, y: number, n: number): void { this.fx.sparks(x, h, y, Math.round(8 * n), "#fff3c8", { speed: 6 * n, up: 3, life: 0.16 } as never); this.fx.burst(x, h * 0.7, y, Math.round(4 * n), "#efe3c8", { speed: 3.4, up: 2, size: 0.1, life: 0.3 }); }
  /** The door of the vault, one moment after the other. */
  private vault: { x: number; y: number; t: number; close: number } | null = null;
  private opening(dt: number): void {
    const v = this.vault, e = this.fx; if (!v) return;
    const was = v.t, at = (t: number) => was < t && v.t >= t; v.t += dt;
    for (let i = 0; i < 8; i++) if (at(0.48 + i * 0.09)) { const a = Math.PI / 2 - i * Math.PI / 4; e.sparks(v.x + Math.cos(a) * 1.1, 1.5 + Math.sin(a) * 1.1, v.y + 1.2, 5, "#ffe08a", { speed: 3, up: 1 }); e.shake(0.07 * v.close); this.heard("bolt"); }
    if (at(1.4)) { this.rays.go(v.x, v.y); this.heard("vault"); e.shake(0.35 * v.close); }
    // Cold air rolls out low over the floor, and gold shines on everybody who stands there.
    if (v.t > 1.4 && v.t < 2.6 && Math.random() < dt * 34) this.puffs.add(v.x + (Math.random() - 0.5) * 2.4, 0.1, v.y + 0.8, { vx: (Math.random() - 0.5) * 2.4, vz: 1.8, up: 0.12, wide: 0.5, size: 1.2, life: 1.5, alpha: 0.34, color: "#ffe9c4" });
    if (v.t > 1.7 && v.t < 4 && Math.random() < dt * 16) this.glints.add(v.x + (Math.random() - 0.5) * 1.6, 0.3 + Math.random() * 1.6, v.y - Math.random() * 1.6, 1.6);
    if (v.t > 1.5) { const q = light.spot.value; if (this.stage < 0) { q.set(v.x, v.y + 0.6, Math.min(1, v.t - 1.5) * Math.max(0, Math.min(1, 5 - v.t)) * 1.1, 4.2); } }
    if (v.t > 5) this.vault = null;
  }
  /** Sounds that belong to a moment in the picture. */
  heard: (what: "bolt" | "vault") => void = () => {};
  /** Across the road that leads out of town, from the moment that the alarm rings. A car goes right through it. */
  /** The big thing that somebody just ran through, for the words on the screen. */
  wrecked = "";
  private blocks: { obj: THREE.Group; broken: number; a: number; flies: { x: number; y: number; z: number; r: number }[] }[] = [];
  private breakBlock(x: number, y: number, a: number): void { for (const b of this.blocks) if (!b.broken && Math.hypot(b.obj.position.x - x, b.obj.position.z - y) < 6) { b.broken = 0.001; b.a = a; b.flies = b.obj.children.map((_, i) => ({ x: 9 + some(i) * 5, y: 6 + some(i + 3) * 4, z: (i % 2 ? 1 : -1) * (2 + some(i + 6) * 4), r: 5 + some(i + 9) * 8 })); } }
  private drawBlocks(on: boolean, dt: number): void {
    const P = this.ground!.place;
    this.rides.forEach((r, i) => {
      let b = this.blocks[i];
      if (!b) { b = { obj: blockModel(), broken: 0, a: 0, flies: [] }; this.scene.add(b.obj); this.blocks.push(b); }
      if (!Number.isFinite(r.out)) { b.obj.visible = false; return; }
      if (!b.broken) {
        const q = onWay(P, r.out + BLOCK, 0, r.out);
        b.obj.position.set(q.x, 0, q.y); b.obj.rotation.y = -q.a;
      }
      b.obj.visible = on && b.broken < 1.6; if (!b.broken || !b.obj.visible) return;
      b.broken += dt; b.obj.children.forEach((c, k) => { const f = b.flies[k]; f.y -= 20 * dt; c.position.x += f.x * dt; c.position.z += f.z * dt; c.position.y = Math.max(0.1, c.position.y + f.y * dt); if (c.position.y > 0.1) c.rotation.z -= f.r * dt; });
    });
  }

  // ---------------------------------------------------------------- camera

  private move(state: HeistState, ground: Ground, a: Actor | undefined, self: Player | undefined, dt: number, real: number, wide: boolean): void {
    const P = ground.place, shape = innerWidth / Math.max(1, innerHeight), upright = Math.max(1, Math.min(1.5, 1 / shape)), live = state.phase === "playing", s = this.shot, half = Math.tan(this.camera.fov / 2 * rad);
    const start = live ? state.stage : state.phase; if (start !== this.before) { if (start === "countdown" || start === "plan" || start === "door") this.intro = 0; if (this.before === "door" || (this.before === "chase" && start === "quiet")) this.cut = true; this.before = start; } this.intro += real;
    // How much is in the picture: the whole building, or you.
    const all = Math.max((P.h - 6) * 0.86 / (1 - this.below), Math.min(56, (P.w - 4) / shape)), team = Math.max(0, (self?.team || 1) - 1), own = this.carAt(self?.seat ? self.seat - 1 : team);
    let to: Shot = { x: P.w / 2, y: P.h / 2 + 0.6 + all * this.below * 0.56, zoom: all, tilt: 57, yaw: 0 }, speed = 3.4;
    let lift = 0;
    const leaving = this.exitShot;
    this.exitShot = false; this.stage = -1; this.studio.film.depth = 9;
    if (!wide && a && live) {
      const near = state.stage === "alarm" && Math.hypot(own.x - a.x, own.y - a.y) < 6.5 && !ground.inside(a.x, a.y), last = near && state.slow < 1;
      to = { x: a.x, y: a.y - 0.4, zoom: this.zoom * (small ? 0.86 : 1) * upright * (state.stage === "chase" ? 1.15 : 1), tilt: 51, yaw: 0 }; speed = 8;
      if (this.spectator && self) {
        // Keep both the carrier and the far end of the loot on screen.
        const loot = this.lootAt(self.hold);
        if (loot) { to.x += (loot.x - a.x) * 0.45; to.y += (loot.y - a.y) * 0.45; }
        to.tilt = 46; to.yaw = Math.sin(this.now * 0.31) * 0.16;
      }
      // In the car: close by, looking at the road ahead.
      const aboard = self?.seat || self?.bumper || 0, ride = state.cars[aboard - 1]?.gone ? aboard : 0;
      if (ride && self) {
        const c = this.carAt(ride - 1), r = this.rides[ride - 1], distance = r.s - r.out;
        // Keep the arrows in frame on portrait phones and lead into the bend instead of across the pavement.
        const ahead = self.bumper ? -0.5 : Math.min(3.2, Math.max(2.6, 1.7 * shape + 0.7));
        const road = onWay(P, r.s + ahead, r.side, r.out);
        const zoom = this.zoom * Math.max(0.88 * upright, Math.min(2, 0.82 / shape));
        to = { x: road.x, y: road.y - 0.4, zoom, tilt: 48, yaw: Math.cos(c.a) * -0.1 }; speed = 8;
        // Cut to the far side of the barrier, facing back towards the building.
        if (distance > 1) {
          this.exitShot = true; this.cut = !leaving; lift = 0.28 + r.car.obj.position.y * 0.8;
          const yaw = Math.PI / 2 - c.a + 0.42 + Math.min(0.34, distance * 0.015);
          to = { x: c.x, y: c.y, zoom: (shape < 1 ? 10 : 6.2) + (self.bumper ? 1.2 : 0), tilt: 20, yaw };
          speed = 17; this.studio.film.depth = 5;
        }
      } else if (leaving) this.cut = true;
      // Somebody is being pulled out of the car you are at: nothing else matters now.
      const at = self?.seat || self?.pulls || (near ? team + 1 : 0), fight = state.stage === "alarm" && at ? state.cars[at - 1] : undefined;
      if (fight?.who && fight.tug > 0.04) {
        const r = this.rides[at - 1], c = this.carAt(at - 1), face = Math.PI / 2 - c.a, flat = [face, face + Math.PI].map((y) => Math.atan2(Math.sin(y), Math.cos(y))).sort((p, q) => Math.abs(p) - Math.abs(q)), yaw = Math.abs(Math.abs(flat[0]) - Math.PI / 2) < 0.2 ? Math.sin(face) * 0.62 : Math.max(-0.5, Math.min(0.5, flat[0] + 0.3));
        to = { x: c.x - Math.sin(c.a) * r.way * 1.15, y: c.y + Math.cos(c.a) * r.way * 1.15 - 0.15, zoom: this.zoom * (small ? 0.46 : 0.42) * upright - fight.tug * 0.7, tilt: 34, yaw }; speed = 6; this.studio.film.depth = 5;
      } else if (near) to = { x: a.x * 0.5 + own.x * 0.5, y: a.y * 0.5 + own.y * 0.5, zoom: to.zoom * (last ? 0.62 : 0.8), tilt: last ? 38 : 45, yaw: last ? 0.16 : 0 };
      if ((this.see.t -= real) > 0) { const t = 3.1 - this.see.t; to = { x: this.see.x + 0.35, y: this.see.y + 1.1, zoom: Math.max(5.4, to.zoom * 0.48) - t * 0.25, tilt: 25, yaw: 0.3 - t * 0.05 }; speed = 5; }
      // Who has a seat and who has not: the scene that everybody talks about.
      if (state.stage === "door") {
        this.stage = self?.seat ? self.seat - 1 : team; const c = this.carAt(this.stage), t = this.intro, yaw = this.doorYaw(this.stage), by = shape > 1 ? 0.75 : 0.25, lost = [...state.players].filter(([, p]) => p.inGame && p.team === this.stage + 1 && !p.seat).map(([id]) => this.actors.get(id)).filter((x): x is Actor => !!x);
        if (t <= real) { this.cut = true; this.far = lost.length > 0 && lost.every((x) => Math.hypot(x.x - c.x, x.y - c.y) > 10); }
        to = { x: c.x + Math.sin(yaw) * 0.9 - Math.cos(yaw) * by, y: c.y + Math.cos(yaw) * 0.9 + Math.sin(yaw) * by, zoom: (5.6 - Math.min(1, t / 4) * 1.2) * upright, tilt: 13 + 4 * Math.min(1, t / 4), yaw: yaw + (t / 4 - 0.5) * 0.14 }; speed = 9; this.studio.film.depth = 3.4;
        // Somewhere in the building, all alone.
        if (this.far && t > 2) { if (t - real <= 2) this.cut = true; const x = lost[0]; if (x) { to = { x: x.x, y: x.y, zoom: (5.2 - (t - 2) * 0.5) * upright, tilt: 34, yaw: 0.2 }; const q = light.spot.value; q.set(x.x, x.y, 1, 2.6); } }
      }
      const h = to.zoom / 2, w = h * shape; if (this.stage < 0 && !ride) { to.x = w * 2 > P.w + 2 ? P.w / 2 : Math.max(w - 1.5, Math.min(P.w + 1.5 - w, to.x)); to.y = Math.max(h - (state.stage === "quiet" ? 1.5 : 4.5), Math.min(P.h + 1.5 - h, to.y)); }
    } else if (wide && a && (state.phase === "countdown" || state.stage === "plan") && self?.inGame) {
      // First your crew and its car, and at last down to where you stand. With more time all of the building in between.
      const t = this.intro, first = state.phase === "countdown", left = first ? state.timer : state.clock, c = this.carAt(team), prize = [...state.loot.values()].find((l) => l.prize);
      // It stops at the big prize, so that everybody knows what to run for. The card with the title is on the left or at the top, so look past it.
      const by = (zoom: number) => (first && !this.spectator ? (shape > 1 ? [-zoom * shape * 0.27, 0] : [0, -zoom * 0.22]) : [0, 0]), z1 = (first ? 11 : 8.5) * upright, z2 = (first ? 11 : 12) * upright - Math.min(1, t / 3) * 1.2;
      if (t < (first ? 1.1 : 1)) { const [u, v] = by(z1); to = { x: c.x + u, y: c.y + 0.4 + v, zoom: z1, tilt: 30, yaw: first ? 0.2 : 0.45 }; speed = t < 0.1 ? 1e3 : 14; }
      else if (first || t > 2.4) { if (prize) { const [u, v] = by(z2); to = { x: prize.x + u, y: prize.y - 0.3 + v, zoom: z2, tilt: 42, yaw: -0.12 }; } speed = 5; } else speed = 5;
      if (left < 0.75) { to = { x: a.x, y: a.y, zoom: this.zoom * upright, tilt: 51, yaw: 0 }; speed = 4; }
    }
    // The end: from the front, low, with the winner closest.
    if (this.fin) {
      const F = this.finale!, n = Math.max(1, this.order.length), tall = shape < 1, t = F.t; this.studio.film.depth = 6;
      const cage = this.jailed.length ? 1 : 0; to = { x: F.at.x - 0.2 - cage * 2, y: F.at.y + (tall ? 1.2 : 0.5) + cage * 1.1, zoom: (tall ? 12.5 + n * 1.5 : 6.3 + n * 0.75) + cage * 1.5 - Math.min(0.8, t * 0.15), tilt: 13, yaw: 0.98 - Math.min(0.25, t * 0.025) }; speed = 3;
      // On TV there is no payout card to leave room for below the cars.
      if (this.spectator) { to.x += cage * 1.4; to.y -= cage * 0.6; }
      this.low = this.spectator ? -0.5 : to.zoom * (state.phase === "results" ? 0.24 : tall ? 0.2 : 0.17); const q = light.spot.value; q.set(F.at.x + 1, F.at.y, 0.95, 9);
    }
    if (!this.fin) this.low = 0;
    // Pan between neighbours. Cut across town instead of flying through buildings.
    if (this.spectator && Math.hypot(to.x - s.x, to.y - s.y) > Math.max(10, to.zoom)) this.cut = true;
    if (this.fixed) { to = this.fixed; this.cut = true; }
    const k = this.cut ? 1 : 1 - Math.exp(-(this.stage >= 0 ? real : Math.max(dt, real * 0.5)) * speed), k2 = this.cut ? 1 : 1 - Math.exp(-real * Math.min(speed, 4.5)); this.cut = false;
    s.x += (to.x - s.x) * k; s.y += (to.y - s.y) * k; s.zoom += (to.zoom - s.zoom) * k2; s.tilt += (to.tilt - s.tilt) * k2; s.yaw += (to.yaw - s.yaw) * k2;
    this.fx.update(dt);
    const cam = this.camera, W = innerWidth, D = innerHeight, far = s.zoom / 2 / half, shake = this.fx.trauma ** 2 * 0.5 * this.shake, t = this.now, jx = Math.sin(t * 71) * shake, jy = Math.cos(t * 57) * shake, el = s.tilt * rad;
    if (cam.aspect !== W / D) { cam.aspect = W / D; }
    const fog = this.scene.fog; if (fog instanceof THREE.Fog) { fog.near = far + 12; fog.far = far + 74; }
    cam.far = Math.max(90, far * 2.2 + 40); // On an upright phone the low camera stands so far back that it is inside a house on the other side of the street. What is behind the pavement is left out.
    cam.near = Math.max(0.5, far * 0.12, (this.exitShot || state.stage === "door" && this.stage >= 0) && !this.fin ? far - 7.5 : 0); cam.updateProjectionMatrix();
    cam.up.set(0, 1, 0); cam.position.set(s.x + jx + Math.sin(s.yaw) * Math.cos(el) * far, 0.5 + lift + Math.sin(el) * far, s.y + jy + Math.cos(s.yaw) * Math.cos(el) * far); cam.lookAt(s.x + jx, 0.5 + lift - this.low, s.y + jy);
    this.feel.aim(cam, far);
    cam.updateMatrixWorld();
    const studio = this.studio; if (this.w !== W || this.h !== D) { this.w = W; this.h = D; studio.resize(W, D, small); this.mirror.resize(Math.min(960, W * 0.5), Math.min(540, D * 0.5)); }
    studio.pace(real * 1000);
    studio.look(s.x, 0.4, s.y, Math.min(30, Math.max(9, s.zoom * Math.max(0.62, shape * 0.56))));
    if (!software && !small && studio.film.step < 2) this.mirror.render(this.renderer, this.scene, cam, this.haze); else this.mirror.on.value = 0;
    // On a phone the shadows are drawn every other time. That is a third less work, and nobody sees it.
    if (small && !software) { const m = this.renderer.shadowMap; m.autoUpdate = false; m.needsUpdate = (this.turn = 1 - this.turn) === 0; }
    studio.render(real);
  }
  private turn = 0;
  /** Moves somebody towards the camera until there is this much space between him and the car. */
  private clear_(at: { x: number; y: number }, yaw: number, room: number): void {
    const c = this.carAt(this.stage), cos = Math.cos(c.a), sin = Math.sin(c.a);
    for (let i = 0; i < 40; i++) { const dx = at.x - c.x, dy = at.y - c.y; if (Math.hypot(Math.max(0, Math.abs(dx * cos + dy * sin) - 2.15), Math.max(0, Math.abs(dy * cos - dx * sin) - 0.98)) > room) return; at.x += Math.sin(yaw) * 0.06; at.y += Math.cos(yaw) * 0.06; }
  }
  /** Looks this much lower, so that everything is higher in the picture. */
  private low = 0;
  private w = 0; private h = 0;
  /** From which side the scene at the door is filmed. */
  private doorYaw(i: number): number { const P = this.ground?.place, c = P?.cars[i]; return P && c ? filmed(P, c) : 0.4; }
  /** Whoever has no seat is still far away in the building. */
  private far = false;
}
/** Guards all wear the same. */
const GUARD_SKIN: SkinDef = { name: "Guard", shape: "capsule", face: "angry", hat: "none", accent: "#ffd24a", suit: "knight", cape: false, metal: false };
