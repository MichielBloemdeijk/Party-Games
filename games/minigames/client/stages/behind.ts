import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { buzz } from "../../../../core/client/feel.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { Lamps } from "../../../../core/client/light.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { TURN, bagOf, chest, hall, rope } from "../../rules/behind.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { G, drawn, mat, paint, put } from "../shapes.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { Curtain } from "./curtain.ts";
import { softHit } from "./hits.ts";
import { Framing, openPart, type Part } from "./frame.ts";
import { Dark, exhibit, moonbeams, museum, spook, type Museum, type Spook } from "./museum.ts";
import { night } from "./nightsounds.ts";
import { bake } from "./snowtown.ts";

const WARM = "#ffb45e", COLD = "#5fd0ff", ICE = new THREE.Color(COLD), clamp = (v: number) => Math.max(0, Math.min(1, v));
const bubbles = new Map<string, THREE.SpriteMaterial>();
/** "Behind you!", in the colour of whoever shouts it. */
function bubble(color: string): THREE.SpriteMaterial {
  let m = bubbles.get(color); if (m) return m;
  const map = drawn(512, (c, s) => { c.translate(0, s * 0.3); c.fillStyle = "#1b1430"; c.strokeStyle = "#1b1430"; c.lineJoin = "round"; const shape = () => { c.beginPath(); c.roundRect(22, 10, s - 44, 132, 44); c.moveTo(s / 2 - 34, 134); c.lineTo(s / 2, 196); c.lineTo(s / 2 + 34, 134); }; shape(); c.lineWidth = 26; c.stroke(); c.fillStyle = "#fffdf4"; shape(); c.fill(); c.fillStyle = color; c.fillRect(54, 118, s - 108, 9); c.font = "900 66px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#1b1430"; c.fillText("Behind you!", s / 2, 72, s - 90); });
  bubbles.set(color, (m = new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false }))); return m;
}
let mark: THREE.SpriteMaterial | null = null;

/** A museum at night. Everybody carries a lantern and picks up gold. Your own ghost is only drawn when it caught you, or when you caught it. */
export class BehindStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["night", { look: { key: "#b9ccff", power: 4.6, from: [0.34, 0.86, -1], sky: "#8f8ae0", ground: "#6a4a62", fill: 1.35, edge: "#a9d4ff", edgePower: 2.4, haze: undefined, stars: 0, moon: 0, low: "#0c0a18", horizon: "#141028", mid: "#120e24", top: "#0a0818" }, grade: { tilt: 0.35, vignette: 0.42, bloom: 0.75 } }];
  override readonly together = false;
  private place!: Museum; private dark!: Dark; private lamps!: Lamps; private moon!: ReturnType<typeof moonbeams>; private own!: THREE.PointLight; private warm!: THREE.PointLight; private cord!: THREE.Object3D; private slack = 0; private seen: Shot | null = null; private bolt = 0; private blink = 0; private frame = new Framing();
  private pulse!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private beat = 0; private giggled = false;
  private flames!: THREE.InstancedMesh; private pupils!: THREE.InstancedMesh; private coins!: THREE.InstancedMesh; private gems!: THREE.InstancedMesh; private bags!: THREE.InstancedMesh;
  private nCoin = 0; private nGem = 0; private stones: { t: Thing; o: THREE.Object3D }[] = []; private o = new THREE.Object3D(); private c = new THREE.Color();
  private lit = 1; private late = false; private storm = 5; private eyes = { x: 0, z: 0 }; private box: { o: THREE.Object3D; lid: THREE.Object3D; heap: THREE.Object3D; open: number; full: number } | null = null; private curtain = new Curtain("drape", [0, 0, 0], 9, (x, z) => this.k.fx.dust(x, z, 4, { color: "#ffe9b0", speed: 2.6, size: 0.35 }));
  /** Coins on the short hop from a player's hand to the chest, drawn with the floor coins. */
  private paid: { x: number; z: number; age: number; last: boolean }[] = [];
  private streak = 0; private last = -9; private scare = 0; private phase = "";

  build(): void {
    const { hx, hy } = hall(this.k.state().r), root = this.root;
    this.place = museum(root, hx, hy); root.userData.free = () => this.place.free();
    this.dark = new Dark(-hy - 0.5); root.add(this.dark.obj); this.moon = moonbeams(this.place.windows, -hy - 0.5); root.add(this.moon);
    this.lamps = new Lamps(80); root.add(this.lamps.obj); for (let i = 0; i < 78; i++) this.lamps.add({ x: 0, y: -99, z: 0, color: WARM, power: 0 });
    this.own = new THREE.PointLight(WARM, 0, 9, 1.3); this.warm = new THREE.PointLight("#ff9a4a", 14, 15, 1.2); this.warm.position.set(0, 1.5, -hy + 1.1); root.add(this.own, this.warm, this.curtain.wipe.obj);
    // The rope around the chest. It lies on the floor while somebody has a turn.
    { const c = chest(this.k.state().r), R = rope(this.k.state().r), posts = new THREE.Group(), cords = new THREE.Group(), gold = mat("#e2ac45", { rough: 0.35 }), red = mat("#b8304a", { rough: 0.8 }), n = 7, at = (i: number) => { const a = -0.5 + (i / n) * (Math.PI + 1); return [c.x + Math.cos(a) * R, c.y + Math.sin(a) * R]; };
      for (let i = 0; i <= n; i++) { const [x, z] = at(i); put(posts, puck(0.17, 0.06, 0.02, 12), gold, x, 0.09, z); put(posts, puck(0.04, 0.62, 0.01, 8), gold, x, 0.4, z); put(posts, G.ball, gold, x, 0.75, z, 0.08); if (i < n) { const [X, Z] = at(i + 1), pts = Array.from({ length: 7 }, (_, k) => new THREE.Vector3(x + (k / 6) * (X - x), 0.68 - Math.sin((k / 6) * Math.PI) * 0.17, z + (k / 6) * (Z - z))); put(cords, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.04, 6), red, 0, 0, 0).userData.once = true; } }
      root.add(bake(posts)); this.cord = bake(cords); root.add(this.cord); }
    this.pulse = new THREE.Mesh(G.flat, paint("#ff4a5e", 0)); this.pulse.position.y = 0.07; this.pulse.renderOrder = 6; root.add(this.pulse);
    const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number, free = true) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.count = 0; o.userData.free = () => { if (free) g.dispose(); if (m instanceof THREE.MeshBasicMaterial) m.dispose(); o.dispose(); }; root.add(o); return o; };
    this.flames = many(new THREE.LatheGeometry([[0, 0], [0.055, 0.05], [0.06, 0.1], [0.035, 0.2], [0, 0.32]].map(([x, y]) => new THREE.Vector2(x, y)), 8), new THREE.MeshBasicMaterial(), 80); this.flames.setColorAt(0, this.c.set("#fff")); this.flames.renderOrder = 5; (this.flames.material as THREE.Material).transparent = true;
    this.pupils = many(G.ball, mat("#140c14", { rough: 0.2 }), 8, false); this.pupils.count = this.place.paintings.length * 2;
    // Coins stand up and turn. A jewel is hard to miss.
    const coin = new THREE.LatheGeometry([[0, 0.04], [0.19, 0.04], [0.2, 0.065], [0.27, 0.065], [0.29, 0.045], [0.29, -0.045], [0.27, -0.065], [0.2, -0.065], [0.19, -0.04], [0, -0.04]].map(([x, y]) => new THREE.Vector2(x, y)), 22).rotateX(Math.PI / 2);
    this.coins = many(coin, new THREE.MeshStandardMaterial({ color: "#ffd84a", emissive: "#ffb01e", emissiveIntensity: 0.8, metalness: 0.45, roughness: 0.28, transparent: true }), 90); this.coins.castShadow = true; this.coins.renderOrder = 5; const free = this.coins.userData.free; this.coins.userData.free = () => { free(); (this.coins.material as THREE.Material).dispose(); };
    this.gems = many(new THREE.CylinderGeometry(0.3, 0.46, 0.2, 7, 1).translate(0, 0.35, 0), new THREE.MeshStandardMaterial({ flatShading: true, emissive: "#ff2fc0", emissiveIntensity: 0.55, roughness: 0.12, transparent: true }), 16); const gone = this.gems.userData.free; this.gems.userData.free = () => { gone(); (this.gems.material as THREE.Material).dispose(); }; this.gems.renderOrder = 5; this.gems.setColorAt(0, this.c);
    this.bags = many(new THREE.SphereGeometry(0.3, 14, 10), new THREE.MeshStandardMaterial({ color: "#b98a4e", roughness: 0.95 }), 34); this.bags.castShadow = true;
  }

  // ---------------------------------------------------------------- things

  override thing(t: Thing): THREE.Object3D {
    if (t.kind === "stone") { const g = exhibit(t.n); g.scale.setScalar(t.n ? 1.06 : 0.92); if (!t.n) g.scale.y = 0.72; return g; }
    if (t.kind === "ghost") { const ids = [...this.k.state().players.keys()], g = spook(Math.max(0, ids.indexOf(t.owner)), this.k.color(t.owner)); return g; }
    if (t.kind === "chest") return this.chest();
    if (t.kind === "call") { const g = new THREE.Group(), s = new THREE.Sprite(bubble(this.k.color(t.owner))), m = new THREE.Sprite((mark ??= new THREE.SpriteMaterial({ map: drawn(128, (c, s) => { c.font = `900 ${s * 0.95}px system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 22; c.strokeStyle = "#1b1430"; c.lineJoin = "round"; c.strokeText("!", s / 2, s / 2); c.fillStyle = "#ffd23e"; c.fillText("!", s / 2, s / 2); }), depthTest: false, transparent: true, toneMapped: false }))); s.renderOrder = m.renderOrder = 9; g.add(s, m); g.userData = { s, m, t: 0 }; return g; }
    return new THREE.Group();
  }
  /** A big old chest, open, with what everybody brought. */
  private chest(): THREE.Object3D {
    const g = new THREE.Group(), base = new THREE.Group(), top = new THREE.Group(), lid = new THREE.Group(), wood = surface("wood", { color: "#8a4f33", size: 0.26 }), gold = mat("#e2ac45", { rough: 0.35 }), dark = mat("#2a1a20");
    for (const z of [-0.36, 0.36]) put(base, bevel(1.5, 0.66, 0.1, 0.03), wood, 0, 0.37, z); for (const x of [-0.7, 0.7]) put(base, bevel(0.1, 0.66, 0.8, 0.03), wood, x, 0.37, 0); put(base, G.box, dark, 0, 0.1, 0, [1.4, 0.1, 0.7]);
    for (const x of [-0.72, -0.25, 0.25, 0.72]) put(base, bevel(0.13, 0.72, 0.86, 0.03), Math.abs(x) > 0.5 ? gold : dark, x, 0.36, 0).visible = Math.abs(x) > 0.5; put(base, bevel(1.58, 0.09, 0.13, 0.02), gold, 0, 0.7, 0.37); put(base, bevel(0.3, 0.34, 0.08, 0.04), gold, 0, 0.55, 0.42); put(base, G.ball, dark, 0, 0.55, 0.47, [0.05, 0.07, 0.03]);
    const arch = new THREE.CylinderGeometry(0.42, 0.42, 1.5, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2); put(top, arch, wood, 0, 0, 0.42, [1, 0.8, 1]).userData.once = true; for (const x of [-0.72, 0.72]) { const b = new THREE.CylinderGeometry(0.45, 0.45, 0.14, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2); put(top, b, gold, x, 0, 0.42, [1, 0.8, 1]).userData.once = true; }
    lid.position.set(0, 0.72, -0.4); lid.add(bake(top)); const heap = new THREE.Group(), pile = new THREE.Group(), shine = mat("#ffd24a", { glow: 0.5, rough: 0.3 }); put(pile, G.ball, shine, 0, 0, 0, [0.66, 0.3, 0.34]); for (let i = 0; i < 16; i++) { const a = i * 2.4, r = Math.sqrt(i / 16), c = put(pile, puck(0.13, 0.05, 0.015, 12), shine, Math.cos(a) * r * 0.56, 0.3 * Math.sqrt(1 - r * r * 0.9), Math.sin(a) * r * 0.28); c.rotation.set(Math.sin(i * 5) * 0.7, 0, Math.cos(i * 3) * 0.7); } heap.add(bake(pile)); heap.position.y = 0.4;
    g.add(bake(base), lid, heap); this.box = { o: g, lid, heap, open: 0, full: 0 }; return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    // At the end nothing stands or lies in front of the winner.
    if (this.curtain.set && (t.kind === "stone" || t.kind === "gold")) { o.visible = false; return; }
    if (t.kind === "stone") o.visible = true;
    if (t.kind === "chest") {
      const s = this.k.state(), q = this.box, who = s.players.get(t.target); if (!q) return; o.rotation.set(0, 0, 0); let all = 0; for (const p of s.players.values()) all += p.score;
      q.open += ((who || s.phase === "results" ? 1 : 0.55) - q.open) * Math.min(1, dt * 9); q.full += (Math.min(1, all / 60) - q.full) * Math.min(1, dt * 3); q.lid.rotation.x = -q.open * 1.75; q.heap.scale.set(1, 0.35 + q.full * 1.15, 1); q.heap.position.y = 0.34 + q.full * 0.26;
      const near = rope(s.r), x = t.x, z = t.y; this.dark.add(x, 0.7, z + 0.3, 2.6, this.late ? "#8dffb0" : "#ffd98a", 0.7); if (s.phase !== "playing") return;
      // The line on the floor below the rope: gold while it is free, and in the colour of whoever has a turn.
      const mine = s.players.get(this.k.me), want = !!mine?.alive && bagOf(mine) > 0; this.k.marks.ring(x, z, near + (want && !who ? 0.12 * Math.sin(this.time * 6) : 0), who ? this.k.color(t.target) : "#ffd25e", { width: want || who ? 0.13 : 0.06, alpha: want || who ? 0.95 : 0.45, urgent: who ? 0.6 : 0 });
      return;
    }
    const T = this.time, s = this.k.state();
    if (t.kind === "gold") {
      const q = this.o, p = o.position;
      if (t.r > 0.45) { this.dark.add(p.x, 0.8, p.z, 2.3, "#ff9af0", 0.7); if (this.nGem < 8) { q.position.set(p.x, 0.35 + Math.sin(T * 3) * 0.12 + p.y, p.z); q.rotation.set(0.12, T * 1.6, 0); q.scale.setScalar(1.05 + Math.sin(T * 6) * 0.05); q.updateMatrix(); this.gems.setMatrixAt(this.nGem * 2, q.matrix); q.position.y -= 0.17 * 1.05; q.rotation.set(0.12 + Math.PI, -T * 1.6, 0, "XYZ"); q.position.y += 0.7; q.scale.set(1.05, 1.5, 1.05); q.updateMatrix(); this.gems.setMatrixAt(this.nGem * 2 + 1, q.matrix); this.nGem++; if (Math.random() < dt * 5) this.k.fx.sparks(p.x, 0.9, p.z, 1, "#ffb0f4", { speed: 2, up: 2 }); } return; }
      if (this.nCoin < 90) { const big = t.v > 1 ? 1.25 : 1; q.position.set(p.x, 0.42 * big + p.y + Math.sin(T * 3.2 + p.x) * 0.06, p.z); q.rotation.set(0, Math.sin(T * 2.2 + p.x * 2 + p.z) * 1.1, p.y > 0.05 ? T * 14 : 0); q.scale.setScalar(big); q.updateMatrix(); this.coins.setMatrixAt(this.nCoin++, q.matrix); }
      return;
    }
    if (t.kind === "stone") {
      if (!this.stones.some((q) => q.o === o)) { this.stones = this.stones.filter((q) => q.o.parent); this.stones.push({ t, o }); }
      const part = o.userData.part as THREE.Object3D | undefined; if (!part) return;
      if (t.n === 0) { const j = part.userData.jaw as THREE.Object3D, w = (T * 0.23) % 1; j.rotation.z = -(w > 0.86 ? Math.abs(Math.sin((w - 0.86) * 45)) * 0.3 : 0.12 + Math.sin(T * 1.1) * 0.06); part.rotation.y = -0.5 + Math.sin(T * 0.35) * 0.16; }
      if (t.n === 2) { const a = Math.atan2(this.eyes.x - t.x, this.eyes.z - t.y); part.rotation.y += Math.atan2(Math.sin(a - part.rotation.y), Math.cos(a - part.rotation.y)) * Math.min(1, dt * 2.5); }
      if (t.n === 4) part.position.y = 1.46 + Math.sin(T * 1.4) * 0.04;
      return;
    }
    if (t.kind === "call") {
      const from = this.k.actor(t.owner), to = this.k.actor(t.target), u = o.userData as { s: THREE.Sprite; m: THREE.Sprite; t: number }; u.t += dt; if (!from || !to || s.phase === "results") { o.visible = false; return; }
      const k = Math.min(1, u.t * 7), pop = k < 1 ? k * 1.25 : 1 + Math.max(0, 0.25 - (u.t - 0.14) * 2), me = t.target === this.k.me; o.position.set(0, 0, 0); const loud = me || t.owner === this.k.me; u.s.position.set(from.x, 2.75, from.y); u.s.visible = loud || u.t < 0.9; u.s.scale.setScalar((loud ? 2.8 : 1.5) * pop); u.m.position.set(to.x + 0.5, 2.05 + Math.abs(Math.sin(T * 9)) * 0.2, to.y); u.m.scale.setScalar(me ? 1.1 : 0.7); return;
    }
    if (t.kind !== "ghost") return;
    // A spectator mustn't give away a ghost that its owner can't see.
    if (this.k.watch && !t.n && s.phase !== "results") { o.visible = false; return; }
    const me = s.players.get(this.k.me), mine = t.owner === this.k.me, hidden = mine && !!me?.alive && !t.n && s.phase === "playing" && this.scare <= 0, owner = this.k.actor(t.owner), d = owner ? Math.hypot(owner.x - t.x, owner.y - t.y) : 9, u = o.userData as Spook & { all: THREE.Material[]; seen?: number };
    if (this.curtain.set && owner) { const n = [...s.players.keys()].indexOf(t.owner), many = Math.max(1, s.players.size), a = T * 1.1 + (n / many) * Math.PI * 2, wide = this.upright ? 2.4 : 4.6; o.position.set(Math.cos(a) * wide, 3.3 + Math.sin(a) * 0.75 + Math.sin(T * 3 + n) * 0.12, -hall(s.r).hy + 0.75 + Math.sin(a) * 0.35); u.body.rotation.y = -Math.PI / 2 + Math.sin(T * 5 + n) * 0.6; u.body.rotation.z = Math.sin(T * 6 + n * 2) * 0.25; }
    // The whole game: you do not get to see your own.
    u.seen = (u.seen ?? 0) + ((hidden ? 0 : t.n ? 0.8 : 1) - (u.seen ?? 0)) * Math.min(1, dt * (hidden ? 12 : 9)); o.visible = u.seen > 0.02; if (!o.visible) return;
    const mean = s.phase === "playing" && !t.n && !!t.v && d < 6 && !!owner?.alive, near = mean ? clamp(1 - (d - 1) / 5) : 0, bob = Math.sin(T * 2.6 + t.x);
    let over = 0; if (s.phase === "playing") for (const [id] of s.players) { const q = this.k.actor(id); if (q && q.alive) over = Math.max(over, clamp(1.4 - Math.abs(q.x - t.x)) * clamp(1.2 - Math.abs(t.y - q.y - 1) * 0.7)); }
    // You can always see somebody through a ghost.
    const thin = 1 - over * 0.6; u.cloth.opacity = 0.84 * u.seen * thin; for (const m of u.all) m.opacity = u.seen * (0.35 + 0.65 * thin);
    u.calm.visible = !mean && !t.n; u.mean.visible = mean; u.dizzy.visible = !!t.n;
    if (!this.curtain.set) u.body.rotation.y = -Math.atan2(Math.sin(t.a) * 0.62 + 0.62, Math.cos(t.a)); if (!this.curtain.set) u.body.rotation.z = t.n ? 0.35 : -near * 0.4; u.body.rotation.x = bob * 0.06; u.body.position.y = 0.32 + bob * 0.1 + (t.n ? 0.2 : 0);
    const big = 0.82 * (this.scare > 0 && mine ? 1.7 : 1) * (this.upright ? 1.2 : 1) * (t.n ? 0.8 : 1 + near * 0.35); u.body.scale.set(big * (1 - near * 0.05), big * (1 + near * 0.12 + Math.sin(T * 5 + t.y) * 0.02), big); u.hat.rotation.y = Math.sin(T * 1.7) * 0.2;
    // Hands up to grab, or in front of a giggling mouth.
    u.arms.forEach((a, i) => { const q = i ? 1 : -1; a.rotation.set(0, q * (mean ? 0.15 : 0.9 + Math.sin(T * 6 + i) * 0.1), mean ? 0.75 + Math.sin(T * 16 + i * 2) * 0.22 : 0.1); a.scale.setScalar(1 + near * 0.5); });
    if (t.n && Math.random() < dt * 30) this.k.fx.burst(o.position.x, 1, o.position.z, 1, "#e6eeff", { speed: 1, up: 1, size: 0.16, life: 0.5, gravity: 0 });
  }

  private get upright(): boolean { return innerHeight > innerWidth; }
  /** How close your own ghost has to be before you can catch it, as p.meter counts. */
  private get now(): number { const B = this.k.content().behind.main; return Math.max(0, 1 - Math.max(0, B.look - 1) / B.feel); }
  /** What is in the bag. In the crowd around the chest only your own counts: there it is too full for numbers. */
  override plate(p: Player): string { const s = this.k.state(), n = bagOf(p), c = chest(s.r); return n > 0 && s.phase === "playing" && (p === s.players.get(this.k.me) || Math.hypot(p.x - c.x, p.y - c.y) > rope(s.r) + 2) ? `${n}` : ""; }
  override player(a: Actor, p: Player, pose: HeroPose): void {
    const own = a.own, S = this.k.state();
    if (this.curtain.stand(a, p, this.curtain.many(S), pose)) { if (own.lantern) own.lantern.visible = false; return; }
    if (this.upright) { pose.size *= 1.25; own.head = [2.3, 0]; }
    if (own.lantern) own.lantern.visible = true;
    if (!own.lantern) { const g = new THREE.Group(), l = new THREE.Group(); put(l, G.tube, mat("#8a6a3a", { rough: 0.4 }), 0, -0.16, 0, [0.1, 0.05, 0.1]); put(l, G.tube, mat("#ffc46a", { glow: 2.6 }), 0, -0.02, 0, [0.075, 0.22, 0.075], false); put(l, G.cone, mat("#8a6a3a", { rough: 0.4 }), 0, 0.15, 0, [0.12, 0.12, 0.12]); g.add(bake(l)); g.position.set(0.5, 0.86, 0.12); a.hero.gear.add(g); own.lantern = g; }
    // The lantern hangs still, until your own ghost breathes on it. Then it leans away from there.
    let g: Thing | undefined; if (p.meter > 0) for (const t of S.things.values()) if (t.kind === "ghost" && t.owner === a.id) g = t; const rel = g ? Math.atan2(g.y - a.y, g.x - a.x) - a.aim : 0, lean = g ? 0.35 + p.meter * 0.9 : 0; own.lx = (own.lx ?? 0) + ((g ? Math.sin(rel) * lean : 0) - (own.lx ?? 0)) * Math.min(1, pose.dt * 9); own.lz = (own.lz ?? 0) + ((g ? -Math.cos(rel) * lean : 0) - (own.lz ?? 0)) * Math.min(1, pose.dt * 9);
    own.lantern.rotation.set(own.lx + (g ? Math.sin(this.time * 33) * 0.06 : 0), 0, own.lz + Math.sin(this.time * 7 + a.x) * 0.12 * Math.min(1, a.speed / 3));
    pose.arms = "hold";
    if (p.stun > 0.05) { pose.body = "stand"; pose.speed = 0; pose.spin = Math.sin(this.time * 26) * 0.16; } else if (p.meter > this.now) { pose.spin = Math.sin(this.time * 40) * 0.04; }
  }

  // ---------------------------------------------------------------- the hall

  private ghost(): Thing | undefined { for (const t of this.k.state().things.values()) if (t.kind === "ghost" && t.owner === this.k.me) return t; }
  /** Whose turn it is at the chest. */
  private turn(): string { for (const t of this.k.state().things.values()) if (t.kind === "chest") return t.target; return ""; }
  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), T = this.time, me = s.players.get(this.k.me), playing = s.phase === "playing", on = !!me?.alive && playing ? me.meter : 0, F = this.k.fx, o = this.o, a = this.k.actor(this.k.me), B = this.k.content().behind.main, { hy } = hall(s.r);
    if (s.phase !== this.phase) { this.phase = s.phase; this.paid.length = 0; if (s.phase !== "results") this.frame.cut(); this.giggled = false; }
    this.scare = Math.max(0, this.scare - dt); this.late = playing && s.timer > B.time - B.late; this.lit += ((this.late ? 0 : 1) - this.lit) * Math.min(1, dt * (this.late ? 14 : 3)); this.blink = Math.max(0, this.blink - dt);
    const mine = this.ghost(), coming = !!mine && !!mine.v && !mine.n && playing;
    this.slack += ((playing && !this.turn() ? 0 : 1) - this.slack) * Math.min(1, dt * 11); this.cord.scale.y = 1 - this.slack * 0.88; this.cord.position.y = this.slack * 0.02;
    // Paintings and armour look at you. Unless there is something more interesting behind you.
    const look = coming && mine ? { x: mine.x, z: mine.y } : a ? { x: a.x, z: a.y } : { x: Math.sin(T * 0.4) * 6, z: 0 }; this.eyes.x += (look.x - this.eyes.x) * Math.min(1, dt * 6); this.eyes.z += (look.z - this.eyes.z) * Math.min(1, dt * 6);
    // Nothing stands between us and the winner in the last moment.
    if (s.phase === "results") { let w: Actor | undefined; for (const [id, p] of s.players) if (p.place === 1) w = this.k.actor(id); for (const { t, o } of this.stones) o.visible = !this.curtain.set && !(!!w && Math.abs(t.x - w.x) < 2.2 && t.y > w.y - 0.3 && t.y - w.y < 5); }
    const start = this.curtain.step(s.phase); this.curtain.wide = this.upright ? 4 : 9; this.curtain.at[2] = -hy + 3; this.curtain.others(s, (id) => this.k.actor(id), dt, this.k.content().world.main.size); if (start) { play("win", 0.6); night("jewel", 0.8); }
    this.place.paintings.forEach(([x, y, z, w], i) => { const dx = Math.max(-1, Math.min(1, (this.eyes.x - x) / 6)); for (const k of [0, 1]) { o.position.set(x + (k ? 1 : -1) * w * 0.075 + dx * w * 0.022, y - 0.012 * w - clamp((this.eyes.z + hy) / (hy * 2)) * 0.02 * w, z); o.rotation.set(0, 0, 0); o.scale.set(w * 0.022, w * 0.03, 0.02); o.updateMatrix(); this.pupils.setMatrixAt(i * 2 + k, o.matrix); } }); this.pupils.instanceMatrix.needsUpdate = true;

    // Candles, that turn blue when any ghost is close. Yours too.
    const ghosts: { x: number; y: number }[] = []; if (!this.k.watch) for (const t of s.things.values()) if (t.kind === "ghost" && !t.n) ghosts.push(t);
    this.dark.clear(); let n = 0, lamp = 0;
    const flame = (x: number, y: number, z: number, wide: number) => {
      let cold = 0; for (const g of ghosts) cold = Math.max(cold, clamp(1.5 - Math.hypot(g.x - x, g.y - z) / 2.2)); const life = this.lit, flick = 0.85 + 0.15 * Math.sin(T * 13 + x * 5 + z * 3) * Math.sin(T * 7.7 + z);
      if (life < 0.03) return; o.position.set(x, y - 0.01, z); o.rotation.set(Math.sin(T * 5 + x) * 0.12, 0, Math.sin(T * 4 + z) * 0.14 + cold * 0.35); o.scale.set(1, (flick + cold * 0.6) * life, 1); o.updateMatrix(); this.flames.setMatrixAt(n, o.matrix); this.c.set(WARM).lerp(ICE, cold).multiplyScalar(2.6 * flick); this.flames.setColorAt(n++, this.c);
      if (lamp < 40) this.lamps.set(lamp++, { x, y: y + 0.1, z, color: cold > 0.5 ? COLD : WARM, size: 0.7 + wide * 0.35, pool: 0, power: 0.5 * life * flick }); if (wide) this.dark.add(x, y, z, 2.2 + wide * 1.3, cold > 0.5 ? COLD : WARM, 0.62 * life * flick);
    };
    for (const [x, y, z, w] of this.place.candles) flame(x, y, z, w);
    for (const { t, o: g } of this.stones) if (g.parent && g.visible) { let i = 0; for (const [x, y, z] of g.userData.candles as [number, number, number][]) flame(t.x + x * g.scale.x, y * g.scale.y, t.y + z * g.scale.x, i++ ? 0 : 0.7); }
    // The fire has the same flames, but big ones.
    for (let i = 0; i < 7; i++) { const k = (i - 3) / 3, w = Math.sin(T * (6 + i * 0.7) + i * 2.1); o.position.set(this.place.fire[0] + k * 0.42, 0.14, this.place.fire[2] + 0.02 + (i % 2) * 0.14); o.rotation.set(0, 0, -k * 0.25 + w * 0.1); o.scale.set(3.4 - Math.abs(k), (3.7 - Math.abs(k) * 1.7) * (0.85 + 0.22 * w), 2); o.updateMatrix(); this.flames.setMatrixAt(n, o.matrix); this.flames.setColorAt(n++, this.c.set(this.lit < 0.5 ? (i % 2 ? "#8dffb0" : "#2fd98a") : i % 2 ? "#ffd05a" : "#ff7a2e").multiplyScalar(1.9)); }
    this.flames.count = n; this.flames.instanceMatrix.needsUpdate = true; if (this.flames.instanceColor) this.flames.instanceColor.needsUpdate = true;
    // The fire: warm, until it is late.
    const [fx, fy, fz] = this.place.fire, burn = 0.8 + 0.2 * Math.sin(T * 9) * Math.sin(T * 5.3), green = this.lit < 0.5, hot = green ? "#5affa0" : "#ff9a3e"; this.warm.color.set(hot); this.warm.intensity = 14 * burn * (green ? 0.6 : 1); this.dark.add(fx, 0.8, fz, 4.6, hot, (green ? 0.6 : 0.95) * burn);
    this.lamps.set(79 - 2, { x: fx, y: 0.7, z: fz + 0.1, color: hot, size: 1.9, pool: 3.2, floor: 0.04, power: 0.8 * burn, flicker: 0.3 }); if (Math.random() < dt * 5) F.sparks(fx + (Math.random() - 0.5) * 0.7, fy + 0.5, fz + 0.12, 1, hot, { speed: 0.6, up: 2.6 });

    // A lantern for everybody. Yours gets small and blue when something comes close.
    let bags = 0;
    for (const [id, p] of s.players) {
      const q = this.k.actor(id); if (!q || !p.alive || !p.inGame) continue; const self = id === this.k.me, fear = p.meter > 0 ? clamp(0.35 + p.meter) : 0, x = q.x + Math.cos(q.aim) * 0.5, z = q.y + Math.sin(q.aim) * 0.5, flick = 1 - fear * 0.35 * (0.5 + 0.5 * Math.sin(T * 31 + x)), color = p.meter > this.now ? COLD : WARM;
      this.dark.add(x, 0.7, z, (self ? (this.late ? 3.6 : 5) : this.late ? 3 : 3.9) * (1 - fear * 0.3), color === COLD ? "#a8dcff" : "#ffdcae", (self ? 1.25 : 1) * flick * (this.blink ? 0 : 1)); if (lamp < 70) this.lamps.set(lamp++, { x, y: 0.85, z, color, size: 0.95, pool: self ? 2.6 : 1.9, floor: 0.05, power: (self ? 0.5 : 0.36) * flick });
      if (self) { this.own.position.set(x + Math.cos(q.aim) * 0.2, 1.25, z + Math.sin(q.aim) * 0.2 + 0.25); this.own.color.set(color); this.own.intensity = 7 * flick; }
      // The richer, the bigger the bag.
      const bag = bagOf(p), size = Math.min(1.25, 0.4 + Math.sqrt(bag) * 0.2); if (bag > 0 && playing && bags < 34 && s.phase !== "lobby") { o.position.set(q.x - Math.cos(q.aim) * (0.3 + size * 0.14), 0.82 + size * 0.06 + Math.abs(Math.sin(T * 9)) * 0.04 * Math.min(1, q.speed / 3), q.y - Math.sin(q.aim) * (0.3 + size * 0.14)); o.rotation.set(0, -q.aim, 0.2); o.scale.set(size * 0.9, size * 1.05, size); o.updateMatrix(); this.bags.setMatrixAt(bags++, o.matrix); }
    }
    this.bags.count = bags; this.bags.instanceMatrix.needsUpdate = true; if (!me?.alive) this.own.intensity = 0;
    for (const g of ghosts) { const t = g as Thing; if (t.owner === this.k.me && me?.alive && playing) continue; const c = this.k.color(t.owner); this.dark.add(t.x, 1, t.y, 1.9, c, 0.32); if (lamp < 77) this.lamps.set(lamp++, { x: t.x, y: 1.1, z: t.y, color: c, size: 1.3, pool: 1.5, floor: 0.05, power: 0.2 }); }
    while (lamp < 77) this.lamps.set(lamp++, { x: 0, y: -99, z: 0, color: WARM, power: 0 });
    const flash = this.bolt > 0 ? 1 : 0; for (const w of this.place.windows) { this.dark.add(w - 1.3, 0, -hy + 3.2, 3.4, "#8fb0ff", this.late ? 0.12 : 0.55); if (flash) this.dark.add(w, 3.2, -hy, 3.6, "#b9ccff", 0.9); }

    // Far away, a storm. It lights up the windows for a tenth of a second, and nobody in the room. Not when it is exciting enough.
    this.bolt = Math.max(0, this.bolt - dt); const left = playing ? Math.max(0, B.time - s.timer) : B.time;
    if ((this.storm -= dt) < 0) { this.storm = 9 + Math.random() * 9; if (!playing || left > 6) { this.bolt = 0.1; const w = this.storm; setTimeout(() => { if (this.storm <= w && this.root.parent) night("thunder", 0.35, 0.8 + Math.random() * 0.3); }, 500); } }
    // When the candles go out it is black for a moment. After that lanterns are all that is left.
    const b = this.blink ? 0.015 : this.late ? 0.085 : 0.34; this.dark.done(this.curtain.set || s.phase === "lobby" ? [0.95, 0.9, 1.05] : [b * 0.95, b, b * 1.6], on * on);
    this.moon.material.uniforms.light.value = (this.late ? 0.35 : 1) + flash * 2.2;
    // The clock.
    this.place.minute.rotation.z = (left / 60) * Math.PI * 2; this.place.hour.rotation.z = (left / B.time) * 1.2; this.place.pendulum.rotation.z = Math.sin(T * 3.1) * 0.2;
    // A stream of tumbling coins. The last one lands with a bright splash.
    const box = chest(s.r);
    for (let i = this.paid.length - 1; i >= 0; i--) {
      const coin = this.paid[i], u = (coin.age += dt) / 0.36;
      if (u >= 1) {
        this.paid.splice(i, 1);
        F.sparks(box.x, 1, box.y, coin.last ? 14 : 3, "#ffda57", { speed: coin.last ? 4 : 2, up: 4 });
        if (coin.last) F.ring(box.x, box.y, 1.65, "#ffe27a", 0.4, 0.9);
      } else if (this.nCoin < 90) {
        const jump = Math.sin(Math.PI * u);
        o.position.set(coin.x * (1 - u), 1.05 + jump * 1.65, coin.z + (box.y - coin.z) * u + jump * 0.25);
        o.rotation.set(u * 6.28, u * 3.14, 0.2); o.scale.setScalar(1 + jump * 0.38);
        o.updateMatrix(); this.coins.setMatrixAt(this.nCoin++, o.matrix);
      }
    }
    // Whoever wins stands in a rain of gold.
    if (this.curtain.set) { for (let i = 0; i < 60 && this.nCoin < 90; i++) { const q = Math.sin(i * 91.7) * 43758.5, a = q - Math.floor(q), fall = (T * 0.45 + i * 0.137) % 1; o.position.set((a - 0.5) * (this.upright ? 6 : 13), 6.4 * (1 - fall * fall) - 0.1, -hy + 0.4 + ((i * 0.618) % 1) * 2.1); o.rotation.set(T * 5 + i, T * 3 + i * 2, 0); o.scale.setScalar(0.9); o.updateMatrix(); this.coins.setMatrixAt(this.nCoin++, o.matrix); } }
    this.coins.count = this.nCoin; this.coins.instanceMatrix.needsUpdate = true; this.gems.count = this.nGem * 2; this.gems.instanceMatrix.needsUpdate = true; for (let i = 0; i < this.gems.count; i++) this.gems.setColorAt(i, this.c.set(i % 2 ? "#ff5fdc" : "#ffc0f6").multiplyScalar(1 + 0.25 * Math.sin(T * 8 + i))); if (this.gems.instanceColor) this.gems.instanceColor.needsUpdate = true; this.nCoin = this.nGem = 0;

    // Your heart: slow, faster, and twice as fast when it is time to look.
    const close = on > this.now && !!me && me.dashCd <= 0 && me.stun <= 0; this.beat += dt * (on > 0 ? (close ? 5.2 : 1.6 + on * 3) : 0.8); if (this.beat > 1) { this.beat = 0; if (on > 0.02) { night("heart", close ? 1 : 0.55, close ? 1.25 : 0.9); if (close) buzz(35); } }
    this.pulse.visible = on > 0.02; if (a) { this.pulse.position.x = a.x; this.pulse.position.z = a.y; } this.pulse.scale.setScalar(0.7 + this.beat * (0.9 + on)); this.pulse.material.color.set(close ? "#e8fbff" : "#5fd0ff"); this.pulse.material.opacity = (on > 0 ? 0.45 + on * 0.6 : 0) * (1 - this.beat);
    if (close && a) {
      // The lantern is small on a phone. An icy ring and two inward arrows mark the same moment.
      this.k.marks.ring(a.x, a.y, 1.15, COLD, { urgent: 1, width: 0.17 });
      for (const side of [-1, 1]) this.k.marks.line(a.x + side * (2.1 - this.beat * 0.35), a.y, a.x + side * 0.8, a.y, "#d5ffff", { width: 0.28 });
    }
    // The button for it shakes along.
    for (const e of document.querySelectorAll<HTMLElement>("#touch .act.one, .gh-act:first-child .round")) e.style.rotate = close ? `${(Math.sin(T * 45) * 9).toFixed(1)}deg` : "";
    if (coming && mine && a) { const d = Math.hypot(mine.x - a.x, mine.y - a.y); if (d < 5.2 && !this.giggled) { this.giggled = true; night("giggle", 0.3, 0.9 + Math.random() * 0.4); } } else this.giggled = false;
  }

  override camera(at: Place, self: Player | undefined, overview: boolean): Shot {
    const s = this.k.state(), { hx, hy } = hall(s.r), tall = innerHeight > innerWidth;
    // In front of the fire, all together.
    if (s.phase === "results") { let who: [number, number, number] | null = null; for (const [id, p] of s.players) if (p.place === 1) { const a = this.k.actor(id); if (a) who = [a.x, 0.9, a.y]; } return this.curtain.shot(this.frame, this.seen, who, [[0, 2, -hy + (tall ? 14.5 : 10.6)], [0, tall ? 2.6 : 2.1, -hy]]); }
    return (this.seen = this.room(at, self, overview));
  }
  private room(at: Place, self: Player | undefined, overview: boolean): Shot {
    const s = this.k.state(), { hx, hy } = hall(s.r), tall = innerHeight > innerWidth;
    const room = { x0: -hx - 0.3, x1: hx + 0.3, z0: -hy - 0.2, z1: hy + 0.5, high: 1.3 };
    if (overview) return this.frame.shot({ ...room, high: 3 }, 0.56, openPart(0.6, true), { x: 0, y: 0 }, 60);
    // Upright only a part of the hall fits, and it goes along with you. Arrows say where the rest is.
    if (tall) { const part: Part = [-0.99, 0.99, -0.52, 0.34]; return this.frame.shot(room, 0.84, part, self?.alive || self?.ghost ? { x: at.x, y: at.y } : { x: 0, y: 0 }, 21, 4); }
    // Close enough to see who is afraid. The sides of the hall run out of the picture, and it goes along with you.
    const part = openPart(innerHeight < 500 ? 0.36 : 0.44); part[2] = -0.93;
    // Between two thumbs: the hall moves a lot more under you, so that you are never below a button yourself.
    const thumbs = document.body.classList.contains("touch"); return this.frame.shot({ ...room, x0: -hx * 0.92, x1: hx * 0.92, z1: hy + 0.2 }, 0.6, part, self ? { x: at.x * (thumbs ? 11 : 2.4), y: at.y * (thumbs ? 9 : 4) } : { x: 0, y: 0 }, 34, 3);
  }
  /** On an upright phone: where the chest and the jewels are. */
  override threats(): { x: number; y: number; color: string }[] {
    const s = this.k.state(), me = s.players.get(this.k.me), out: { x: number; y: number; color: string }[] = []; if (!this.upright || !me?.alive || s.phase !== "playing") return out;
    if (bagOf(me) > 0) out.push({ ...chest(s.r), color: "#ffd25e" }); for (const t of s.things.values()) if (t.kind === "gold" && t.r > 0.45) out.push({ x: t.x, y: t.y, color: "#ff7ae0" }); return out;
  }
  private word = 0; private hush = new Set<number>();
  /** Words that nobody has to read hang far above the ceiling. */
  override textAt(x: number, y: number): [number, number, number] { return [x, this.hush.has(x * 1e4 + y) ? 400 : 2.3, y]; }
  override event(f: Fx): boolean {
    if (f.k === "out") { const a = this.k.actor(f.id); this.k.fx.burst(f.x, 1, f.y, 18, "#dfe8ff", { speed: 5, up: 6, size: 0.24, life: 0.9 }); if (a) a.own.scared = 1; return true; }
    if (f.k === "say") {
      // Your own words always, and of the others one at a time, close by and without their numbers.
      const mine = f.id === this.k.me || !f.id, shown = mine || (!/\d/.test(f.text) && f.text !== "?" && this.k.near(f.x, f.y) > 0.8 && this.time - this.word > 1.2); if (!mine && shown) this.word = this.time;
      if (this.hush.size > 40) this.hush.clear(); if (shown) this.hush.delete(f.x * 1e4 + f.y); else this.hush.add(f.x * 1e4 + f.y); return !shown;
    }
    if (f.k === "hit") return softHit(this.k, f);
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.5, a = this.k.actor(f.id);
    switch (f.what) {
      case "coin": this.streak = this.time - this.last < 1.6 ? Math.min(7, this.streak + 1) : 0; if (mine) this.last = this.time; night("coin", mine ? 0.8 : near * 0.35, mine ? 1 + this.streak * 0.06 : 1); F.sparks(f.x, 0.7, f.y, mine ? 9 : 5, "#ffe07a", { speed: 4, up: 4 }); F.ring(f.x, f.y, 0.75, "#ffd25e", 0.28, 0.5); break;
      case "bank":
        if (mine) { this.streak = Math.min(12, this.time - this.last < 0.5 ? this.streak + 1 : 0); this.last = this.time; }
        night("coin", mine ? 0.9 : near * 0.5, 0.9 + (mine ? this.streak * 0.045 : 0));
        if (a) this.paid.push({ x: a.x, z: a.y, age: 0, last: !f.n });
        F.glow(f.x, 0.8, f.y, 0.8, "#ffd98a", 0.12, 1.2);
        if (!f.n && mine) night("jewel", 0.7, 1.3);
        break;
      case "turn": night("rub", near); if (mine) { play("chip", 0.7, 1.2); F.ring(f.x, f.y, rope(this.k.state().r) + 0.3, this.k.color(f.id), 0.35); } break;
      case "fade": F.smoke(f.x, 0.4, f.y, 1, "#ffe9b0", { speed: 0.4, up: 0.8, size: 0.3, life: 0.4, alpha: 0.6 }); break;
      case "bigcoin": night("jewel", mine ? 1 : 0.5); F.burst(f.x, 1, f.y, 22, "#ff9ff0", { speed: 6, up: 6, size: 0.22, life: 0.9 }); F.ring(f.x, f.y, 2.4, "#ffb0f4"); if (mine) F.shake(0.15); break;
      case "gem": night("jewel", 0.55, 0.7); F.ring(f.x, f.y, 3, "#ff9ff0", 0.7); F.sparks(f.x, 1, f.y, 14, "#ffb0f4", { speed: 6, up: 5 }); break;
      case "late": night("doom", 1); F.shake(0.4); this.blink = 0.4; this.bolt = 0; for (const [x, y, z] of this.place.candles) F.smoke(x, y + 0.1, z, 2, "#a9a6c8", { speed: 0.3, up: 1, size: 0.3, life: 1.4, alpha: 0.5 }); break;
      case "gotcha":
        if (a) {
          const x = a.x, z = a.y;
          for (let i = 0; i <= 6; i++) F.glow(x + (f.x - x) * i / 6, 1, z + (f.y - z) * i / 6, 0.4 + i * 0.1, "#79ddff", 0.2, 1.2);
        }
        night("eek", near); a?.hero.act("throw"); F.flash(f.x, f.y, 1.2, "#9fb4ff", 0.25); F.ring(f.x, f.y, 1.5, "#bfd4ff", 0.3, 0.9); F.burst(f.x, 1, f.y, 14, "#b9c8ff", { speed: 5, up: 4, size: 0.15, gravity: 2 }); if (mine) F.shake(0.2); break;
      case "thanks": night("coin", mine ? 1 : near, 1.3); F.burst(f.x, 1.6, f.y, 8, "#ff8fa8", { speed: 2, up: 3, size: 0.2 }); break;
      case "fooled": night("giggle", near, 1.4); break;
      case "shout": a?.hero.act("throw"); night("hey", mine ? 0.9 : near, 0.9 + ((f.id.charCodeAt(0) + f.id.length) % 5) * 0.12); break;
      case "nothing": play("wall", near * 0.6, 0.6); break;
      case "caught": night("scream", mine ? 1 : near); play("ko", near * 0.8); F.burst(f.x, 1, f.y, 18, "#b9c8ff", { speed: 5, up: 7, size: 0.17, life: 1 }); F.smoke(f.x, 0.9, f.y, 5, "#cfdcff", { speed: 2, up: 1.6, size: 0.7, life: 0.6, alpha: 0.6 }); if (mine) { this.scare = 0.9; F.shake(0.8); buzz(250); } break;
    }
    return true;
  }
  override dispose(): void {
    for (const e of document.querySelectorAll<HTMLElement>("#touch .act.one, .gh-act:first-child .round")) e.style.rotate = "";
  }
  override buttons(): [string, string] { return ["Look back", "Shout"]; }
  override how(): [string, string] { return ["Look back when your lamp turns blue", "Shout to warn somebody. Or lie"]; }
  override ready(p: Player, b: 0 | 1): number { const B = this.k.content().behind.main; return b ? 1 - p.barrierCd / B.shoutPause : 1 - p.dashCd / B.pause; }
  override score(p: Player): string { return `${Math.round(p.score)}`; }
  override status(p?: Player): string {
    const s = this.k.state(); if (!p?.alive || s.phase !== "playing") return "";
    if (p.meter > this.now) return p.dashCd <= 0 && p.stun <= 0 ? "Look back now!" : "Run!";
    for (const t of s.things.values()) if (t.kind === "call" && t.target === this.k.me) return `${s.players.get(t.owner)?.name ?? "Somebody"} says: behind you! True?`;
    const bag = bagOf(p), near = Math.hypot(p.x, p.y - chest(s.r).y) < rope(s.r) + 1.3;
    return p.tag >= TURN ? (near && Math.hypot(p.x, p.y - chest(s.r).y) > rope(s.r) ? "Your turn! Go in" : "Banking gold!") : this.turn() && bag > 0 && near ? "Wait for your turn!" : p.meter > 0.02 ? "Wait for blue..." : s.timer > this.k.content().behind.main.time - 9 && bag > 0 ? "Quick, to the chest!" : this.late ? "Lights out! Coins are worth double" : s.timer < 6 ? "Only gold in the chest counts" : bag > 7 ? "Your bag is heavy. To the chest!" : s.timer < 12 ? "Everybody sees your ghost, except you" : "";
  }
}
