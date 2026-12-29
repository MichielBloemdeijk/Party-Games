import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { software } from "../../../../core/client/device.ts";
import { buzz } from "../../../../core/client/feel.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { Lamps } from "../../../../core/client/light.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { CREAK, DARK, LEFT, LIGHT, REST, RIGHT, SLIP, WIDE, YELP } from "../../rules/blanket.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, put, still } from "../shapes.ts";
import { model } from "../models.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { BACK, FOOT, HEAD, HIGH, TALL, UP, WALL, bedroom, cat, nightView } from "./bedroom.ts";
import { Curtain } from "./curtain.ts";
import { Framing, openPart, type Part } from "./frame.ts";
import { Granny } from "./granny.ts";
import { limbs } from "./hands.ts";
import { moonbeams } from "./museum.ts";
import { night } from "./nightsounds.ts";
import { Quilt, type Sleeper } from "./quilt.ts";
import { bake, calm, snowman } from "./snowtown.ts";
import { Snowfall } from "./weather.ts";

/** Where the feet of a sleeper are, and how much the body goes up towards the pillow. */
const FEET = 1.25, RISE = 0.34;
const ease = (k: number) => k * k * (3 - 2 * k), clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), V = new THREE.Vector3(), H = new THREE.Vector3();
/** How high a sleeper is at `d` metres from their feet to their head. */
const bodyAt = (d: number): number => 0.24 + 0.16 * Math.exp(-(((d - 0.06) / 0.2) ** 2)) + clamp(d / 1.7) * (0.3 + RISE);

/** Hides a part of the page while it is in the way. */
const veil = (what: string, on: boolean): void => { const e = document.querySelector<HTMLElement>(what); if (e) e.style.visibility = on ? "hidden" : ""; };

/** A child's bedroom at night, with one bed, and a blanket that is too small. */
/** How much bigger your own star is than the others, and where it hangs. */
const MINE = 2.4, MY_STAR = 2.72;
export class BlanketStage extends Stage {
  override readonly fixed = true;
  // The key light is the moon. It really falls through the window.
  override readonly mood: [Mood, StudioOptions] = ["night", { look: { key: "#a9c4ff", power: 8.5, from: [0.3, 0.62, -1], sky: "#5a68cc", ground: "#7a3f5e", fill: 0.72, edge: "#a9c4ff", edgePower: 1.1, haze: undefined, stars: 0, moon: 0 }, grade: { tilt: 0.35, vignette: 0.4, bloom: 0.6 } }];
  private frame = new Framing(); private curtain = new Curtain("cloth", [0, 0, 0]); private seen: Shot | null = null; private late: { t: number; f: () => void }[] = []; private queue = 0;
  private door!: THREE.Group; private fingers!: THREE.Group; private granny!: Granny; private spot!: THREE.SpotLight; private flood!: THREE.PointLight; private lamp!: THREE.PointLight;
  private open = 0; private lie = 0; private wind = 0; private blown = 0; private phase = ""; private torch = 0; private inside = 0; private look = { x: 0, t: 0 }; private walkX = 0;
  private panes: THREE.Group[] = []; private curtains: { m: THREE.Mesh; side: number }[] = []; private winX = 0; private snow!: Snowfall; private beams!: ReturnType<typeof moonbeams>;
  private quilt!: Quilt; private sleepers: Sleeper[] = [];
  private stars!: THREE.InstancedMesh; private ice!: THREE.InstancedMesh; private lamps!: Lamps;
  private o = new THREE.Object3D(); private c = new THREE.Color(); private c2 = new THREE.Color(); private breath = 0; private purr = 0;
  private beat = new THREE.Mesh(G.flat, paint("#ffe49a"));
  private caught = new Set<string>();
  private train = new THREE.Group(); private gone = 0;

  build(): void {
    this.curtain = new Curtain("cloth", [0, 0, 0]); this.root.add(this.curtain.wipe.obj);
    const root = this.root, w = this.k.state().r, room = new THREE.Group(), light = this.k.mobile;
    const floor = new THREE.Mesh(G.plane, surface("wood", { color: "#8f6350", size: 0.42 })); floor.scale.set(w * 2 + 34, 1, 22); floor.position.z = 4; floor.receiveShadow = true; root.add(floor);
    const at = bedroom(room, w); this.winX = at.window;
    // Pillows, one for everybody.
    const n = Math.max(2, Math.round((w * 2 - 1.6) / WIDE));
    for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * WIDE, p = model(room, "pillow", [], x, HIGH + 0.3, -1.42, [1, 1.7, 1.25]); if (p) p.rotation.x = 0.5; else put(room, G.ball, mat("#dfe4f6"), x, HIGH + 0.25, -1.42, [0.6, 0.3, 0.5]).rotation.x = 0.4; }
    root.add(calm(bake(room)), nightView(at.window, 13)); this.root.userData.free = room.userData.art;

    // Rails, and a train that never sleeps.
    const rails = new THREE.Group(), a = Math.min(w - 0.4, 3.6), b = 0.85;
    for (let i = 0; i < 44; i++) { const t = (i / 44) * Math.PI * 2, s = put(rails, bevel(0.5, 0.05, 0.1, 0.015), mat("#c98f5a"), Math.cos(t) * a, 0.09, 4.1 + Math.sin(t) * b); s.rotation.y = -Math.atan2(Math.sin(t) * b * a, Math.cos(t) * a * b); }
    for (const e of [-0.13, 0.13]) { const pts = Array.from({ length: 60 }, (_, i) => { const t = (i / 60) * Math.PI * 2; return new THREE.Vector3(Math.cos(t) * (a + e), 0.14, 4.1 + Math.sin(t) * (b + e)); }), g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 90, 0.022, 4, true); put(rails, g, mat("#8f98b8", { metal: 0.4, rough: 0.35 }), 0, 0, 0).userData.once = true; }
    root.add(bake(rails));
    for (let i = 0; i < 3; i++) { const c = new THREE.Group(), color = ["#d9493f", "#f0b03f", "#2f8f8c"][i]; put(c, bevel(0.5, 0.1, 0.3, 0.02), mat("#33324a"), 0, 0.24, 0); if (!i) { const k = put(c, G.tube, mat(color), 0.06, 0.4, 0, [0.13, 0.34, 0.13]); k.rotation.z = Math.PI / 2; put(c, bevel(0.2, 0.36, 0.3, 0.03), mat("#3b5fa8"), -0.16, 0.47, 0); put(c, G.tube, mat("#f0b03f"), 0.16, 0.58, 0, [0.045, 0.16, 0.045]); put(c, G.ball, mat("#ffe27a", { glow: 2.4 }), 0.25, 0.4, 0, 0.055, false); } else { put(c, bevel(0.44, 0.2, 0.28, 0.03), mat(color), 0, 0.38, 0); put(c, G.ball, mat(["#fff", "#e07a9a", "#6aa86a"][i]), -0.08, 0.5, 0, 0.11); put(c, G.ball, mat("#ffd46a"), 0.1, 0.49, 0, 0.1); } for (const x of [-0.15, 0.15]) for (const z of [-0.14, 0.14]) put(c, G.ball, mat("#f2c65a"), x, 0.2, z, [0.07, 0.07, 0.025]); this.train.add(bake(c)); }
    this.train.userData.oval = [a, b]; root.add(this.train);

    // The door, who comes through it, and the light behind her that throws her shadow over the bed.
    this.granny = new Granny(); root.add(this.granny.obj);
    this.door = new THREE.Group(); this.door.position.set(-1.1, UP, WALL - 0.16); if (!model(this.door, "door", [], 0, 0, 0, [1, TALL / 4, 1])) put(this.door, G.box, mat("#d9cdb8"), 1.1, TALL / 2, 0, [2.2, TALL, 0.14]); root.add(this.door);
    this.fingers = new THREE.Group(); const skin = mat("#f3c3a0", { rough: 0.7 }); for (let i = 0; i < 4; i++) { const f = put(this.fingers, G.ball, skin, 2.18, 1.98 - i * 0.1, 0.08, [0.075, 0.048, 0.13]); f.rotation.y = 0.5; } put(this.fingers, G.ball, mat("#f6e4ff", { rough: 1 }), 2.26, 1.84, -0.12, [0.1, 0.24, 0.12]); this.door.add(bake(this.fingers));
    this.spot = new THREE.SpotLight("#ffc37a", 0, 0, 0.8, 0.4, 0); this.spot.castShadow = !software; this.spot.shadow.mapSize.setScalar(light ? 512 : 1024); this.spot.shadow.camera.near = 0.25; this.spot.shadow.camera.far = 40; this.spot.shadow.bias = -0.0008; this.spot.shadow.normalBias = 0.03; this.spot.shadow.radius = 2; this.spot.shadow.autoUpdate = false;
    root.add(this.spot, this.spot.target);
    this.flood = new THREE.PointLight("#ffb866", 0, 26, 1); this.flood.position.set(0.5, 3.1, -1.1); root.add(this.flood);
    this.lamp = new THREE.PointLight("#ff9a4e", 16, 15, 1.2); this.lamp.position.set(w + 1.35, 1.95, -1); root.add(this.lamp);
    this.lamps = new Lamps(8); root.add(this.lamps.obj); this.lamps.add({ x: w + 1.55, y: 1.72, z: -1.9, color: "#ff9a4e", size: 1.7, pool: 0, power: 0.9, flicker: 0.05 });
    this.lamps.add({ x: 0, y: UP + 0.1, z: WALL + 0.15, color: "#ffc37a", size: 1.2, pool: 1.6, power: 0 });

    // The window: two halves that blow open, and curtains.
    const trim = surface("paint", { color: "#e8e2f2", own: true }), glass = new THREE.MeshBasicMaterial({ color: "#a9c4ff", transparent: true, opacity: 0.13, depthWrite: false }); this.root.userData.glass = glass;
    for (const s of [-1, 1]) { const p = new THREE.Group(), W = at.wide - 0.08, q = new THREE.Group(); for (const [x, y, ww, h] of [[0.06, 0, 0.12, 2.66], [W - 0.06, 0, 0.12, 2.66], [W / 2, 1.27, W, 0.12], [W / 2, -1.27, W, 0.12], [W / 2, 0.1, W, 0.08]]) { const m = new THREE.Mesh(bevel(ww, h, 0.1, 0.02), trim); m.position.set(-s * x, y, 0); m.castShadow = true; q.add(m); } p.add(still(q)); const g = put(p, G.box, glass, -s * W / 2, 0, 0, [W, 2.6, 0.02], false); g.castShadow = g.receiveShadow = false; p.position.set(at.window + s * W, 3.12, WALL - 0.12); p.userData.side = s; root.add(p); this.panes.push(p); }
    const drape = surface("fabric", { color: "#c94f6a", second: "#a83a5c", size: 0.06, side: THREE.DoubleSide, own: true });
    for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(1, 1, 14, 9), m = new THREE.Mesh(g, drape); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.free = () => g.dispose(); m.position.set(at.window + s * (at.wide + 0.3), 4.85, WALL + 0.24); root.add(m); this.curtains.push({ m, side: s }); }
    const rod = put(root, puck(0.05, at.wide * 2 + 1.7, 0.01, 8), mat("#f2c65a", { rough: 0.3 }), at.window, 4.88, WALL + 0.24); rod.rotation.z = Math.PI / 2;
    this.snow = new Snowfall(light ? 120 : 340, [at.wide * 2 + 5, 4.6, 6.5], { wind: [-0.5, 2.8], size: 0.045, fall: 0.8 }); this.snow.at(at.window - 0.6, 0.4, WALL + 2.8); this.snow.power = 0; root.add(this.snow.obj);
    const out = new Snowfall(light ? 60 : 160, [6, 5, 2.4], { wind: [0.3, 0], size: 0.05 }); out.at(at.window, 0.6, WALL - 1.9); root.add(out.obj); this.beams = moonbeams([at.window], WALL + 0.35, { from: [-0.48, 1.61], low: 1.9, high: 4.3, half: at.wide * 0.9, floor: HIGH, panes: false }); root.add(this.beams);

    this.quilt = new Quilt(w, light, { foot: FOOT, high: HIGH, wide: w, body: bodyAt, feet: FEET }); root.add(this.quilt.obj);

    // A star above every sleeper says how warm they are. Ice grows around whoever is cold.
    const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const t = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.115 : 0.23; if (i) star.lineTo(Math.cos(t) * r, Math.sin(t) * r); else star.moveTo(Math.cos(t) * r, Math.sin(t) * r); }
    const sg = new THREE.ExtrudeGeometry(star, { depth: 0.07, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), many = (g: THREE.BufferGeometry, m: THREE.Material, k: number) => { const o = new THREE.InstancedMesh(g, m, k); o.frustumCulled = false; o.count = 0; o.userData.free = () => { if (g !== G.ball) g.dispose(); o.dispose(); if (m instanceof THREE.MeshBasicMaterial) m.dispose(); }; root.add(o); return o; };
    this.stars = many(sg, new THREE.MeshBasicMaterial(), 34); this.stars.setColorAt(0, this.c.set("#fff"));
    this.beat.rotation.x = 1.05; this.beat.visible = false; this.beat.userData.free = () => this.beat.material.dispose(); root.add(this.beat);
    this.ice = many(new THREE.ConeGeometry(0.1, 1, 5).translate(0, 0.5, 0), mat("#bfe4ff", { rough: 0.12, clear: 0.86 }), 34 * 9);
  }

  override thing(t: Thing): THREE.Object3D | null { if (t.kind !== "cat") return null; const g = new THREE.Group(); const c = cat(); c.scale.setScalar(1.25); g.add(c); g.userData = { cat: c, from: t.x, turn: 0 }; return g; }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    const u = o.userData as { cat: ReturnType<typeof cat>; from: number; turn: number; was?: number }, { body, head, tail, legs } = u.cat.userData, T = this.time;
    if (t.n && !u.was) u.from = o.position.x; u.was = t.n;
    const host = this.k.state().players.get(t.target), to = host?.x ?? t.x, whole = Math.abs(to - u.from) || 1, k = t.n ? clamp(1 - Math.abs(to - o.position.x) / whole) : 1; let hop = t.n ? Math.abs(Math.sin(k * Math.max(1, Math.round(whole / 1.6)) * Math.PI)) : 0;
    const end = this.k.state().phase === "results"; if (end) hop = 0; // It never jumps in front of the winner.
    const lie = end ? 1 : t.n ? 0 : clamp(t.v * 3), face = t.n ? (to < o.position.x ? Math.PI : 0) : -Math.PI / 2 + 0.5; u.turn += Math.atan2(Math.sin(face - u.turn), Math.cos(face - u.turn)) * Math.min(1, dt * 9);
    if (this.curtain.set) {
      // Next to the winner, and just as happy.
      let x = to; for (const [id, p] of this.k.state().players) if (p.place === 1) x = this.k.actor(id)?.x ?? x; const up = Math.abs(Math.sin(T * 4.87 + 1.2)); o.position.set(x + 1.25, 0, 0); u.cat.position.set(0, HIGH + 0.34 + up * 0.6, 0.2); u.cat.rotation.set(0, -1.1 + Math.sin(T * 2.4) * 0.5, 0); body.rotation.z = Math.cos(T * 4.87 + 1.2) * 0.3; legs.visible = true; tail.forEach((p, i) => { p.rotation.y = Math.sin(T * 9 - i * 0.7) * 0.25; }); return;
    }
    // It lies on the knees of whoever is underneath, on top of the blanket and never in front of their face. It goes up and down with their breath.
    u.cat.position.set(0, HIGH + 0.62 + hop * 0.75 + (1 - lie) * 0.14 + Math.sin(T * 1.7) * 0.02 * lie, end ? 1.15 : 0.72); u.cat.rotation.set(0, u.turn, 0);
    body.rotation.z = t.n ? Math.cos(k * Math.PI * 2) * 0.35 * Math.min(1, hop * 2) : 0; body.scale.set(1 + hop * 0.15, 1 - 0.12 * lie + Math.sin(T * 1.7) * 0.02, 1); legs.visible = lie < 0.5; head.rotation.set(0, Math.sin(T * 0.6) * 0.15, -0.25 * lie); head.position.y = 0.38 - 0.1 * lie;
    tail.forEach((p, i) => { p.rotation.y = lie * 0.62 + Math.sin(T * (t.n ? 9 : 1.6) - i * 0.7) * 0.22; p.rotation.z = t.n ? -0.25 : 0.02; });
    o.position.y = 0;
    if (lie > 0.9 && (this.purr -= dt) < 0) { this.purr = 1.25; night("purr", t.target === this.k.me ? 0.7 : 0.25); this.k.fx.burst(o.position.x, HIGH + 1.3, 0.7, 1, "#ff8fa8", { speed: 0.3, up: 1, size: 0.16, life: 1.2, gravity: -0.4 }); }
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own, mine = a.id === this.k.me, s = this.k.state(), on = s.phase === "playing", over = this.curtain.set, cold = clamp((0.62 - p.meter) * 1.7), toward = p.tag === LEFT ? -1 : p.tag === RIGHT ? 1 : 0, up = p.tag === YELP || over ? 1 : 0;
    const go = (k: string, v: number, f: number) => (own[k] = (own[k] ?? v) + (v - (own[k] ?? v)) * Math.min(1, dt * f));
    // Every tap is a jerk, and who is losing a tug slides along with the cloth.
    if ((own.vz ?? 0) - p.vz > 0.035 && toward) { own.jerk = 1; night("rub", mine ? 0.7 : 0.25, 0.9 + Math.random() * 0.3); } own.vz = p.vz; own.jerk = Math.max(0, (own.jerk ?? 0) - dt * 4.5); const roll = go("roll", toward, 13), sit = go("sit", up, up ? 16 : 7), tug = toward ? Math.sin(this.time * 15 + a.x) * 0.03 + ease(own.jerk) * 0.12 : 0, lost = go("lost", own.tug ?? 0, 10);
    a.own.head = [1.25 + sit * 0.5, -1.0]; own.smoky = true;
    pose.aim = Math.PI / 2 + (over ? 0 : -roll * 0.3 * (1 - sit)); pose.speed = 0; pose.spin = 0; pose.body = "stand";
    pose.lean = -1.12 + sit * 1.02 + (toward ? 0.12 - tug * 0.9 : 0); if (p.tag === YELP && p.stun > 0.1) pose.arms = "up";
    const shiver = on ? Math.sin(this.time * 58 + a.x * 9) * 0.03 * cold * cold : 0;
    a.hero.obj.position.set(a.x + roll * 0.07 - roll * tug * 0.7 + lost * 0.14 + shiver, HIGH - 0.1 - sit * 0.42, FEET - sit * 1.35 + 0.02); a.hero.obj.rotation.set(0, 0, 0); a.hero.obj.scale.setScalar(0.94);
    if (over) this.jump(a, p.place === 1, pose, dt);
    if (on && cold > 0.15 && Math.random() < dt * (1 + 3 * cold)) this.k.fx.smoke(a.x + (Math.random() - 0.5) * 0.1, HIGH + 1.15 + sit * 0.6, -0.15, 1, "#dcecff", { speed: 0.25, up: 0.7, size: 0.26, life: 1.3, alpha: 0.4 });
  }
  /** Whoever won jumps on the bed, and the blanket and the feathers fly. */
  private jump(a: Actor, first: boolean, pose: HeroPose, dt: number): void {
    const own = a.own; own.air = (own.air ?? 0) + dt * 1.55; const k = own.air % 1, y = first ? Math.sin(k * Math.PI) * 1.05 : 0;
    if (first && k < (own.airWas ?? 0)) { this.quilt.wave(a.x, 0.7, 1.2); night("snow", 0.8, 0.7); this.k.fx.burst(a.x, HIGH + 0.4, 0.3, 9, "#ffffff", { speed: 3.4, up: 5.5, size: 0.24, life: 1.8, gravity: 3, kind: "feathers" }); } own.airWas = k;
    pose.body = first ? "cheer" : "sit"; pose.lean = first ? Math.sin(own.air * Math.PI) * 0.12 : -0.5; pose.aim = Math.PI / 2 + (first ? Math.sin(own.air * 0.9) * 0.35 : 0); a.hero.obj.position.set(a.x, HIGH + 0.16 + y, 0.35); own.head = [2.2, 0];
  }
  override away(a: Actor): void { a.hero.obj.rotation.set(0, 0, 0); }
  /** On the pillow while the door is open, because above it is the face of who opened it. */
  override textAt(x: number): [number, number, number] { return this.k.state().beat === LIGHT ? [x, HIGH + 0.75, 0.1] : [x, HIGH + 1.7, -0.6]; }

  /** The hands: on the hem, over at the neighbour, or around yourself when there is nothing left to hold. */
  private hands(a: Actor, p: Player, dt: number): void {
    const L = limbs(a), own = a.own; L.start(); if (this.curtain.set || (own.sit ?? 0) > 0.35) { L.free(0, dt); L.free(1, dt); return; }
    const side = p.tag === LEFT ? -1 : p.tag === RIGHT ? 1 : 0, x = a.hero.obj.position.x, jerk = ease(own.jerk ?? 0);
    this.quilt.hem(x, H); const bare = H.z > 0.72, cold = clamp((0.62 - p.meter) * 1.7), T = this.time;
    // Facing us, their left hand is on our right.
    for (const i of [0, 1]) {
      const s = i ? -1 : 1;
      if (side) { const X = x + side * (0.34 + 0.08 * jerk) + s * 0.15 - side * jerk * 0.3; this.quilt.hem(X, V); L.reach(i, dt, X, V.y + 0.1 + jerk * 0.1, Math.min(V.z, 0.6) + 0.03, s * 0.8, -0.4, 0.5, 9); }
      else if (!bare) { this.quilt.hem(x + s * 0.24, V); L.reach(i, dt, x + s * 0.24, V.y + 0.09, V.z + 0.05, s, -0.6, 0.2, 7); }
      else if (L.chest) { L.chest.getWorldPosition(V); const rub = Math.sin(T * 11 + i * 3) * 0.05 * (0.3 + cold); L.reach(i, dt, V.x - s * 0.17, V.y + 0.12 + rub + (i ? 0.05 : 0), V.z + 0.36, s, -0.7, 0.4, 7); }
    }
  }

  private cover(dt: number): void {
    const s = this.k.state(), list = this.sleepers, T = this.time; list.length = 0; const over = this.curtain.set;
    for (const t of s.things.values()) {
      const a = t.kind === "cover" ? this.k.actor(t.owner) : undefined, p = s.players.get(t.owner); if (!a || !p) continue;
      list.push({ x: a.hero.obj.position.x - (a.own.lost ?? 0) * 0.3, v: over ? 0.35 : t.v, pull: p.tag === LEFT ? -1 : p.tag === RIGHT ? 1 : 0, sit: over ? 0 : a.own.sit ?? 0 });
    }
    // The winner has all of it, and stands in the middle.
    if (over) { const all = list[0]?.x ?? 0; let x = all; for (const [id, p] of s.players) if (p.place === 1) x = this.k.actor(id)?.x ?? x; list.length = 0; for (const e of [-1.5, 0, 1.5]) list.push({ x: x + e, v: 0.42 - Math.abs(e) * 0.08, pull: 0, sit: 0, empty: true }); }
    if (!list.length) for (const [id, p] of s.players) { const a = this.k.actor(id); if (a && p.alive && p.inGame) list.push({ x: a.x, v: 0.75, pull: 0, sit: 0 }); }
    // Two who pull at each other: the cloth between them goes back and forth.
    for (const [id] of s.players) { const a = this.k.actor(id); if (a) a.own.tug = 0; }
    for (const t of s.things.values()) if (t.kind === "cover" && t.a) { const a = this.k.actor(t.owner); if (!a) continue; a.own.tug = t.a; let next: Actor | undefined, d = 9; for (const [id] of s.players) { const b = this.k.actor(id); if (b && b.alive && b.x > a.x + 0.3 && b.x - a.x < d) { d = b.x - a.x; next = b; } } if (next) next.own.tug = t.a; }
    this.quilt.wind = this.blown; this.quilt.update(list, T, dt);
  }

  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), T = this.time, playing = s.phase === "playing", light = playing && s.beat === LIGHT, creak = playing && s.beat === CREAK, start = this.curtain.step(s.phase), over = this.curtain.set, o = this.o, F = this.k.fx, B = this.k.content().blanket.main;
    if (s.phase !== this.phase) { this.phase = s.phase; if (s.phase !== "results") { this.gone = 0; this.quilt.reset(); this.frame.cut(); for (const m of [...this.root.children]) if (m.userData.frozen) { m.userData.free?.(); m.removeFromParent(); } } }
    if (start) play("win", 0.6); for (const l of this.late) if ((l.t -= dt) <= 0) l.f(); if (this.late.length) this.late = this.late.filter((l) => l.t > 0); this.queue = Math.max(0, this.queue - dt);
    // While she looks, no words hang in front of her face. On a phone that lies down there is no room for a list: the stars above the bed say it.
    const flat = document.body.classList.contains("touch") && innerWidth > innerHeight; veil(".gh-calls", light); veil(".gh-board", flat && playing);
    this.lie = Math.max(0, this.lie - dt);
    // The door goes open to the hall, and a strip of light runs over the bed.
    let gx = 0, walks = 0; for (const t of s.things.values()) if (t.kind === "guest") { gx = t.x; walks = t.n; }
    const want = light || over ? 1 : creak ? 0.25 + 0.05 * Math.sin(T * 7) : this.lie > 0 ? 0.03 : 0; this.open += (want - this.open) * Math.min(1, dt * (light ? 12 : creak ? 5 : 9));
    this.door.rotation.y = this.open * 1.72 + (creak || this.lie > 0 ? Math.sin(T * 47) * 0.01 : 0); const lit = clamp((this.open - 0.25) * 2);
    this.torch += ((light && walks ? 1 : 0) - this.torch) * Math.min(1, dt * 7); this.walkX += (gx - this.walkX) * Math.min(1, dt * 12);
    // She comes in when there is room for her, leans over the bed, and looks from one to the other, or at whoever moved.
    this.inside += ((light || over ? 1 : 0) - this.inside) * Math.min(1, dt * (light ? 11 : 13)); const G0 = this.granny.obj; G0.visible = this.open > 0.12; this.fingers.visible = this.open > 0.02 && this.open < 0.5 && !over;
    G0.position.set(this.walkX + 0.1 * (1 - this.inside), UP + Math.abs(Math.sin(this.walkX * 3.4)) * 0.05 * this.torch, WALL - 2.3 + 3 * this.inside); G0.rotation.y = this.torch * clamp((gx - this.walkX) * 2, -0.5, 0.5);
    this.look.t -= dt; const w = s.r, sweep = Math.sin(T * 2.6) * w * 0.7, eye = this.look.t > 0 ? this.look.x : this.torch > 0.5 ? this.walkX : over ? 0 : sweep; this.granny.update(T, dt, eye - this.walkX, HIGH + 0.4 - UP, 3.2, this.torch, 0.3 + 0.5 * this.inside, light ? clamp(1 - Math.abs(Math.sin(T * 1.3)) * 1.5) : 0);
    // One lamp does both: from the hall behind her, and later from the torch in her hand.
    const t = this.torch; this.granny.lamp(V); this.spot.position.set((1.28 - 0.9 * lit) * (1 - t) + V.x * t, (UP + 4.1) * (1 - t) + (V.y + 0.55) * t, (BACK + 0.5) * (1 - t) + (V.z + 0.6) * t); this.spot.target.position.set(this.walkX * t, HIGH, 1.4 - 1 * t); this.spot.angle = 0.95 * (1 - t) + 0.36 * t; this.spot.penumbra = 0.4; this.spot.color.set("#ffc37a").lerp(this.c.set("#fff0c0"), t);
    this.spot.intensity = (over ? 7 : 15) * clamp(this.open * 7) * (1 + 0.9 * t); if (this.open > 0.01) this.spot.shadow.needsUpdate = true; this.flood.intensity = 6 * lit * lit * (1 - 0.7 * t); this.flood.position.x = this.walkX + 0.5;
    this.lamps.set(1, { x: 0, y: UP + 0.1, z: WALL + 0.15, color: "#ffc37a", size: 1.1, pool: 1.7, power: (creak || this.lie > 0 ? 1.2 : 0.3) * (1 - lit), flicker: creak ? 0.4 : 0.1 });
    // Moonlight goes away a little when the lamp in the hall is on.
    this.lamp.intensity = 16 * (1 - 0.45 * lit) * (1 + 0.04 * Math.sin(T * 9)) * (1 - 0.45 * this.blown);

    // From the storm on, the window is open.
    this.blown += ((playing && s.timer > B.storm ? 1 : 0) - this.blown) * Math.min(1, dt * 4); this.wind = 0.16 + this.blown * (1.1 + 0.5 * Math.sin(T * 2.3)); this.snow.power = this.blown;
    for (const p of this.panes) p.rotation.y = -p.userData.side * this.blown * (1.5 + 0.16 * Math.sin(T * 5 + p.userData.side));
    for (const { m, side } of this.curtains) { const pos = m.geometry.getAttribute("position") as THREE.BufferAttribute; for (let r = 0; r <= 9; r++) for (let i = 0; i <= 14; i++) { const v = r / 9, u = i / 14, W = 0.95 + v * 0.25, blow = this.wind * v * v; pos.setXYZ(r * 15 + i, side * (0.15 - u * W) + side * blow * 0.15 * Math.sin(T * 3 + u * 3), -v * 3.45 + blow * 0.5, 0.1 * Math.sin(u * 26) * (0.7 + v * 0.5) + blow * (0.9 + 0.35 * Math.sin(T * 4.2 + v * 3 + u * 4))); } pos.needsUpdate = true; m.geometry.computeVertexNormals(); }

    this.cover(dt);

    // Stars and ice.
    let n = 0, ice = 0; const me = this.k.me;
    if (!light) this.caught.clear();
    this.beat.visible = false;
    for (const [id, p] of s.players) {
      const a = this.k.actor(id); if (!a || !p.alive || !p.inGame) continue;
      const warm = s.phase === "playing" || !over ? p.meter : 1, cold = clamp((0.62 - warm) * 1.7), beat = warm < 0.3 ? 0.5 + 0.5 * Math.sin(T * 12) : 0;
      // The ring meets your star on the next beat. Three little stars keep your streak.
      let pulse = 0;
      if (playing && id === me && !light && p.tag !== YELP) {
        for (const t of s.things.values()) if (t.kind === "cover" && t.owner === id) {
          const ago = (s.timer - t.z) / B.rhythm, active = t.z > 0 && ago < 1.55, cycle = active ? ago : s.timer / B.rhythm % 1;
          pulse = Math.max(0, 1 - Math.abs(1 - cycle) * 3);
          this.beat.visible = true; this.beat.position.set(a.x, MY_STAR, HEAD - 0.04);
          this.beat.scale.setScalar((0.35 + 0.3 * clamp(1 - cycle)) * MINE);
          this.beat.material.color.set(creak ? "#ff7948" : "#fff3c4"); this.beat.material.opacity = 0.56 + pulse * 0.44;
          for (let i = 0; i < 3; i++) {
            o.position.set(a.x + (i - 1) * 0.3, 1.73, HEAD + 0.1); o.rotation.set(-0.45, 0, 0);
            const lit = active && i < t.n && t.n !== SLIP;
            o.scale.setScalar(lit ? 0.58 : 0.42); o.updateMatrix(); this.stars.setMatrixAt(n, o.matrix);
            this.stars.setColorAt(n++, this.c.set(lit ? "#ffd15a" : "#756584").multiplyScalar(lit ? 2 : 1));
          }
        }
      }
      const caught = this.caught.has(id);
      if (id === me) this.push(pulse);
      o.position.set(a.x, id === me ? MY_STAR : 2.34, HEAD - 0.08); o.rotation.set(-0.35, 0, caught ? Math.sin(T * 21) * 0.32 : Math.sin(T * 1.4 + a.x) * 0.12);
      o.scale.setScalar((0.6 + warm * 0.55) * (1 + beat * 0.18) * (id === me ? (1.15 + pulse * 0.28) * MINE * 0.8 : 0.62) * (caught ? 1.25 : 1));
      o.updateMatrix(); this.stars.setMatrixAt(n, o.matrix);
      if (caught) this.c.set("#ff3749").multiplyScalar(2);
      else this.c.set("#5aa8ff").lerp(this.c2.set("#ffd45e"), ease(clamp(warm * 1.5 - 0.25))).multiplyScalar(0.7 + warm * 1.3 + beat * 0.9);
      this.stars.setColorAt(n++, this.c);
      // Icicles on the headboard and frost around their head.
      if (cold > 0.05) for (let i = 0; i < 9; i++) { const seed = Math.sin(i * 12.9 + 3) * 0.5 + 0.5, grow = clamp(cold * 1.7 - i * 0.08); if (grow <= 0) continue; const t = (i / 8) * Math.PI; if (i % 3 === 2) { o.position.set(a.x + (i / 8 - 0.5) * 1.1, 1.95, HEAD + 0.05); o.rotation.set(Math.PI, 0, 0); o.scale.set(0.7, grow * (0.3 + seed * 0.4), 0.7); } else { o.position.set(a.x + Math.cos(t) * 0.52, HIGH + 0.3 + Math.sin(t) * 0.28, -0.8 - Math.sin(t) * 0.4); o.rotation.set(-0.5 * Math.sin(t), 0, -Math.cos(t) * 1.15); o.scale.set(0.9, grow * (0.3 + seed * 0.4), 0.9); } o.updateMatrix(); this.ice.setMatrixAt(ice++, o.matrix); }
      this.hands(a, p, dt);
    }
    if (!this.beat.visible) this.push(0);
    this.stars.count = n; this.ice.count = ice; for (const m of [this.stars, this.ice]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }

    const [oa, ob] = this.train.userData.oval as [number, number]; this.train.children.forEach((c, i) => { const t = T * 0.55 - i * (0.62 / oa) * 1.05, x = Math.cos(t) * oa, z = 4.1 + Math.sin(t) * ob; c.position.set(x, 0, z); c.rotation.y = -Math.atan2(Math.cos(t) * ob, -Math.sin(t) * oa); });
    if ((this.breath -= dt) < 0) { this.breath = 0.5; const c = this.train.children[0].position; F.smoke(c.x, 0.7, c.z, 1, "#c9d0ee", { speed: 0.1, up: 0.5, size: 0.16, life: 1, alpha: 0.4 }); }
  }

  /** The button lights up with the ring, so that you can also play with your eyes on your thumb. */
  private push(k: number): void {
    for (const b of document.querySelectorAll<HTMLElement>(".act.one, .gh-act:first-child .round")) { b.style.outline = k > 0.05 ? `calc(${(k * 13).toFixed(1)} * var(--u)) solid #fff3c4` : ""; b.style.filter = k > 0.05 ? `brightness(${(1 + k * 0.3).toFixed(2)})` : ""; }
  }

  override camera(at: Place, self: Player | undefined, overview: boolean): Shot {
    const s = this.k.state(), w = s.r, tall = innerHeight > innerWidth, TOP = UP + TALL + 0.25;
    if (s.phase === "results") { let who: [number, number, number] | null = null; for (const [id, p] of s.players) if (p.place === 1) { const a = this.k.actor(id); if (a) who = [a.x, HIGH + 0.7, -0.4]; } const x = who?.[0] ?? 0; return this.curtain.shot(this.frame, this.seen, who, [[x * 0.7, 2.8, tall ? 10.6 : 7.8], [x * 0.9, tall ? 2.6 : 2.7, -1.5]]); }
    return (this.seen = this.bed(at, self, overview));
  }
  private bed(at: Place, self: Player | undefined, overview: boolean): Shot {
    const s = this.k.state(), w = s.r, tall = innerHeight > innerWidth, TOP = UP + TALL + 0.25, thumbs = !tall && document.body.classList.contains("touch");
    // Whoever is left, and always the door.
    let half = 0; for (const p of s.players.values()) if (p.alive && p.inGame) half = Math.max(half, Math.abs(p.x)); half = overview ? w : clamp(half + 1.05, tall ? 2.4 : 3.3, w + 0.3);
    const wide = tall ? Math.min(half, 3.5) : half, mid = clamp((self?.alive || self?.ghost ? at.x : 0) * 0.62, wide - half, half - wide), side = tall ? clamp(mid, -1.45, 1.45) : 1.45, door: [number, number, number][] = tall ? [[side, TOP, WALL]] : [[-side, TOP, WALL], [side, TOP, WALL]];
    const part: Part = overview ? openPart(0.7, true) : tall ? [-0.97, 0.97, -0.36, 0.52] : thumbs ? [-0.6, 0.58, -0.95, 0.82] : [-0.95, Math.min(0.95, openPart(0.7)[1] + 0.12), -0.92, 0.8];
    return this.frame.around([[mid - wide, HIGH, FOOT + 0.3], [mid + wide, HIGH, FOOT + 0.3], [mid - wide, 1.9, -1], [mid + wide, 1.9, -1], ...door, [mid, 0.35, FOOT + 0.45]], tall ? 0.6 : 0.5, part, s.beat === CREAK && s.phase === "playing" ? 2 : 3);
  }
  override event(f: Fx): boolean {
    const F = this.k.fx, mine = "id" in f && f.id === this.k.me;
    if (f.k === "out") {
      play("smash", mine ? 0.7 : 0.4, 1); play("ko", mine ? 0.8 : 0.4); night("snow", 1, 0.6);
      F.burst(f.x, 1.5, -0.3, 30, "#cfe8ff", { speed: 5, up: 6, size: 0.22, life: 1 }); F.dust(f.x, -0.3, 8, { color: "#eaf4ff", y: HIGH + 0.4, speed: 3, size: 0.6 });
      // They are a snowman now, at the edge of the bed.
      const g = new THREE.Group(), side = this.gone++ % 2 ? 1 : -1, k = Math.floor((this.gone - 1) / 2), w = this.k.state().r; snowman(g, side * (w - 0.75 - k * 1.05), 0, 0.72, -side * 0.35); g.position.set(0, HIGH - 0.04, -0.75); g.traverse((o) => { if (o instanceof THREE.Mesh && o.material === mat("#e8413c")) o.material = mat(this.k.color(f.id)); }); g.userData.frozen = true; this.root.add(bake(g));
      F.star(f.x, HIGH + 1, -1, 0.6, "#dff1ff", 0.1); if (mine) F.shake(0.4); return true;
    }
    if (f.k !== "do") return false;
    const a = "id" in f ? this.k.actor(f.id) : undefined, near = mine ? 1 : 0.45;
    switch (f.what) {
      case "creak": night("hinge", 0.9, 0.9 + Math.random() * 0.25); break;
      case "lie": night("hinge", 0.8, 0.9 + Math.random() * 0.25); this.lie = 0.9; break;
      case "light": night("gasp", 1); F.shake(0.12); this.look.t = 0; break;
      case "dark": night("shut", 0.7); break;
      case "caught": this.caught.add(f.id); play("boo", mine ? 1 : 0.45, 1); this.granny.angry(); this.look = { x: f.x, t: 0.9 };
        // One after the other, and you still see who it is.
        this.late.push({ t: this.queue, f: () => { F.burst(f.x, HIGH + 1.4, -0.3, 8, "#ffe08a", { speed: 3, up: 4, size: 0.16 }); if (a) { a.flash = 0.38; a.hero.act("hit"); } } }); this.queue += 0.07; if (mine) { F.shake(0.5); buzz(150); } break;
      case "feet": {
        const to = this.k.actor([...this.k.state().players].find(([, p]) => Math.abs(p.x - f.x) < 0.3)?.[0] ?? ""), from = a?.x ?? f.x; this.quilt.kick(from, f.n ? f.x : from + Math.cos(f.a) * 0.7); night("rub", near);
        if (f.n) { night("yelp", mine || to?.id === this.k.me ? 1 : 0.5, 0.85 + Math.random() * 0.4); if (to) { to.hero.act("hit"); to.flash = 0.6; if (to.id === this.k.me) { F.shake(0.3); buzz(60); } } F.burst(f.x, HIGH + 0.9, 0.7, 14, "#9fdcff", { speed: 3, up: 3.5, size: 0.17, life: 0.7 }); F.ring(f.x, 0.4, 0.9, "#bfeaff", 0.35, HIGH + 0.75); } break;
      }
      case "heave": {
        // Three good ones in a row: bigger, brighter and higher every time.
        const c = this.k.color(f.id), dir = Math.cos(f.a), x = a?.x ?? f.x; this.quilt.wave(x + dir * 0.7, 0.4, 0.5 + f.n * 0.2);
        F.ring(x + dir * 0.55, 0.35, 0.55 + f.n * 0.3, c, 0.3, HIGH + 0.78); if (mine || f.n === 3) F.burst(x + dir * 0.5, HIGH + 0.95, 0.4, 3 + f.n * 3, c, { speed: 2 + f.n, up: 3 + f.n * 0.6, size: 0.12 + f.n * 0.03, life: 0.5, kind: "stars" });
        night("coin", mine ? 0.75 : 0.12, 0.7 + f.n * 0.28); if (f.n === 3) { night("toss", near); if (mine) { F.shake(0.1); buzz(20); } } break;
      }
      case "won": { const lost = this.k.actor([...this.k.state().players].find(([, p]) => Math.abs(p.x - f.x) < 0.3)?.[0] ?? ""); night("rub", near, 0.8); night("toss", near); this.quilt.wave(f.x, 0.4, 0.5); if (lost) { lost.hero.act("hit"); lost.flash = 0.5; } F.dust(f.x, 0.3, 5, { color: "#fff1da", y: HIGH + 0.9, speed: 2.4, size: 0.3 }); if (mine || lost?.id === this.k.me) F.shake(0.18); break; }
      case "cat": night("meow", 0.6); break; case "meow": night("meow", 0.7, 1.15); break; case "purr": night("purr", f.id === this.k.me ? 0.8 : 0.3); break;
      case "storm": night("gust", 1); play("smash", 0.6, 1); F.shake(0.4); F.burst(this.winX, 2.6, WALL + 0.5, 30, "#ffffff", { speed: 5, up: 2, size: 0.16, life: 1.2 }); break;
    }
    return true;
  }
  override haunt(): [string, string] { return ["Creak", "Fake a creak at the door"]; }
  override buttons(): [string, string] { return ["Pull", "Cold feet"]; }
  override how(): [string, string] { return ["Pull the blanket, in time with your star", "Make a neighbour jump"]; }
  override ready(p: Player, b: 0 | 1): number { return b ? 1 - p.dashCd / this.k.content().blanket.main.feetPause : p.vz; }
  /** How warm somebody is, and after that how long they stayed warm. With a decimal for everybody when two of them were that close. */
  override score(p: Player): string {
    const s = this.k.state(), warm = `${Math.max(1, Math.round(p.meter * 37))}°`; if (p.alive && s.phase !== "results") return warm; let near = false; for (const p of s.players.values()) for (const q of s.players.values()) if (q !== p && q.inGame && p.inGame && Math.abs(q.score - p.score) < 1) near = true;
    return p.alive && p.place === 1 ? "last one warm" : `${near ? p.score.toFixed(1) : Math.round(p.score)}s`;
  }
  /** Your own temperature, on a phone that has no room for the list. */
  override plate(p: Player): string { const s = this.k.state(); return !p.alive || s.phase !== "playing" ? "" : p === s.players.get(this.k.me) && document.body.classList.contains("touch") && innerWidth > innerHeight ? this.score(p) : p.tag === REST && p.meter < 0.25 ? "brr" : ""; }
  override dispose(): void { this.push(0); veil(".gh-calls", false); veil(".gh-board", false); }
  override status(p?: Player): string {
    const s = this.k.state();
    if (s.phase !== "playing" || !p?.alive) return "";
    let near = false, walks = false; for (const t of s.things.values()) if (t.kind === "guest") { walks = !!t.n; near = Math.abs(t.x - p.x) < 2.4; }
    let slips = false; for (const t of s.things.values()) if (t.kind === "cover" && t.n === SLIP && this.k.state().players.get(t.owner) === p) slips = true;
    return s.beat === DARK && slips ? "Your blanket slides away! Pull!" : s.beat === CREAK ? "Creak... one more pull?" : s.beat === LIGHT ? (this.caught.has(this.k.me) ? "Caught! Lie still" : walks && !near ? "Watch the torch" : "Don't move!") : p.meter < 0.35 ? "You are freezing!" : s.timer > this.k.content().blanket.main.storm ? "The window blew open!" : s.timer < 7 ? "Tap as the ring meets your star" : "";
  }
}
