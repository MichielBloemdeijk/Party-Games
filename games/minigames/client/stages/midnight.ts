import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { Ribbon } from "../../../../core/client/effects.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { LOOKS, Lamps } from "../../../../core/client/light.ts";
import { dice, land, trees } from "../../../../core/client/nature.ts";
import { skyline } from "../../../../core/client/sky.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { COUNTING, FLYING, SLIM, path } from "../../rules/midnight.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, put, sign, still } from "../shapes.ts";
import { model } from "../models.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { Framing, openPart } from "./frame.ts";
import { night } from "./nightsounds.ts";
import { Crowd, bake, bigtree, church, lamppost, snowhouse, snowMat, snowman, stall } from "./snowtown.ts";
import { Fireworks, Lanes, Snowfall, Tracks } from "./weather.ts";

const BRIGHT = ["#ffc63e", "#ff5a5a", "#6df08a", "#4fb0ff", "#ff7ae0", "#b88aff"];
const HAZE = "#3a3f86", pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
/** An old square in the snow, a minute before the new year. The bands on the ground show where every rocket is going to fly. */
export class MidnightStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["night", { look: { key: "#c3d0ff", power: 2.3, from: [-0.62, 0.62, -0.5], sky: "#7f8fe6", ground: "#6a4a72", fill: 1.05, haze: HAZE, hazeFrom: 30, hazeTo: 120, moon: 0.7, clouds: 0.15 }, grade: { tilt: 0.45, vignette: 0.34 } }];
  private lamps!: Lamps; private bulbs!: THREE.InstancedMesh; private tint: number[] = []; private hot: Float32Array = new Float32Array(0);
  private whole = 0; private hour!: THREE.Group; private minute!: THREE.Group;
  private crowd!: Crowd; private snow!: Snowfall; private tracks!: Tracks; private lanes!: Lanes; private fire!: Fireworks;
  private glow!: THREE.PointLight; private frame = new Framing();
  private digits!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private alarm!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private hit = new Set<number>(); private last = 0; private sky = 0; private show = 0; private puffs: [number, number, number][] = []; private puff = 0; private treeLamps = 0; private treeAt: [number, number, number, string][] = [];
  private danger = new Set<string>(); private check = 0; private c = new THREE.Color(); private late: { t: number; f: () => void }[] = []; private phase = "";

  build(): void {
    const r = this.k.state().r, root = this.root, light = this.k.mobile, rnd = dice(8), town = new THREE.Group();
    // Snow everywhere. Inside the fence it is flat, and it keeps what happened.
    const white = surface("snow", { color: "#c4d1f7", second: "#8d9fdb", relief: 1.05 });
    this.tracks = new Tracks(r + 1.2, white, light);
    root.add(land(-46, -44, 46, 26, (x, z) => { const d = Math.hypot(x, z) - r - 0.7; return d < 0 ? 0 : Math.min(1, d / 2) * (0.1 + 0.12 * Math.sin(x * 1.1 + z * 0.4) + 0.12 * Math.sin(z * 1.4 - x * 0.5)) + Math.max(0, d - 9) * 0.08; }, white, light ? 90 : 160));

    // Houses around the square, two rows deep.
    const colors = ["#c9705c", "#d9a25a", "#6f93b8", "#b86a86", "#7fa58a", "#d8c0a0", "#8d78b4"];
    const row: [number, number, number, number, number, number][] = [[-170, 6.2, 4.2, 4.4, 4, 1], [-150, 6.4, 4.4, 5.2, 4.2, 5], [-84, 6.4, 4.2, 4.8, 4, 3], [-65, 8.2, 3.8, 5.4, 4, 9], [-45, 6.6, 4.6, 4.6, 4.2, 4], [-26, 6.4, 4.2, 5.4, 4, 7], [-7, 6.4, 4.4, 4.3, 4.4, 8], [14, 6.6, 4.4, 5, 4, 2], [-193, 6.6, 4.4, 5, 4, 12]];
    row.forEach(([deg, far, w, h, d, seed], i) => { const a = (deg * Math.PI) / 180, x = Math.cos(a) * (r + far), z = Math.sin(a) * (r + far); this.puffs.push(snowhouse(town, { x, z, w, h, d, turn: Math.atan2(-x, -z) * 0.92, color: colors[i % 7], seed })); });
    for (let i = 0; i < (light ? 4 : 7); i++) { const x = -19 + i * 6.4 + rnd() * 2, z = -r - 14 - rnd() * 4; snowhouse(town, { x, z, w: 4.4, h: 5 + rnd() * 2, d: 4, turn: -x * 0.02, color: colors[(i * 3 + 1) % 7], seed: 20 + i, door: false }); }
    const face = new THREE.Group(), cx = -r * 0.6, cz = -r - 5.2, clock = church(town, cx, cz, face); this.hour = clock.hour; this.minute = clock.minute; root.add(face);

    // Lamps, the tree, shops, and what children made.
    this.lamps = new Lamps(96); root.add(this.lamps.obj);
    for (const deg of [172, 205, 238, 270, 302, 335, 368]) { const a = (deg * Math.PI) / 180, [x, y, z] = lamppost(town, Math.cos(a) * (r + 1.25), Math.sin(a) * (r + 1.25)); this.lamps.add({ x, y, z, color: "#ffb35a", size: 1.5, pool: 4.4, power: 0.95, floor: 0, flicker: 0.05 }); }
    const tx = r * 0.52, tz = -r - 3.1; this.treeAt = bigtree(town, tx, tz, 1.12);
    this.lamps.add({ x: tx, y: 5.7, z: tz, color: "#ffd98a", size: 2.6, pool: 6, power: 0.8, floor: 0 });
    this.treeAt.forEach(([x, y, z, color], i) => { const n = this.lamps.add({ x, y, z, color, size: 0.42, pool: 0, power: 1.3 }); if (!i) this.treeLamps = n; });
    for (const [x, z, t, a, b] of [[-r - 3, -r * 0.36, 1.25, "#e2493f", "#fff0dc"], [r + 3.1, -r * 0.3, -1.25, "#3f8f6a", "#fff0dc"]] as const) { const [lx, ly, lz] = stall(town, x, z, t, a, b); this.lamps.add({ x: lx, y: ly, z: lz, color: "#ffb35a", size: 1.6, pool: 3, power: 0.8, floor: 0 }); }
    snowman(town, r + 2.3, 3.4, 1.15, -0.9); snowman(town, -r - 2.6, 4.2, 0.95, 0.8); snowman(town, -r - 1.7, 5.1, 0.6, 0.6);
    const oak = surface("wood", { color: "#8a5a40", size: 0.2 });
    for (const [x, z, t] of [[-r * 0.86, r * 0.82, 0.75], [r * 0.86, r * 0.82, -0.75]]) { const b = new THREE.Group(); b.position.set(x, 0.05, z); b.rotation.y = t + Math.PI; put(b, bevel(1.9, 0.1, 0.5, 0.03), oak, 0, 0.5, 0); put(b, bevel(1.9, 0.42, 0.09, 0.03), oak, 0, 0.85, -0.26); put(b, bevel(1.96, 0.13, 0.46, 0.06), snowMat(), 0, 0.6, 0.02); for (const s of [-0.75, 0.75]) put(b, bevel(0.1, 0.5, 0.42, 0.02), mat("#2c3350"), s, 0.25, 0); town.add(b); }
    // Boxes full of rockets, for the brave.
    for (const [x, z, t] of [[r * 0.98, r * 0.42, 0.3], [-r * 1.02, r * 0.36, -0.2], [r + 1.6, 0.6, 0.9]]) { const b = new THREE.Group(); b.position.set(x * 1.09, 0, z * 1.09); b.rotation.y = t; put(b, bevel(0.9, 0.62, 0.7, 0.03), oak, 0, 0.31, 0); for (let i = 0; i < 5; i++) { const q = put(b, G.tube, mat(BRIGHT[i]), -0.3 + i * 0.15, 0.78, (i % 2) * 0.24 - 0.12, [0.07, 0.62, 0.07]); q.rotation.z = (i - 2) * 0.09; put(b, G.cone, mat("#fff0dc"), -0.3 + i * 0.15 - (i - 2) * 0.034, 1.15, (i % 2) * 0.24 - 0.12, [0.1, 0.2, 0.1]); } town.add(b); }

    // The fence: posts with snow, two ropes, and a string of lamps that jumps when a rocket hits it.
    const R = r + 0.42, posts = 30, red = mat("#d8453c"), wood = surface("wood", { color: "#7a4d3c", size: 0.16 });
    for (let i = 0; i < posts; i++) { const a = (i / posts) * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R; put(town, puck(0.095, 0.95, 0.03, 8), wood, x, 0.45, z); put(town, G.half, snowMat(), x, 0.9, z, [0.15, 0.13, 0.15]); }
    for (const y of [0.4, 0.72]) { const g = new THREE.TorusGeometry(R, 0.032, 6, 120).rotateX(Math.PI / 2), o = put(town, g, red, 0, y, 0); o.userData.once = true; }
    root.add(bake(town));
    const n = posts * 3, geo = new THREE.SphereGeometry(0.066, 8, 6), o = new THREE.Object3D(); this.bulbs = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), n); this.bulbs.frustumCulled = false; this.hot = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2; o.position.set(Math.cos(a) * R, 0.66 - Math.abs(Math.sin(((i % 3) + 0.5) / 3 * Math.PI)) * 0.13, Math.sin(a) * R); o.updateMatrix(); this.bulbs.setMatrixAt(i, o.matrix); this.tint.push(i % 5); this.bulbs.setColorAt(i, this.c.set("#fff")); }
    this.bulbs.userData.free = () => { geo.dispose(); (this.bulbs.material as THREE.Material).dispose(); this.bulbs.dispose(); }; root.add(this.bulbs);

    // People who came to watch, with room for the lamps.
    const people: { x: number; z: number; turn: number }[] = [];
    for (let i = 0; i < (light ? 18 : 34); i++) { const a = Math.PI * (1.02 + ((i + rnd() * 0.5) / (light ? 18 : 34)) * 0.96), d = r + 1.35 + (i % 2) * 0.75 + rnd() * 0.2, x = Math.cos(a) * d, z = Math.sin(a) * d; people.push({ x, z, turn: Math.atan2(-x, -z) + (rnd() - 0.5) * 0.4 }); }
    this.crowd = new Crowd(people); root.add(this.crowd.obj);
    const pines: { x: number; z: number; size: number; turn: number }[] = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + rnd() * 0.3, d = r + 13 + rnd() * 6, x = Math.cos(a) * d * 1.2, z = Math.sin(a) * d; if (z < 6) pines.push({ x, z, size: 1.2 + rnd() * 0.8, turn: i }); }
    root.add(trees("pine", pines, { dark: "#22466a", light: "#a9bce8" }, 0.5));
    root.add(skyline("mountains", { ...LOOKS.night, haze: HAZE }, { near: 80, far: 130, layers: 2, high: 17, foot: -5, color: "#4d5aa0" }));

    this.snow = new Snowfall(light ? 300 : 950, [36, 15, 34], { wind: [0.55, 0.15], size: 0.05 }); this.snow.at(0, 0, 0); root.add(this.snow.obj);
    this.lanes = new Lanes(110); root.add(this.lanes.obj);
    this.fire = new Fireworks(light ? 1100 : 2600); root.add(this.fire.obj);
    this.glow = new THREE.PointLight("#ffb35a", 0, 46, 1.1); this.glow.position.set(0, 11, -r - 2); root.add(this.glow);
    // The last seconds stand on the snow, as if somebody holds a lamp behind them. And a red ring for whoever is about to be hit.
    const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), ink = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }); this.digits = new THREE.Mesh(flat, ink); this.digits.position.set(0, 0.07, 0); this.digits.renderOrder = 3; this.digits.visible = false; this.digits.userData.free = () => { flat.dispose(); ink.dispose(); }; root.add(this.digits);
    this.alarm = new THREE.Mesh(G.flat, paint("#ff3b3b", 0)); this.alarm.position.y = 0.08; this.alarm.renderOrder = 4; root.add(this.alarm);
  }

  override thing(t: Thing): THREE.Object3D {
    const g = new THREE.Group();
    if (t.kind === "ball") { put(g, G.ball, mat("#f4f8ff", { rough: 0.9 }), 0, 0, 0, t.r); return g; }
    const c = t.owner ? this.k.color(t.owner) : "#f0f3ff", body = new THREE.Group(), stand = new THREE.Group(), k = t.r / SLIM;
    if (!model(stand, "stand", [], 0, 0, 0, k)) { for (const s of [-1, 1]) { const leg = put(stand, G.tube, mat("#6b4a35"), 0, 0.35 * k, s * 0.2 * k, [0.05 * k, 0.8 * k, 0.05 * k]); leg.rotation.x = s * 0.35; } still(stand); }
    if (!model(body, "firework", c)) {
      const tube = put(body, G.tube, mat(c), 0, 0, 0, [0.2, 0.85, 0.2]); tube.rotation.z = Math.PI / 2;
      const tip = put(body, G.cone, mat("#e8322c"), 0.65, 0, 0, [0.28, 0.45, 0.28]); tip.rotation.z = -Math.PI / 2; still(body);
    }
    body.scale.setScalar(1.55 * k); body.position.y = 0.95 * k;
    g.add(stand, body); g.userData = { body, stand, k, c, drop: 1 }; g.position.y = 0;
    return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    const F = this.k.fx;
    if (t.kind === "ball") { o.rotation.set(this.time * 9, 0, this.time * 7); F.burst(o.position.x, o.position.y, o.position.z, 1, "#eaf1ff", { speed: 0.4, up: 0.2, size: 0.1, life: 0.35 }); return; }
    if (this.show > 0 && this.show < 8.75) { o.visible = false; return; } // The winner gets the square.
    const u = o.userData as { body: THREE.Group; stand: THREE.Group; k: number; c: string; drop: number; ribbon?: Ribbon }, { body, stand, k } = u, s = this.k.state(), flying = !!t.n, soon = !flying && s.beat === COUNTING && s.clock < 1.5;
    stand.visible = !flying;
    // It falls into place, and trembles before it goes.
    u.drop = Math.max(0, u.drop - dt * 2.4); const e = u.drop, y = e > 0.35 ? (e - 0.35) * 14 : Math.sin((e / 0.35) * Math.PI) * 0.25 * k; o.position.y = flying ? 0 : y;
    const turn = t.target && !flying ? Math.sin(this.time * 30) * 0.05 : 0, shake = soon ? Math.sin(this.time * 70) * 0.05 * (1.5 - s.clock) : 0;
    body.rotation.set(flying ? this.time * 14 : turn, -t.a, shake + (flying ? 0 : 0.06), "YXZ"); stand.rotation.y = -t.a;
    const fat = soon ? 1 + 0.07 * Math.sin(this.time * 24) * (1.5 - s.clock) : 1; body.scale.set(1.55 * k * (flying ? 1.18 : 1 / fat), 1.55 * k * fat, 1.55 * k * fat);
    const bx = o.position.x - Math.cos(t.a) * 0.9 * k, bz = o.position.z - Math.sin(t.a) * 0.9 * k, h = 0.95 * k;
    if (flying) {
      F.burst(bx, h, bz, 2, pick(BRIGHT), { speed: 2, up: 1.5, size: 0.17 * k, life: 0.5 }); F.sparks(bx, h, bz, 2, "#ffd98a", { a: t.a + Math.PI, cone: 0.8, speed: 7, up: 1 });
      if (!u.ribbon) { u.ribbon = new Ribbon(u.c, 0.42 * k, 16, 1.8); this.root.add(u.ribbon.obj); o.userData.free = () => u.ribbon!.dispose(); this.tracks.mark(o.position.x, o.position.z, 0.5 * k, 0.8 * k, t.a, 0.6, true); }
      u.ribbon.add(o.position.x, h, o.position.z);
    } else if (s.beat === COUNTING && s.clock < 2.4 && s.phase === "playing" && Math.random() < dt * (soon ? 60 : 24)) { F.sparks(bx, h, bz, soon ? 2 : 1, "#ffd23e", { speed: 3, up: 1.5 }); if (soon) F.glow(bx, h, bz, 0.5 * k, "#ffb03b", 0.1, 1.3); }
  }

  override player(a: Actor, p: Player, pose: HeroPose): void {
    if (p.hold) { pose.arms = "hold"; pose.lean = 0.25; }
    const own = a.own; own.walk = (own.walk ?? 0) + (a.speed > 0.6 ? a.speed * pose.dt : 0);
    if (own.walk > 0.46) { own.walk = 0; own.foot = -(own.foot ?? 1); this.tracks.mark(a.x - Math.sin(a.aim) * 0.15 * own.foot, a.y + Math.cos(a.aim) * 0.15 * own.foot, 0.1, 0.17, a.aim, 0.95); }
    // Everybody looks up when it is twelve o'clock, and whoever is in a line of fire hunches.
    if (this.danger.has(a.id) && this.k.state().clock < 1.2) pose.lean = 0.3;
  }
  /** Who stands where a rocket is going to come. */
  private look(lines: { l: number[]; wide: number; owner: string }[]): void {
    this.danger.clear(); this.hit.clear(); const me = this.k.me;
    const S = this.k.content();
    for (const [id, p] of this.k.state().players) {
      if (!p.alive || !p.inGame) continue;
      for (const [n, { l, wide, owner }] of lines.entries()) {
        if (owner === id) continue;
        for (let i = 0; i + 3 < l.length; i += 2) { const dx = l[i + 2] - l[i], dy = l[i + 3] - l[i + 1], q = Math.max(0, Math.min(1, ((p.x - l[i]) * dx + (p.y - l[i + 1]) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(p.x - l[i] - dx * q, p.y - l[i + 1] - dy * q) < wide + S.world.main.radius) { this.danger.add(id); if (id === me) this.hit.add(n); break; } }
      }
    }
  }
  override plate(p: Player): string { const s = this.k.state(); return s.beat === COUNTING && s.phase === "playing" && s.clock < 3 && [...this.danger].some((id) => s.players.get(id) === p) ? "!" : ""; }

  /** A burst in the sky, with its light on the snow. */
  private burst(x: number, y: number, z: number, size: number, color: string, shape?: "ball" | "ring" | "willow" | "heart" | "star", many?: number, loud = 0.3): void {
    this.fire.burst(x, y, z, size, color, shape, pick(BRIGHT), many);
    this.glow.color.set(color); this.glow.position.set(x * 0.7, Math.max(6, y), z * 0.7); this.glow.intensity = Math.min(60, Math.max(this.glow.intensity, 11 * size));
    if (loud) night("far", loud, 0.85 + Math.random() * 0.4);
  }
  private after(t: number, f: () => void): void { this.late.push({ t, f }); }

  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), on = s.phase === "playing" || s.phase === "countdown", counting = s.beat === COUNTING, F = this.k.fx, M = this.k.content().midnight.main, r = s.r;
    for (const l of this.late) if ((l.t -= dt) <= 0) l.f(); if (this.late.length) this.late = this.late.filter((l) => l.t > 0);
    // The hands reach twelve at the moment that all rockets go.
    const to = on && counting ? Math.max(0, s.clock) * 0.105 : 0; this.minute.rotation.z += (to - this.minute.rotation.z) * Math.min(1, dt * 7); this.hour.rotation.z = this.minute.rotation.z / 12;

    const lines: { l: number[]; wide: number; owner: string }[] = [];
    this.lanes.clear();
    if (on && counting) for (const t of s.things.values()) {
      if (t.kind !== "rocket") continue;
      const l = path(t, r), mine = t.owner === this.k.me && !!s.players.get(this.k.me)?.alive, c = t.owner ? this.k.color(t.owner) : "#ffffff", wide = (M.size * t.r) / SLIM; const hits = this.hit.has(lines.length), red = hits && Math.sin(this.time * 14) > -0.2; lines.push({ l, wide, owner: t.owner });
      const k = hits ? 1.25 : s.phase === "countdown" ? 0.5 : s.clock < 2 ? 0.8 + 0.2 * Math.sin(this.time * 20) : 0.62; let far = 0;
      for (let i = 0; i + 3 < l.length; i += 2) { this.lanes.add(l[i], l[i + 1], l[i + 2], l[i + 3], mine ? 0.09 : wide * 0.86, red ? "#ff4238" : c, (mine ? 0.75 : k) * (1 - i * 0.12), far, s.clock < 2 ? 7 : 3, mine); far += Math.hypot(l[i + 2] - l[i], l[i + 3] - l[i + 1]); }
    }
    this.lanes.done();
    if ((this.check -= dt) < 0) { this.check = 0.1; this.look(lines); }

    // The ones that are going to hit you are red.
    const mind = this.danger.has(this.k.me) && counting && s.phase === "playing", self = this.k.actor(this.k.me), wave = (this.time * 2.2) % 1; this.alarm.visible = mind && !!self; if (self) { this.alarm.position.x = self.x; this.alarm.position.z = self.y; } this.alarm.scale.setScalar(1.7 - wave * 0.9); this.alarm.material.opacity = wave * 0.95;
    const left = Math.ceil(s.clock), show = on && counting && s.phase === "playing" && left <= 5 && left > 0;
    this.digits.visible = show;
    if (show) {
      const f = s.clock % 1; this.digits.material.map = sign(String(left), left <= 2 ? "#ff6b5e" : "#ffd25e").map; this.digits.material.opacity = Math.min(1, f * 2.5) * 0.85; this.digits.scale.setScalar(r * (0.5 + Math.max(0, f - 0.85) * 3 + (1 - f) * 0.05));
      if (left !== this.last) { night("bell", 0.32 + (5 - left) * 0.12, 1 + (5 - left) * 0.02); this.crowd.joy = Math.max(this.crowd.joy, 0.25); if (left === 2) night("hiss", 0.8); }
    }
    this.last = left;

    // The other people of the town have rockets too, and at the end they keep nothing for next year.
    if (s.phase !== this.phase) { if (s.phase === "results") { this.show = 9; night("bigbell", 1); play("win", 0.6); const w = this.winner(); for (let i = 0; i < 6; i++) this.burst(w.x * 0.6 + (i - 2.5) * 5.2, 7.5 + (i % 3) * 2.6, -r - 7 - (i % 2) * 5, 3.4 + (i % 2), BRIGHT[i], i % 3 ? "ball" : "willow", 100, i % 3 ? 0 : 0.6); } else this.show = 0; if (s.phase === "countdown") this.frame.cut(); this.phase = s.phase; }
    const party = this.show > 0; this.show = Math.max(0, this.show - dt);
    if ((this.sky -= dt) < 0) {
      const color = pick(BRIGHT);
      if (party) { this.sky = 0.1 + Math.random() * 0.12; const w = this.winner(), near = Math.random() < 0.4; this.burst(w.x * 0.5 + (Math.random() - 0.5) * (near ? 20 : 44), (near ? 6 : 8) + Math.random() * 12, -r - (near ? 2 : 10) - Math.random() * 14, 3 + Math.random() * 3.4, color, pick(["ball", "ball", "ring", "willow", "willow", "heart", "star"] as const), 90, Math.random() < 0.5 ? 0.4 : 0); }
      else { this.sky = 1.2 + Math.random() * 1.8; const x = (Math.random() - 0.5) * 36; this.burst(x, 5 + Math.random() * 6, -r - 13, 2 + Math.random() * 1.4, color, pick(["ball", "ring", "willow"] as const), 46, 0.08); }
    }
    this.glow.intensity *= Math.exp(-3.6 * dt);
    this.crowd.joy += ((party ? 1 : 0) - this.crowd.joy) * Math.min(1, dt * (party ? 6 : 0.9)); this.crowd.update(this.time, dt);
    this.tracks.update(dt, 24);
    if ((this.puff -= dt) < 0) { this.puff = 0.16; const p = pick(this.puffs); F.smoke(p[0], p[1], p[2], 1, "#8f96c8", { speed: 0.3, up: 0.9, size: 0.5, life: 2.6, alpha: 0.35 }); }

    // The lamps in the tree, and on the fence: that is a clock too. It is full at midnight.
    const timing = on && counting && s.phase === "playing"; if (timing) this.whole = Math.max(this.whole, s.clock); else this.whole = 0; const gone = timing ? 1 - Math.max(0, s.clock) / (this.whole || 1) : 0;
    const n = this.hot.length, beat = Math.floor(this.time * 2.2);
    for (let i = 0; i < n; i++) { const h = (this.hot[i] = Math.max(0, this.hot[i] - dt * 2)), lit = !timing || ((i + 0.5) / n + 0.25) % 1 < gone, k = timing ? (lit ? 2.3 : 0.28) : (i + beat) % 3 ? 1.05 : 2.1; this.c.set(h > 0.05 ? "#ffffff" : timing && lit ? (s.clock < 2 ? "#ff5a4a" : "#ffc64a") : ["#ffb84a", "#ff5f4f", "#5ad6ff", "#8dff8a", "#ff8ae0"][this.tint[i]]).multiplyScalar(k + h * 4); this.bulbs.setColorAt(i, this.c); }
    this.bulbs.instanceColor!.needsUpdate = true;
    for (let j = 0; j < 4; j++) { const i = Math.floor(Math.random() * this.treeAt.length), [x, y, z, color] = this.treeAt[i]; this.lamps.set(this.treeLamps + i, { x, y, z, color, size: 0.42, pool: 0, power: Math.random() < 0.3 ? 0.35 : 1.5 }); }
  }
  private winner(): { x: number; y: number } { for (const [id, p] of this.k.state().players) if (p.place === 1) { const a = this.k.actor(id); if (a) return a; } return { x: 0, y: 0 }; }

  override camera(at: Place, self: Player | undefined, overview: boolean): Shot {
    const s = this.k.state(), r = s.r, tall = innerHeight > innerWidth;
    // The winner below, and above that a sky full of fire.
    if (s.phase === "results") { const w = this.winner(), x = Math.max(-r, Math.min(r, w.x)), z = w.y; return this.frame.go([x * 0.92, 1.5, z + (tall ? 10 : 7.6)], [x * 0.85, tall ? 5.4 : 4.3, z - 9], 2.6); }
    const room = { x0: -r - 0.7, x1: r + 0.7, z0: -r - 0.4, z1: r + 0.5, high: 0.8, round: true };
    if (overview) return this.frame.shot({ ...room, z0: -r - 4, high: 3 }, 0.36, openPart(0.6, true), { x: 0, y: 0 }, 60);
    return this.frame.shot(room, tall ? 0.8 : 0.56, openPart(0.52), self?.alive ? at : { x: 0, y: 0 }, tall ? 22 : 34);
  }

  override event(f: Fx): boolean {
    const F = this.k.fx, mine = "id" in f && f.id === this.k.me;
    if (f.k === "out") {
      play("boom", mine ? 0.9 : 0.5); for (const c of BRIGHT) F.burst(f.x, 1, f.y, 6, c, { speed: 7, up: 9, size: 0.22, life: 1 }); this.tracks.mark(f.x, f.y, 0.9, 0.9, 0, 0.8, true);
      const color = this.k.color(f.id); this.fire.climb(f.x + Math.cos(f.a) * 3, 1, f.y + Math.sin(f.a) * 3, 6, 0.7, color); this.after(0.75, () => this.burst(f.x + Math.cos(f.a) * 3.6, 6.4, Math.min(2, f.y + Math.sin(f.a) * 3.6), 2.6, color, "ball", 110, 0.7));
      this.crowd.joy = 0.7; if (mine) F.shake(0.7); return false;
    }
    if (f.k !== "do") return false;
    const near = this.k.near(f.x, f.y), a = "id" in f ? this.k.actor(f.id) : undefined;
    switch (f.what) {
      case "midnight": night("bigbell", 0.9); night("whoosh", 1); play("dash", 0.6, 2); F.shake(0.3); this.crowd.joy = 1; for (let i = 0; i < 5; i++) this.after(0.1 + i * 0.16, () => { const x = (i - 2) * 6.4 + Math.random() * 2; this.burst(x, 5.4 + Math.random() * 1.6, -this.k.state().r - 4.6, 2.3, BRIGHT[i], i % 2 ? "ring" : "ball", 70, 0.35); }); break;
      case "bounce": { play("wall", 0.4, 0.6); F.sparks(f.x, 0.8, f.y, 8, "#ffe6a8", { speed: 5, up: 3 }); F.dust(f.x, f.y, 4, { color: "#eef4ff", speed: 3, size: 0.4 }); const n = this.hot.length, i = Math.round((((Math.atan2(f.y, f.x) / (Math.PI * 2) + 1) % 1) * n) - 0.5); for (let k = -5; k <= 5; k++) this.hot[(i + k + n) % n] = 1.2 - Math.abs(k) * 0.18; break; }
      case "bang": { const big = f.n > 0, x = f.x * 1.3, z = Math.min(1, f.y * 1.3), c = this.k.state().players.has(f.id) ? this.k.color(f.id) : pick(BRIGHT); this.fire.climb(f.x * 1.1, 1.2, z, big ? 6 : 4.6, 0.3, c); this.after(0.3, () => this.burst(x, big ? 6 : 4.4, z, big ? 4 : 1.9, c, big ? "willow" : pick(["ball", "ring", "ball", "heart", "star"] as const), big ? 150 : 56, big ? 0.8 : 0.4)); break; }
      case "nudge": play("boo", 0.5, 1.5); F.flash(f.x, f.y, 1.1, "#cfe0ff", 0.3); F.burst(f.x, 1, f.y, 10, "#cfe0ff", { speed: 4, up: 4, size: 0.18 }); break;
      case "plant": play("chip", 0.5, 0.7); this.after(0.36, () => { night("shut", 0.6); for (const t of this.k.state().things.values()) if (t.kind === "rocket") F.dust(t.x, t.y, 5, { color: "#eef4ff", speed: 2.6, size: 0.4 }); if (f.a) { F.shake(0.35); this.tracks.mark(0, 0, 1.1, 1.1, 0, 0.9); } }); break;
      case "toss": a?.hero.act("throw"); night("toss", mine ? 1 : near * 0.4, 0.9 + Math.random() * 0.3); break;
      case "snowed": a?.hero.act("hit"); if (a) a.flash = 0.7; night("snow", mine ? 1 : near * 0.8, 0.8); F.star(f.x, 1, f.y, 0.9, "#ffffff"); if (mine) { F.shake(0.25); navigator.vibrate?.(40); } break;
      case "clonk": play("wall", near * 0.7, 1.7); break;
      case "splat": night("snow", near * 0.6, 1.1 + Math.random() * 0.3); F.burst(f.x, 0.7, f.y, 12, "#f2f7ff", { speed: 3.6, up: 2.6, size: 0.17, life: 0.5 }); F.dust(f.x, f.y, 3, { color: "#eef4ff", speed: 2 }); this.tracks.mark(f.x, f.y, 0.3, 0.3, 0, 0.6); break;
    }
    return true;
  }
  override haunt(): [string, string] { return ["Nudge", "Turn a rocket at somebody"]; }
  override buttons(): [string, string] { return ["Turn", "Snowball"]; }
  override how(): [string, string] { return ["Keep it pressed next to a rocket, to point it somewhere else", "Push somebody into the way, or turn a rocket from far away"]; }
  override ready(p: Player, b: 0 | 1): number {
    const s = this.k.state(), M = this.k.content().midnight.main;
    if (b) return 1 - p.dashCd / M.ballPause;
    return s.beat === FLYING ? 0.3 : p.hold || [...s.things.values()].some((t) => t.kind === "rocket" && Math.hypot(t.x - p.x, t.y - p.y) - t.r + SLIM < M.reach) ? 1 : 0.35;
  }
  override status(p?: Player): string {
    const s = this.k.state();
    if (!p?.alive || s.phase !== "playing") return "";
    return s.beat === FLYING ? "Happy new year!" : s.timer < 6 ? "Your own rocket can't hurt you" : this.danger.has(this.k.me) && s.clock < 3 ? "Get out of the way!" : `Midnight in ${Math.ceil(s.clock)}`;
  }
  override dispose(): void { this.tracks?.dispose(); }
}
