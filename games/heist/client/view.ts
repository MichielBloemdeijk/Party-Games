import * as THREE from "three";
import { TEAM_COLORS, colorOf, skinOf } from "../../../core/client/character.ts";
import { software } from "../../../core/client/device.ts";
import { Effects } from "../../../core/client/effects.ts";
import { Feel } from "../../../core/client/feel.ts";
import { Lamps } from "../../../core/client/light.ts";
import { Studio } from "../../../core/client/studio.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import { gripSpot } from "../body.ts";
import { HALF } from "../getaway.ts";
import type { Ground } from "../ground.ts";
import { CAMERA_WIDE, cameraAim, laserOn } from "../guards.ts";
import { DOOR, LANE, OUTSIDE, lap, onRoad } from "../place.ts";
import { CHASE, DIZZY, FLY, HELD, LOOK, type Fx, type Guard, type HeistState, type Loot, type Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { Beam, Cone, Glints, Puffs, Rays, puddle } from "./beams.ts";
import { Building } from "./building.ts";
import { BACK, Ride, SEATS, policeCar, roofLights } from "./cars.ts";
import { place as light } from "./glow.ts";
import { Hero, type HeroPose } from "./hero.ts";
import { Mirror } from "./mirror.ts";
import { G, drop, paint, sign, some } from "./shapes.ts";
import { binModel, capModel, coneModel, cuffModel, lootModel } from "./things.ts";

export interface Spot { x: number; y: number; aim: number }
interface Actor { hero: Hero; key: string; x: number; y: number; h: number; aim: number; speed: number; flash: number; hop: number; step: number; cuffs: THREE.Group; cap: THREE.Group }
interface Thing { l: Loot; obj: THREE.Group; kind: string; x: number; y: number; a: number; h: number; wob: number; speed: number; tilt: number; lean: number }
interface Watch { hero: Hero; x: number; y: number; a: number; speed: number; cone: Cone; mark: THREE.Sprite; pop: number; mood: number }
interface Wheels { car: Ride; s: number; side: number; tilt: number; pile: THREE.Group; things: number; kinds: string[]; falling: { o: THREE.Object3D; h: number; v: number; to: number }[] }
interface Cop { obj: THREE.Group; red: THREE.Mesh; blue: THREE.Mesh; x: number; y: number; a: number }

const small = matchMedia("(pointer: coarse)").matches && Math.min(innerWidth, innerHeight) < 600;
const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), ease = (k: number) => k * k * (3 - 2 * k), rad = Math.PI / 180;
/** The camera: what it looks at, how many metres are in the picture from top to bottom, how steep it looks down, and from which side. */
interface Shot { x: number; y: number; zoom: number; tilt: number; yaw: number }

/** Draws the building as a dollhouse at night, with everybody and everything in it. */
export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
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
  private shot: Shot = { x: 20, y: 17, zoom: 30, tilt: 56, yaw: 0 };
  private cut = true;
  /** Something worth a closer look: the vault that opens. */
  private see = { x: 0, y: 0, t: 0 };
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
  carAt(i: number): { x: number; y: number; a: number } { const r = this.rides[i], p = this.ground?.place; return r && p ? onRoad(p, r.s, r.side) : { x: 0, y: 0, a: 0 }; }

  /** Another building: everything new. */
  private build(ground: Ground, key: string, state: HeistState, content: Content): void {
    const level = content.levels[state.building] ?? Object.values(content.levels)[0], colors = [1, 2, 3, 4].map((t) => TEAM_COLORS[t]);
    this.ground = ground;
    if (key === this.made && this.level === JSON.stringify(level)) return;
    this.made = key; this.level = JSON.stringify(level); this.cut = true;
    this.building?.dispose();
    for (const t of this.things.values()) drop(t.obj);
    for (const w of this.watch) { w.hero.obj.removeFromParent(); w.hero.dispose(); w.cone.free(); w.mark.removeFromParent(); }
    for (const c of this.eyes) c.free();
    for (const b of this.beams) b.free();
    for (const r of this.rides) drop(r.car.obj);
    for (const c of this.cops) drop(c.obj);
    for (const b of this.bins) drop(b.obj);
    for (const b of this.bits.values()) drop(b.obj);
    this.things.clear(); this.bits.clear(); this.cops = [];
    this.building = new Building(ground.place, level, state.building, this.mirror, colors);
    this.scene.add(this.building.obj);
    for (const i of state.broken) this.building.smash(i, true);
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
    const B = this.building!, R = content.world.main, dark = state.dark > 0, live = state.phase === "playing", loud = live && (state.stage === "alarm" || state.stage === "door" || state.stage === "chase"), self = state.players.get(me), mine = self ? this.actors.get(me) : undefined, inside = !!mine && !wide && ground.inside(mine.x, mine.y);
    const near = (v: number, to: number, speed: number) => v + (to - v) * (1 - Math.exp(-dt * speed));
    this.alarm = near(this.alarm, loud ? 1 : 0, 3);
    light.alarm.value = this.alarm; light.mains.value = near(light.mains.value, dark ? 0 : 1, 9) * (dark || Math.random() > this.alarm * 0.02 ? 1 : 0.7); light.turn.value = this.now * 3.6;
    if (mine) { const m = light.me.value; if (!inside && this.stage < 0) m.z = near(m.z, wide ? 0 : 1, 6); else m.z = near(m.z, 1, 9); if (this.stage < 0) { m.x = mine.x; m.y = mine.y; m.w = 4.4; } else { const c = this.carAt(this.stage); m.x = c.x; m.y = c.y; m.w = 9; } }
    { const c = this.carAt(Math.max(0, this.stage)), q = light.spot.value; q.z = near(q.z, this.stage >= 0 ? 1 : 0, 5); if (this.stage >= 0) { q.x = c.x; q.y = c.y; } q.w = 4.6; }
    light.high.value = near(light.high.value, wide ? 0.62 : 1, 3);
    B.step(dt, this.now, (n) => state.locks[n] ?? 0, wide, mine ?? null);
    ground.place.cameras.forEach((c, i) => {
      const a = cameraAim(c, clock), on = !dark && live && state.stage === "quiet";
      B.cameras[i].rotation.y = -a; this.eyes[i].obj.visible = on && !wide;
      if (on && !wide) this.eyes[i].set(ground, c.x, c.y, a, CAMERA_WIDE, R.cameraSight, "#58c8ff", 0.62);
    });
    ground.place.lasers.forEach((l, i) => { const on = !dark && live && state.stage === "quiet"; this.beams[i].step(dt, on && laserOn(l, clock, R), on && laserOn(l, clock + 0.5, R), this.now); });
    B.phone.rotation.z = state.phone > R.phoneWait - 2 ? Math.sin(this.now * 60) * 0.05 : 0;
    this.drawCars(state, content, ground, dt, loud);
    this.drawLoot(state, content, pos, dt, wide);
    this.drawPeople(state, content, me, pos, dt);
    this.drawGuards(state, content, ground, dt, dark, wide);
    this.drawBits(state, dt);
    this.drawPolice(state, ground, dt, loud, content);
    this.rays.step(dt); this.glints.step(dt); this.puffs.step(dt); puddle.uniforms.now.value = this.now;
    if (Math.random() < dt * 14 && B.street.drains.length) { const d = B.street.drains[Math.floor(Math.random() * B.street.drains.length)]; this.puffs.add(d.x, 0.1, d.y, { up: 1.5, vx: 0.3, size: 1.1, life: 2.6, alpha: 0.3, wide: 0.5 }); }
    this.move(state, ground, mine, self, dt, real, wide);
  }

  // ---------------------------------------------------------------- everything that moves

  private drawCars(state: HeistState, content: Content, ground: Ground, dt: number, loud: boolean): void {
    while (this.rides.length < state.cars.length) { const n = this.rides.length, car = new Ride(TEAM_COLORS[n + 1], n % 4), pile = new THREE.Group(), c = state.cars[n]; car.body.add(pile); this.scene.add(car.obj); this.rides.push({ car, s: c.s, side: c.side, tilt: 0, pile, things: 0, kinds: [], falling: [] }); }
    this.rides.forEach((r, i) => {
      const c = state.cars[i], inside = [...state.players.values()].filter((p) => p.seat === i + 1).length;
      if (!c) return;
      const k = Math.abs(c.s - r.s) > 5 ? 1 : 1 - Math.exp(-18 * dt);
      r.s += (c.s - r.s) * k; r.tilt += ((c.side - r.side) * 6 - r.tilt) * Math.min(1, dt * 8); r.side += (c.side - r.side) * k;
      const at = onRoad(ground.place, r.s, r.side), o = r.car.obj, fight = loud && !c.gone && [...state.players.values()].some((p) => p.busy > 0 && p.can === "pull" && Math.hypot(p.x - at.x, p.y - at.y) < 3.6);
      o.position.set(at.x, 0, at.y); o.rotation.y = -at.a;
      if (fight && Math.random() < dt * 9) r.car.bump((Math.random() - 0.5) * 7);
      r.car.step(dt, state.stage === "alarm" && state.phase === "playing" ? 1 : 0, state.stage === "alarm" ? 0.35 + 0.65 * Math.min(1, inside / Math.max(1, c.seats)) : state.stage === "door" ? 1 : 0, c.gone ? 1 : 0, r.tilt + (loud ? Math.sin(this.now * 31 + i) * 0.02 : 0));
      // The more there is in the back, the higher it gets.
      if (r.things !== c.things) {
        while (r.pile.children.length > Math.min(c.things, 16)) drop(r.pile.children[r.pile.children.length - 1]);
        while (r.pile.children.length < Math.min(c.things, 16)) {
          const n = r.pile.children.length, all = Object.keys(content.loot), kind = r.kinds.shift() ?? all[Math.floor(some(n + i * 7) * all.length)], d = content.loot[kind], m = lootModel(d), s = d.people > 1 ? 0.95 / Math.max(d.long, d.wide, 1.3) : 0.78, g = new THREE.Group();
          m.scale.setScalar(s); g.add(m); const to = BACK.y + 0.05 + Math.floor(n / 4) * 0.36;
          g.position.set(BACK.x + (n % 2 ? 0.32 : -0.32) + (some(n + 2) - 0.5) * 0.12, to, (Math.floor(n / 2) % 2 ? 0.34 : -0.34) + (some(n) - 0.5) * 0.12); g.rotation.set((some(n + 7) - 0.5) * 0.3, some(n + 4) * 6, (some(n + 8) - 0.5) * 0.3); r.pile.add(g);
          if (!this.cut) { g.position.y = to + 1.6; r.falling.push({ o: g, h: 1.6, v: 2.5, to }); }
        }
        r.things = c.things;
      }
      r.falling = r.falling.filter((f) => { f.v -= 22 * dt; f.h += f.v * dt; if (f.h < 0) { f.h = 0; if (f.v < -2.5) { r.car.bump(f.v * 0.35); f.v *= -0.35; } else { f.o.position.y = f.to; return false; } } f.o.position.y = f.to + f.h; return true; });
      const cos = Math.cos(at.a), sin = Math.sin(at.a);
      if (c.gone) { if (Math.random() < dt * 40) this.puffs.add(at.x - cos * 2.1, 0.3, at.y - sin * 2.1, { up: 1.3, vx: -cos * 1.4, vz: -sin * 1.4, wide: 1, size: 1.1, life: 0.9, alpha: 0.6 }); if (Math.random() < dt * 20) this.fx.burst(at.x - cos * 1.2, 0.1, at.y - sin * 1.2, 1, "#9fc6e8", { speed: 3, up: 2.4, size: 0.12, life: 0.4 }); }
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

  /** Where somebody is drawn, with a hand on the piano, in a car or behind it. */
  private stand(p: Player, at: Spot, content: Content, state: HeistState): Spot & { h: number } {
    const place = this.ground!.place, l = p.hold ? state.loot.get(p.hold) : undefined, t = p.hold ? this.things.get(p.hold) : undefined;
    if (l && t) { const d = content.loot[l.kind]; if (d && d.people > 1) { const g = gripSpot({ x: t.x, y: t.y, a: t.a }, d.long / 2, d.wide / 2, p.grip); return { ...g, aim: Math.atan2(t.y - g.y, t.x - g.x), h: 0 }; } }
    const ride = this.rides[(p.seat || p.bumper) - 1];
    if (p.seat && ride) {
      const mates = [...state.players].filter(([, q]) => q.seat === p.seat).map(([, q]) => q), n = Math.min(mates.indexOf(p), 2), [u, v] = SEATS[Math.max(0, n)], c = onRoad(place, ride.s, ride.side), cos = Math.cos(c.a), sin = Math.sin(c.a);
      return { x: c.x + u * cos - v * sin, y: c.y + u * sin + v * cos, aim: this.stage >= 0 ? this.toCamera(c.a) : c.a, h: 0.5 };
    }
    if (p.bumper && ride) { const c = onRoad(place, ride.s - Math.max(2.45, p.back), p.lean); return { x: c.x, y: c.y, aim: c.a, h: 0.12 + Math.abs(Math.sin(this.now * 13 + p.lean)) * 0.12 }; }
    return { ...at, h: 0 };
  }
  /** In a scene everybody turns a bit to the public. */
  private toCamera(a: number): number { return a + turn(a, Math.PI / 2 - this.shot.yaw) * 0.82; }

  private drawPeople(state: HeistState, content: Content, me: string, pos: (id: string, p: Player) => Spot, dt: number): void {
    let blobs = 0, rings = 0;
    this.me.visible = this.want.visible = this.point_.visible = false;
    this.spots.clear();
    for (const [id, a] of this.actors) if (!state.players.has(id)) this.dropActor(id, a);
    const scene = state.stage === "door" && state.phase === "playing", over = state.stage === "tally" || state.phase === "results";
    for (const [id, p] of state.players) {
      const skin = skinOf(content, p), key = colorOf(p) + JSON.stringify(skin);
      let a = this.actors.get(id);
      if (a?.key !== key) {
        if (a) this.dropActor(id, a);
        a = { hero: new Hero(colorOf(p), skin), key, x: p.x, y: p.y, h: 0, aim: p.aim, speed: 0, flash: 0, hop: 0, step: 0, cuffs: cuffModel(), cap: capModel("#e0622a") };
        a.hero.gear.add(a.cuffs); a.hero.wear(a.cap); this.scene.add(a.hero.obj); this.actors.set(id, a);
      }
      const at = this.stand(p, pos(id, p), content, state), hero = a.hero, shown = p.inGame && p.alive;
      hero.obj.visible = shown;
      if (!shown) continue;
      const speed = Math.hypot(at.x - a.x, at.y - a.y) / Math.max(dt, 1e-3);
      a.speed += (Math.min(14, speed) - a.speed) * Math.min(1, dt * 14);
      a.x = at.x; a.y = at.y; a.h += (at.h - a.h) * Math.min(1, dt * 14); a.hop = Math.max(0, a.hop - dt * 2.4);
      const lost = scene && !p.seat; a.aim += turn(a.aim, lost ? this.toCamera(at.aim) : at.aim) * Math.min(1, dt * 15);
      a.flash = Math.max(0, a.flash - dt * 5);
      if ((a.step += a.speed * dt) > 1.15 && !p.seat) { a.step = 0; if (a.speed > 5.5) this.fx.dust(a.x, a.y, 2, { alpha: 0.3 }); }
      const big = !!p.hold && (content.loot[state.loot.get(p.hold)?.kind ?? ""]?.people ?? 1) > 1, pose: HeroPose = { dt, speed: a.speed, aim: a.aim, size: 0.98, flash: Math.max(a.flash, p.safe > 0 && p.alive ? 0.25 + 0.25 * Math.sin(this.now * 16) : 0), body: "stand" };
      if (p.hold) pose.arms = "hold";
      if (p.seat) { pose.body = "sit"; pose.speed = 0; if (state.stage === "chase" || scene) pose.arms = "up"; }
      if (p.bumper) { pose.body = "fall"; pose.arms = "hold"; pose.speed = 0; pose.lean = 0.9; pose.spin = Math.sin(this.now * 9) * 0.25; }
      if (p.cuffs > 0) { pose.body = "sit"; pose.speed = 0; pose.spin = Math.sin(this.now * 12) * 0.14; }
      if (p.stun > 0) { pose.body = "fall"; pose.lean = 0.7; pose.spin = Math.sin(this.now * 24) * 0.3; }
      if (p.busy > 0) { pose.arms = "hold"; pose.lean = p.can === "pull" ? -0.35 + Math.sin(this.now * 22) * 0.14 : 0.25 + Math.sin(this.now * 18) * 0.06; }
      // Left behind: stamping on the floor, with arms in the air.
      if (lost) { pose.arms = "up"; pose.speed = 0; pose.spin = Math.sin(this.now * 7 + a.x) * 0.25; a.hop = Math.max(a.hop, Math.abs(Math.sin(this.now * 7 + a.y)) * 0.5); }
      if (over && p.end === "seat") pose.body = p.seat ? "sit" : "cheer";
      // Pulling means leaning back, and pushing leaning into it.
      if (big && a.speed > 0.25) { const c = Math.cos(a.aim) * p.mx + Math.sin(a.aim) * p.my; pose.lean = (c < -0.1 ? -0.3 : 0.32) + Math.sin(this.now * 11 + a.x) * 0.05; pose.speed = Math.max(a.speed, 1.6); }
      a.cuffs.visible = p.cuffs > 0; a.cap.visible = p.left;
      const y = a.h - (p.cuffs > 0 ? 0.22 : 0) + Math.sin(Math.min(1, a.hop) * Math.PI) * 0.5;
      hero.obj.position.set(at.x, y, at.y); hero.pose(pose);
      const ringed = !p.seat && !p.bumper && state.phase !== "lobby" && !scene;
      if (ringed && rings < 24) { this.rings.setMatrixAt(rings, this.m.makeScale(0.5, 1, 0.5).setPosition(at.x, 0.03, at.y)); this.rings.setColorAt(rings++, this.c.set(p.left ? "#ff7a2a" : TEAM_COLORS[p.team] ?? "#ffffff")); }
      if (id === me && ringed) { this.me.visible = true; this.me.position.set(at.x, 0.036, at.y); this.me.scale.setScalar(0.66 + Math.sin(this.now * 5) * 0.03); }
      if (blobs < 80) this.blobs.setMatrixAt(blobs++, this.m.makeScale(0.46, 1, 0.46).setPosition(at.x, p.seat ? -1 : 0.024, at.y));
      if (!scene || (id !== me && Math.hypot(at.x - light.spot.value.x, at.y - light.spot.value.y) < 6)) this.spots.set(id, this.toScreen(at.x, at.y, y + 1.72));
    }
    for (const t of this.things.values()) if (blobs < 80 && t.h > 0.05) { const d = content.loot[t.kind], r = d ? Math.max(d.long, d.wide) * 0.52 : 0.4; this.blobs.setMatrixAt(blobs++, this.m.makeScale(r, 1, r).setPosition(t.x, 0.022, t.y)); }
    this.blobs.count = blobs; this.blobs.instanceMatrix.needsUpdate = true;
    this.rings.count = rings; this.rings.instanceMatrix.needsUpdate = true; if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
  }
  /** Shows what the first button is about. */
  point(at: { x: number; y: number; r: number; up?: number } | null): void { this.want.visible = this.point_.visible = !!at; if (at) { this.want.position.set(at.x, 0.05, at.y); this.want.scale.setScalar(at.r + Math.sin(this.now * 7) * 0.05); this.point_.position.set(at.x, (at.up ?? 1.4) + Math.abs(Math.sin(this.now * 5)) * 0.18, at.y); this.point_.rotation.y = this.now * 3; } }
  private dropActor(id: string, a: Actor): void { a.hero.obj.removeFromParent(); a.hero.dispose(); this.actors.delete(id); }

  private drawGuards(state: HeistState, content: Content, ground: Ground, dt: number, dark: boolean, wide: boolean): void {
    while (this.watch.length < state.guards.length) {
      const g = state.guards[this.watch.length] as Guard, hero = new Hero("#39497f", GUARD_SKIN), cone = new Cone(1.05), mark = new THREE.Sprite();
      hero.wear(capModel()); mark.renderOrder = 8; this.scene.add(hero.obj, cone.obj, mark);
      this.watch.push({ hero, x: g.x, y: g.y, a: g.a, speed: 0, cone, mark, pop: 0, mood: 0 });
    }
    this.watch.forEach((w, i) => {
      const g = state.guards[i] as Guard | undefined, gone = !g || state.stage === "tally" || state.stage === "door" || state.phase !== "playing";
      w.hero.obj.visible = !!g; w.cone.obj.visible = !gone && g!.mood !== DIZZY && !wide; w.mark.visible = false;
      if (!g) return;
      const k = 1 - Math.exp(-18 * dt), was = { x: w.x, y: w.y };
      w.x += (g.x - w.x) * k; w.y += (g.y - w.y) * k; w.a += turn(w.a, g.a) * k;
      w.speed += (Math.hypot(w.x - was.x, w.y - was.y) / Math.max(dt, 1e-3) - w.speed) * Math.min(1, dt * 12);
      if (w.mood !== g.mood) { w.mood = g.mood; w.pop = 1; } w.pop = Math.max(0, w.pop - dt * 3.5);
      w.hero.obj.position.set(w.x, Math.sin(w.pop * Math.PI) * 0.3 * (g.mood === CHASE ? 1 : 0.4), w.y);
      w.hero.pose({ dt, speed: w.speed, aim: w.a, size: 1.1, flash: 0, body: "stand", ...(g.mood === DIZZY ? { spin: Math.sin(this.now * 5) * 0.8, lean: Math.sin(this.now * 7) * 0.3 } : { arms: "hold" as const, lean: g.mood === CHASE ? 0.24 : undefined }) });
      const R = content.world.main, sure = g.mood === CHASE ? 1 : g.sure;
      if (w.cone.obj.visible) w.cone.set(ground, w.x + Math.cos(w.a) * 0.35, w.y + Math.sin(w.a) * 0.35, w.a, R.guardWide, R.guardSight * (dark ? 0.42 : 1), g.mood === CHASE ? "#ff3524" : g.mood === LOOK || sure > 0.15 ? "#ff9a1f" : "#ffe08a", g.mood === CHASE ? 1.25 : 0.85);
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
  private drawPolice(state: HeistState, ground: Ground, dt: number, loud: boolean, content: Content): void {
    const P = ground.place, on = loud || (state.stage === "tally" && state.phase === "playing"), many = 3;
    light.cops.value.forEach((c) => { c.z = 0; });
    if (!on) { for (const c of this.cops) c.obj.visible = false; return; }
    while (this.cops.length < many) { const obj = policeCar(), [red, blue] = roofLights(); obj.add(red, blue); this.scene.add(obj); this.cops.push({ obj, red, blue, x: 0, y: 0, a: 0 }); }
    const mode = content.modes[state.mode] ?? Object.values(content.modes)[0], left = state.stage === "alarm" ? state.clock : 0, gone = [...state.cars].map((c, i) => ({ c, i })).filter(({ c }) => c.gone);
    this.cops.forEach((c, i) => {
      // They come in over the roads that lead out of town, and wait at a corner.
      const far = Math.max(0, left - 1.2 - i * 0.7) * 5.2, W = P.w - LANE, H = P.h - LANE, [x, y, a] = [[-far + 1.5 - 4, LANE, 0], [W, -far - 2, Math.PI / 2], [P.w + far + 2, H, Math.PI]][i];
      let at = { x: x + 0, y, a };
      if ((state.stage === "chase" || state.stage === "tally") && gone.length) { const g = gone[i % gone.length], r = this.rides[g.i]; if (r) at = onRoad(P, r.s - 6.5 - Math.floor(i / gone.length) * 4.6 - Math.sin(this.now * 0.9 + i) * 0.7, Math.sin(this.now * 1.7 + i * 2) * 0.7); }
      const k = Math.hypot(at.x - c.x, at.y - c.y) > 26 ? 1 : 1 - Math.exp(-dt * 5);
      c.x += (at.x - c.x) * k; c.y += (at.y - c.y) * k; c.a += turn(c.a, at.a) * k;
      c.obj.visible = true; c.obj.position.set(c.x, Math.abs(Math.sin(this.now * 14 + i)) * 0.03, c.y); c.obj.rotation.y = -c.a;
      const t = (this.now * 2.1 + i * 0.06) % 1, blue = t < 0.5, flash = (t * 4) % 1 < 0.72 ? 1 : 0.15;
      c.red.visible = !blue && flash > 0.5; c.blue.visible = blue && flash > 0.5;
      const v = light.cops.value[i], s = 0.62 * Math.max(0.2, 1 - left / Math.max(10, mode.getaway)); v.set(Math.max(-3, Math.min(P.w + 3, c.x)), Math.max(-3, Math.min(P.h + 3, c.y)), flash * (0.35 + s * 1.15), blue ? 1 : 0);
      this.fx.glow(c.x, 1.5, c.y, 2.6 * flash, blue ? "#2f6bff" : "#ff2a3c", 0.03, 1.4);
    });
    void lap;
  }

  // ---------------------------------------------------------------- effects

  event(f: Fx, me: string, state: HeistState): void {
    if (f.k === "say") return;
    const e = this.fx, F = this.feel, self = this.actors.get(me), far = self ? Math.hypot(f.x - self.x, f.y - self.y) : 0, close = Math.max(0, 1 - far / 11), dx = Math.cos(f.a), dy = Math.sin(f.a), mine = f.id === me;
    const a = this.actors.get(f.id);
    switch (f.k) {
      case "bump": { const t = this.things.get(f.id); if (t) t.wob = 1; e.dust(f.x, f.y, 4); e.burst(f.x, 0.6, f.y, 6 + f.n * 10, "#e8dcc4", { speed: 4, size: 0.14 }); e.shake((0.1 + f.n * 0.14) * close); break; }
      case "load": {
        const kinds = Object.keys(this.kinds), team = Number(f.id) - 1; this.rides[team]?.kinds.push(kinds[f.a] ?? "bag"); this.rides[team]?.car.bump(3);
        e.sparks(f.x, 1, f.y, 8 + Math.min(16, f.n / 2), "#ffd84a", { speed: 4, up: 6 }); e.ring(f.x, f.y, 1.8, "#ffd84a", 0.45); e.glow(f.x, 1, f.y, 1.1, "#ffc83d", 0.3, 0.5); this.glints.add(f.x, 1.2, f.y, 2.6); if (team + 1 === state.players.get(me)?.team) F.punch(Math.min(0.5, 0.12 + f.n / 120)); break;
      }
      case "grab": e.dust(f.x, f.y, 3); if (mine || close > 0.7) e.star(f.x, 0.8, f.y, 0.9, "#fff3c0", 0.18); break;
      case "drop": e.dust(f.x, f.y, 5); break;
      case "catch": e.star(f.x, 1.1, f.y, 1.3); break;
      case "heave": e.dust(f.x, f.y, 6, { a: f.a + Math.PI, cone: 1.2 } as never); if (close) F.kick(dx, dy, 0.16 * close); break;
      case "shove": case "hit": case "bite": {
        e.star(f.x, 1.1, f.y, 1.7, "#fff1b0"); e.burst(f.x, 0.9, f.y, 9, "#fff1b0", { speed: 5, size: 0.13 });
        if (a && f.k === "shove") { a.flash = 1; a.hero.act("hit"); a.hop = 0.5; }
        if (close > 0.45) { F.hit(mine ? 0.09 : 0.045); F.kick(dx, dy, 0.4 * close); e.shake(0.12 * close); } break;
      }
      case "ram": e.burst(f.x, 0.8, f.y, 14, "#a4683f", { speed: 5, size: 0.16 }); e.dust(f.x, f.y, 5); e.shake(0.3 * close); if (close > 0.5) F.hit(0.07); break;
      case "smash": {
        const b = this.building?.smash(Number(f.id)); e.burst(f.x, 0.6, f.y, 20, b?.tones.wood ?? "#a4683f", { speed: 6, up: 5, size: 0.2, a: f.a, cone: 2.4 } as never); e.confetti(f.x, 0.9, f.y, 12, { colors: ["#f8f4e8", "#efe6d0", "#ffffff"], speed: 3, up: 4 } as never); e.dust(f.x, f.y, 8);
        e.shake(0.4 * close); if (close > 0.5) { F.hit(0.07); F.kick(dx, dy, 0.5 * close); } break;
      }
      case "laser": this.beams[Number(f.id)]?.hit(); e.sparks(f.x, 0.9, f.y, 22, "#ff5a4a", { speed: 4 }); e.ring(f.x, f.y, 6, "#ff3b30", 0.6); if (mine) { F.hit(0.08); e.shake(0.35); } break;
      case "open": {
        if (f.n === DOOR.VAULT) { if (close > 0.5) this.see = { x: f.x, y: f.y, t: 1.7 }; this.rays.go(f.x, f.y); this.puffs.add(f.x, 0.4, f.y, { n: 26, wide: 5, up: 1.2, size: 1.7, life: 1.8, alpha: 0.6, color: "#eef2ff" }); e.sparks(f.x, 1.4, f.y, 40, "#ffd45a", { speed: 6, up: 5 }); e.ring(f.x, f.y, 5, "#ffd45a", 0.8); e.shake(0.75 * Math.max(0.25, close)); if (close > 0.2) { F.hit(0.15); F.punch(0.7); } }
        else { e.sparks(f.x, 0.9, f.y, 14, "#ffe08a", { speed: 3, up: 4 }); e.dust(f.x, f.y, 4); } break;
      }
      case "splash": e.burst(f.x, 0.7, f.y, 18, "#7fd4f2", { speed: 4, up: 6, size: 0.16 }); break;
      case "whistle": e.ring(f.x, f.y, f.n === 2 ? 3 : 7, f.n === 2 ? "#ffd166" : "#dff0ff", 0.55, 0.1); e.ring(f.x, f.y, f.n === 2 ? 2 : 4, "#ffffff", 0.4, 0.1); if (a) a.hop = 0.5; break;
      case "camera": e.glow(f.x, 1, f.y, 4, "#8fe0ff", 0.4); e.ring(f.x, f.y, 3, "#8fe0ff"); if (mine) e.shake(0.25); break;
      case "throw": case "cone": a?.hero.act("throw"); break;
      case "bin": e.burst(f.x, 0.7, f.y, 18, "#b7a57a", { speed: 6, up: 6, size: 0.2 }); e.shake(0.25 * close); break;
      case "fall": e.dust(f.x, f.y, 8); a?.hero.act("land"); if (mine) { F.hit(0.12); e.shake(0.5); } break;
      case "caught": e.star(f.x, 1.2, f.y, 2, "#dfe6f5"); e.burst(f.x, 1, f.y, 12, "#dfe6f5", { speed: 4, size: 0.13 }); if (mine) { F.hit(0.14); F.punch(0.6); e.shake(0.4); } break;
      case "free": e.sparks(f.x, 1, f.y, 14, "#dfe6f5"); if (a) a.hop = 0.6; break;
      case "sit": { const c = this.rides[f.n - 1]; c?.car.bump(6); e.dust(f.x, f.y, 5); e.star(f.x, 1.5, f.y, 1.4); if (a) a.hop = 1; break; }
      case "kick": case "pull": {
        e.star(f.x, 1.2, f.y, 2.6, "#ffffff", 0.25); e.burst(f.x, 1, f.y, 14, "#ffffff", { speed: 6, size: 0.14 }); this.rides[f.n - 1]?.car.bump(f.k === "pull" ? 9 : 5); if (a && f.k === "pull") { a.hop = 1; a.flash = 1; }
        if (close > 0.3) { F.hit(0.12); F.kick(dx, dy, 0.8 * close); e.shake(0.4 * close); } break;
      }
      case "alarm": e.shake(0.8); F.hit(0.12); break;
      case "shut": e.shake(0.3); for (const r of this.rides) r.car.bump(4); break;
      case "go": this.puffs.add(f.x, 0.3, f.y, { n: 24, wide: 5, up: 1.6, size: 1.7, life: 1.4, alpha: 0.7 }); break;
    }
  }
  /** Names of the loot, in the order of the settings. */
  kinds: Record<string, unknown> = {};

  // ---------------------------------------------------------------- camera

  private move(state: HeistState, ground: Ground, a: Actor | undefined, self: Player | undefined, dt: number, real: number, wide: boolean): void {
    const P = ground.place, shape = innerWidth / Math.max(1, innerHeight), upright = Math.max(1, Math.min(1.5, 1 / shape)), live = state.phase === "playing", s = this.shot, half = Math.tan(this.camera.fov / 2 * rad);
    const start = live ? state.stage : state.phase; if (start !== this.before) { if (start === "countdown" || start === "plan" || start === "door") this.intro = 0; if (this.before === "door") this.cut = true; this.before = start; } this.intro += real;
    // How much is in the picture: the whole building, or you.
    const all = Math.max((P.h - 6) * 0.86 / (1 - this.below), Math.min(56, (P.w - 4) / shape)), team = Math.max(0, (self?.team || 1) - 1), own = this.carAt(self?.seat ? self.seat - 1 : team);
    let to: Shot = { x: P.w / 2, y: P.h / 2 + 0.6 + all * this.below * 0.56, zoom: all, tilt: 57, yaw: 0 }, speed = 3.4;
    this.stage = -1; this.studio.film.depth = 9;
    if (!wide && a && live) {
      const near = state.stage === "alarm" && Math.hypot(own.x - a.x, own.y - a.y) < 6.5 && !ground.inside(a.x, a.y), last = near && state.slow < 1;
      to = { x: a.x, y: a.y - 0.4, zoom: this.zoom * (small ? 0.86 : 1) * upright * (state.stage === "chase" ? 1.2 : 1), tilt: 51, yaw: 0 }; speed = 8;
      // In the car: close by, looking at the road ahead.
      const ride = state.stage === "chase" ? self?.seat || self?.bumper || 0 : 0;
      if (ride) { const c = this.carAt(ride - 1); to = { x: c.x + Math.cos(c.a) * 2.6, y: c.y + Math.sin(c.a) * 1.6 - 0.6, zoom: this.zoom * 0.86 * upright, tilt: 43, yaw: Math.cos(c.a) * -0.1 }; speed = 5; }
      if (near) to = { x: a.x * 0.5 + own.x * 0.5, y: a.y * 0.5 + own.y * 0.5, zoom: to.zoom * (last ? 0.62 : 0.8), tilt: last ? 38 : 45, yaw: last ? 0.16 : 0 };
      if ((this.see.t -= real) > 0) { to = { x: a.x * 0.35 + this.see.x * 0.65, y: a.y * 0.35 + this.see.y * 0.65, zoom: to.zoom * 0.6, tilt: 44, yaw: 0.14 }; speed = 6; }
      // Who has a seat and who has not: the scene that everybody talks about.
      if (state.stage === "door") { this.stage = self?.seat ? self.seat - 1 : team; const c = this.carAt(this.stage), side = P.cars[this.stage]?.side ?? 0, t = Math.min(1, this.intro / 3); if (this.intro <= real) this.cut = true; to = { x: c.x, y: c.y, zoom: (7.4 - t * 1.1) * upright, tilt: 25, yaw: [0.5, 0.5, -0.5, Math.PI + 0.5][side] + (t - 0.5) * 0.12 }; speed = 9; this.studio.film.depth = 3; }
      const h = to.zoom / 2, w = h * shape; if (this.stage < 0) { to.x = w * 2 > P.w + 2 ? P.w / 2 : Math.max(w - 1.5, Math.min(P.w + 1.5 - w, to.x)); to.y = Math.max(h - (state.stage === "quiet" ? 1.5 : 4.5), Math.min(P.h + 1.5 - h, to.y)); }
    } else if (wide && a && (state.phase === "countdown" || state.stage === "plan") && self?.inGame) {
      // First your car and the front of the building, then all of it, and at last down to where you stand.
      const t = this.intro, left = state.phase === "countdown" ? state.timer : state.clock, c = this.carAt(team), k = ease(Math.max(0, Math.min(1, (t - 0.9) / 1.5)));
      to = { x: c.x + (to.x - c.x) * k, y: c.y + 0.4 + (to.y - c.y - 0.4) * k, zoom: 8.5 * upright + (to.zoom - 8.5 * upright) * k, tilt: 27 + 30 * k, yaw: 0.45 * (1 - k) }; speed = t < 0.1 ? 1e3 : 14;
      if (left < 0.9) { to = { x: a.x, y: a.y, zoom: this.zoom * upright, tilt: 51, yaw: 0 }; speed = 4; }
    }
    if (this.fixed) { to = this.fixed; this.cut = true; }
    const k = this.cut ? 1 : 1 - Math.exp(-(this.stage >= 0 ? real : Math.max(dt, real * 0.5)) * speed), k2 = this.cut ? 1 : 1 - Math.exp(-real * Math.min(speed, 4.5)); this.cut = false;
    s.x += (to.x - s.x) * k; s.y += (to.y - s.y) * k; s.zoom += (to.zoom - s.zoom) * k2; s.tilt += (to.tilt - s.tilt) * k2; s.yaw += (to.yaw - s.yaw) * k2;
    this.fx.update(dt);
    const cam = this.camera, W = innerWidth, D = innerHeight, far = s.zoom / 2 / half, shake = this.fx.trauma ** 2 * 0.5 * this.shake, t = this.now, jx = Math.sin(t * 71) * shake, jy = Math.cos(t * 57) * shake, el = s.tilt * rad;
    if (cam.aspect !== W / D) { cam.aspect = W / D; }
    const fog = this.scene.fog; if (fog instanceof THREE.Fog) { fog.near = far + 12; fog.far = far + 74; }
    cam.far = Math.max(90, far * 2.2 + 40); cam.near = Math.max(0.5, far * 0.12); cam.updateProjectionMatrix();
    cam.up.set(0, 1, 0); cam.position.set(s.x + jx + Math.sin(s.yaw) * Math.cos(el) * far, 0.5 + Math.sin(el) * far, s.y + jy + Math.cos(s.yaw) * Math.cos(el) * far); cam.lookAt(s.x + jx, 0.5, s.y + jy);
    this.feel.aim(cam, far);
    cam.updateMatrixWorld(); const eye = light.eye.value; if (a && !wide) { this.v.set(light.me.value.x, 0.9, light.me.value.y).applyMatrix4(cam.matrixWorldInverse); eye.set(this.v.x, this.v.y, this.v.z, this.stage < 0 ? 1.75 : 3.2); } else eye.w = 0;
    const studio = this.studio; if (this.w !== W || this.h !== D) { this.w = W; this.h = D; studio.resize(W, D, small); this.mirror.resize(Math.min(960, W * 0.5), Math.min(540, D * 0.5)); }
    studio.pace(real * 1000);
    studio.look(s.x, 0.4, s.y, Math.min(30, Math.max(9, s.zoom * Math.max(0.62, shape * 0.56))));
    if (!software && !small && studio.film.step < 2) this.mirror.render(this.renderer, this.scene, cam, this.haze); else this.mirror.on.value = 0;
    studio.render(real);
    void OUTSIDE;
  }
  private w = 0; private h = 0;
}
/** Guards all wear the same. */
const GUARD_SKIN: SkinDef = { name: "Guard", shape: "capsule", face: "angry", hat: "none", accent: "#ffd24a", suit: "knight", cape: false, metal: false };
