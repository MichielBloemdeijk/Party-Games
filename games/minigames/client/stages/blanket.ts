import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { software, solid } from "../../../../core/client/device.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { Lamps } from "../../../../core/client/light.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { CREAK, LEFT, LIGHT, REST, RIGHT, WIDE, YELP } from "../../rules/blanket.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, put, still } from "../shapes.ts";
import { model } from "../models.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { FOOT, HEAD, HIGH, WALL, bedroom, cat, nightView, quilt } from "./bedroom.ts";
import { Framing, openPart } from "./frame.ts";
import { moonbeams } from "./museum.ts";
import { night } from "./nightsounds.ts";
import { bake, snowman } from "./snowtown.ts";
import { Snowfall } from "./weather.ts";

/** How far from their middle a sleeper is wide, where their feet are, and how much the body goes up towards the pillow. */
const BODY = 0.6, FEET = 1.25, RISE = 0.34;
/** The bed is wide and flat: it belongs below the middle of the picture. */
const low = (p: ReturnType<typeof openPart>): ReturnType<typeof openPart> => [p[0], p[1], -0.98, p[3]];
const ease = (k: number) => k * k * (3 - 2 * k), clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** A child's bedroom at night, with one bed, and a blanket that is too small. */
export class BlanketStage extends Stage {
  override readonly fixed = true;
  // The key light is the moon. It really falls through the window.
  override readonly mood: [Mood, StudioOptions] = ["night", { look: { key: "#a9c4ff", power: 8.5, from: [0.3, 0.62, -1], sky: "#5a68cc", ground: "#7a3f5e", fill: 0.72, edge: "#a9c4ff", edgePower: 1.1, haze: undefined, stars: 0, moon: 0 }, grade: { tilt: 0.5, vignette: 0.4, bloom: 0.6 } }];
  private frame = new Framing();
  private door!: THREE.Group; private guest!: THREE.Group; private spot!: THREE.SpotLight; private flood!: THREE.PointLight; private lamp!: THREE.PointLight;
  private open = 0; private lie = 0; private wind = 0; private blown = 0; private phase = "";
  private panes: THREE.Group[] = []; private curtains: { m: THREE.Mesh; side: number }[] = []; private winX = 0; private doorX = 0; private snow!: Snowfall; private beams!: ReturnType<typeof moonbeams>;
  private cloth!: THREE.Mesh; private hem!: THREE.Mesh; private cols = 100; private rows = 24;
  private edge!: Float32Array; private edgeV!: Float32Array; private slide!: Float32Array; private side!: Float32Array; private L = 0; private R = 0;
  private stars!: THREE.InstancedMesh; private ice!: THREE.InstancedMesh; private hands!: THREE.InstancedMesh; private lamps!: Lamps;
  private o = new THREE.Object3D(); private c = new THREE.Color(); private c2 = new THREE.Color(); private breath = 0; private purr = 0;
  private kicks: { x0: number; x1: number; t: number }[] = []; private train = new THREE.Group(); private gone = 0;

  build(): void {
    const root = this.root, w = this.k.state().r, room = new THREE.Group(), light = this.k.mobile;
    const floor = new THREE.Mesh(G.plane, surface("wood", { color: "#8f6350", size: 0.42 })); floor.scale.set(w * 2 + 34, 1, 22); floor.position.z = 4; floor.receiveShadow = true; root.add(floor);
    const at = bedroom(room, w); this.doorX = at.door; this.winX = at.window;
    // Pillows, one for everybody.
    const n = Math.max(2, Math.round((w * 2 - 1.6) / WIDE)), linen = surface("fabric", { color: "#dfe4f6", second: "#cfd8f2", size: 0.05 });
    for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * WIDE, p = model(room, "pillow", [], x, HIGH + 0.3, -1.42, [1, 1.7, 1.25]); if (p) p.rotation.x = 0.5; else put(room, G.ball, linen, x, HIGH + 0.25, -1.42, [0.6, 0.3, 0.5]).rotation.x = 0.4; }
    root.add(bake(room), nightView(at.window, 11)); this.root.userData.free = room.userData.art;

    // Rails, and a train that never sleeps.
    const rails = new THREE.Group(), a = Math.min(w - 0.4, 3.6), b = 0.85;
    for (let i = 0; i < 44; i++) { const t = (i / 44) * Math.PI * 2, s = put(rails, bevel(0.5, 0.05, 0.1, 0.015), mat("#c98f5a"), Math.cos(t) * a, 0.09, 4.1 + Math.sin(t) * b); s.rotation.y = -Math.atan2(Math.sin(t) * b * a, Math.cos(t) * a * b); }
    for (const e of [-0.13, 0.13]) { const pts = Array.from({ length: 60 }, (_, i) => { const t = (i / 60) * Math.PI * 2; return new THREE.Vector3(Math.cos(t) * (a + e), 0.14, 4.1 + Math.sin(t) * (b + e)); }), g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 90, 0.022, 4, true); put(rails, g, mat("#8f98b8", { metal: 0.4, rough: 0.35 }), 0, 0, 0).userData.once = true; }
    root.add(bake(rails));
    for (let i = 0; i < 3; i++) { const c = new THREE.Group(), color = ["#d9493f", "#f0b03f", "#2f8f8c"][i]; put(c, bevel(0.5, 0.1, 0.3, 0.02), mat("#33324a"), 0, 0.24, 0); if (!i) { const k = put(c, G.tube, mat(color), 0.06, 0.4, 0, [0.13, 0.34, 0.13]); k.rotation.z = Math.PI / 2; put(c, bevel(0.2, 0.36, 0.3, 0.03), mat("#3b5fa8"), -0.16, 0.47, 0); put(c, G.tube, mat("#f0b03f"), 0.16, 0.58, 0, [0.045, 0.16, 0.045]); put(c, G.ball, mat("#ffe27a", { glow: 2.4 }), 0.25, 0.4, 0, 0.055, false); } else { put(c, bevel(0.44, 0.2, 0.28, 0.03), mat(color), 0, 0.38, 0); put(c, G.ball, mat(["#fff", "#e07a9a", "#6aa86a"][i]), -0.08, 0.5, 0, 0.11); put(c, G.ball, mat("#ffd46a"), 0.1, 0.49, 0, 0.1); } for (const x of [-0.15, 0.15]) for (const z of [-0.14, 0.14]) put(c, G.ball, mat("#f2c65a"), x, 0.2, z, [0.07, 0.07, 0.025]); this.train.add(bake(c)); }
    this.train.userData.oval = [a, b]; root.add(this.train);

    // The door, who comes through it, and the light behind them that throws their shadow over the bed.
    const dx = at.door; this.guest = new THREE.Group(); model(this.guest, "guest", [], 0, 0, 0, 1.12); if (!this.guest.children.length) { put(this.guest, G.cone, mat("#b98ad0"), 0, 0.9, 0, [0.75, 1.9, 0.6]); put(this.guest, G.ball, mat("#f3c9a5"), 0, 2, 0, 0.42); } this.guest.position.set(dx, 0, WALL - 1.4); root.add(this.guest);
    this.door = new THREE.Group(); this.door.position.set(dx - 1.1, 0, WALL - 0.02); if (!model(this.door, "door", [], 0, 0, 0, [1, 0.935, 1])) put(this.door, G.box, mat("#d9cdb8"), 1.1, 1.87, 0, [2.2, 3.74, 0.14]); root.add(this.door);
    this.spot = new THREE.SpotLight("#ffc37a", 0, 0, 0.5, 0.35, 0); this.spot.position.set(dx + 0.85, 3.3, WALL + 0.12); this.spot.angle = 0.85; this.spot.target.position.set(w * 0.1, HIGH, 0.4); this.spot.castShadow = !software; this.spot.shadow.mapSize.setScalar(light ? 512 : 1024); this.spot.shadow.camera.near = 0.25; this.spot.shadow.camera.far = 40; this.spot.shadow.bias = -0.0008; this.spot.shadow.normalBias = 0.03; this.spot.shadow.radius = 2; this.spot.shadow.autoUpdate = false;
    root.add(this.spot, this.spot.target);
    this.flood = new THREE.PointLight("#ffb866", 0, 26, 1); this.flood.position.set(dx + 2.6, 3.4, -0.6); root.add(this.flood);
    this.lamp = new THREE.PointLight("#ff9a4e", 16, 15, 1.2); this.lamp.position.set(w + 1.35, 1.95, -1); root.add(this.lamp);
    this.lamps = new Lamps(8); root.add(this.lamps.obj); this.lamps.add({ x: w + 1.55, y: 1.72, z: -1.9, color: "#ff9a4e", size: 1.7, pool: 0, power: 0.9, flicker: 0.05 });
    this.lamps.add({ x: dx, y: 0.1, z: WALL + 0.15, color: "#ffc37a", size: 1.2, pool: 1.6, power: 0 });

    // The window: two halves that blow open, and curtains.
    const trim = surface("paint", { color: "#e8e2f2", own: true }), glass = new THREE.MeshBasicMaterial({ color: "#a9c4ff", transparent: true, opacity: 0.13, depthWrite: false }); this.root.userData.glass = glass;
    for (const s of [-1, 1]) { const p = new THREE.Group(), W = at.wide - 0.08, q = new THREE.Group(); for (const [x, y, ww, h] of [[0.06, 0, 0.12, 2.66], [W - 0.06, 0, 0.12, 2.66], [W / 2, 1.27, W, 0.12], [W / 2, -1.27, W, 0.12], [W / 2, 0.1, W, 0.08]]) { const m = new THREE.Mesh(bevel(ww, h, 0.1, 0.02), trim); m.position.set(-s * x, y, 0); m.castShadow = true; q.add(m); } p.add(still(q)); const g = put(p, G.box, glass, -s * W / 2, 0, 0, [W, 2.6, 0.02], false); g.castShadow = g.receiveShadow = false; p.position.set(at.window + s * W, 2.9, WALL - 0.12); p.userData.side = s; root.add(p); this.panes.push(p); }
    const drape = surface("fabric", { color: "#c94f6a", second: "#a83a5c", size: 0.06, side: THREE.DoubleSide, own: true });
    for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(1, 1, 14, 9), m = new THREE.Mesh(g, drape); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.free = () => g.dispose(); m.position.set(at.window + s * (at.wide + 0.3), 4.55, WALL + 0.24); root.add(m); this.curtains.push({ m, side: s }); }
    const rod = put(root, puck(0.05, at.wide * 2 + 1.7, 0.01, 8), mat("#f2c65a", { rough: 0.3 }), at.window, 4.58, WALL + 0.24); rod.rotation.z = Math.PI / 2;
    this.snow = new Snowfall(light ? 120 : 340, [at.wide * 2 + 5, 4.6, 6.5], { wind: [-0.5, 2.8], size: 0.045, fall: 0.8 }); this.snow.at(at.window - 0.6, 0.4, WALL + 2.8); this.snow.power = 0; root.add(this.snow.obj);
    const out = new Snowfall(light ? 60 : 160, [6, 5, 2.4], { wind: [0.3, 0], size: 0.05 }); out.at(at.window, 0.6, WALL - 1.9); root.add(out.obj); this.beams = moonbeams([at.window], WALL + 0.35, { from: [-0.48, 1.61], low: 1.7, high: 4.1, half: at.wide * 0.9, floor: HIGH, panes: false }); root.add(this.beams);

    // The quilt.
    this.cols = Math.min(150, Math.round(w * (light ? 11 : 18))); this.rows = light ? 16 : 26;
    const grid = (rows: number) => { const g = new THREE.PlaneGeometry(1, 1, this.cols, rows); for (const k of ["position", "uv", "normal"]) (g.getAttribute(k) as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage); return g; };
    const { map, bump } = quilt(), g1 = grid(this.rows), g2 = grid(5), cloth = solid({ map, roughness: 0.95, side: THREE.DoubleSide, ...(software ? {} : { bumpMap: bump, bumpScale: 5 }) });
    this.cloth = new THREE.Mesh(g1, cloth); this.hem = new THREE.Mesh(g2, surface("fabric", { color: "#fff0d8", second: "#f3dcc0", size: 0.06, side: THREE.DoubleSide, own: true }));
    for (const m of [this.cloth, this.hem]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; root.add(m); } this.cloth.userData.free = () => { g1.dispose(); g2.dispose(); map.dispose(); bump.dispose(); cloth.dispose(); glass.dispose(); };
    this.edge = new Float32Array(this.cols + 1).fill(1.3); this.edgeV = new Float32Array(this.cols + 1); this.slide = new Float32Array(this.cols + 1); this.side = new Float32Array(this.cols + 1);

    // A star above every sleeper says how warm they are. Ice grows around whoever is cold, and hands hold the hem.
    const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const t = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.115 : 0.23; if (i) star.lineTo(Math.cos(t) * r, Math.sin(t) * r); else star.moveTo(Math.cos(t) * r, Math.sin(t) * r); }
    const sg = new THREE.ExtrudeGeometry(star, { depth: 0.07, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), many = (g: THREE.BufferGeometry, m: THREE.Material, k: number) => { const o = new THREE.InstancedMesh(g, m, k); o.frustumCulled = false; o.count = 0; o.userData.free = () => { if (g !== G.ball) g.dispose(); o.dispose(); if (m instanceof THREE.MeshBasicMaterial) m.dispose(); }; root.add(o); return o; };
    this.stars = many(sg, new THREE.MeshBasicMaterial(), 34); this.stars.setColorAt(0, this.c.set("#fff"));
    this.ice = many(new THREE.ConeGeometry(0.1, 1, 5).translate(0, 0.5, 0), mat("#bfe4ff", { rough: 0.12, clear: 0.86 }), 34 * 9);
    this.hands = many(G.ball, mat("#ffffff", { rough: 0.7 }), 70); this.hands.castShadow = true; this.hands.setColorAt(0, this.c);
  }

  override thing(t: Thing): THREE.Object3D | null { if (t.kind !== "cat") return null; const g = new THREE.Group(); const c = cat(); c.scale.setScalar(1.25); g.add(c); g.userData = { cat: c, from: t.x, turn: 0 }; return g; }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    const u = o.userData as { cat: ReturnType<typeof cat>; from: number; turn: number; was?: number }, { body, head, tail, legs } = u.cat.userData, T = this.time;
    if (t.n && !u.was) u.from = o.position.x; u.was = t.n;
    const host = this.k.state().players.get(t.target), to = host?.x ?? t.x, whole = Math.abs(to - u.from) || 1, k = t.n ? clamp(1 - Math.abs(to - o.position.x) / whole) : 1, hop = t.n ? Math.abs(Math.sin(k * Math.max(1, Math.round(whole / 1.6)) * Math.PI)) : 0;
    const lie = t.n ? 0 : clamp(t.v * 3), face = t.n ? (to < o.position.x ? Math.PI : 0) : -Math.PI / 2 + 0.5; u.turn += Math.atan2(Math.sin(face - u.turn), Math.cos(face - u.turn)) * Math.min(1, dt * 9);
    // It lies on the belly of whoever is underneath, and goes up and down with their breath.
    u.cat.position.set(0, HIGH + 0.66 + RISE * 0.9 + hop * 0.75 + (1 - lie) * 0.14 + Math.sin(T * 1.7) * 0.02 * lie, 0.12); u.cat.rotation.set(0, u.turn, 0);
    body.rotation.z = t.n ? Math.cos(k * Math.PI * 2) * 0.35 * Math.min(1, hop * 2) : 0; body.scale.set(1 + hop * 0.15, 1 - 0.12 * lie + Math.sin(T * 1.7) * 0.02, 1); legs.visible = lie < 0.5; head.rotation.set(0, Math.sin(T * 0.6) * 0.15, -0.25 * lie); head.position.y = 0.38 - 0.1 * lie;
    tail.forEach((p, i) => { p.rotation.y = lie * 0.62 + Math.sin(T * (t.n ? 9 : 1.6) - i * 0.7) * 0.22; p.rotation.z = t.n ? -0.25 : 0.02; });
    o.position.y = 0;
    if (lie > 0.9 && (this.purr -= dt) < 0) { this.purr = 1.25; night("purr", t.target === this.k.me ? 0.7 : 0.25); this.k.fx.burst(o.position.x, HIGH + 1.7, 0.2, 1, "#ff8fa8", { speed: 0.3, up: 1, size: 0.16, life: 1.2, gravity: -0.4 }); }
  }

  /** How high a sleeper is at `d` metres from their feet to their head. */
  private bodyAt(d: number): number { return 0.24 + 0.16 * Math.exp(-(((d - 0.06) / 0.2) ** 2)) + clamp(d / 1.7) * (0.3 + RISE); }
  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own, s = this.k.state(), on = s.phase === "playing", cold = clamp((0.62 - p.meter) * 1.7), toward = p.tag === LEFT ? -1 : p.tag === RIGHT ? 1 : 0, up = p.tag === YELP || s.phase === "results" ? 1 : 0;
    const go = (k: string, v: number, f: number) => (own[k] = (own[k] ?? v) + (v - (own[k] ?? v)) * Math.min(1, dt * f));
    const roll = go("roll", toward, 13), sit = go("sit", up, up ? 16 : 7), tug = toward ? Math.sin(this.time * 15 + a.x) * 0.05 : 0;
    a.own.head = [1.25 + sit * 0.5, -1.0];
    pose.aim = Math.PI / 2 + (s.phase === "results" ? 0 : -roll * 0.28 * (1 - sit)); pose.speed = 0; pose.spin = 0; pose.body = s.phase === "results" && p.place === 1 ? "cheer" : "stand";
    pose.lean = -1.12 + sit * 1.02 + (toward ? 0.1 + tug : 0); if (toward) pose.arms = "hold"; if (p.tag === YELP && p.stun > 0.1) pose.arms = "up";
    const shiver = on ? Math.sin(this.time * 58 + a.x * 9) * 0.03 * cold * cold : 0;
    a.hero.obj.position.set(a.x + roll * 0.2 + tug * 1.4 + shiver, HIGH - 0.1 - sit * 0.42, FEET - sit * 1.35 + 0.02); a.hero.obj.rotation.set(0, 0, 0); a.hero.obj.scale.setScalar(0.94);
    if (s.phase === "results") a.hero.obj.position.y = HIGH + 0.02 + (p.place === 1 ? Math.abs(Math.sin(this.time * 5)) * 0.45 : -0.4);
    if (on && cold > 0.15 && Math.random() < dt * (1 + 3 * cold)) this.k.fx.smoke(a.x + (Math.random() - 0.5) * 0.1, HIGH + 1.15 + sit * 0.6, -0.15, 1, "#dcecff", { speed: 0.25, up: 0.7, size: 0.26, life: 1.3, alpha: 0.4 });
  }
  override away(a: Actor): void { a.hero.obj.rotation.set(0, 0, 0); }
  override textAt(x: number): [number, number, number] { return [x, HIGH + 2, -0.6]; }

  /** The cloth: its upper edge hangs on springs, and the pattern moves along to whoever pulls. */
  private drape(dt: number): void {
    const s = this.k.state(), at: { x: number; v: number; pull: number; sit: number; r: number }[] = [];
    for (const t of s.things.values()) { const a = t.kind === "cover" ? this.k.actor(t.owner) : undefined, p = s.players.get(t.owner); if (a && p) at.push({ x: a.hero.obj.position.x, v: t.v, pull: p.tag === LEFT ? -1 : p.tag === RIGHT ? 1 : 0, sit: a.own.sit ?? 0, r: a.own.roll ?? 0 }); }
    if (!at.length) for (const [id, p] of s.players) { const a = this.k.actor(id); if (a && p.alive && p.inGame) at.push({ x: a.x, v: 0.75, pull: 0, sit: 0, r: 0 }); }
    this.cloth.visible = this.hem.visible = at.length > 0; if (!at.length) return;
    at.sort((x, y) => x.x - y.x);
    const N = this.cols, M = this.rows, wantL = at[0].x - WIDE * 0.62, wantR = at[at.length - 1].x + WIDE * 0.62, k = Math.min(1, dt * 7); if (!this.R || Math.abs(this.L - wantL) > 4) { this.L = wantL; this.R = wantR; } this.L += (wantL - this.L) * k; this.R += (wantR - this.R) * k;
    const mean = at.reduce((q, o) => q + o.v, 0) / at.length || 1, pos = this.cloth.geometry.getAttribute("position") as THREE.BufferAttribute, uv = this.cloth.geometry.getAttribute("uv") as THREE.BufferAttribute, hp = this.hem.geometry.getAttribute("position") as THREE.BufferAttribute, P = pos.array as Float32Array, U = uv.array as Float32Array, H = hp.array as Float32Array, step = (this.R - this.L) / N, T = this.time;
    let m = 0, total = 0; const h = Math.min(dt, 0.04);
    for (let i = 0; i <= N; i++) {
      const x = this.L + step * i; let j = 0; while (j < at.length && at[j].x <= x) j++;
      const p = at[Math.max(0, j - 1)], q = at[Math.min(at.length - 1, j)], f = p === q ? 0 : ease(clamp(((x - p.x) / (q.x - p.x) - 0.3) / 0.4)), v = p.v + (q.v - p.v) * f, pull = p.pull * (1 - f) + q.pull * f, sag = Math.sin(f * Math.PI);
      // Where the upper edge wants to be: at the chin of whoever has everything. Whoever sits up loses hold of it.
      const sit = p.sit * (1 - f) + q.sit * f, long = 0.45 + Math.min(v, 1) * 1.42 - sag * 0.12 - sit * Math.min(0.55, v * 0.8);
      this.edgeV[i] += ((long - this.edge[i]) * 170 - this.edgeV[i] * 15) * h; this.edge[i] += this.edgeV[i] * h; this.side[i] += (pull - this.side[i]) * Math.min(1, dt * 9);
      // More cloth in one place means that the pattern is closer together there.
      this.slide[i] = m; const dense = 0.62 + 0.38 * clamp(v / mean, 0.2, 2); m += dense * step; total = m;
    }
    for (let i = 0; i <= N; i++) {
      const x = this.L + step * i, long = this.edge[i], end = Math.min(i, N - i) * step, drop = end < 0.3 ? (1 - end / 0.3) ** 2 : 0, sd = this.side[i], bunch = clamp((long - 1.35) / 0.5), few = clamp((1.3 - long) / 0.8), wob = clamp(Math.abs(this.edgeV[i]) * 0.12);
      let near = 9; for (const o of at) near = Math.min(near, Math.abs(x - o.x));
      const lump = near < BODY ? (1 - (near / BODY) ** 4) ** 0.8 : 0, feet = Math.max(0, 1 - ((near - 0.17) / 0.17) ** 2), u = (this.slide[i] - total / 2 + sd * 0.12) / 3.4;
      let kick = 0; for (const o of this.kicks) { const X = o.x0 + (o.x1 - o.x0) * clamp(o.t / 0.16), d = (x - X) / 0.3; if (d * d < 1) kick = Math.max(kick, (1 - d * d) * clamp((0.5 - o.t) * 4)); }
      for (let r = 0; r <= M; r++) {
        const w = r / M, z = FOOT - 0.08 - w * long, d = FEET - z, n = (r * (N + 1) + i) * 3;
        let y = 0.09 + 0.05 * Math.sin(x * 3.1 + z * 1.7);
        if (d > -0.35) { const on = lump * ease(clamp((d + 0.35) / 0.4)); y = Math.max(y, (this.bodyAt(d) + 0.12) * on + y * (1 - on)); if (d < 0.3) y += feet * 0.13 * ease(clamp((d + 0.35) / 0.35)) * clamp((0.3 - d) * 6); }
        // Folds: lengthways where it is pushed together, slanted where somebody pulls, and across where it lies in a heap.
        const free = 1 - 0.55 * lump;
        y += free * (bunch * 0.075 * Math.sin(x * 21 + z * 2) + 0.03 * Math.sin(x * 9.5 - z * 3.1)) + Math.abs(sd) * w * 0.075 * Math.sin((x * sd * 0.8 + z) * 15 + T * 9 * Math.abs(sd)) + few * 0.12 * (0.5 + 0.5 * Math.sin(z * 17 + x * 1.3)) * free + wob * w * 0.14 * Math.sin(w * 9 - T * 22) + this.blown * 0.05 * w * Math.sin(x * 3 + z * 4 - T * 9);
        y += kick * 0.42 * Math.exp(-(((z - 0.75) / 0.34) ** 2));
        // The hem is thick, and at the sides everything hangs down.
        if (w > 0.9) y += 0.05 * ((w - 0.9) / 0.1); if (r === 0) y -= 0.28;
        const X = x + sd * w * 0.16 * (1 - lump * 0.5); P[n] = X; P[n + 1] = HIGH + y * (1 - drop) - drop * 0.24; P[n + 2] = z; const q = (r * (N + 1) + i) * 2; U[q] = u; U[q + 1] = (w * long + 0.2) / 3.4;
        if (r === M) for (let e = 0; e <= 5; e++) { const c = e / 5, l = (e * (N + 1) + i) * 3; H[l] = X; H[l + 1] = P[n + 1] + Math.sin(c * Math.PI * 0.92) * 0.085 + 0.012 + (e === 5 ? -0.02 : 0) - c * 0.27 * 0.36 * lump; H[l + 2] = z - 0.05 * Math.sin(c * Math.PI) + c * 0.3; }
      }
    }
    pos.needsUpdate = uv.needsUpdate = hp.needsUpdate = true; this.cloth.geometry.computeVertexNormals(); this.hem.geometry.computeVertexNormals();
  }
  /** Where the hem is, for hands. */
  private hemAt(x: number): [number, number] { const i = clamp(Math.round(((x - this.L) / (this.R - this.L)) * this.cols), 0, this.cols), n = (this.rows * (this.cols + 1) + i) * 3, P = (this.cloth.geometry.getAttribute("position") as THREE.BufferAttribute).array; return [P[n + 1], P[n + 2]]; }

  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), T = this.time, playing = s.phase === "playing", light = playing && s.beat === LIGHT, creak = playing && s.beat === CREAK, o = this.o, F = this.k.fx, B = this.k.content().blanket.main;
    if (s.phase !== this.phase) { this.phase = s.phase; this.gone = 0; if (s.phase !== "results") { this.edge.fill(1.3); this.frame.cut(); for (const m of [...this.root.children]) if (m.userData.frozen) { m.userData.free?.(); m.removeFromParent(); } } }
    this.lie = Math.max(0, this.lie - dt);
    // The door, with light that comes in with it.
    const want = light ? 1 : creak ? 0.13 + 0.05 * Math.sin(T * 7) : 0; this.open += (want - this.open) * Math.min(1, dt * (light ? 15 : 9));
    this.door.rotation.y = -this.open * 1.9 + (creak || this.lie > 0 ? Math.sin(T * 47) * 0.012 : 0); const lit = clamp(this.open * 1.6);
    this.spot.intensity = 13 * clamp(this.open * 5); if (this.open > 0.01) this.spot.shadow.needsUpdate = true; this.flood.intensity = 7 * lit * lit;
    this.guest.visible = this.open > 0.05; this.guest.position.set(this.doorX - 0.15 * lit, 0, WALL - 1.3 + 1.9 * lit); this.guest.rotation.y = 0.5 + Math.sin(T * 2.2) * 0.35; this.guest.rotation.z = -0.1 * lit;
    this.lamps.set(1, { x: this.doorX, y: 0.1, z: WALL + 0.15, color: "#ffc37a", size: 1.1, pool: 1.7, power: (creak || this.lie > 0 ? 1.2 : 0.16) * (1 - lit), flicker: creak ? 0.4 : 0.1 });
    // Moonlight goes away a little when the lamp in the corridor is on.
    this.lamp.intensity = 16 * (1 - 0.35 * lit) * (1 + 0.04 * Math.sin(T * 9)) * (1 - 0.45 * this.blown);

    // From the storm on, the window is open.
    this.blown += ((playing && s.timer > B.storm ? 1 : 0) - this.blown) * Math.min(1, dt * 4); this.wind = 0.16 + this.blown * (1.1 + 0.5 * Math.sin(T * 2.3)); this.snow.power = this.blown;
    for (const p of this.panes) p.rotation.y = -p.userData.side * this.blown * (1.5 + 0.16 * Math.sin(T * 5 + p.userData.side));
    for (const { m, side } of this.curtains) { const pos = m.geometry.getAttribute("position") as THREE.BufferAttribute; for (let r = 0; r <= 9; r++) for (let i = 0; i <= 14; i++) { const v = r / 9, u = i / 14, W = 0.95 + v * 0.25, blow = this.wind * v * v; pos.setXYZ(r * 15 + i, side * (0.15 - u * W) + side * blow * 0.15 * Math.sin(T * 3 + u * 3), -v * 3.35 + blow * 0.5, 0.1 * Math.sin(u * 26) * (0.7 + v * 0.5) + blow * (0.9 + 0.35 * Math.sin(T * 4.2 + v * 3 + u * 4))); } pos.needsUpdate = true; m.geometry.computeVertexNormals(); }

    for (const k of this.kicks) k.t += dt; if (this.kicks.length) this.kicks = this.kicks.filter((k) => k.t < 0.6);
    this.drape(dt);

    // Stars, ice and hands.
    let n = 0, ice = 0, hand = 0; const me = this.k.me;
    for (const [id, p] of s.players) {
      const a = this.k.actor(id); if (!a || !p.alive || !p.inGame) continue;
      const warm = s.phase === "playing" ? p.meter : 1, cold = clamp((0.62 - warm) * 1.7), beat = warm < 0.3 ? 0.5 + 0.5 * Math.sin(T * 12) : 0;
      if (n < 34) { o.position.set(a.x, 2.42, HEAD - 0.08); o.rotation.set(-0.35, 0, Math.sin(T * 1.4 + a.x) * 0.12); o.scale.setScalar((0.75 + warm * 0.75) * (1 + beat * 0.18) * (id === me ? 1.15 : 1)); o.updateMatrix(); this.stars.setMatrixAt(n, o.matrix); this.c.set("#5aa8ff").lerp(this.c2.set("#ffd45e"), ease(clamp(warm * 1.5 - 0.25))).multiplyScalar(0.7 + warm * 1.3 + beat * 0.9); this.stars.setColorAt(n++, this.c); }
      // Icicles on the headboard and frost around their head.
      if (cold > 0.05) for (let i = 0; i < 9; i++) { const seed = Math.sin(i * 12.9 + 3) * 0.5 + 0.5, grow = clamp(cold * 1.7 - i * 0.08); if (grow <= 0) continue; const t = (i / 8) * Math.PI; if (i % 3 === 2) { o.position.set(a.x + (i / 8 - 0.5) * 1.1, 1.95, HEAD + 0.05); o.rotation.set(Math.PI, 0, 0); o.scale.set(0.7, grow * (0.3 + seed * 0.4), 0.7); } else { o.position.set(a.x + Math.cos(t) * 0.52, HIGH + 0.3 + Math.sin(t) * 0.28, -0.8 - Math.sin(t) * 0.4); o.rotation.set(-0.5 * Math.sin(t), 0, -Math.cos(t) * 1.15); o.scale.set(0.9, grow * (0.3 + seed * 0.4), 0.9); } o.updateMatrix(); this.ice.setMatrixAt(ice++, o.matrix); }
      const v = p.tag, side = v === LEFT ? -1 : v === RIGHT ? 1 : 0, sit = a.own.sit ?? 0; if (sit < 0.4 && s.phase !== "results" && hand < 68) for (const k of [-1, 1]) { const x = clamp(a.x + k * 0.2 + side * 0.34 + (side ? Math.sin(T * 15 + a.x) * 0.06 : 0), this.L + 0.1, this.R - 0.1), [y, z] = this.hemAt(x); if (z > 0.9) continue; o.position.set(x, y + 0.09, z + 0.12); o.rotation.set(0.3, 0, 0); o.scale.set(0.095, 0.085, 0.125); o.updateMatrix(); this.hands.setMatrixAt(hand, o.matrix); this.hands.setColorAt(hand++, this.c.set(this.k.color(id))); }
    }
    this.stars.count = n; this.ice.count = ice; this.hands.count = hand; for (const m of [this.stars, this.ice, this.hands]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }

    const [oa, ob] = this.train.userData.oval as [number, number]; this.train.children.forEach((c, i) => { const t = T * 0.55 - i * (0.62 / oa) * 1.05, x = Math.cos(t) * oa, z = 4.1 + Math.sin(t) * ob; c.position.set(x, 0, z); c.rotation.y = -Math.atan2(Math.cos(t) * ob, -Math.sin(t) * oa); });
    if ((this.breath -= dt) < 0) { this.breath = 0.5; const c = this.train.children[0].position; F.smoke(c.x, 0.7, c.z, 1, "#c9d0ee", { speed: 0.1, up: 0.5, size: 0.16, life: 1, alpha: 0.4 }); }
  }

  override camera(at: Place, self: Player | undefined, overview: boolean): Shot {
    const s = this.k.state(), w = s.r, tall = innerHeight > innerWidth;
    let half = 0; for (const p of s.players.values()) if (p.alive && p.inGame) half = Math.max(half, Math.abs(p.x)); half = clamp(half + 1.05, 3, w + 0.3);
    if (s.phase === "results") { let x = 0; for (const [id, p] of s.players) if (p.place === 1) x = this.k.actor(id)?.x ?? 0; return this.frame.go([x * 0.8, 3.3, tall ? 9 : 7.2], [x, 1.7, -1.5], 2.6); }
    if (overview) return this.frame.shot({ x0: -w - 2.6, x1: w + 2, z0: -2.4, z1: 3, high: 2.4 }, 0.5, openPart(0.6, true), { x: 0, y: 0 }, 40);
    return this.frame.shot({ x0: -half - 0.7, x1: half, z0: -2.2, z1: 2.5, high: 1.6 }, tall ? 0.72 : 0.6, tall ? openPart(0.5) : low(openPart(0.3)), self?.alive || self?.ghost ? { x: at.x, y: 0 } : { x: 0, y: 0 }, tall ? 11.5 : 26, 3);
  }
  override event(f: Fx): boolean {
    const F = this.k.fx, mine = "id" in f && f.id === this.k.me;
    if (f.k === "out") {
      play("smash", mine ? 0.7 : 0.4, 1); play("ko", mine ? 0.8 : 0.4); night("snow", 1, 0.6);
      F.burst(f.x, 1.5, -0.3, 30, "#cfe8ff", { speed: 5, up: 6, size: 0.22, life: 1 }); F.dust(f.x, -0.3, 8, { color: "#eaf4ff", y: HIGH + 0.4, speed: 3, size: 0.6 });
      // They are a snowman now, at the edge of the bed.
      const g = new THREE.Group(), side = this.gone++ % 2 ? 1 : -1, k = Math.floor((this.gone - 1) / 2), w = this.k.state().r; snowman(g, side * (w - 0.75 - k * 1.05), 0, 0.72, -side * 0.35); g.position.set(0, HIGH - 0.04, -0.75); g.traverse((o) => { if (o instanceof THREE.Mesh && o.material === mat("#e8413c")) o.material = mat(this.k.color(f.id)); }); g.userData.frozen = true; this.root.add(bake(g));
      if (mine) F.shake(0.4); return false;
    }
    if (f.k !== "do") return false;
    const a = "id" in f ? this.k.actor(f.id) : undefined, near = mine ? 1 : 0.45;
    switch (f.what) {
      case "creak": night("hinge", 0.9, 0.9 + Math.random() * 0.25); break;
      case "lie": night("hinge", 0.8, 0.9 + Math.random() * 0.25); this.lie = 0.9; break;
      case "light": night("gasp", 1); F.shake(0.12); break;
      case "dark": night("shut", 0.7); break;
      case "caught": play("boo", mine ? 1 : 0.45, 1); F.star(f.x, HIGH + 1.7, -0.4, 1.5, "#ffe08a"); F.burst(f.x, HIGH + 1.4, -0.3, 12, "#ffe08a", { speed: 3, up: 4, size: 0.16 }); if (a) a.flash = 0.8; if (mine) { F.shake(0.5); navigator.vibrate?.(150); } break;
      case "feet": {
        const to = this.k.actor([...this.k.state().players].find(([, p]) => Math.abs(p.x - f.x) < 0.3)?.[0] ?? ""), from = a?.x ?? f.x; this.kicks.push({ x0: from, x1: f.n ? f.x : from + Math.cos(f.a) * 0.7, t: 0 }); night("rub", near);
        if (f.n) { night("yelp", mine || to?.id === this.k.me ? 1 : 0.5, 0.85 + Math.random() * 0.4); if (to) { to.hero.act("hit"); to.flash = 0.6; if (to.id === this.k.me) { F.shake(0.3); navigator.vibrate?.(60); } } F.burst(f.x, HIGH + 0.9, 0.7, 14, "#9fdcff", { speed: 3, up: 3.5, size: 0.17, life: 0.7 }); F.star(f.x, HIGH + 1.7, -0.2, 1.2, "#bfeaff"); } break;
      }
      case "cat": night("meow", 0.6); break; case "meow": night("meow", 0.7, 1.15); break; case "purr": night("purr", f.id === this.k.me ? 0.8 : 0.3); break;
      case "storm": night("gust", 1); play("smash", 0.6, 1); F.shake(0.4); F.burst(this.winX, 2.6, WALL + 0.5, 30, "#ffffff", { speed: 5, up: 2, size: 0.16, life: 1.2 }); break;
    }
    return true;
  }
  override haunt(): [string, string] { return ["Creak", "Fake a creak at the door"]; }
  override buttons(): [string, string] { return ["Pull", "Cold feet"]; }
  override how(): [string, string] { return ["Keep it pressed to pull the blanket away from the left or the right", "Your neighbour sits up straight. Best just before the door opens"]; }
  override ready(p: Player, b: 0 | 1): number { return b ? 1 - p.dashCd / this.k.content().blanket.main.feetPause : p.vz; }
  override score(p: Player): string { return p.alive ? `${Math.max(1, Math.round(p.meter * 100))}%` : "out"; }
  override plate(p: Player): string { return p.alive && p.tag === REST && p.meter < 0.25 ? "brr" : ""; }
  override status(p?: Player): string {
    const s = this.k.state();
    if (s.phase !== "playing" || !p?.alive) return "";
    return s.beat === CREAK ? "Creak... lie still!" : s.beat === LIGHT ? "Don't move!" : p.meter < 0.35 ? "You are freezing!" : s.timer > this.k.content().blanket.main.storm ? "The window blew open!" : `${Math.round(p.meter * 100)}% warm`;
  }
}
