import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { software, solid } from "../../../../core/client/device.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { Lamps } from "../../../../core/client/light.ts";
import { clock, noiseUniform, patch } from "../../../../core/client/shade.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { BEAM, PLUS, ringAt } from "../../rules/magnets.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, drawn, mat, put, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot, type Stagehand } from "../stage.ts";
import { Arcs, Bolts, Crowd, Eye, Falls, Many, PLATES, bake, decal, type Seat } from "./bits.ts";
import { Signs } from "./signs.ts";

const RED = "#ff3048", BLUE = "#2583ff", side = (n: number) => (n === PLUS ? RED : BLUE), red = new THREE.Color(RED), blue = new THREE.Color(BLUE), tone = (n: number) => (n === PLUS ? red : blue);
const COPPER = "#d97b3f", GOLD = "#ffc24a", CREAM = "#f6e3bb", STEEL = "#cfd6ea";
/** How far below the floor the hot part of the machine is, and the table around the hole. */
const HOT = -9, TABLE = -1.3, MAX = 14, RINGS = 7;

/** Inside a giant pinball machine: a floor of steel rings above a furnace with teeth, and a big magnet with a temper. */
export class MagnetStage extends Stage {
  override readonly mood: [Mood, StudioOptions] = ["indoor", { look: { key: "#fff0e2", power: 3.1, from: [-0.55, 1, 0.12], sky: "#a9b2ff", ground: "#c2553a", fill: 1.15, shine: 0.75, edge: "#9fc6ff", edgePower: 1.3, top: "#2b2258", mid: "#4a2f78", horizon: "#8a4a8c", low: "#2a1430", haze: "#3a2358", hazeFrom: 24, hazeTo: 62 }, grade: { bloom: 0.5, glowFrom: 1.15, vignette: 0.3 } }];
  private bolts = new Bolts(48, 9);
  private field: Field | null = null;
  private core: Core | null = null;
  private filings!: Filings;
  private marks = decal(MAX, `float r = length(p), a = atan(p.x, p.y) / 6.2832 + .5; vec3 g = c.rgb;
    float rail = line(r - .86, .12), ring = line(r - .86, .075), full = step(a, k.y), plus = max(step(abs(p.x), .13) * step(abs(p.y), .46) * k.x, step(abs(p.y), .13) * step(abs(p.x), .46));
    float body = smoothstep(.98, .5, r) * .55; vec3 charge = mix(g, vec3(1.,.55,.025), k.z);
    o.rgb = g * (body + .12) * (1. - rail) + charge * ring * (.22 + full * 2.6) + vec3(1.) * plus * (.75 + .5 * step(.99, k.y));
    o.a = clamp(body * .9 + rail + plus, 0., 1.) * smoothstep(1., .96, r) * c.a;`);
  private shells!: THREE.InstancedMesh; private shellTint!: THREE.InstancedBufferAttribute;
  private shown = 0;
  private m = new THREE.Matrix4();
  private lamps!: Lamps;
  private arcs = new Arcs(6);
  /** Rings that run over the floor. */
  private waves: { x: number; y: number; r: number; t: number; long: number; c: string }[] = [];
  /** Whoever is behind the big one: their outline shines through it. */
  private ghosts!: THREE.InstancedMesh; private seen = 0;
  /** Flat cans that the machine spits out: where, how fast, and since when. */
  private cans!: Many; private flat: { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number }[] = []; private nextCan = 0;
  private fury = false; private calm = 0; private pulled = 0; private signs = new Signs(); private beams!: Beams;
  /** Who still has a plate. */
  private plated = new Set<string>(); private ringAt = -9; private bitten = 0;

  build(): void {
    this.filings = new Filings(this.k.mobile ? 620 : 1500);
    const shell = new THREE.SphereGeometry(1, 20, 14); this.shellTint = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); shell.setAttribute("tint", this.shellTint);
    // The force around somebody: only its edge can be seen, with waves that run over it.
    this.shells = new THREE.InstancedMesh(shell, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: clock }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: "attribute vec4 tint; varying vec3 n, v, q; varying vec4 c; void main() { vec4 m = viewMatrix * instanceMatrix * vec4(position, 1.); n = normalize(mat3(viewMatrix) * mat3(instanceMatrix) * normal); v = normalize(-m.xyz); q = position; c = tint; gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying vec3 n, v, q; varying vec4 c; uniform float time; void main() { float e = 1. - abs(dot(normalize(n), normalize(v))), w = .5 + .5 * sin(q.y * 9. - time * 7.); gl_FragColor = vec4(c.rgb * (pow(e, 3.4) * .85 + pow(e, 2.2) * w * .1) * c.a, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }), MAX);
    this.shells.frustumCulled = false; this.shells.renderOrder = 5; this.shells.count = 0; const s = this.shells; s.userData.free = () => { shell.dispose(); (s.material as THREE.Material).dispose(); s.dispose(); };
    this.lamps = new Lamps(40); this.lamps.obj.userData.free = () => this.lamps.dispose();
    const g = new THREE.CapsuleGeometry(0.46, 0.75, 4, 14); this.ghosts = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth,
      vertexShader: "varying vec3 n, v, c; void main() { vec4 m = viewMatrix * instanceMatrix * vec4(position, 1.); n = normalize(mat3(viewMatrix) * normal); v = normalize(-m.xyz); c = instanceColor; gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying vec3 n, v, c; void main() { float e = 1. - abs(dot(normalize(n), normalize(v))), line = smoothstep(.45, .7, e); gl_FragColor = vec4(mix(c, vec3(1.), line * .35) * (1. + line), .3 + .65 * line);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }), MAX);
    this.ghosts.setColorAt(0, red); this.ghosts.frustumCulled = false; this.ghosts.renderOrder = 6; this.ghosts.count = 0; const h = this.ghosts; h.userData.free = () => { g.dispose(); (h.material as THREE.Material).dispose(); h.dispose(); };
    this.cans = new Many(canShape(), solid({ color: "#ffffff", roughness: 0.35, metalness: 0.45, vertexColors: true }), 6, true, true); this.cans.mesh.setColorAt(0, red); this.cans.mesh.count = 0;
    this.beams = new Beams();
    this.root.add(this.beams.mesh, this.filings.mesh, this.marks.mesh, this.shells, this.bolts.obj, this.lamps.obj, this.arcs.obj, this.ghosts, this.cans.mesh);
  }

  override thing(t: Thing): THREE.Object3D | null {
    if (t.kind === "field") { this.field = new Field(t.r, this.k.content().magnets.main, this.k.mobile, this.lamps); return this.field.obj; }
    if (t.kind === "core") { this.core = new Core(t.r); return this.core.obj; }
    if (t.kind === "bumper") return bumper(t);
    if (t.kind === "pad") return pad(t);
    // The light is drawn by `Beams`. This is only here so that it gets its turn in moveThing.
    if (t.kind === "beam") return new THREE.Object3D();
    return null;
  }
  private ticked = 0; private warn = 0;
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    const M = this.k.content().magnets.main;
    if (t.kind === "core") {
      const playing = this.k.state().phase === "playing", long = t.a || M.coreWarn, w = playing && t.v < long ? 1 - t.v / long : 0;
      o.rotation.y = 0; this.warn = w; this.coming = 3 - t.n; this.calm -= dt; if (!playing) { if (this.k.state().phase !== "results") this.fury = false; this.pulled = 0; this.plated.clear(); } if (this.field) this.field.fury = this.fury ? 1 : 0;
      const n = w ? Math.ceil(t.v / (long / 4)) : 0;
      if (n !== this.ticked) { this.ticked = n; if (n) sound("tick", 0.9, 1.6 - n * 0.2); }
      let near = 0; if (playing && !this.fury) for (const [, p] of this.k.state().players) if (p.alive && p.inGame && Math.hypot(p.x, p.y) < t.r + 1.1) near = 1;
      this.bitten += (near - this.bitten) * Math.min(1, dt * 2); const lead = this.beams.lead; this.core!.update(t.n, w, dt, this.time, this.look(), this.duck(), this.bitten, playing && lead !== null ? lead : null, this.pulled);
      this.k.fx.floor = -1e3;
    }
    if (t.kind === "beam") {
      this.beams.set(t.a, tone(t.n), t.v);
      // The new colour appears at the rim first, where the beam will switch.
      if (t.r < M.beamWarn) {
        const a = t.a + t.v * t.r, r = this.k.state().r - 0.35;
        this.k.marks.spot(Math.cos(a) * r, Math.sin(a) * r, 0.48, side(3 - t.n), 1 - t.r / M.beamWarn);
      }
    }
    if (t.kind === "pad") {
      const u = o.userData as { glow: THREE.MeshStandardMaterial; sign: THREE.Object3D; full: number }, on = t.v <= 0 ? 1 : 0;
      u.full += (on - u.full) * Math.min(1, dt * 7); u.glow.emissiveIntensity = 0.08 + u.full * (1.1 + 0.35 * Math.sin(this.time * 3.4 + t.n * 2)); u.sign.position.y = 0.12 + u.full * (0.5 + 0.09 * Math.sin(this.time * 2.6 + t.n)); u.sign.rotation.y = this.time * 1.8 * u.full; u.sign.scale.setScalar(0.35 + 0.65 * u.full);
    }
    if (t.kind === "bumper") {
      const u = o.userData as { hit: number; cap: THREE.Object3D; glow: THREE.MeshStandardMaterial };
      u.hit = Math.max(0, u.hit - dt * 3.2);
      const k = Math.sin(u.hit * 16) * u.hit * 0.3; u.cap.scale.set(1 - k, 1 + k, 1 - k); u.glow.emissiveIntensity = 0.5 + u.hit * 1.6 + 0.25 * Math.sin(this.time * 3 + t.n * 2);
    }
  }
  /** 0 = the big one stands tall, 1 = it is deep in its coil. The smaller the floor, the less it may hide. */
  private duck(): number { const f = this.field; return f ? Math.min(1, Math.max(0, (f.full - this.k.state().r) / Math.max(1, f.full - f.least))) : 0; }
  /** Who the big one looks at: whoever is closest, and now and then somebody else. */
  private look(): Actor | undefined {
    let best: Actor | undefined, least = 1e9; const s = this.k.state();
    for (const [id, p] of s.players) { const a = this.k.actor(id); if (!a || !p.alive || !p.inGame) continue; const d = Math.hypot(a.x, a.y) + (s.phase === "results" ? (p.place === 1 ? -99 : 0) : a.y < -1 ? 2 : 0); if (d < least) { least = d; best = a; } }
    return best;
  }

  override player(a: Actor, p: Player, pose: HeroPose): void {
    const own = a.own;
    if (!own.hat) {
      const u = (own.hat = new THREE.Group());
      own.coat = [RED, BLUE].map((c) => { const g = new THREE.Group(), arc = new THREE.TorusGeometry(0.25, 0.1, 10, 18, Math.PI), m = mat(c, { glow: 0.55, rough: 0.35 }); put(g, arc, m); for (const x of [-0.25, 0.25]) { put(g, G.tube, m, x, -0.07, 0, [0.1, 0.16, 0.1]); put(g, G.tube, mat(STEEL, { metal: 0.6, rough: 0.25 }), x, -0.19, 0, [0.103, 0.11, 0.103]); } bake(g); arc.dispose(); u.add(g); return g; });
      u.rotation.set(0, Math.PI / 2, Math.PI); u.position.set(0, 1.93, 0); a.hero.gear.add(u); own.push = 0;
    }
    if (!own.plate) { const g = (own.plate = new THREE.Group()), gold = mat(GOLD, { metal: 0.65, rough: 0.22 }), ring = new THREE.TorusGeometry(0.47, 0.085, 8, 26).rotateX(Math.PI / 2); put(g, ring, gold, 0, 0.62, 0); put(g, ring, gold, 0, 0.84, 0, 0.94); for (let i = 0; i < 6; i++) { const b = (i / 6) * 6.2832; put(g, G.ball, mat(STEEL, { metal: 0.6, rough: 0.2 }), Math.cos(b) * 0.55, 0.73, Math.sin(b) * 0.55, 0.075); } bake(g); ring.dispose(); a.hero.gear.add(g); }
    own.plate.visible = this.plated.has(a.id);
    own.coat[0].visible = p.tag === PLUS; own.coat[1].visible = p.tag !== PLUS; const full = Math.min(1, p.barrierCd);
    own.smoky = push0(p) < 5;
    // Loaded: the ring snaps shut, and you hear it.
    if (full >= 1 && own.full < 1 && this.k.state().phase === "playing") { own.pop = Math.max(own.pop ?? 0, 0.45); own.snap = 1; if (a.id === this.k.me) { sound("ding", 0.32, 2.1); play("chip", 0.5, 1.7); } }
    own.full = full; own.snap = Math.max(0, (own.snap ?? 0) - pose.dt * 3.5);
    own.pop = Math.max(0, (own.pop ?? 0) - pose.dt * 4); own.hat.scale.setScalar(1 + own.pop * 0.7);
    const push = Math.hypot(p.vx, p.vy); own.push += (push - own.push) * Math.min(1, pose.dt * 20);
    if (push > 7) { pose.body = "fall"; pose.spin = this.time * 13 + a.x; pose.lean = 0.7; a.hero.obj.position.y = Math.min(0.5, (push - 7) * 0.06); }
    else if (push > 3.5) { pose.lean = 0.42; pose.arms = "up"; }
    const i = this.shown; if (i >= MAX) return; this.shown++; const more = p.barrierCd > 1 ? 1 : 0;
    const t = tone(p.tag), size = pose.size, safe = (p.shield > 0 ? 0.35 : 1) * (this.k.state().phase === "results" ? 0 : 1), wide = (a.id === this.k.me ? 1.18 : 0.98) * size * (1 + (own.snap ?? 0) ** 2 * 0.5);
    this.ghost(a, size);
    this.marks.mesh.setMatrixAt(i, this.m.makeScale(wide, 1, wide).setPosition(a.x, 0.035, a.y)); this.marks.look.setXYZW(i, p.tag === PLUS ? 1 : 0, full, more, 0); this.marks.tint.setXYZW(i, t.r, t.g, t.b, safe);
    const k = (0.98 + 0.03 * Math.sin(this.time * 9 + i) * full + own.pop * 0.4 + more * (0.16 + 0.05 * Math.sin(this.time * 7))) * size; this.shells.setMatrixAt(i, this.m.makeScale(k * 0.92, k * 1.1, k * 0.92).setPosition(a.x, 0.92 * size + a.z, a.y)); this.shellTint.setXYZW(i, t.r, t.g, t.b, (0.22 + 0.3 * full * full + own.pop * 0.2 + more * 0.3) * safe);
    this.filings.pole(a.x, a.y, (p.tag === PLUS ? 1 : -1) * (0.55 + 0.6 * full) * safe);
    // Sparks crawl over whoever is loaded.
    if (full >= 1 && (more || a.id === this.k.me) && p.shield <= 0 && (Math.floor(this.time * 9) + i * 3) % 4 === 0) { const b = this.time * 5 + i * 2, h = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(b * 1.7)); this.bolts.add(a.x + Math.cos(b) * 0.55, h, a.y + Math.sin(b) * 0.55, a.x + Math.cos(b + 1.4) * 0.6, h + 0.6, a.y + Math.sin(b + 1.4) * 0.6, t, 0.05, 0.2, 0.9); }
    if (this.warn > 0.35 && a.id === this.k.me && p.shield <= 0 && p.tag === this.coming) { const w = this.warn; this.bolts.add(0, 1.7 - this.duck() * 0.7, 0.1, a.x, 1.2, a.y, t, 0.03 + w * 0.05, 0.35 + w * 0.3, 0.2 + 0.5 * w * w); }
  }

  private leaving = new Falls(); private coming = 0;
  /** Is the big one between the camera and somebody? Then draw who that is on top of it. */
  private ghost(a: Actor, size: number): void {
    if (software || a.id !== this.k.me || a.y > -0.2 || this.seen >= MAX) return;
    const e = this.eyeAt, dx = a.x - e[0], dz = a.y - e[2], l = Math.hypot(dx, dz) || 1, off = Math.abs((-e[0] * dz + e[2] * dx) / l), r = this.core?.r ?? 1; if (off > r * 1.5 || Math.hypot(a.x, a.y) > r * 4.2) return;
    this.ghosts.setMatrixAt(this.seen, this.m.makeScale(size, size, size).setPosition(a.x, 0.95 * size + a.z, a.y)); this.ghosts.setColorAt(this.seen++, this.tint.set(this.k.color(a.id)));
  }
  private tint = new THREE.Color(); private eyeAt: readonly [number, number, number] = [0, 9, 9];
  private shredded = new Set<string>();
  /** Into the machine: an arc, between the teeth, and out again as a can. */
  private shred(id: string, a: Actor): void {
    const g = a.gone!, own = a.own, o = a.hero.obj;
    if (!own.fall || own.fall.g !== g) { const c = Math.cos(g.a), z = Math.sin(g.a), P = (this.field?.full ?? 8) + 3, d = Math.min(P - 1.6, Math.hypot(a.x, a.y) + 2.7), gap = P * 0.43; own.fall = { g, x: a.x, y: a.y, hang: this.time - this.ringAt < 0.3 ? 0.5 : 0.14, tx: c * d, tz: (Math.floor((z * d) / gap) + 0.5) * gap, bit: 0 }; }
    const f = own.fall, t = g.t - f.hang; if (t < 0) return; const k = Math.min(1, t / 0.46), y = 0.2 + 2.6 * k - (0.2 + 2.6 - (HOT + 2.9)) * k * k; let deep = 0;
    if (t > 0.46) deep = Math.min(1, (t - 0.46) / 0.4);
    const far = 1 - (1 - k) ** 2; o.position.set(f.x + (f.tx - f.x) * far + (deep ? Math.sin(t * 90) * 0.12 : 0), y - deep * 1.5, f.y + (f.tz - f.y) * far); o.rotation.set(0, t * 5, 0); const flat = 1 - deep * 0.72; o.scale.set(1 + deep * 0.35, 1 + Math.sin(deep * 9) * 0.25, flat);
    if (deep && f.bit < 1) { f.bit = 1; play("smash", id === this.k.me ? 1 : 0.5); this.k.fx.sparks(f.tx, HOT + 2.8, f.tz, 26, "#ffc35a", { speed: 8, up: 9, life: 0.6, size: 0.08 }); }
    if (deep >= 1 && f.bit < 2) {
      f.bit = 2; o.visible = false; const F = this.k.fx, i = (this.nextCan = (this.nextCan + 1) % 6), l = Math.hypot(f.tx, f.tz) || 1;
      this.flat[i] = { x: f.tx, y: HOT + 2.6, z: f.tz, vx: (f.tx / l) * 2.6, vy: 19.5, vz: Math.abs(f.tz / l) * 1.5 + 1, t: 0 }; this.cans.mesh.setColorAt(i, this.tint.set(this.k.color(id)));
      F.glow(f.tx, HOT + 2.6, f.tz, 4, "#ff9a3a", 0.3, 2); F.sparks(f.tx, HOT + 2.5, f.tz, 34, "#ffb347", { speed: 6, up: 16, life: 1, size: 0.08 }); F.smoke(f.tx, HOT + 3, f.tz, 5, "#5a4a5e", { speed: 2, up: 5, size: 1.2, life: 0.9 }); sound("plop", 0.9, 0.7); play("boom", id === this.k.me ? 0.7 : 0.3, 1.3); F.shake(id === this.k.me ? 0.45 : 0.15);
    }
    if (f.bit >= 2) o.visible = false;
  }

  override update(dt: number): void {
    super.update(dt); this.lastDt = dt; const S = this.k.state(), going = S.phase === "playing";
    this.signs.update(this.k, going && (this.fury || this.pulled > 0) ? "Last floor!" : "", dt, "Be the other colour than the light!"); if (this.pulled > 0 && !this.fury) this.pulled = Math.min(1, this.pulled + dt * 3); else if (this.fury && this.calm < 0.8) this.pulled = Math.max(0, this.pulled - dt * 2);
    this.beams.done(going || S.phase === "results" ? S.r : 0, this.core?.r ?? 1, dt); this.leaving.update(this.k, dt);
    for (const id of this.k.state().players.keys()) { const a = this.k.actor(id); if (!a) continue; if (a.gone?.how === "down") { this.shred(id, a); this.shredded.add(id); } else if (this.shredded.delete(id)) { a.hero.obj.scale.setScalar(1); a.hero.obj.rotation.set(0, 0, 0); } }
    for (let i = 0; i < 6; i++) { const c = this.flat[i], o = this.cans.o; if (!c || (c.t += dt) > 2.4) { o.scale.setScalar(0); o.position.set(0, -50, 0); } else { c.vy -= 21 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; o.position.set(c.x, c.y, c.z); o.rotation.set(c.t * 9, c.t * 5, c.t * 3); o.scale.setScalar(1); if (Math.random() < 0.4) this.k.fx.sparks(c.x, c.y, c.z, 1, "#ffb347", { speed: 1.5, up: 0, life: 0.5, size: 0.06 }); } this.cans.set(i); } this.cans.show(6); this.cans.mesh.visible = this.flat.some((c) => c && c.t < 2.4);
    this.ghosts.count = this.seen; this.seen = 0; this.ghosts.visible = this.ghosts.count > 0; this.ghosts.instanceMatrix.needsUpdate = true; if (this.ghosts.instanceColor) this.ghosts.instanceColor.needsUpdate = true;
    for (let i = this.waves.length; i--;) { const w = this.waves[i]; if ((w.t += dt) > w.long || this.k.state().phase === "results") { this.waves.splice(i, 1); continue; } const k = w.t / w.long; this.k.marks.ring(w.x, w.y, w.r * (0.25 + 0.75 * Math.sqrt(k)), w.c, { y: 0.05, width: 0.1 * (1.3 - k), alpha: 1 - k * k }); }
    this.show();
    const s = this.k.state(), M = this.k.content().magnets.main, all: { p: Player; a: Actor }[] = [];
    for (const [id, p] of s.players) { const a = this.k.actor(id); if (a && p.alive && p.inGame && p.shield <= 0) all.push({ p, a }); }
    this.marks.mesh.count = this.shells.count = this.shown; this.shown = 0;
    this.marks.mesh.instanceMatrix.needsUpdate = this.marks.look.needsUpdate = this.marks.tint.needsUpdate = this.shells.instanceMatrix.needsUpdate = this.shellTint.needsUpdate = true;
    const core = [...s.things.values()].find((t) => t.kind === "core");
    if (core) this.filings.pole(0, 0, (core.n === PLUS ? 1 : -1) * 3.2);
    this.filings.done(s.r);
    // Electricity between people who pull at each other.
    if (s.phase === "playing") for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const p = all[i].a, q = all[j].a, d = Math.hypot(p.x - q.x, p.y - q.y);
      if (all[i].p.tag === all[j].p.tag || d > 2.9 || d < 0.7 || (all[i].a.id !== this.k.me && all[j].a.id !== this.k.me && d > 1.9)) continue;
      const k = 1 - d / 2.9; this.bolts.add(p.x, 1 + 0.2 * Math.sin(this.time * 20 + i), p.y, q.x, 0.9, q.y, GLOW, 0.04 + 0.05 * k, 0.26, 0.25 + 0.5 * k);
    }
    if (this.field) this.field.update(dt, s.beat, s.clock < M.ringWarn && s.phase === "playing" && s.beat < M.rings ? 1 - s.clock / M.ringWarn : 0, this.bolts, this.time, this.k.fx, s.clock);
    if (this.core) this.core.spark(this.bolts, this.time, this.warn);
    this.bolts.end(); this.bolts.begin();
  }

  /** What the force between you and whoever is closest does: arrows away from each other, or towards each other. */
  private show(): void {
    this.arcs.begin(); const s = this.k.state(), me = this.k.actor(this.k.me), p = s.players.get(this.k.me);
    if (me && p?.alive && p.inGame && p.shield <= 0 && s.phase === "playing" && this.warn === 0) {
      if (p.barrierCd >= 1 && p.meter <= 0 && this.pulled === 0) {
        // A golden arrow points out of each opponent a full flip will sling.
        for (const [id, q] of s.players) {
          if (!q.inGame || !q.alive || q.tag === p.tag || q.shield > 0) continue;
          const a = this.k.actor(id), d = Math.hypot(q.x - p.x, q.y - p.y);
          if (!a || d < 0.01 || d > this.k.content().magnets.main.kickRange) continue;
          const dx = (q.x - p.x) / d, dy = (q.y - p.y) / d;
          this.k.marks.line(a.x + dx * 0.45, a.y + dy * 0.45, a.x + dx * 2.1, a.y + dy * 2.1, GOLD, { width: 0.34, urgent: 0.4 });
        }
      }
      let best: Actor | undefined, least = 3.6; for (const [id, q] of s.players) { const a = this.k.actor(id); if (!a || id === this.k.me || !q.alive || !q.inGame || q.shield > 0) continue; const d = Math.hypot(a.x - me.x, a.y - me.y); if (d < least && d > 1.1) { least = d; best = a; } }
      if (best) {
        const same = s.players.get(best.id)!.tag === p.tag, dx = (best.x - me.x) / least, dy = (best.y - me.y) / least, c = tone(p.tag), k = Math.min(1, (3.6 - least) * 1.2);
        if (same) for (const [a, w] of [[me, -1], [best, 1]] as const) this.arcs.add(a.x + dx * w * 0.6, 0.12, a.y + dy * w * 0.6, a.x + dx * w * 1.8, 0.12, a.y + dy * w * 1.8, c, { width: 0.2, flow: 2.6, power: k });
        else { const x = (me.x + best.x) / 2, y = (me.y + best.y) / 2; this.arcs.add(me.x + dx * 0.55, 0.12, me.y + dy * 0.55, x, 0.12, y, GLOW, { width: 0.2, flow: 2.6, power: k }); this.arcs.add(best.x - dx * 0.55, 0.12, best.y - dy * 0.55, x, 0.12, y, GLOW, { width: 0.2, flow: 2.6, power: k }); }
      }
    }
    this.arcs.end();
  }

  private eye = new Eye(); private lastDt = 0.016;
  override camera(at: Place, _self: Player | undefined, overview: boolean): Shot | null {
    if (overview) return this.eye.rest();
    // The smaller the floor, the steeper: nobody may be lost behind the big one.
    const k = this.duck(), shot = this.eye.at(this.k.state().r + 0.5 + k * 0.5, this.pulled > 0 ? MIDDLE : at, this.lastDt, { up: 0.75 + 0.13 * k, top: 0.8, low: 0.95, tall: 1.9, wide: 0.9, tight: this.pulled > 0 && !this.fury ? 0.42 : 0, mid: undefined }); this.eyeAt = shot.from; return shot;
  }

  override event(f: Fx): boolean {
    const F = this.k.fx, near = "id" in f && f.id === this.k.me ? 1 : 0.55;
    if (f.k === "hit") { if (f.power >= 1) { this.k.fx.sparks(f.x, 0.9, f.y, Math.round(5 + f.power * 2), "#fff0c8", { a: f.a, cone: 0.9, speed: 8 + f.power * 2, up: 3, life: 0.35, size: 0.05 }); if (f.id === this.k.me) { F.shake(0.12 * f.power); play("hit", 0.6); } } return true; }
    if (f.k === "out") { this.leaving.out(this.k, f, { hang: this.time - this.ringAt < 0.3 ? 0.5 : 0.14, g: 9 }); sound("whistle", near * 0.7, 1.9); this.core?.laugh(); this.field?.crowd.cheer(); return true; }
    if (f.k !== "do") return false;
    const a = this.k.actor(f.id), mine = f.id === this.k.me;
    if (f.what === "flip") {
      if (a) a.own.pop = 1;
      const c = side(f.n), big = f.a;
      if (big > 0.35) { this.wave(f.x, f.y, this.k.content().magnets.main.kickRange * (0.6 + big * 0.5), 0.25, c); zap(mine ? 0.7 : 0.25, 1.3); play("wall", mine ? 0.8 : 0.2, 1.5); }
      else { sound("sizzle", mine ? 0.35 : 0.08, 2.6); F.smoke(f.x, 2, f.y, 2, "#c9c4d8", { speed: 0.6, up: 1.4, size: 0.3, life: 0.5 }); }
    }
    if (f.what === "sling" && f.n > 0.3) {
      const c = side(this.k.state().players.get(f.id)?.tag ?? PLUS);
      F.sparks(f.x, 0.8, f.y, Math.round(20 * f.n), c, { a: f.a, cone: 0.7, speed: 15, up: 3, life: 0.45, size: 0.06 }); F.burst(f.x, 0.5, f.y, Math.round(12 * f.n), "#474c66", { a: f.a, cone: 0.6, speed: 12, up: 3, life: 0.5, size: 0.09 }); zap(mine ? 1 : 0.45, 1);
      if (mine) { F.shake(0.4 * f.n); navigator.vibrate?.(90); }
    }
    if (f.what === "core") {
      const c = side(f.n), R = this.k.state().r; this.wave(0, 0, R * 1.02, 0.34, c); this.wave(0, 0, R * 0.8, 0.42, "#ffffff"); F.sparks(0, 1.6 - this.duck() * 0.6, 0, 26, c, { speed: 12, up: 5, life: 0.5, size: 0.06 });
      this.core?.pop(); this.field?.kick(); this.field?.crowd.cheer(0.5); zap(1, 0.6); play("boom", 0.7, 1.4); F.shake(0.45);
    }
    if (f.what === "bite") {
      this.core?.bite(); zap(mine ? 1 : 0.4, 0.8); play("wall", mine ? 0.8 : 0.25, 0.8); F.sparks(Math.cos(f.a) * 1.3, 1.1, Math.sin(f.a) * 1.3, 22, "#bfe4ff", { a: f.a, cone: 0.8, speed: 13, up: 3, life: 0.4, size: 0.055 }); F.smoke(f.x, 1.2, f.y, 3, "#cfd3ea", { speed: 1, up: 1.5, size: 0.4, life: 0.5 }); if (mine) { F.shake(0.3); navigator.vibrate?.(80); }
    }
    if (f.what === "pad") { if (a) { a.own.snap = 1; a.own.pop = 0.8; } this.wave(f.x, f.y, 1.7, 0.4, GOLD); F.sparks(f.x, 0.4, f.y, 16, GOLD, { speed: 4, up: 9, life: 0.55, size: 0.055 }); sound("zip", mine ? 0.7 : 0.2, 1.4); sound("ding", mine ? 0.6 : 0.12, 1.6); }
    if (f.what === "gather") { this.pulled = 0.01; this.core?.pop(); sound("whoom", 1, 0.55); sound("focus", 0.8, 0.7); play("boom", 0.4, 0.6); this.wave(0, 0, this.k.state().r, 0.6, "#ffffff"); }
    if (f.what === "armour") { this.plated.add(f.id); if (a) a.own.pop = 1; sound("ding", mine ? 0.8 : 0.3, 0.8); F.sparks(f.x, 0.9, f.y, 12, GOLD, { speed: 4, up: 4, life: 0.5, size: 0.06 }); }
    if (f.what === "clang") { this.plated.delete(f.id); play("wall", mine ? 1 : 0.6, 0.7); sound("ding", mine ? 1 : 0.6, 0.6); F.burst(f.x, 0.8, f.y, 14, GOLD, { speed: 7, up: 6, life: 0.9, size: 0.13 }); if (mine) F.shake(0.4); }
    if (f.what === "dodge") { if (a) { a.own.pop = 0.6; a.own.snap = 1; } F.sparks(f.x, 0.9, f.y, 8, side(f.n), { speed: 5, up: 4, life: 0.35, size: 0.045 }); sound("zip", mine ? 0.6 : 0.12, 1.9); }
    if (f.what === "step" || f.what === "turn") { this.core?.pop(); if (f.what === "step") { this.core?.rage(); this.field?.crowd.cheer(1); sound("whoom", 0.8, 0.8 + f.n * 0.15); F.shake(0.3); } else zap(0.7, 0.7); this.wave(0, 0, this.k.state().r, 0.35, f.what === "turn" ? side(f.n) : "#ffffff"); }
    if (f.what === "bump") {
      const far = f.n > 9, no = f.n % 10; if (far) { this.wave(f.x, f.y, 2.6, 0.35, GOLD); play("boom", mine ? 0.6 : 0.3, 1.7); this.field?.kick(); this.field?.crowd.cheer(0.6); }
      for (const o of this.k.state().things.values()) { if (o.kind === "bumper" && o.n === no) { const u = this.found(o); if (u) u.hit = far ? 1.6 : 1; } }
      F.sparks(f.x, 0.8, f.y, far ? 30 : 10, GOLD, { a: f.a, cone: far ? 0.9 : 1.4, speed: far ? 15 : 9 }); sound("ding", mine ? 0.8 : 0.35, 1.2 + no * 0.18); play("hit", mine ? 0.7 : 0.25); if (mine) F.shake(0.2);
    }
    if (f.what === "ring") { this.ringAt = this.time; this.field?.drop(f.n); play("break", 0.8); play("boom", 0.8, 1.2); F.shake(0.5); }
    if (f.what === "last") { this.fury = true; this.calm = 2.2; this.core?.rage(); this.pulled = 1; this.field?.crowd.cheer(1.5); sound("creak", 1, 0.7); sound("whoom", 0.9, 0.8); }
    return true;
  }
  private wave(x: number, y: number, r: number, long: number, c: string): void { if (this.waves.length < 16) this.waves.push({ x, y, r, long, c, t: 0 }); }
  private found(t: Thing): { hit: number } | null { let u: { hit: number } | null = null; this.root.traverse((o) => { if (o.userData.thing === t) u = o.userData as { hit: number }; }); return u; }

  override dispose(): void { this.signs.dispose(); }
  override plate(p: Player): string {
    return p.alive && p === this.k.state().players.get(this.k.me) ? p.tag === PLUS ? "+" : "−" : "";
  }
  override buttons(p: Player): [string, string] { return [p.tag === PLUS ? "Turn blue" : "Turn red", ""]; }
  override how(): [string, string] { return ["Turn red or blue. Same colour pushes, other colour pulls", ""]; }
  override ready(p: Player): number { return 1 - p.meter / Math.max(0.05, this.k.content().magnets.main.flipPause); }
  override status(p?: Player): string {
    const s = this.k.state(), core = this.warn > 0 ? [...s.things.values()].find((t) => t.kind === "core") : undefined;
    if (!p?.alive) return "";
    if (this.fury) {
      for (const t of s.things.values()) if (t.kind === "beam" && t.r < this.k.content().magnets.main.beamWarn) return "Light changing colour!";
      return "";
    }
    return core ? (p.tag === core.n ? "Hold your colour!" : `Turn ${core.n === PLUS ? "red +" : "blue −"} now!`) : s.beat < this.k.content().magnets.main.rings && s.clock < this.k.content().magnets.main.ringWarn ? "The edge falls!" : "";
  }
}
const MIDDLE: Place = { x: 0, y: 0, z: 0, aim: 0 };
const GLOW = new THREE.Color("#ffe6a0"), push0 = (p: Player) => Math.hypot(p.vx, p.vy);
/** What is left of somebody: a crushed can with a lid, a stripe and a dent. White takes the colour of who it was. */
function canShape(): THREE.BufferGeometry {
  const N = 20, rows: [number, number, number][] = [[0, -0.2, 0.5], [0.4, -0.2, 0.5], [0.46, -0.16, 0.75], [0.44, -0.08, 1], [0.5, -0.02, 1], [0.41, 0.04, 1.6], [0.48, 0.1, 1], [0.46, 0.16, 0.75], [0.4, 0.2, 0.9], [0, 0.17, 0.6]], at: number[] = [], rgb: number[] = [], index: number[] = [];
  rows.forEach(([r, y, c], i) => { for (let k = 0; k <= N; k++) { const a = ((k % N) / N) * Math.PI * 2, d = 1 + 0.1 * Math.sin(a * 3 + i) + 0.06 * Math.sin(a * 7 - i * 2); at.push(Math.cos(a) * r * d * 1.15, y + 0.05 * Math.sin(a * 2 + 1) * (r ? 1 : 0), Math.sin(a) * r * d * 0.9); rgb.push(c, c, c); if (i && k) { const o = i * (N + 1) + k, l = o - N - 1; index.push(l - 1, o - 1, l, l, o - 1, o); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}

// ---------------------------------------------------------------- sound

/** Electricity that jumps over. */
function zap(near: number, speed: number): void { sound("sizzle", near, speed * 1.7); play("chip", near, 1); }

// ---------------------------------------------------------------- the floor and the machine around it

/** Steel plates on the world, with paint that wears off. */
function steel(color: string, size: number, free: (() => void)[]) {
  const m = solid({ color, roughness: 0.5, metalness: 0.45 }); free.push(() => m.dispose());
  patch(m, { key: `magnet-steel${size}`, uniforms: { grime: noiseUniform }, head: `uniform sampler2D grime; varying vec3 vSteel; ${PLATES}`, vertex: "vSteel = (modelMatrix * vec4(transformed, 1.)).xyz;", color: `plateRough = .48; plates(vSteel.xz + vec2(40., 40. + vSteel.y), ${size.toFixed(2)}, diffuseColor.rgb, plateRough);`, rough: "roughnessFactor = plateRough;" });
  return m;
}

class Field {
  readonly full: number; readonly least: number; fury = 0;
  readonly obj = new THREE.Group();
  private drops = { value: new Float32Array(RINGS).fill(-1) };
  private next = { value: new THREE.Vector4(0, 0, 0, 0) };
  private rings: THREE.Mesh[] = [];
  private turning: { o: THREE.Object3D; speed: number; axis: "x" | "y" | "z" }[] = [];
  private coils: THREE.Vector3[] = [];
  private drums!: Many; private gap = 4; private spun = 0;
  private balls!: Many; private lane = 0;
  private flippers: { o: THREE.Object3D; s: number }[] = []; private flap = 0;
  private bulbs!: THREE.InstancedMesh;

  constructor(R: number, M: Parameters<typeof ringAt>[2], light: boolean, lamps: Lamps) {
    this.full = R; this.rule = M; this.least = ringAt(R, M.rings, M);
    const size = light ? 1024 : 2048, map = drawn(size, (g, s) => art(g, s)), free: (() => void)[] = [() => map.dispose()], own = <T extends { dispose(): void }>(g: T) => { free.push(() => g.dispose()); return g; };
    const top = own(solid({ map, roughness: 0.42, metalness: 0.42, vertexColors: true }));
    patch(top, { key: "magnet-field", uniforms: { drops: this.drops, next: this.next, time: clock, noise: noiseUniform, grime: noiseUniform }, attributes: "attribute vec4 fall;", rough: "roughnessFactor = plateRough;",
      head: `uniform float drops[${RINGS}]; uniform vec4 next; uniform float time; uniform sampler2D noise; varying vec3 vWhere; varying float vRing; uniform sampler2D grime; ${PLATES}`,
      move: `vRing = fall.z; vWhere = position; int i = int(fall.z + .5); float t = i < ${RINGS} ? drops[i] - fall.w * .3 : -1.;
        if (t > 0.) { vec3 o = vec3(fall.x, -.25, fall.y), d = transformed - o; float s = (fall.w - .5) * 5., a = t * (1.5 + s * .4), b = t * s; mat2 A = mat2(cos(a), -sin(a), sin(a), cos(a)), B = mat2(cos(b), -sin(b), sin(b), cos(b)); vec2 w = normalize(fall.xy); float al = dot(d.xz, w); vec3 e = vec3(d.x - w.x * al, d.y, d.z - w.y * al); vec2 q = A * vec2(al, d.y); d = vec3(e.x + w.x * q.x, q.y, e.z + w.y * q.x); d.xz = B * d.xz; transformed = o + d + vec3(w.x * t * 1.2, -t * t * 11., w.y * t * 1.2); }
        else if (abs(fall.z - next.x) < .5) { float sag = smoothstep(fall.w * .55, 1., next.y), al = dot(transformed.xz, normalize(fall.xy)) - length(fall.xy); transformed.y += sin(time * 38. + fall.w * 40.) * .035 * next.y * next.y - sag * sag * (.16 + .1 * al); }`,
      color: "plateRough = .4; plates(vWhere.xz + 40., 2.3, diffuseColor.rgb, plateRough); if (vWhere.y < -.05) diffuseColor.rgb *= mix(vec3(1.), vec3(1.5, .62, .4), smoothstep(-.05, -.5, vWhere.y));",
      light: "if (abs(vRing - next.x) < .5 && next.y > 0.) { float rim = smoothstep(next.z - .75, next.z - .05, length(vWhere.xz)), w = .62 + .38 * sin(time * 8.); totalEmissiveRadiance += vec3(1., .13, .03) * w * rim * smoothstep(0., .25, next.y) * 1.5; }" });
    // The rings, each in plates that fall one by one, and the part in the middle that stays.
    const cut = Array.from({ length: M.rings + 1 }, (_, i) => ringAt(R, i, M));
    for (let i = 0; i <= M.rings; i++) { const m = new THREE.Mesh(own(plates(i < M.rings ? cut[i + 1] : 0, cut[i], i < M.rings ? i : 99, R, i < M.rings ? Math.max(8, Math.round(cut[i] * 2.1)) : 1)), top); m.receiveShadow = true; m.frustumCulled = false; this.obj.add(m); this.rings.push(m); }

    const P = R + 3, things = new THREE.Group(), dark = steel("#3b4278", 1.1, free), deep = steel("#2b2f5c", 2.6, free), copper = mat(COPPER, { metal: 0.65, rough: 0.32 }), chrome = mat(STEEL, { metal: 0.7, rough: 0.2 }), rose = mat(RED, { rough: 0.38, glow: 0.12 }), azure = mat(BLUE, { rough: 0.38, glow: 0.12 }), gold = mat(GOLD, { metal: 0.5, rough: 0.35 }), cream = mat(CREAM);
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = things) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    // What holds up the middle: a fat coil on a pillar.
    const mid = cut[M.rings];
    add(puck(mid * 0.62, 9, 0.05, 32), dark, 0, -5.1, 0); add(puck(mid * 0.9, 0.35, 0.08, 40), chrome, 0, -0.75, 0);
    const wind = own(new THREE.TorusGeometry(mid * 0.68, 0.16, 8, 40).rotateX(Math.PI / 2)); for (let i = 0; i < 12; i++) add(wind, copper, 0, -1.25 - i * 0.33, 0);

    // The hole: a hot wall, and what is at the bottom.
    const lining = own(solid({ color: "#3a3a5e", roughness: 0.5, metalness: 0.5, side: THREE.BackSide })), wall = new THREE.Mesh(own(new THREE.CylinderGeometry(P, P * 0.96, TABLE - HOT, 72, 1, true)), lining);
    patch(lining, { key: "magnet-wall", uniforms: { grime: noiseUniform, time: clock }, head: `uniform sampler2D grime; uniform float time; varying vec2 vPit; varying float vDeep; ${PLATES}`, vertex: `vPit = vec2(uv.x * ${(Math.round((P * Math.PI * 2) / 1.7) * 1.7).toFixed(2)}, position.y); vDeep = uv.y;`,
      color: "plateRough = .5; plates(vPit + 60., 1.7, diffuseColor.rgb, plateRough); vec2 seam = abs(fract((vPit + 60.) / 1.7) - .5); diffuseColor.rgb *= 1. - .75 * smoothstep(.47, .5, max(seam.x, seam.y)); float bolt = length((abs(seam - .5) - .07) * 1.7); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .5, .62), smoothstep(.06, .04, bolt));", rough: "roughnessFactor = plateRough;",
      light: "float heat = pow(1. - vDeep, 2.) * (.85 + .15 * sin(time * 2. + vPit.x)); totalEmissiveRadiance += vec3(1., .24, .04) * heat * (.25 + 1.6 * diffuseColor.rgb);" }); wall.position.y = (TABLE + HOT) / 2; this.obj.add(wall);
    const fire = new THREE.Mesh(own(new THREE.CircleGeometry(P, 48).rotateX(-Math.PI / 2)), own(new THREE.ShaderMaterial({ uniforms: { noise: noiseUniform, time: clock }, vertexShader: "varying vec2 q; void main() { q = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec2 q; uniform sampler2D noise; uniform float time; void main() { vec2 w = texture2D(noise, q * .03 + time * .01).rg - .5, p = q * .055 + w * .22; float a = texture2D(noise, p + time * vec2(.012, .006)).r, b = texture2D(noise, p * 2.3 - time * vec2(.01, .017)).g, crust = smoothstep(.42, .62, a * .6 + b * .4); vec3 hot = mix(vec3(2.6, .62, .06), vec3(3.4, 1.7, .35), smoothstep(.4, .15, a)); vec3 c = mix(hot, vec3(.16, .035, .03), crust); c *= .75 + .25 * sin(time * 1.7 + a * 9.); gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }))); fire.position.y = HOT; this.obj.add(fire);
    // Rollers with teeth above the fire.
    const teeth = own(rollers(P)), iron = mat("#4a4468", { metal: 0.5, rough: 0.45 });
    this.drums = new Many(teeth, iron, 5); this.drums.mesh.castShadow = false; this.obj.add(this.drums.mesh); this.gap = P * 0.43;

    // The table of the machine around the hole.
    const table = new THREE.Mesh(own(new THREE.RingGeometry(P - 0.05, 46, 72, 1).rotateX(-Math.PI / 2)), deep); table.position.y = TABLE; table.receiveShadow = true; this.obj.add(table);
    const lip = (r0: number, r1: number, y0: number, y1: number, m: THREE.Material) => { const e = 0.07, g = own(new THREE.LatheGeometry([[r1, y0], [r1, y1 - e], [r1 - e, y1], [r0 + e, y1], [r0, y1 - e], [r0, y0]].map(([a, b]) => new THREE.Vector2(a, b)), 96)); add(g, m, 0, 0, 0); };
    lip(P - 0.1, P + 0.5, TABLE - 1.2, TABLE + 0.32, surface("metal", { color: "#d98a2e", second: "#c2701f", size: 1.1, wear: 1, rough: 0.4, metal: 0.4 })); lip(P - 0.16, P + 0.02, TABLE - 1.3, TABLE - 0.95, chrome); lip(P + 1.15, P + 1.3, TABLE, TABLE + 0.42, chrome); lip(P + 2.75, P + 2.9, TABLE, TABLE + 0.42, chrome); lip(P + 1.3, P + 2.75, TABLE - 1, TABLE + 0.04, mat("#1d1c44", { rough: 0.35 }));
    // Neon in the table.
    for (const [r, c] of [[P + 3.5, RED], [P + 3.9, BLUE], [P + 8.2, "#c04bff"]] as const) { const g = own(new THREE.TorusGeometry(r, 0.055, 6, 96).rotateX(Math.PI / 2)); add(g, mat(c, { glow: 2.4 }), 0, TABLE + 0.08, 0).castShadow = false; }

    // Horseshoes as tall as a house, with their feet on the table.
    const spots: [number, number, number, number][] = [[-0.86, -0.62, 0.5, 1.15], [0.86, -0.62, -0.5, 1.15], [-1.02, 0.42, 1.2, 0.9], [1.02, 0.42, -1.2, 0.9]];
    for (const [x, z, turn, k] of spots) {
      const g = new THREE.Group(), l = P + 5.4; g.position.set(x * l, TABLE, z * l); g.rotation.y = turn; g.scale.setScalar(k * 1.5); things.add(g);
      const bend = own(new THREE.TorusGeometry(1.35, 0.52, 14, 20, Math.PI / 2)); add(bend, rose, 0, 1.2, 0, g).rotation.z = 0; add(bend, azure, 0, 1.2, 0, g).rotation.z = Math.PI / 2;
      add(puck(0.52, 1.5, 0.04, 20), rose, 1.35, 0.62, 0, g); add(puck(0.52, 1.5, 0.04, 20), azure, -1.35, 0.62, 0, g); add(puck(1.0, 0.3, 0.06, 24), chrome, 1.35, 0.1, 0, g); add(puck(1.0, 0.3, 0.06, 24), chrome, -1.35, 0.1, 0, g);
    }
    // Coils with a silver ring on top, that spark at each other.
    for (const [x, z, h] of [[-0.42, -1.12, 4.4], [0.42, -1.12, 4.4], [-1.22, -0.1, 3.8], [1.22, -0.1, 3.8], [-0.98, 0.98, 2.6], [0.98, 0.98, 2.6]]) {
      const l = P + 5.1, g = new THREE.Group(); g.position.set(x * l, TABLE, z * l); things.add(g);
      add(puck(1.15, 0.5, 0.08, 28), dark, 0, 0.25, 0, g); add(puck(0.55, h - 0.6, 0.03, 20), cream, 0, h / 2, 0, g); const w = own(new THREE.TorusGeometry(0.62, 0.1, 6, 24).rotateX(Math.PI / 2)); for (let y = 0.7; y < h - 0.5; y += 0.24) add(w, copper, 0, y, 0, g);
      add(own(new THREE.TorusGeometry(0.72, 0.34, 12, 28).rotateX(Math.PI / 2)), chrome, 0, h, 0, g); add(G.ball, chrome, 0, h + 0.35, 0, g).scale.setScalar(0.42); this.coils.push(new THREE.Vector3(x * l, TABLE + h + 0.4, z * l));
    }
    // Round lights with a star, as on every pinball table.
    [[-1.42, 0.12], [1.42, 0.12], [-0.72, 1.3], [0.72, 1.3], [-0.02, -1.42], [-1.55, -0.6], [1.55, -0.6]].forEach(([x, z], i) => { const l = P + 3.6, c = [GOLD, "#c04bff", RED, BLUE, GOLD, BLUE, RED][i]; add(puck(1.25, 0.24, 0.07, 32), chrome, x * l, TABLE + 0.12, z * l); add(puck(1.02, 0.3, 0.05, 32), mat(c, { glow: 0.7, rough: 0.3 }), x * l, TABLE + 0.16, z * l); const s = add(own(star(0.75, 0.34)), cream, x * l, TABLE + 0.32, z * l); s.rotation.y = i; });
    // Bolts and pipes.
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; add(puck(0.13, 0.1, 0.03, 6), chrome, Math.cos(a) * (P + 0.82), TABLE + 0.05, Math.sin(a) * (P + 0.82)); }
    this.obj.add(bake(things));

    // Gears that turn into each other.
    for (const [x, z, r, n, s] of [[-1.32, 0.86, 2.6, 18, 0.35], [-1.68, 0.36, 1.75, 12, -0.525], [1.32, 0.86, 2.6, 18, -0.35], [1.68, 0.36, 1.75, 12, 0.525]]) { const o = new THREE.Mesh(own(gear(r, n)), gold); o.position.set(x * (P + 3.2), TABLE + 0.3, z * (P + 3.2)); o.castShadow = o.receiveShadow = true; this.obj.add(o); this.turning.push({ o, speed: s, axis: "y" }); }
    // The two flippers at the front, that everybody knows.
    for (const s of [-1, 1]) { const o = new THREE.Group(); put(o, own(flipper(4.2, 0.62, 0.3, 0.7)), cream); put(o, own(flipper(4.35, 0.78, 0.44, 0.42)), rose, 0, 0, 0).position.y = -0.06; put(o, puck(0.34, 0.9, 0.05, 20), chrome, 0, 0.1, 0); o.position.set(s * (P * 0.62 + 2.1), TABLE + 0.62, P + 2.3); bake(o); this.obj.add(o); this.flippers.push({ o, s }); }
    // Steel balls that race around the hole.
    this.balls = new Many(G.ball, mat("#eef2ff", { metal: 0.92, rough: 0.08 }), 5); this.obj.add(this.balls.mesh); this.lane = P + 2.02;
    // Screws and nuts that came to watch.
    const seats: Seat[] = [], full: [number, number, number][] = [...spots.map(([x, z]): [number, number, number] => [x * (P + 5.4), z * (P + 5.4), 3.6]), ...this.coils.map((c): [number, number, number] => [c.x, c.z, 1.7]), ...[[-1.32, 0.86], [-1.68, 0.36], [1.32, 0.86], [1.68, 0.36]].map(([x, z]): [number, number, number] => [x * (P + 3.2), z * (P + 3.2), 3.2])];
    for (let row = 0; row < 3; row++) { const q = P + 4.6 + row * 1.25, n = Math.round((q * Math.PI * 2) / 1.2); for (let i = 0; i < n; i++) { const a = ((i + (row % 2) * 0.5) / n) * Math.PI * 2, x = Math.cos(a) * q, z = Math.sin(a) * q; if (z > P * 0.55 || (light && row > 1) || full.some(([u, v, d]) => Math.hypot(x - u, z - v) < d)) continue; seats.push({ x, z, y: TABLE + row * 0.22, color: ["#b8323f", "#3a63b8", "#c9983a", "#8a3fc0", "#3aa890"][(i * 7 + row * 3) % 5] }); } }
    this.crowd = new Crowd(seats, "bolt", 1.15); this.obj.add(this.crowd.obj);
    // Lamps that run around the edge.
    const n = 60, bulb = new THREE.InstancedMesh(own(new THREE.SphereGeometry(0.15, 10, 8)), own(new THREE.MeshBasicMaterial()), n), o = new THREE.Object3D(); bulb.frustumCulled = false; free.push(() => bulb.dispose());
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; o.position.set(Math.cos(a) * (P + 0.2), TABLE + 0.38, Math.sin(a) * (P + 0.2)); o.updateMatrix(); bulb.setMatrixAt(i, o.matrix); bulb.setColorAt(i, new THREE.Color("#fff")); } this.bulbs = bulb; this.obj.add(bulb);

    // Light on the table, and from the fire.
    let l = 0; const lamp = (x: number, y: number, z: number, color: string, size: number, pool: number, power: number, floor = TABLE) => { const v = { x, y, z, color, size, pool, power, floor }; if (this.lampsAt < l + 1) { lamps.add(v); this.lampsAt++; } else lamps.set(l, v); l++; };
    this.lampsAt = lamps.obj.userData.used ?? 0;
    for (const [x, z] of spots) { lamp(x * (P + 5.4), TABLE + 1, z * (P + 5.4), z < 0 ? "#7f8cff" : "#c04bff", 0, 6.5, 0.5); }
    for (const c of this.coils) lamp(c.x, c.y, c.z, "#8fb4ff", 2.6, 4.5, 0.55); lamp(0, HOT + 1, 0, "#ff6a1e", P * 1.1, 0, 0.5); lamp(0, 0, 0, "#ffd9a8", 0, R * 0.95, 0.12, 0);
    lamps.obj.userData.used = this.lampsAt;
    this.obj.userData.free = () => free.forEach((f) => f());
  }
  private lampsAt = 0; crowd!: Crowd; private popped = 0; private puffs = 0; private rule: Parameters<typeof ringAt>[2];
  drop(n: number): void { this.drops.value[n - 1] = 0.001; }
  kick(): void { this.flap = 1; }
  private c = new THREE.Color();
  update(dt: number, gone: number, warn: number, bolts: Bolts, time: number, fx: Stagehand["fx"], left: number): void {
    const d = this.drops.value;
    for (let i = 0; i < RINGS; i++) { if (i < gone) d[i] = d[i] < 0 ? 9 : d[i] + dt; else d[i] = -1; }
    this.rings.forEach((r, i) => { if (i < this.rings.length - 1) { r.visible = i >= gone || (d[i] < 2.2); if (software) { r.position.y = i < gone ? -d[i] * d[i] * 11 : 0; } } });
    const out = ringAt(this.full, gone, this.rule), inn = ringAt(this.full, gone + 1, this.rule); this.next.value.set(gone, warn, out, 0);
    // Its bolts pop out one by one, and in the last second there is smoke from the seams.
    if (warn > 0) { const n = Math.floor(warn * 16); if (n !== this.popped) { this.popped = n; const a = n * 2.4 + gone, q = n % 2 ? out - 0.3 : inn + 0.2; fx.burst(Math.cos(a) * q, 0.15, Math.sin(a) * q, 2, STEEL, { speed: 1.6, up: 7, life: 0.8, size: 0.13 }); fx.sparks(Math.cos(a) * q, 0.1, Math.sin(a) * q, 5, "#ffc35a", { speed: 2.5, up: 5, life: 0.35, size: 0.045 }); sound("tick", 0.5, 0.7 + (n % 3) * 0.12); } if (left < 1.1 && (this.puffs += dt * (software ? 6 : 26)) > 1) { this.puffs = 0; const a = Math.random() * 6.2832, q = Math.random() < 0.6 ? inn : inn + (out - inn) * Math.random(); fx.smoke(Math.cos(a) * q, 0.05, Math.sin(a) * q, 1, "#b9b2cc", { speed: 0.5, up: 1.7, size: 0.4, life: 0.6 }); } } else this.popped = 0; if (this.fury && !warn) warn = 0.01; this.crowd.update(dt, time);
    this.spun += dt * (1.5 + this.fury * 2); for (let i = -2; i <= 2; i++) { const o = this.drums.o; o.position.set(0, HOT + 1.7, i * this.gap); o.scale.set(Math.sqrt(1 - (i * 0.43) ** 2), 1, 1); o.rotation.set(i % 2 ? this.spun : -this.spun, 0, 0); this.drums.set(i + 2); } this.drums.show(5);
    for (const t of this.turning) t.o.rotation[t.axis] += t.speed * dt;
    this.flap = Math.max(0, this.flap - dt * 2.2); const up = Math.sin(Math.min(1, this.flap * 1.6) * Math.PI) ** 0.5 || 0;
    for (const f of this.flippers) f.o.rotation.y = f.s < 0 ? -0.42 + up * 0.85 : Math.PI + 0.42 - up * 0.85;
    const o = this.balls.o; for (let i = 0; i < 5; i++) { const a = time * 0.75 + i * 0.17 + (i > 2 ? 2.6 : 0); o.position.set(Math.cos(a) * this.lane, TABLE + 0.6, Math.sin(a) * this.lane); o.scale.setScalar(0.56); o.rotation.set(0, 0, 0); this.balls.set(i); } this.balls.show(5);
    const n = this.bulbs.count; for (let i = 0; i < n; i++) { const on = (i + Math.floor(time * 4)) % 4 === 0; this.bulbs.setColorAt(i, warn ? this.c.set("#ff3a1e").multiplyScalar(1.7 + 0.9 * Math.sin(time * 8 - i * 0.42)) : this.c.set(i % 2 ? "#ffd58a" : "#ffb04a").multiplyScalar(on ? 3 : 0.55)); } this.bulbs.instanceColor!.needsUpdate = true;
    // Now and then two of the coils find each other.
    const beat = Math.floor(time * 1.6), k = 1 - (time * 1.6 - beat), a = beat % this.coils.length, b = (a + 2) % this.coils.length, p = this.coils[a], q = this.coils[a < 2 ? 1 - a : b];
    if (k > 0.45) bolts.add(p.x, p.y, p.z, q.x, q.y, q.z, SPARK, 0.13, 1.1, (k - 0.45) * 1.5);
  }
}
const SPARK = new THREE.Color("#9fb6ff");

/** Plates of one ring. `fall` says around which place each turns when it goes, in which ring it is, and when it goes. */
function plates(r0: number, r1: number, ring: number, R: number, n: number): THREE.BufferGeometry {
  const at: number[] = [], up: number[] = [], uv: number[] = [], rgb: number[] = [], fall: number[] = [], index: number[] = [], gap = 0.025, e = 0.05, deep = -0.5, arcs = n > 1 ? 5 : 64;
  const v = new THREE.Vector3(), white = 1;
  for (let s = 0; s < n; s++) {
    const a0 = (s / n) * Math.PI * 2 + (n > 1 ? gap / r1 : 0) + ring * 0.21, a1 = ((s + 1) / n) * Math.PI * 2 - (n > 1 ? gap / r1 : 0) + ring * 0.21, am = (a0 + a1) / 2, rm = (r0 + r1) / 2, seed = Math.abs(Math.sin(s * 91.7 + ring * 13.3)), ri = r0 ? r0 + gap : 0, ro = r1 - gap;
    const strip = (ra: number, ya: number, rb: number, yb: number, nr: number, ny: number, shade: number) => {
      const i = at.length / 3;
      for (let k = 0; k <= arcs; k++) { const a = a0 + ((a1 - a0) * k) / arcs, c = Math.cos(a), z = Math.sin(a); for (const [r, y] of [[ra, ya], [rb, yb]]) { at.push(c * r, y, z * r); v.set(c * nr, ny, z * nr).normalize(); up.push(v.x, v.y, v.z); uv.push(0.5 + (c * r) / R / 2, 0.5 - (z * r) / R / 2); rgb.push(shade, shade, shade); fall.push(Math.cos(am) * rm, Math.sin(am) * rm, ring, seed); } if (k < arcs) index.push(i + k * 2, i + k * 2 + 2, i + k * 2 + 1, i + k * 2 + 1, i + k * 2 + 2, i + k * 2 + 3); }
    };
    strip(ri + (ri ? e : 0), 0, ro - e, 0, 0, 1, white); strip(ro - e, 0, ro, -e, 1, 1, 1.7); strip(ro, -e, ro - 0.05, deep, 1, 0, 0.5); if (ri) { strip(ri, -e, ri + e, 0, -1, 1, 1.7); strip(ri + 0.05, deep, ri, -e, -1, 0, 0.5); }
    if (n > 1) for (const [a, w] of [[a0, -1], [a1, 1]]) { const i = at.length / 3, c = Math.cos(a), z = Math.sin(a); for (const [r, y] of [[ri, -e], [ro, -e], [ri, deep], [ro, deep]]) { at.push(c * r, y, z * r); up.push(-z * w, 0, c * w); uv.push(0.5 + (c * r) / R / 2, 0.5 - (z * r) / R / 2); rgb.push(0.5, 0.5, 0.5); fall.push(Math.cos(am) * rm, Math.sin(am) * rm, ring, seed); } if (w > 0) index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); else index.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); g.setAttribute("fall", new THREE.Float32BufferAttribute(fall, 4)); g.setIndex(index);
  return g;
}

/** What is printed on the table: rays, lightning, arrows and stars. */
function art(g: CanvasRenderingContext2D, s: number): void {
  const c = s / 2, ray = (n: number, r0: number, r1: number, color: string, wide = 0.5, turn = 0) => { g.fillStyle = color; for (let i = 0; i < n; i++) { const a = ((i + turn) / n) * Math.PI * 2, w = (Math.PI / n) * wide; g.beginPath(); g.arc(c, c, r1 * c, a - w, a + w); g.arc(c, c, r0 * c, a + w, a - w, true); g.fill(); } };
  const ring = (r: number, w: number, color: string) => { g.strokeStyle = color; g.lineWidth = w * s; g.beginPath(); g.arc(c, c, r * c, 0, 7); g.stroke(); };
  g.fillStyle = "#4a5296"; g.fillRect(0, 0, s, s);
  ray(16, 0, 1.02, "#424a8c", 1); ray(16, 0.36, 0.7, "#5a64ad", 0.5, 0.5);
  // A star around the middle.
  g.fillStyle = "#f0d9a4"; g.beginPath(); for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, r = (i % 2 ? 0.24 : i % 4 ? 0.31 : 0.36) * c; g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); } g.fill();
  g.fillStyle = "#363d7a"; g.beginPath(); for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, r = (i % 2 ? 0.218 : i % 4 ? 0.285 : 0.33) * c; g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); } g.fill();
  ring(0.2, 0.004, "#f0d9a4");
  // Red and blue lightning, turn by turn.
  for (let i = 0; i < 8; i++) { g.save(); g.translate(c, c); g.rotate(((i + 0.5) / 8) * Math.PI * 2); g.translate(0, -0.53 * c); g.scale(c, c); g.beginPath(); for (const [x, y] of [[-0.02, -0.12], [0.06, -0.12], [0.025, -0.03], [0.07, -0.03], [-0.03, 0.13], [-0.005, 0.015], [-0.055, 0.015]]) g.lineTo(x, y); g.closePath(); g.lineJoin = "round"; g.lineWidth = 0.026; g.strokeStyle = "#f0d9a4"; g.stroke(); g.fillStyle = i % 2 ? "#e8a23c" : "#8b5fd0"; g.fill(); g.restore(); }
  ring(0.7, 0.006, "#f0d9a4"); ring(0.725, 0.002, "#f0d9a4");
  // Arrows to the outside with a light in them, and dots.
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; g.save(); g.translate(c, c); g.rotate(a); g.translate(0, -0.79 * c); g.scale(c, c); if (i % 3 === 0) { g.fillStyle = "#e8a23c"; g.beginPath(); g.moveTo(0, -0.05); g.lineTo(0.04, 0.02); g.lineTo(-0.04, 0.02); g.fill(); } else { g.fillStyle = "#6c77c4"; g.beginPath(); g.arc(0, 0, 0.016, 0, 7); g.fill(); } g.restore(); }
  // The edge.
  g.save(); g.beginPath(); g.arc(c, c, c * 1.01, 0, 7); g.arc(c, c, c * 0.925, 0, 7, true); g.clip(); for (let i = 0; i < 96; i++) { g.fillStyle = i % 2 ? "#f2b632" : "#2a2850"; g.beginPath(); g.moveTo(c, c); g.arc(c, c, c * 1.5, (i / 96) * Math.PI * 2, ((i + 1) / 96) * Math.PI * 2); g.fill(); } g.restore(); ring(0.925, 0.005, "#f0d9a4");
}
function star(r1: number, r0: number): THREE.BufferGeometry { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? r0 : r1; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(r, 0); } s.closePath(); return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); }
function gear(r: number, n: number): THREE.BufferGeometry {
  const s = new THREE.Shape(), k = 0.2; for (let i = 0; i < n; i++) for (const [t, q] of [[0, r - k], [0.18, r + k], [0.5, r + k], [0.68, r - k]]) { const a = ((i + t) / n) * Math.PI * 2; if (i || t) s.lineTo(Math.cos(a) * q, Math.sin(a) * q); else s.moveTo(Math.cos(a) * q, Math.sin(a) * q); } s.closePath();
  for (let i = 0; i < 5; i++) { const h = new THREE.Path(), a = (i / 5) * Math.PI * 2; h.absarc(Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58, r * 0.2, 0, Math.PI * 2, true); s.holes.push(h); }
  return new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1, curveSegments: 10 }).rotateX(-Math.PI / 2);
}
function flipper(long: number, r0: number, r1: number, h: number): THREE.BufferGeometry { const s = new THREE.Shape(); s.absarc(0, 0, r0, Math.PI / 2, Math.PI * 1.5); s.lineTo(long, -r1); s.absarc(long, 0, r1, -Math.PI / 2, Math.PI / 2); s.lineTo(0, r0); return new THREE.ExtrudeGeometry(s, { depth: h, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2, curveSegments: 10 }).rotateX(-Math.PI / 2).translate(0, -h / 2, 0); }
/** A drum with rows of teeth, along x. */
function rollers(P: number): THREE.BufferGeometry {
  const at: number[] = [], up: number[] = [], index: number[] = [], long = P * 2, r = 1.15, n = 14, v = new THREE.Vector3(), quad = (p: number[][], k: number[]) => { const i = at.length / 3; for (const q of p) { at.push(...q); v.set(k[0], k[1], k[2]).normalize(); up.push(v.x, v.y, v.z); } index.push(i, i + 1, i + 2, i, i + 2, i + 3); }, on = (a: number, q: number) => [Math.cos(a) * q, Math.sin(a) * q];
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, [y0, z0] = on(a, r), [y1, z1] = on(b, r); quad([[-long / 2, y0, z0], [-long / 2, y1, z1], [long / 2, y1, z1], [long / 2, y0, z0]], [0, y0 + y1, z0 + z1]); }
  const cols = Math.round(long / 1.3); for (let c = 0; c < cols; c++) for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832 + c * 0.42, x = -long / 2 + (c + 0.5) * (long / cols), w = 0.36, t = 0.3, [y0, z0] = on(a - t, r - 0.05), [y1, z1] = on(a + t, r - 0.05), [y2, z2] = on(a + 0.16, r + 0.95); const A = [x - w, y0, z0], B = [x + w, y0, z0], C = [x + w, y1, z1], D = [x - w, y1, z1], E = [x - w * 0.4, y2, z2], F = [x + w * 0.4, y2, z2], [m0, n0] = on(a - 1, 1), [m1, n1] = on(a + 1.3, 1), [m2, n2] = on(a, 0.4); quad([A, E, F, B], [0, m0, n0]); quad([D, C, F, E], [0, m1, n1]); quad([B, F, F, C], [1, m2, n2]); quad([A, D, E, E], [-1, m2, n2]); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setIndex(index); return g;
}

function bumper(t: Thing): THREE.Group {
  const g = new THREE.Group(), cap = new THREE.Group(), color = [GOLD, "#ff6bd0", "#4be0c0"][t.n % 3], r = t.r, glow = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.3 }), low = new THREE.Group();
  put(low, puck(r * 1.25, 0.12, 0.04, 28), mat(STEEL, { metal: 0.6, rough: 0.25 }), 0, 0.06, 0); put(low, puck(r * 0.92, 0.62, 0.03, 24, r * 1.02), mat(CREAM), 0, 0.42, 0); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832; put(low, G.box, mat("#d8445a"), Math.cos(a) * r * 0.95, 0.42, Math.sin(a) * r * 0.95, [0.06, 0.56, 0.17]).rotation.y = -a; }
  bake(low); put(cap, puck(r * 1.35, 0.2, 0.07, 32), glow, 0, 0.84, 0); put(cap, G.half, glow, 0, 0.92, 0, [r * 1.12, 0.24, r * 1.12]); const s = star(r * 0.7, r * 0.32), m = put(cap, s, mat("#fff8e6", { glow: 0.5 }), 0, 1.17, 0, 1, false);
  m.position.y = 1.175; still(cap); g.add(low, cap); g.userData = { hit: 0, cap, glow, thing: t, free: () => { glow.dispose(); s.dispose(); } };
  return g;
}

// ---------------------------------------------------------------- the big magnet

/** It looks at you, gets angry before it flips, and laughs when somebody falls. */
class Core {
  readonly obj = new THREE.Group();
  private body = new THREE.Group(); private coat = new THREE.MeshStandardMaterial({ color: RED, emissive: RED, emissiveIntensity: 0.25, roughness: 0.32 });
  private eyes: { pupil: THREE.Object3D; lid: THREE.Object3D; at: THREE.Vector3 }[] = []; private brows: THREE.Object3D[] = []; private mouth!: THREE.Object3D; private teeth!: THREE.Object3D;
  private tips: THREE.Vector3[] = []; private stretch = 0; private pull = 0; private ha = 0; private low = 0; private mad = 0; private head = new THREE.Group(); private base = new THREE.Group(); private blink = 2; readonly r: number; private n = 1; private now = new THREE.Color(); private rings: THREE.Mesh;
  constructor(r: number) {
    this.r = r; const still_ = this.base, steel = mat(STEEL, { metal: 0.6, rough: 0.25 }), dark = mat("#262a52", { metal: 0.3, rough: 0.5 }), copper = mat(COPPER, { metal: 0.65, rough: 0.3 }), white = mat("#ffffff", { rough: 0.25 }), black = mat("#14122a", { rough: 0.2 }), geos: THREE.BufferGeometry[] = [], own = <T extends THREE.BufferGeometry>(g: T) => { geos.push(g); return g; };
    put(still_, puck(r * 1.12, 0.26, 0.07, 40), dark, 0, 0.13, 0); put(still_, puck(r * 1.0, 0.16, 0.05, 40), steel, 0, 0.32, 0); put(still_, puck(r * 0.74, 1, 0.02, 28), dark, 0, 0.8, 0);
    const w = own(new THREE.TorusGeometry(r * 0.8, 0.095, 8, 36).rotateX(Math.PI / 2)); for (let i = 0; i < 5; i++) put(still_, w, copper, 0, 0.5 + i * 0.155, 0); put(still_, puck(r * 1.0, 0.14, 0.04, 40), steel, 0, 1.24, 0);
    this.body.add(bake(still_), this.head);
    // The head, with two arms of a horseshoe.
    const skin = new THREE.Group(), hard = new THREE.Group(), looks = new THREE.Group(); hard.add(looks);
    put(skin, own(new THREE.SphereGeometry(1, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2)), this.coat, 0, 1.3, 0, [r * 1.02, r * 0.86, r * 1.02]);
    const line = new THREE.CatmullRomCurve3([[0.5, 0.55], [0.98, 0.62], [1.2, 0.95], [1.16, 1.42]].map(([x, y]) => new THREE.Vector3(x * r, 1.3 + y * r * 0.85, -0.1))), horn = own(new THREE.TubeGeometry(line, 14, r * 0.21, 12));
    for (const s of [-1, 1]) { const h = put(skin, horn, this.coat); if (s < 0) { h.scale.x = -1; const g = own(horn.clone()); g.scale(-1, 1, 1); const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } h.geometry = g; h.scale.x = 1; } const tip = put(hard, puck(r * 0.225, r * 0.34, 0.04, 16), steel, s * 1.15 * r, 1.3 + 1.55 * r * 0.85, -0.1); this.tips.push(tip.position.clone().setY(tip.position.y + r * 0.2)); }
    const face = new THREE.Group(); face.position.set(0, 1.3 + r * 0.3, r * 0.55); face.rotation.x = -0.52; this.head.add(face); looks.position.copy(face.position); looks.rotation.copy(face.rotation);
    for (const s of [-1, 1]) {
      const e = new THREE.Group(); e.position.set(s * r * 0.36, r * 0.16, r * 0.24); face.add(e); put(looks, G.ball, white, s * r * 0.36, r * 0.16, r * 0.24, [r * 0.31, r * 0.35, r * 0.24], false);
      const pupil = new THREE.Group(); e.add(pupil); put(pupil, G.ball, black, 0, 0, r * 0.17, [r * 0.15, r * 0.18, r * 0.1], false); put(pupil, G.ball, mat("#ffffff", { glow: 1 }), r * 0.05, r * 0.07, r * 0.265, r * 0.04, false); bake(pupil, false);
      const lid = put(e, own(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)), this.coat, 0, 0, 0, [r * 0.345, r * 0.385, r * 0.275], false); this.eyes.push({ pupil, lid, at: new THREE.Vector3() });
      const brow = put(face, bevel(r * 0.6, r * 0.14, r * 0.16, 0.03), dark, s * r * 0.37, r * 0.6, r * 0.36); this.brows.push(brow);
    }
    const m = (this.mouth = new THREE.Group()); m.position.set(0, -r * 0.34, r * 0.44); face.add(m); put(m, G.ball, black, 0, 0, 0, [r * 0.36, r * 0.17, r * 0.1], false); this.teeth = put(m, bevel(r * 0.5, r * 0.1, r * 0.08, 0.02), white, 0, r * 0.08, r * 0.06, 1, false); this.head.add(still(skin), bake(hard));
    const g = own(new THREE.TorusGeometry(1, 0.035, 8, 64).rotateX(Math.PI / 2)); this.rings = put(this.obj, g, mat("#ffffff", { glow: 1 }), 0, 0.05, 0, r * 1.3, false); this.rings.visible = false;
    this.obj.add(this.body); this.obj.userData.free = () => { this.coat.dispose(); geos.forEach((q) => q.dispose()); };
  }
  bite(): void { this.mad = Math.max(this.mad, 0.7); this.pull = 11; }
  pop(): void { this.pull = 9; this.stretch = -0.25; }
  rage(): void { this.mad = 2.4; this.pull = 5; }
  laugh(): void { this.ha = 1.1; }
  update(n: number, warn: number, dt: number, time: number, at: Actor | undefined, duck: number, near = 0, turn: number | null = null, pulled = 0): void {
    this.n = n; this.low += (duck - this.low) * Math.min(1, dt * 2.5); this.mad = Math.max(0, this.mad - dt);
    // It breathes between the two colours, twice a second at most, and ends on what it is going to be.
    const over = warn > 0 ? Math.max(Math.min(1, Math.max(0, (warn - 0.75) * 6)), (0.5 - 0.5 * Math.cos(time * 11)) * Math.min(1, warn * 3) * 0.85) : 0, c = this.now.copy(tone(n)).lerp(tone(3 - n), over), size = 0.86 - 0.12 * this.low, coil = 0.74 - 0.5 * this.low;
    this.base.scale.y = coil; this.head.position.y = -1.3 * (1 - coil);
    near = Math.max(near * 0.6, pulled); this.coat.color.copy(c); this.coat.emissive.copy(this.coat.color); this.coat.emissiveIntensity = 0.2 + warn * 0.35 + Math.min(1, this.mad) * 0.4;
    for (let left = Math.min(dt, 0.05); left > 0; left -= 0.008) { const h = Math.min(left, 0.008), rest = -0.2 * warn; this.pull += ((rest - this.stretch) * 260 - this.pull * 11) * h; this.stretch += this.pull * h; }
    this.ha = Math.max(0, this.ha - dt); const ha = this.ha > 0 ? Math.abs(Math.sin(this.ha * 15)) * 0.09 : 0, breath = Math.sin(time * 2.1) * 0.015, tall = 1 + this.stretch + ha + breath, wide = 1 / Math.sqrt(Math.max(0.4, tall));
    this.body.scale.set(wide * size, tall * size, wide * size); this.body.position.x = warn || this.mad || near > 0.1 ? Math.sin(time * 60) * 0.03 * Math.max(warn, Math.min(1, this.mad) * 1.4, near) : 0; this.body.rotation.z = this.ha > 0 ? Math.sin(this.ha * 9) * 0.05 : 0;
    if (turn !== null) { const to = Math.PI / 2 - turn, d = Math.atan2(Math.sin(to - this.body.rotation.y), Math.cos(to - this.body.rotation.y)); this.body.rotation.y += d * Math.min(1, dt * 18); at = undefined; }
    else {
    const a = at ? Math.atan2(at.x, Math.max(-0.5, at.y) + 3) : 0; this.body.rotation.y += (Math.max(-0.6, Math.min(0.6, a)) - this.body.rotation.y) * Math.min(1, dt * 5); }
    if ((this.blink -= dt) < -0.12) this.blink = 1.5 + Math.random() * 3;
    const shut = this.blink < 0 ? 1 : this.ha > 0 ? 0.62 : 0;
    for (const e of this.eyes) { const x = at ? Math.max(-1, Math.min(1, (at.x - this.body.rotation.y * 3) / 4)) : 0, y = at ? Math.max(-1, Math.min(0.8, -at.y / 6)) : 0; e.pupil.rotation.y += (x * 0.55 - e.pupil.rotation.y) * Math.min(1, dt * 12); e.pupil.rotation.x += (-y * 0.4 - e.pupil.rotation.x) * Math.min(1, dt * 12); const s = 1 - warn * 0.25; e.pupil.scale.set(s, s, 1); e.lid.rotation.x += ((-0.95 + shut * 1.7 + warn * 0.5) - e.lid.rotation.x) * Math.min(1, dt * 30); }
    this.brows.forEach((b, i) => { const s = i ? 1 : -1; b.rotation.z = s * (warn > 0 || this.mad > 0 || near > 0.25 || turn !== null ? 0.55 : this.ha > 0 ? -0.35 : 0.14); b.position.y = this.r * (0.62 - warn * 0.14 + (this.ha > 0 ? 0.12 : 0)); });
    const open = this.mad > 0 || turn !== null ? 1.5 : warn > 0 ? 0.6 + warn * 0.9 : this.ha > 0 ? 1.3 + Math.sin(this.ha * 30) * 0.4 : 0.35; this.mouth.scale.y += (open - this.mouth.scale.y) * Math.min(1, dt * 20); this.teeth.visible = open > 0.5;
  }
  spark(bolts: Bolts, time: number, warn: number): void { if (warn > 0 || Math.sin(time * 3.1) > 0.55) { const [a, b] = this.tips, y = this.body.scale.y, w = this.body.scale.x, h = this.head.position.y; bolts.add(a.x * w, (a.y + h) * y, a.z * w, b.x * w, (b.y + h) * y, b.z * w, warn > 0.6 ? tone(3 - this.n) : tone(this.n), 0.07 + warn * 0.14, 0.3 + warn * 0.4, 0.7 + warn * 0.6); } }
}

// ---------------------------------------------------------------- the light that turns

/** The light of the big one, that sweeps over the last floor: a bright wedge with a tail behind it, and arrows in front that say which way it goes. In layers, so it fills the air. */
class Beams {
  readonly mesh: THREE.InstancedMesh; lead: number | null = null;
  private a = [new THREE.Vector4(), new THREE.Vector4()]; private c = [new THREE.Color(), new THREE.Color()]; private n = 0; private size = { value: new THREE.Vector2(1, 4) }; private show = 0;
  constructor() {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), layers = software ? 1 : 6;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { beam: { value: this.a }, tint: { value: this.c }, size: this.size, time: clock, noise: noiseUniform }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: "varying vec2 p; varying float up; uniform vec2 size; void main() { vec4 w = instanceMatrix * vec4(position, 1.); up = w.y; w.xz *= size.y + 1.6; p = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `varying vec2 p; varying float up; uniform vec4 beam[2]; uniform vec3 tint[2]; uniform vec2 size; uniform float time; uniform sampler2D noise;
        void main() { float r = length(p), a = atan(p.y, p.x), low = step(up, .06), end = smoothstep(size.x * .6, size.x * 1.15, r) * smoothstep(size.y + 1.5, size.y - .4, r); vec3 g = vec3(0.);
          for (int i = 0; i < 2; i++) { if (beam[i].y <= 0.) continue; float d = a - beam[i].x; d = atan(sin(d), cos(d));
            float w = ${BEAM.toFixed(2)}, e = abs(d) * r, body = smoothstep(w * r, w * r - .16 - .1 * up, e), core = smoothstep(w * r * .75, 0., e), dust = .7 + .5 * texture2D(noise, p * .16 + vec2(time * .05, up * .3)).r;
            float tail = d < 0. ? exp(d * 3.4) * smoothstep(-2., -.4, d) : 0., front = low * step(w, d) * smoothstep(1.1, .25, d) * smoothstep(.12, .0, abs(fract((d - abs(fract(r * .9) - .5) * .22) * 4. - time * 1.6) - .5) - .16) * .5;
            g += tint[i] * beam[i].y * (body * (low * 1.5 + (1. - low) * .22 * (1. - up * .5)) + low * (tail * .5 + front * 1.3) + (1. - low) * tail * .035) * dust + vec3(1., .95, .85) * core * body * beam[i].y * (low * .5 + (1. - low) * .1); }
          gl_FragColor = vec4(g * end, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.mesh = new THREE.InstancedMesh(g, m, layers); const o = new THREE.Matrix4(); for (let i = 0; i < layers; i++) this.mesh.setMatrixAt(i, o.makeTranslation(0, i ? 0.15 + i * 0.27 : 0.03, 0));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false; this.mesh.userData.free = () => { g.dispose(); m.dispose(); this.mesh.dispose(); };
  }
  set(a: number, c: THREE.Color, speed: number): void { if (this.n > 1) return; const i = this.n++; if (!i) this.lead = a; this.a[i].set(a, i ? 1 : 0.35 + 0.65 * Math.min(1, speed * 2), 0, 0); this.c[i].lerp(c, 0.25); if (this.a[i].z === 0 && !this.show) this.c[i].copy(c); }
  done(r: number, core: number, dt: number): void { for (let i = this.n; i < 2; i++) this.a[i].y = 0; this.show = this.n ? Math.min(1, this.show + dt * 2) : 0; for (let i = 0; i < this.n; i++) this.a[i].y *= this.show; if (!this.n) this.lead = null; this.size.value.set(core, r); this.mesh.visible = this.n > 0; this.n = 0; }
}

/** A round plate with lightning above it, that fills whoever steps on it. */
function pad(t: Thing): THREE.Group {
  const g = new THREE.Group(), low = new THREE.Group(), glow = new THREE.MeshStandardMaterial({ color: "#ffd23f", emissive: "#ffb400", emissiveIntensity: 1, roughness: 0.35 }), s = new THREE.Shape(), r = t.r;
  for (const [x, y] of [[-0.06, 0.42], [0.2, 0.42], [0.08, 0.1], [0.24, 0.1], [-0.12, -0.42], [-0.02, -0.04], [-0.2, -0.04]]) if (s.curves.length || x !== -0.06) s.lineTo(x, y); else s.moveTo(x, y); s.closePath();
  put(low, puck(r * 1.12, 0.09, 0.03, 32), mat(STEEL, { metal: 0.6, rough: 0.25 }), 0, 0.045, 0); put(low, puck(r * 0.74, 0.1, 0.03, 32), mat("#262a52", { rough: 0.4 }), 0, 0.07, 0); bake(low, false);
  const ring = new THREE.TorusGeometry(r * 0.93, 0.05, 8, 36).rotateX(Math.PI / 2), flash = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 }).translate(0, 0, -0.06), sign = new THREE.Group();
  put(g, ring, glow, 0, 0.1, 0, 1, false); put(sign, flash, glow, 0, 0.5, 0, 1.15, false); g.add(low, sign); g.userData = { glow, sign, full: 1, free: () => { glow.dispose(); ring.dispose(); flash.dispose(); } };
  return g;
}

// ---------------------------------------------------------------- iron filings

/** Little pieces of iron all over the floor that turn along with the magnets. So you see who pulls at whom. */
class Filings {
  readonly mesh: THREE.Mesh;
  private poles = Array.from({ length: MAX + 1 }, () => new THREE.Vector3()); private n = 0; private u: Record<string, THREE.IUniform>;
  constructor(count: number) {
    const g = new THREE.InstancedBufferGeometry(), at = new Float32Array(count * 3), R = 1; g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 0, 0, 1, 1, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, 0, 1, 0.3, 1, 0, 0], 3));
    for (let i = 0; i < count; i++) { const a = i * 2.39996, r = Math.sqrt((i + 0.5) / count) * R; at[i * 3] = Math.cos(a) * r; at[i * 3 + 1] = Math.sin(a) * r; at[i * 3 + 2] = Math.abs(Math.sin(i * 78.233) * 43758.5) % 1; }
    g.setAttribute("spot", new THREE.InstancedBufferAttribute(at, 3)); g.instanceCount = count; this.u = { poles: { value: this.poles }, n: { value: 0 }, r: { value: 8 }, size: { value: 1 }, time: clock, red: { value: new THREE.Color(RED) }, blue: { value: new THREE.Color(BLUE) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: `attribute vec3 spot; uniform vec3 poles[${MAX + 1}]; uniform int n; uniform float r, size, time; uniform vec3 red, blue; varying vec3 c; void main() { vec2 p = spot.xy * size, b = vec2(0.); float v = 0.; for (int i = 0; i < ${MAX + 1}; i++) { if (i >= n) break; vec2 d = p - poles[i].xy; float l = dot(d, d) + .25; b += poles[i].z * d / l; v += poles[i].z / (l + .4); }
        float s = length(b), k = smoothstep(.12, 1.1, s), rr = length(p); vec2 w = s > .001 ? b / s : vec2(1., 0.); float on = step(rr, r - .12) * step(1.32, rr) * smoothstep(.05, .2, s); float len = (.05 + .2 * k) * (.7 + .6 * spot.z) * on, up = (.02 + .16 * k * k) * on; vec3 q = position; float buzz = sin(time * 34. + spot.z * 60.) * .12 * k; w = mat2(cos(buzz), -sin(buzz), sin(buzz), cos(buzz)) * w;
        vec3 o = vec3(p.x, .03, p.y) + vec3(w.x, 0., w.y) * q.x * len + vec3(-w.y, 0., w.x) * q.z * (.018 + .02 * k) * on + vec3(0., q.y * up, 0.) ; c = mix(vec3(.1, .11, .22), v > 0. ? red : blue, clamp(abs(v) * 1.6, 0., 1.)) * (.45 + 1.25 * k) + k * k * .1; c *= .75 + .5 * q.y + .3 * q.x; gl_Position = projectionMatrix * viewMatrix * vec4(o, 1.); }`,
      fragmentShader: "varying vec3 c; void main() { gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
    this.mesh.frustumCulled = false; this.mesh.userData.free = () => { g.dispose(); (this.mesh.material as THREE.Material).dispose(); };
  }
  pole(x: number, y: number, q: number): void { if (this.n <= MAX) this.poles[this.n++].set(x, y, q); }
  done(r: number): void { this.u.n.value = this.n; this.n = 0; this.u.r.value = r; this.u.size.value = Math.max(this.u.size.value as number, r); }
}
