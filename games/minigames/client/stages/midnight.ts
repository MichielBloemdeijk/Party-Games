import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { Ribbon } from "../../../../core/client/effects.ts";
import { buzz } from "../shake.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { LOOKS, Lamps } from "../../../../core/client/light.ts";
import { dice, land, trees } from "../../../../core/client/nature.ts";
import { skyline } from "../../../../core/client/sky.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { sizeOf } from "../../move.ts";
import { COUNTING, FLYING, SHOW, SLIM, TAIL, NOSE, plan, reach } from "../../rules/midnight.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, put, sign, still } from "../shapes.ts";
import { model } from "../models.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { Crowd } from "./crowd.ts";
import { Curtain } from "./curtain.ts";
import { softHit } from "./hits.ts";
import { Framing, openPart, type Part } from "./frame.ts";
import { night } from "./nightsounds.ts";
import { bake, calm, bigtree, church, lamppost, snowhouse, snowMat, snowman, stall } from "./snowtown.ts";
import { CALM, Fireworks, GIANT, HIT, Lanes, OWN, Snowfall, Tracks } from "./weather.ts";

const BRIGHT = ["#ffc63e", "#ff5a5a", "#6df08a", "#4fb0ff", "#ff7ae0", "#b88aff"];
const HAZE = "#3a3f86", pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
/** An old square in the snow, a minute before the new year. The bands on the ground show where every rocket is going to fly. */
export class MidnightStage extends Stage {
  override readonly fixed = true;
  /** The fence comes closer by itself. */
  override readonly closes = true;
  override readonly mood: [Mood, StudioOptions] = ["night", { look: { key: "#c3d0ff", power: 2.3, from: [-0.62, 0.62, -0.5], sky: "#7f8fe6", ground: "#6a4a72", fill: 1.05, haze: HAZE, hazeFrom: 30, hazeTo: 120, moon: 0.7, clouds: 0.15 }, grade: { tilt: 0.45, vignette: 0.34 } }];
  private lamps!: Lamps; private bulbs!: THREE.InstancedMesh; private tint: number[] = []; private hot: Float32Array = new Float32Array(0);
  private whole = 0; private hour!: THREE.Group; private minute!: THREE.Group;
  private crowd!: Crowd; private snow!: Snowfall; private tracks!: Tracks; private lanes!: Lanes; private fire!: Fireworks;
  private glow!: THREE.PointLight; private frame = new Framing();
  private digits!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private alarm!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private last = 0; private sky = 0; private show = 0; private puffs: [number, number, number][] = []; private puff = 0; private treeLamps = 0; private treeAt: [number, number, number, string][] = [];
  private danger = new Set<string>(); private watch: [number, number, number][] = []; private booms = new Set<object>();
  /** Where everybody stands at the end: in the snow, below a sky full of fire. */
  private curtain = new Curtain("snow", [0, 0, 1.6], 9, (x, z) => { this.k.fx.dust(x, z, 5, { color: "#eef4ff", speed: 3, size: 0.4 }); night("snow", 0.4, 0.8); }); private locked = false; private c = new THREE.Color(); private late: { t: number; f: () => void }[] = []; private phase = "";
  private fence = new THREE.Group(); private whole0 = 1; private seen: Shot | null = null; private party = false;

  build(): void {
    const r = this.k.state().r, root = this.root, light = this.k.mobile, rnd = dice(8), town = new THREE.Group();
    this.whole0 = r; this.fence = new THREE.Group(); const ring = new THREE.Group(); root.add(this.fence, this.curtain.wipe.obj);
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
    for (let i = 0; i < posts; i++) { const a = (i / posts) * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R; put(ring, puck(0.095, 0.95, 0.03, 8), wood, x, 0.45, z); put(ring, G.half, snowMat(), x, 0.9, z, [0.15, 0.13, 0.15]); }
    for (const y of [0.4, 0.72]) { const g = new THREE.TorusGeometry(R, 0.032, 6, 120).rotateX(Math.PI / 2), o = put(ring, g, red, 0, y, 0); o.userData.once = true; }
    root.add(calm(bake(town))); this.fence.add(calm(bake(ring)));
    const n = posts * 3, geo = new THREE.SphereGeometry(0.066, 8, 6), o = new THREE.Object3D(); this.bulbs = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), n); this.bulbs.frustumCulled = false; this.hot = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2; o.position.set(Math.cos(a) * R, 0.66 - Math.abs(Math.sin(((i % 3) + 0.5) / 3 * Math.PI)) * 0.13, Math.sin(a) * R); o.updateMatrix(); this.bulbs.setMatrixAt(i, o.matrix); this.tint.push(i % 5); this.bulbs.setColorAt(i, this.c.set("#fff")); }
    this.bulbs.userData.free = () => { geo.dispose(); (this.bulbs.material as THREE.Material).dispose(); this.bulbs.dispose(); }; this.fence.add(this.bulbs);

    // People who came to watch, with room for the lamps.
    const people: { x: number; z: number; turn: number }[] = [];
    for (let i = 0; i < (light ? 18 : 34); i++) { const a = Math.PI * (1.02 + ((i + rnd() * 0.5) / (light ? 18 : 34)) * 0.96), d = r + 1.35 + (i % 2) * 0.75 + rnd() * 0.2, x = Math.cos(a) * d, z = Math.sin(a) * d; people.push({ x, z, turn: Math.atan2(-x, -z) + (rnd() - 0.5) * 0.4 }); }
    this.crowd = new Crowd(people); root.add(this.crowd.obj);
    const pines: { x: number; z: number; size: number; turn: number }[] = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + rnd() * 0.3, d = r + 13 + rnd() * 6, x = Math.cos(a) * d * 1.2, z = Math.sin(a) * d; if (z < 6) pines.push({ x, z, size: 1.2 + rnd() * 0.8, turn: i }); }
    root.add(trees("pine", pines, { dark: "#22466a", light: "#a9bce8" }, 0.5));
    root.add(skyline("mountains", { ...LOOKS.night, haze: HAZE }, { near: 80, far: 130, layers: 2, high: 17, foot: -5, color: "#4d5aa0" }));

    this.snow = new Snowfall(light ? 300 : 950, [36, 15, 34], { wind: [0.55, 0.15], size: 0.05 }); this.snow.at(0, 0, 0); root.add(this.snow.obj);
    this.lanes = new Lanes(110); root.add(this.lanes.obj);
    this.fire = new Fireworks(light ? 2600 : 7000); root.add(this.fire.obj);
    this.glow = new THREE.PointLight("#ffb35a", 0, 46, 1.1); this.glow.position.set(0, 11, -r - 2); root.add(this.glow);
    // The last seconds stand on the snow, as if somebody holds a lamp behind them. And a red ring for whoever is about to be hit.
    const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), ink = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }); this.digits = new THREE.Mesh(flat, ink); this.digits.position.set(0, 0.07, 0); this.digits.renderOrder = 1; this.digits.visible = false; this.digits.userData.free = () => { flat.dispose(); ink.dispose(); }; root.add(this.digits);
    this.alarm = new THREE.Mesh(G.flat, paint("#ff3b3b", 0)); this.alarm.position.y = 0.08; this.alarm.renderOrder = 4; root.add(this.alarm);
  }

  override thing(t: Thing): THREE.Object3D {
    const g = new THREE.Group(); if (t.kind === "clock") return g;
    if (t.kind === "ball") { put(g, G.ball, mat("#f4f8ff", { rough: 0.9 }), 0, 0, 0, t.r); return g; }
    const c = t.owner ? this.k.color(t.owner) : "#f0f3ff", body = new THREE.Group(), stand = new THREE.Group(), k = t.r / SLIM;
    if (!model(stand, "stand", [], 0, 0, 0, k)) { for (const s of [-1, 1]) { const leg = put(stand, G.tube, mat("#6b4a35"), 0, 0.35 * k, s * 0.2 * k, [0.05 * k, 0.8 * k, 0.05 * k]); leg.rotation.x = s * 0.35; } still(stand); }
    if (!model(body, "firework", c)) {
      const tube = put(body, G.tube, mat(c), 0, 0, 0, [0.2, 0.85, 0.2]); tube.rotation.z = Math.PI / 2;
      const tip = put(body, G.cone, mat("#e8322c"), 0.65, 0, 0, [0.28, 0.45, 0.28]); tip.rotation.z = -Math.PI / 2; still(body);
    }
    body.scale.setScalar(1.55 * k); body.position.y = 0.95 * k; if (this.upright) stand.scale.setScalar(1.2);
    g.add(stand, body); g.userData = { body, stand, k, c, drop: 1 }; g.position.y = 0;
    return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    const F = this.k.fx; if (t.kind === "clock") return;
    if (t.kind === "ball") { o.rotation.set(this.time * 9, 0, this.time * 7); F.burst(o.position.x, o.position.y, o.position.z, 1, "#eaf1ff", { speed: 0.4, up: 0.2, size: 0.1, life: 0.35 }); return; }
    if (this.curtain.set) { o.visible = false; const left = (o.userData as { ribbon?: Ribbon }).ribbon; if (left) left.obj.visible = false; return; } // Everybody gets the square.
    const u = o.userData as { body: THREE.Group; stand: THREE.Group; k: number; c: string; drop: number; ribbon?: Ribbon }, { body, stand, k } = u, s = this.k.state(), flying = !!t.n, soon = !flying && s.beat === COUNTING && s.clock < 1.5;
    stand.visible = !flying;
    // It falls into place, and trembles before it goes.
    u.drop = Math.max(0, u.drop - dt * 2.4); const e = u.drop, y = e > 0.35 ? (e - 0.35) * 14 : Math.sin((e / 0.35) * Math.PI) * 0.25 * k; o.position.y = flying ? 0 : y;
    const turn = t.target && !flying ? Math.sin(this.time * 30) * 0.05 : 0, shake = soon ? Math.sin(this.time * 70) * 0.05 * (1.5 - s.clock) : 0;
    body.rotation.set(flying ? this.time * 14 : turn, -t.a, shake + (flying ? 0 : 0.06), "YXZ"); stand.rotation.y = -t.a;
    const fat = soon ? 1 + 0.07 * Math.sin(this.time * 24) * (1.5 - s.clock) : 1; const wide = 1.55 * k * (this.upright ? 1.2 : 1); body.scale.set(wide * (flying ? 1.18 : 1 / fat), wide * fat, wide * fat);
    const bx = o.position.x - Math.cos(t.a) * 0.9 * k, bz = o.position.z - Math.sin(t.a) * 0.9 * k, h = 0.95 * k;
    if (flying) {
      F.burst(bx, h, bz, 2, pick(BRIGHT), { speed: 2, up: 1.5, size: 0.17 * k, life: 0.5 }); F.sparks(bx, h, bz, 2, "#ffd98a", { a: t.a + Math.PI, cone: 0.8, speed: 7, up: 1 });
      if (!u.ribbon) { u.ribbon = new Ribbon(u.c, 0.42 * k, 16, 1.8); this.root.add(u.ribbon.obj); o.userData.free = () => u.ribbon!.dispose(); this.tracks.mark(o.position.x, o.position.z, 0.5 * k, 0.8 * k, t.a, 0.6, true); }
      u.ribbon.add(o.position.x, h, o.position.z);
    } else if (s.beat === COUNTING && s.clock < 2.4 && s.phase === "playing" && Math.random() < dt * (soon ? 60 : 24)) { F.sparks(bx, h, bz, soon ? 2 : 1, "#ffd23e", { speed: 3, up: 1.5 }); if (soon) F.glow(bx, h, bz, 0.5 * k, "#ffb03b", 0.1, 1.3); }
  }

  /** On a phone that stands up all of the square is in the picture, so everybody is a bit bigger there. */
  private get upright(): boolean { return innerHeight > innerWidth; }
  override player(a: Actor, p: Player, pose: HeroPose): void {
    const s = this.k.state(); if (this.curtain.stand(a, p, this.curtain.many(s), pose)) return;
    if (s.beat === SHOW && s.phase === "playing") { pose.aim = -Math.PI / 2 + Math.sin(this.time * 0.8 + a.x) * 0.25; pose.arms = "up"; pose.lean = -0.18; }
    if (this.upright) { pose.size *= 1.25; a.own.head = [2.3, 0]; }
    if (p.hold) { pose.arms = "hold"; pose.lean = 0.25; }
    const own = a.own; own.walk = (own.walk ?? 0) + (a.speed > 0.6 ? a.speed * pose.dt : 0);
    if (own.walk > 0.46) { own.walk = 0; own.foot = -(own.foot ?? 1); this.tracks.mark(a.x - Math.sin(a.aim) * 0.15 * own.foot, a.y + Math.cos(a.aim) * 0.15 * own.foot, 0.1, 0.17, a.aim, 0.95); }
    // Everybody looks up when it is twelve o'clock, and whoever is in a line of fire hunches.
    if (this.danger.has(a.id) && this.k.state().clock < 1.2) pose.lean = 0.3;
  }
  /** Check the current flight before drawing it. The nose and tail count at each end. */
  private look(l: number[], rocket: Thing): boolean {
    const content = this.k.content(), size = content.midnight.main.size, k = rocket.r / SLIM, width = size * k + sizeOf(content.world.main);
    let mine = false;
    for (const [id, p] of this.k.state().players) {
      if (!p.alive || !p.inGame || id === rocket.owner) continue;
      for (let i = 0; i + 3 < l.length; i += 2) {
        const dx = l[i + 2] - l[i], dy = l[i + 3] - l[i + 1], d = Math.hypot(dx, dy) || 1;
        const x = p.x - l[i], y = p.y - l[i + 1], along = Math.max(TAIL * k, Math.min(d + (NOSE - size * 0.6) * k, (x * dx + y * dy) / d));
        if (Math.hypot(x - dx * along / d, y - dy * along / d) <= width) {
          this.danger.add(id); if (id === this.k.me) mine = true; break;
        }
      }
    }
    return mine;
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
    const quick = s.phase === "results" ? this.curtain.real : dt; for (const l of this.late) if ((l.t -= quick) <= 0) l.f(); if (this.late.length) this.late = this.late.filter((l) => l.t > 0);
    const best = s.phase === "results" ? s.players.get(this.winner()) : undefined; this.fence.visible = !(best && (this.curtain.set || best.y > r * 0.45));
    this.fence.scale.set(r / this.whole0, 1, r / this.whole0);
    // It is a quarter past eleven. The last time that they go is twelve o'clock.
    let left12 = 0; for (const t of s.things.values()) if (t.kind === "clock") left12 = t.v - 1 + (counting ? Math.min(1, Math.max(0, s.clock) / M.count) : 0); if (s.beat === SHOW || s.phase === "results") left12 = 0;
    const to = (left12 / Math.max(1, M.strokes)) * Math.PI * 1.5; this.minute.rotation.z += (to - this.minute.rotation.z) * Math.min(1, dt * 7); this.hour.rotation.z = this.minute.rotation.z / 12;

    const locked = s.phase === "playing" && counting && s.clock <= M.lock;
    this.danger.clear();
    this.lanes.clear(); this.watch.length = 0; this.booms.clear();
    for (const t of s.things.values()) if (t.kind === "rocket") this.watch.push([t.x, t.n ? 1 : 0.9, t.y]);
    if (on && counting) {
      const all = [...s.things.values()].filter((t) => t.kind === "rocket"), alive = !!s.players.get(this.k.me)?.alive, soon = s.clock < 2, late = soon ? 1 : 0.8;
      plan(all, r).forEach((f, n) => {
        const t = all[n], l = f.l, own = alive && t.owner === this.k.me, big = t.r > SLIM * 1.3, hits = this.look(l, t), c = own ? this.k.color(t.owner) : hits || big ? (big && !hits ? "#a3122a" : "#ff2f2f") : t.owner ? this.k.color(t.owner) : "#ffffff", wide = (M.size * t.r) / SLIM;
        // What misses you is pale, what hits you is red, and your own is a dotted line.
        const kind = own ? OWN : big ? GIANT : hits ? HIT : CALM, power = own ? 0.95 : hits ? 1 : big ? 0.8 : late; let far = 0;
        for (let i = 0; i + 3 < l.length; i += 2) { this.lanes.add(l[i], l[i + 1], l[i + 2], l[i + 3], own ? 0.18 : wide, c, power * (kind === CALM || own ? Math.max(0.3, 1 - i * 0.09) : 1), far, locked ? 1 : soon ? 7 : 3, kind); far += Math.hypot(l[i + 2] - l[i], l[i + 3] - l[i + 1]); }
        // A halo around your rocket makes it easy to pick out in a crowd.
        if (own) {
          this.k.marks.ring(t.x, t.y, 1.12, "#1c2547", { width: 0.21 });
          this.k.marks.ring(t.x, t.y, 1.12, c, { width: 0.13 });
        }
        // Two that are going to meet.
        if (f.boom && !this.booms.has(f.boom)) {
          this.booms.add(f.boom); const { x, y } = f.boom; this.k.marks.spot(x, y, 0.42, "#ffd25e", 0.8);
          if (M.blast && soon) this.k.marks.ring(x, y, M.blast, "#ffad23", { alpha: locked ? 0.95 : 0.55, width: 0.12, urgent: locked ? 0.8 : 0 });
        }
      });
    }
    this.lanes.done();
    if (locked && !this.locked) {
      play("chip", 0.8, 1.4);
      for (const t of s.things.values()) if (t.kind === "rocket") F.sparks(t.x, 0.75, t.y, 5, "#ffb43c", { up: 2, speed: 3 });
    }
    this.locked = locked;

    // The ones that are going to hit you are red.
    const mind = this.danger.has(this.k.me) && counting && s.phase === "playing", self = this.k.actor(this.k.me), wave = (this.time * 2.2) % 1; this.alarm.visible = mind && !!self; if (self) { this.alarm.position.x = self.x; this.alarm.position.z = self.y; } this.alarm.scale.setScalar(1.7 - wave * 0.9); this.alarm.material.opacity = wave * 0.95;
    const left = Math.ceil(s.clock), show = on && counting && s.phase === "playing" && left <= 5 && left > 0;
    this.digits.visible = show;
    if (show) {
      const f = s.clock % 1; this.digits.material.map = sign(String(left), left <= 2 ? "#ff6b5e" : "#ffd25e").map; this.digits.material.opacity = Math.min(1, f * 2.5) * 0.6; this.digits.scale.setScalar(r * (0.5 + Math.max(0, f - 0.85) * 3 + (1 - f) * 0.05));
      if (left !== this.last) { night("bell", 0.32 + (5 - left) * 0.12, 1 + (5 - left) * 0.02); this.crowd.joy = Math.max(this.crowd.joy, 0.25); if (left === 2) night("hiss", 0.8); }
    }
    this.last = left;

    // The other people of the town have rockets too, and at the end they keep nothing for next year.
    this.curtain.wide = this.upright ? 4 : 9; const start = this.curtain.step(s.phase); this.curtain.others(s, (id) => this.k.actor(id), dt, this.k.content().world.main.size);
    if (s.phase !== this.phase) { if (s.phase === "countdown") this.frame.cut(); if (s.phase !== "results") this.show = 0; this.phase = s.phase; }
    const gala = s.phase === "playing" && s.beat === SHOW; if (gala && !this.party) this.celebrate(); this.party = gala;
    if (start) { play("win", 0.6); if (!this.show) this.show = 9; this.after(0.3, () => this.grand(0, this.upright ? 17 : 13, -22 - r * 0.3, 6, this.winner() ? this.k.color(this.winner()) : "#ffc63e")); }
    const party = this.show > 0; this.show = Math.max(0, this.show - dt);
    if (this.curtain.set && party) for (const x of [-3.6, 3.6]) { F.sparks(x * (this.upright ? 0.55 : 1), 0.3, 1.2, 2, "#ffd98a", { speed: 2.2, up: 8.5 }); if (Math.random() < dt * 9) F.glow(x * (this.upright ? 0.55 : 1), 0.5, 1.2, 1.3, "#ffb84a", 0.14, 1.2); }
    if ((this.sky -= dt) < 0) {
      const color = pick(BRIGHT);
      // The show has a plan of its own. After it they go on, big and small, close by and far away.
      if (gala) this.sky = 1;
      else if (party) { this.sky = 0.3 + Math.random() * 0.35; const x = (Math.random() - 0.5) * (this.upright ? 14 : 44), far = Math.random(); if (Math.random() < 0.55) this.grand(x, 11 + far * 10, -r - 6 - far * 14, 3.4 + Math.random() * 3, color); else this.burst(x, 6 + Math.random() * 8, -r - 5 - far * 9, 1.4 + Math.random() * 1.6, color, pick(["ring", "ball", "heart", "star"] as const), 60, 0); }
      else { this.sky = 1.2 + Math.random() * 1.8; const x = (Math.random() - 0.5) * 36; this.burst(x, 5 + Math.random() * 6, -r - 13, 2 + Math.random() * 1.4, color, pick(["ball", "ring", "willow"] as const), 46, 0.08); }
    }
    this.glow.intensity *= Math.exp(-3.6 * dt);
    this.crowd.joy += ((party ? 1 : 0) - this.crowd.joy) * Math.min(1, dt * (party ? 6 : 0.9)); if (party) this.watch.splice(0, this.watch.length, [-9, 13, -r - 14], [9, 13, -r - 14], [0, 1, 2.4]); this.crowd.update(this.time, dt, this.watch.length ? this.watch : null);
    // The children have sparklers.
    if (this.crowd.sparks.length && Math.random() < dt * 40) { const q = pick(this.crowd.sparks); F.sparks(q.x, q.y, q.z, 1, "#ffe6a0", { speed: 1.6, up: 0.6 }); if (Math.random() < 0.4) F.glow(q.x, q.y, q.z, 0.35, "#ffdc8a", 0.09, 1.2); }
    this.tracks.update(dt, 24);
    if ((this.puff -= dt) < 0) { this.puff = 0.16; const p = pick(this.puffs); F.smoke(p[0], p[1], p[2], 1, "#8f96c8", { speed: 0.3, up: 0.9, size: 0.5, life: 2.6, alpha: 0.35 }); }

    // The lamps in the tree, and on the fence: that is a clock too. It is full at midnight.
    const timing = on && counting && s.phase === "playing"; if (timing) this.whole = Math.max(this.whole, s.clock); else this.whole = 0; const gone = timing ? 1 - Math.max(0, s.clock) / (this.whole || 1) : 0;
    const n = this.hot.length, beat = Math.floor(this.time * 2.2);
    for (let i = 0; i < n; i++) { const h = (this.hot[i] = Math.max(0, this.hot[i] - dt * 2)), lit = !timing || ((i + 0.5) / n + 0.25) % 1 < gone, k = timing ? (lit ? 2.3 : 0.28) : (i + beat) % 3 ? 1.05 : 2.1; this.c.set(h > 0.05 ? "#ffffff" : timing && lit ? (s.clock < 2 ? "#ff5a4a" : "#ffc64a") : ["#ffb84a", "#ff5f4f", "#5ad6ff", "#8dff8a", "#ff8ae0"][this.tint[i]]).multiplyScalar(k + h * 4); this.bulbs.setColorAt(i, this.c); }
    this.bulbs.instanceColor!.needsUpdate = true;
    for (let j = 0; j < 4; j++) { const i = Math.floor(Math.random() * this.treeAt.length), [x, y, z, color] = this.treeAt[i]; this.lamps.set(this.treeLamps + i, { x, y, z, color, size: 0.42, pool: 0, power: Math.random() < 0.3 ? 0.35 : 1.5 }); }
  }
  /** The show: first one that climbs all alone, then three, and then everything from edge to edge, with gold that rains down behind the church. */
  private celebrate(): void {
    const r = this.k.state().r, tall = this.upright, w = tall ? 0.42 : 1, T = this.k.content().midnight.main.show / 3.6; this.show = this.k.content().midnight.main.show + 9;
    for (let i = 0; i < 6; i++) this.after(i * 0.55, () => night(i % 2 ? "bell" : "bigbell", 0.9 - i * 0.06, i % 2 ? 0.8 : 1));
    this.k.fx.shake(0.15); this.fire.climb(0, 2, -r - 9, tall ? 18 : 15, 0.62, "#ffe6b0");
    this.after(0.4 * T, () => this.grand(0, tall ? 18 : 15, -r - 9, 7, "#ffc63e"));
    const act = (t: number, x: number, y: number, far: number, size: number, c: string) => this.after(t * T, () => this.grand(x * w, tall ? y + 3 : y, -r - far, size * (tall ? 0.8 : 1), c));
    act(1.25, -12, 11, 8, 4.4, BRIGHT[1]); act(1.45, 12, 12, 8, 4.4, BRIGHT[3]); act(1.7, 0, 17, 16, 5.6, BRIGHT[4]);
    [-20, -12, -4, 5, 13, 21].forEach((x, i) => act(2.25 + Math.abs(i - 2.5) * 0.07, x, 9 + (i % 3) * 4.6, 6 + (i % 3) * 6, 3.4 + (i % 3) * 1.5, BRIGHT[(i * 2 + 1) % 6]));
    this.after(2.5 * T, () => { for (const x of [-9, 0, 9]) this.fire.burst(x * w, tall ? 20 : 16, -r - 12, 8, "#ffcf6a", "willow", "#fff0c0", this.k.mobile ? 120 : 260); this.glow.color.set("#ffcf6a"); this.glow.intensity = 90; night("far", 1, 0.6); this.k.fx.shake(0.12); });
  }
  /** The big ones light up the roofs and the snow. */
  private grand(x: number, y: number, z: number, size: number, color: string): void {
    this.fire.climb(x, 3, z, y, 0.28, color); this.after(0.22, () => { this.fire.grand(x, y, z, size, color, pick(BRIGHT), this.k.mobile ? 110 : 260); this.glow.color.set(color).lerp(this.c.set("#fff0d8"), 0.25); this.glow.position.set(x * 0.5, 9, -3); this.glow.intensity = 90; night("far", 0.75, 0.75 + Math.random() * 0.4); this.k.fx.shake(0.06); });
  }
  private winner(): string { for (const [id, p] of this.k.state().players) if (p.place === 1) return id; return ""; }

  override camera(at: Place, self: Player | undefined, overview: boolean): Shot {
    const s = this.k.state(), r = s.r, tall = innerHeight > innerWidth;
    // Everybody below, and above that a sky full of fire.
    if (s.phase === "results") { let who: [number, number, number] | null = null; for (const [id, p] of s.players) if (p.place === 1) { const a = this.k.actor(id); if (a && p.alive) who = [a.x, 0.9, a.y]; } return this.curtain.shot(this.frame, this.seen, who, [[0, 1.5, tall ? 14.6 : 9.2], [0, tall ? 5.4 : 3.5, -8]]); }
    let sum = 0, n = 0; if (s.beat === SHOW) for (const p of s.players.values()) if (p.alive) { sum += p.x; n++; } const mid = n ? (sum / n) * (tall ? 0.8 : 0.4) : 0;
    return (this.seen = s.beat === SHOW && s.phase === "playing" ? this.frame.go([mid, tall ? 7 : 5.6, r + (tall ? 15 : 10.5)], [mid * 0.4, tall ? 7.6 : 6, -r], 2.6) : this.square(at, self, overview));
  }
  private square(at: Place, self: Player | undefined, overview: boolean): Shot {
    const s = this.k.state(), r = Math.max(s.r, this.whole0 * 0.86), tall = innerHeight > innerWidth;
    const room = { x0: -r - 0.7, x1: r + 0.7, z0: -r - 0.4, z1: r + 0.5, high: 0.8, round: true };
    if (overview) return this.frame.shot({ ...room, z0: -r - 4, high: 3 }, 0.36, openPart(0.6, true), { x: 0, y: 0 }, 60);
    // All of the square, always: what hits you comes from the other side. Upright the town is above it, and the thumbs are below.
    if (tall) { const part: Part = [-0.99, 0.99, -0.5, 0.3]; return this.frame.shot({ ...room, x0: -r - 0.3, x1: r + 0.3 }, 0.88, part, { x: 0, y: 0 }, 90); }
    return this.frame.shot(room, 0.5, openPart(innerHeight < 500 ? 0.36 : 0.36), self?.alive ? at : { x: 0, y: 0 }, 34);
  }

  override event(f: Fx): boolean {
    const F = this.k.fx, mine = "id" in f && f.id === this.k.me;
    if (f.k === "out") {
      play("boom", mine ? 0.9 : 0.5); F.sparks(f.x, 0.9, f.y, 26, "#ffcf7a", { speed: 8, up: 7 }); F.smoke(f.x, 0.5, f.y, 7, "#5a5068", { speed: 3, up: 1.4, size: 0.7, life: 0.8, alpha: 0.55 }); F.ring(f.x, f.y, 2, "#ff9a4a", 0.35); this.tracks.mark(f.x, f.y, 0.9, 0.9, 0, 0.8, true);
      const color = this.k.color(f.id); this.fire.climb(f.x + Math.cos(f.a) * 3, 1, f.y + Math.sin(f.a) * 3, 6, 0.7, color); this.after(0.75, () => this.burst(f.x + Math.cos(f.a) * 3.6, 6.4, Math.min(2, f.y + Math.sin(f.a) * 3.6), 2.6, color, "ball", 110, 0.7));
      this.crowd.joy = 0.7; if (mine) F.shake(0.7); this.k.fx.star(f.x, 1.1, f.y - 0.5, 0.7, "#fff3cf", 0.08); F.burst(f.x, 0.8, f.y, 14, color, { speed: 7, up: 5, size: 0.24, life: 0.7, kind: "stars" }); return true;
    }
    if (f.k === "hit") return softHit(this.k, f);
    if (f.k !== "do") return false;
    const near = this.k.near(f.x, f.y), a = "id" in f ? this.k.actor(f.id) : undefined;
    switch (f.what) {
      case "midnight":
        // Snow kicked up by the exhaust at the instant of launch.
        for (const t of this.k.state().things.values()) if (t.kind === "rocket") {
          const k = t.r / SLIM, x = t.x - Math.cos(t.a) * k, z = t.y - Math.sin(t.a) * k;
          F.dust(x, z, 6, { color: "#f5fcff", speed: 4, size: 0.36 * k });
          F.glow(x, 0.75 * k, z, 1.4 * k, "#ffae3c", 0.18, 1.7);
        }
        night("bigbell", f.n === 1 ? 1 : 0.8, f.n === 1 ? 0.8 : 1); night("whoosh", 1); play("dash", 0.6, 2); F.shake(0.3); this.crowd.joy = 1; for (let i = 0; i < 5; i++) this.after(0.1 + i * 0.16, () => { const x = (i - 2) * 6.4 + Math.random() * 2; this.burst(x, 5.4 + Math.random() * 1.6, -this.k.state().r - 4.6, 2.3, BRIGHT[i], i % 2 ? "ring" : "ball", 70, 0.35); }); break;
      case "bounce": { play("wall", 0.4, 0.6); F.sparks(f.x, 0.8, f.y, 8, "#ffe6a8", { speed: 5, up: 3 }); F.dust(f.x, f.y, 4, { color: "#eef4ff", speed: 3, size: 0.4 }); const n = this.hot.length, i = Math.round((((Math.atan2(f.y, f.x) / (Math.PI * 2) + 1) % 1) * n) - 0.5); for (let k = -5; k <= 5; k++) this.hot[(i + k + n) % n] = 1.2 - Math.abs(k) * 0.18; break; }
      case "bang": { const big = f.n > 0, x = f.x * 1.3, z = Math.min(1, f.y * 1.3), c = this.k.state().players.has(f.id) ? this.k.color(f.id) : pick(BRIGHT); this.fire.climb(f.x * 1.1, 1.2, z, big ? 6 : 4.6, 0.3, c); this.after(0.3, () => this.burst(x, big ? 6 : 4.4, z, big ? 4 : 1.9, c, big ? "willow" : pick(["ball", "ring", "ball", "heart", "star"] as const), big ? 150 : 56, big ? 0.8 : 0.4)); break; }
      case "crash": {
        // Two in the air at once, or a small one that breaks on the giant.
        play("boom", near * (f.n ? 0.45 : 0.75), f.n ? 1.7 : 1.1); F.sparks(f.x, 1, f.y, f.n ? 12 : 26, "#ffdf9a", { speed: f.n ? 6 : 9, up: 5 }); F.glow(f.x, 1, f.y, f.n ? 1.4 : 2.4, "#ffd08a", 0.22, 1.8); F.ring(f.x, f.y, f.n ? 1.1 : this.k.content().midnight.main.blast, "#fff0c8", 0.35);
        if (!f.n) { F.smoke(f.x, 1, f.y, 5, "#8d86a8", { speed: 2, up: 2, size: 0.7, life: 0.8, alpha: 0.5 }); this.fire.burst(f.x, 1.6, f.y, 1.5, this.k.state().players.has(f.id) ? this.k.color(f.id) : pick(BRIGHT), "ring", "#ffffff", 60); this.tracks.mark(f.x, f.y, 0.8, 0.8, 0, 0.7, true); F.shake(0.12 * near); }
        const me = this.k.actor(this.k.me); if (me?.alive && Math.hypot(me.x - f.x, me.y - f.y) < this.k.content().midnight.main.blast) buzz(90); break;
      }
      case "closer": night("shut", 0.8); play("wall", 0.6, 0.6); F.shake(0.2); for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, R = this.k.state().r; F.dust(Math.cos(a) * R, Math.sin(a) * R, 2, { color: "#eef4ff", speed: 2.4, size: 0.5 }); } break;
      case "heart": night("jewel", mine ? 1 : 0.4); if (a) { F.burst(a.x, 1.6, a.y, 10, "#ff6f8a", { speed: 3, up: 4, size: 0.22 }); F.ring(a.x, a.y, 1.6, "#ff8fa8", 0.4); } break;
      case "newyear": this.crowd.joy = 1; break;
      case "nudge": play("boo", 0.5, 1.5); F.flash(f.x, f.y, 1.1, "#cfe0ff", 0.3); F.burst(f.x, 1, f.y, 10, "#cfe0ff", { speed: 4, up: 4, size: 0.18 }); break;
      case "plant": play("chip", 0.5, 0.7); this.after(0.36, () => { night("shut", 0.6); for (const t of this.k.state().things.values()) if (t.kind === "rocket") F.dust(t.x, t.y, 5, { color: "#eef4ff", speed: 2.6, size: 0.4 }); if (f.a) { F.shake(0.35); this.tracks.mark(0, 0, 1.1, 1.1, 0, 0.9); } }); break;
      case "toss": a?.hero.act("throw"); night("toss", mine ? 1 : near * 0.4, 0.9 + Math.random() * 0.3); break;
      case "snowed": a?.hero.act("hit"); if (a) a.flash = 0.7; night("snow", mine ? 1 : near * 0.8, 0.8); F.burst(f.x, 1.1, f.y, 14, "#f6faff", { speed: 4.5, up: 3, size: 0.16, life: 0.5 }); F.smoke(f.x, 1.1, f.y, 3, "#ffffff", { speed: 1.6, up: 0.6, size: 0.5, life: 0.35, alpha: 0.8 }); if (mine) { F.shake(0.25); buzz(40); } break;
      case "clonk": play("wall", near * 0.7, 1.7); break;
      case "splat": night("snow", near * 0.6, 1.1 + Math.random() * 0.3); F.burst(f.x, 0.7, f.y, 12, "#f2f7ff", { speed: 3.6, up: 2.6, size: 0.17, life: 0.5 }); F.dust(f.x, f.y, 3, { color: "#eef4ff", speed: 2 }); this.tracks.mark(f.x, f.y, 0.3, 0.3, 0, 0.6); break;
    }
    return true;
  }
  override haunt(): [string, string] { return ["Nudge", this.k.state().beat === SHOW ? "Happy new year!" : "Turn a rocket at somebody"]; }
  override buttons(): [string, string] { return ["Hold: turn", "Snowball"]; }
  override how(): [string, string] { return ["Hold to turn a rocket near you", "Throw a snowball: it pushes and turns"]; }
  override ready(p: Player, b: 0 | 1): number {
    const s = this.k.state(), M = this.k.content().midnight.main;
    if (b) return 1 - p.dashCd / M.ballPause;
    return s.beat !== COUNTING || s.clock <= M.lock ? 0 : p.hold || [...s.things.values()].some((t) => t.kind === "rocket" && reach(t, p) < M.reach) ? 1 : 0.35;
  }
  override status(p?: Player): string {
    const s = this.k.state();
    if (!p?.alive || s.phase !== "playing") return "";
    let left = 9; for (const t of s.things.values()) if (t.kind === "clock") left = t.v;
    return s.beat === SHOW ? "Happy new year!" : s.beat === FLYING ? (left > 1 ? `${left - 1} more until midnight` : "Midnight!") : this.locked ? (this.danger.has(this.k.me) ? "Dodge!" : "Aim locked!") : left === 1 && s.clock > 2.5 ? "The last one! Everything flies" : s.timer < 6 ? "Your own rocket can't hurt you" : this.danger.has(this.k.me) && s.clock < 3 ? "Get out of the way!" : s.clock < 3 ? "They go..." : "Two hits earn a heart";
  }
  override dispose(): void { this.tracks?.dispose(); }
}
