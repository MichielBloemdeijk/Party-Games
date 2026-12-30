import "./magnets.css";
import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { software, solid } from "../../../../core/client/device.ts";
import { buzz } from "../shake.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { Lamps } from "../../../../core/client/light.ts";
import { clock, noiseUniform, patch } from "../../../../core/client/shade.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { PLUS, ringAt } from "../../rules/magnets.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import { magnetCue } from "../magnet-target.ts";
import type { HeroPose } from "../hero.ts";
import { G, drawn, mat, put, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot, type Stagehand } from "../stage.ts";
import { Crowd, Eye, Falls, Many, PLATES, bake, decal, type Seat } from "./bits.ts";
import { Signs } from "./signs.ts";

const RED = "#ff3048", BLUE = "#2583ff", side = (n: number) => (n === PLUS ? RED : BLUE), red = new THREE.Color(RED), blue = new THREE.Color(BLUE), tone = (n: number) => (n === PLUS ? red : blue);
const COPPER = "#d97b3f", GOLD = "#ffc24a", MINT = "#57ecc1", CREAM = "#f6e3bb", STEEL = "#cfd6ea";
/** How far below the floor the hot part of the machine is, and the table around the hole. */
const HOT = -9, TABLE = -1.3, MAX = 14, RINGS = 7;

/** Inside a giant pinball machine: a floor of steel rings above a furnace with teeth, and a big magnet with a temper. */
export class MagnetStage extends Stage {
  override readonly mood: [Mood, StudioOptions] = ["indoor", { look: { key: "#fff0e2", power: 3.1, from: [-0.55, 1, 0.12], sky: "#a9b2ff", ground: "#c2553a", fill: 1.15, shine: 0.75, edge: "#9fc6ff", edgePower: 1.3, top: "#2b2258", mid: "#4a2f78", horizon: "#8a4a8c", low: "#2a1430", haze: "#3a2358", hazeFrom: 24, hazeTo: 62 }, grade: { bloom: 0.5, glowFrom: 1.15, vignette: 0.3 } }];
  private cue?: ReturnType<typeof magnetCue>;
  private field: Field | null = null;
  private core: Core | null = null;
  // Just your charge. Everybody else's polarity is on their badge, never a second countdown.
  private gauge = decal(1, `float r = length(p), a = atan(-p.x, -p.y) / 6.2832 + .5;
    float rail = line(r - .82, .15), ring = line(r - .82, .089), full = step(a, k.x);
    vec3 fill = mix(c.rgb * 1.65, vec3(.12,1.,.68), k.y);
    o.rgb = mix(vec3(.015,.02,.065), fill, full * ring);
    o.a = rail * .98;`);
  private badges!: THREE.SpriteMaterial[];
  private m = new THREE.Matrix4();
  private lamps!: Lamps;
  /** Rings that run over the floor. */
  private waves: { x: number; y: number; r: number; t: number; long: number; c: string }[] = [];
  /** Whoever is behind the big one: their outline shines through it. */
  private ghosts!: THREE.InstancedMesh; private seen = 0;
  /** Flat cans that the machine spits out: where, how fast, and since when. */
  private cans!: Many; private flat: { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number }[] = []; private nextCan = 0;
  private pulled = 0;
  private signs = new Signs();
  private ringAt = -9;

  build(): void {
    this.lamps = new Lamps(40); this.lamps.obj.userData.free = () => this.lamps.dispose();
    const g = new THREE.CapsuleGeometry(0.46, 0.75, 4, 14); this.ghosts = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth,
      vertexShader: "varying vec3 n, v, c; void main() { vec4 m = viewMatrix * instanceMatrix * vec4(position, 1.); n = normalize(mat3(viewMatrix) * normal); v = normalize(-m.xyz); c = instanceColor; gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying vec3 n, v, c; void main() { float e = 1. - abs(dot(normalize(n), normalize(v))), line = smoothstep(.45, .7, e); gl_FragColor = vec4(mix(c, vec3(1.), line * .35) * (1. + line), .3 + .65 * line);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }), MAX);
    this.ghosts.setColorAt(0, red); this.ghosts.frustumCulled = false; this.ghosts.renderOrder = 6; this.ghosts.count = 0; const h = this.ghosts; h.userData.free = () => { g.dispose(); (h.material as THREE.Material).dispose(); h.dispose(); };
    this.cans = new Many(canShape(), solid({ color: "#ffffff", roughness: 0.35, metalness: 0.45, vertexColors: true }), 6, true, true); this.cans.mesh.setColorAt(0, red); this.cans.mesh.count = 0;
    this.badges = [poleBadge(true), poleBadge(false), poleBadge(true, true), poleBadge(false, true)];
    this.root.add(this.gauge.mesh, this.lamps.obj, this.ghosts, this.cans.mesh);
  }

  override thing(t: Thing): THREE.Object3D | null {
    if (t.kind === "field") { this.field = new Field(t.r, this.k.content().magnets.main, this.k.mobile, this.lamps); return this.field.obj; }
    if (t.kind === "core") { this.core = new Core(t.r); return this.core.obj; }
    if (t.kind === "bumper") return bumper(t);
    if (t.kind === "pad") return pad(t);
    return null;
  }

  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    const s = this.k.state(), M = this.k.content().magnets.main;
    if (t.kind === "field") {
      this.cue = magnetCue(s, this.k.me, M, t.r);
      this.gauge.mesh.count = 0;
      if (s.phase !== "playing") this.pulled = 0;
      else this.pulled = Math.max(0, this.pulled - dt);
      this.k.fx.floor = -1e3;
    }
    if (t.kind === "core") {
      const long = t.a || M.coreWarn, warn = s.phase === "playing" && t.v < long ? 1 - t.v / long : 0;
      o.rotation.y = 0;
      this.core!.update(t.n, warn, dt, this.time, this.look(), this.duck(), s.beat >= M.rings);
    }
    if (t.kind === "pad") {
      const u = o.userData as { glow: THREE.MeshStandardMaterial; sign: THREE.Object3D; full: number }, on = t.v <= 0 ? 1 : 0;
      u.sign.visible = !!on;
      u.full += (on - u.full) * Math.min(1, dt * 7);
      u.glow.color.set(on ? MINT : "#4d536e");
      u.glow.emissiveIntensity = on * u.full * (0.85 + 0.15 * Math.sin(this.time * 3.4 + t.n * 2));
      u.sign.position.y = 0.12 + u.full * (0.5 + 0.09 * Math.sin(this.time * 2.6 + t.n));
      u.sign.scale.setScalar(0.35 + 0.65 * u.full);
    }
    if (t.kind === "bumper") {
      const u = o.userData as { hit: number; cap: THREE.Object3D; glow: THREE.MeshStandardMaterial };
      u.hit = Math.max(0, u.hit - dt * 3.2);
      const k = Math.sin(u.hit * 16) * u.hit * 0.3; u.cap.scale.set(1 - k, 1 + k, 1 - k); u.glow.emissiveIntensity = 0.1 + u.hit * 1.6;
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
    const own = a.own, state = this.k.state(), mine = a.id === this.k.me, target = a.id === this.cue?.target;
    const playing = state.phase === "playing";
    // The polarity tokens replace names during play, so they cannot cover each other.
    own.head = playing && !mine ? null : undefined;
    if (!own.pole) {
      own.pole = new THREE.Sprite(this.badges[0]);
      a.hero.obj.add(own.pole);
    }
    const pole: THREE.Sprite = own.pole;
    pole.visible = playing && !mine && p.shield <= 0;
    pole.material = this.badges[(target ? 2 : 0) + (p.tag === PLUS ? 0 : 1)];
    pole.renderOrder = target ? 7 : 5;
    const size = pose.size;
    // Even tiny players on the big floor need a legible sign on a narrow phone.
    const across = Math.max(size, Math.min(1.6, (state.r + 0.5) * 45 / Math.min(innerWidth, innerHeight)));
    pole.position.y = a.hero.top * size + 0.2 * across;
    pole.scale.setScalar((target ? 1.04 : 0.7) * across);
    // Keep an opponent's sign above their hat. If it would cover you, move it towards their shoulder.
    pole.center.set(0.5, 0);
    const me = this.k.actor(this.k.me);
    if (pole.visible && me?.alive && a.y > me.y && a.y - me.y < 2.4 * size) {
      const room = 0.42 * size + pole.scale.x / 2, dx = a.x - me.x;
      if (Math.abs(dx) < room) {
        const toRight = Math.abs(dx) > 0.15 ? dx > 0 : a.x < 0;
        pole.center.x += (toRight ? -1 : 1) * (room - Math.abs(dx)) / pole.scale.x;
      }
    }
    const push = Math.hypot(p.vx, p.vy);
    own.smoky = push < 5;
    if (push > 7) { pose.body = "fall"; pose.spin = this.time * 13 + a.x; pose.lean = 0.7; a.hero.obj.position.y += Math.min(0.5, (push - 7) * 0.06); }
    else if (push > 3.5) { pose.lean = 0.42; pose.arms = "up"; }
    if (!mine || !playing) return;
    this.ghost(a, size);
    const full = Math.min(1, p.barrierCd);
    if (full >= 1 && own.full < 1 && p.shield <= 0) sound("ding", 0.32, 2.1);
    own.full = full;
    if (p.shield > 0) return;
    const wide = 1.05 * size, t = tone(p.tag), gauge = this.gauge;
    gauge.mesh.count = 1;
    gauge.mesh.setMatrixAt(0, this.m.makeScale(wide, 1, wide).setPosition(a.x, 0.035, a.y));
    gauge.look.setXYZW(0, full, p.barrierCd > 1 ? 1 : 0, 0, 0);
    gauge.tint.setXYZW(0, t.r, t.g, t.b, 1);
    gauge.mesh.instanceMatrix.needsUpdate = gauge.look.needsUpdate = gauge.tint.needsUpdate = true;
  }
  override away(a: Actor): void { if (a.own.pole) a.own.pole.visible = false; }

  private leaving = new Falls();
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
    const M = this.k.content().magnets.main, last = S.beat >= M.rings;
    this.signs.update(this.k, going && last ? "Last floor!" : "", dt);
    this.leaving.update(this.k, dt);
    for (const id of this.k.state().players.keys()) { const a = this.k.actor(id); if (!a) continue; if (a.gone?.how === "down") { this.shred(id, a); this.shredded.add(id); } else if (this.shredded.delete(id)) { a.hero.obj.scale.setScalar(1); a.hero.obj.rotation.set(0, 0, 0); } }
    for (let i = 0; i < 6; i++) { const c = this.flat[i], o = this.cans.o; if (!c || (c.t += dt) > 2.4) { o.scale.setScalar(0); o.position.set(0, -50, 0); } else { c.vy -= 21 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; o.position.set(c.x, c.y, c.z); o.rotation.set(c.t * 9, c.t * 5, c.t * 3); o.scale.setScalar(1); if (Math.random() < 0.4) this.k.fx.sparks(c.x, c.y, c.z, 1, "#ffb347", { speed: 1.5, up: 0, life: 0.5, size: 0.06 }); } this.cans.set(i); } this.cans.show(6); this.cans.mesh.visible = this.flat.some((c) => c && c.t < 2.4);
    this.ghosts.count = this.seen; this.seen = 0; this.ghosts.visible = this.ghosts.count > 0; this.ghosts.instanceMatrix.needsUpdate = true; if (this.ghosts.instanceColor) this.ghosts.instanceColor.needsUpdate = true;
    for (let i = this.waves.length; i--;) { const w = this.waves[i]; if ((w.t += dt) > w.long || this.k.state().phase === "results") { this.waves.splice(i, 1); continue; } const k = w.t / w.long; this.k.marks.ring(w.x, w.y, w.r * (0.25 + 0.75 * Math.sqrt(k)), w.c, { y: 0.05, width: 0.1 * (1.3 - k), alpha: 1 - k * k }); }
    const falling = going && !last && S.clock < M.ringWarn;
    if (this.field) {
      this.field.update(dt, S.beat, falling ? 1 - S.clock / M.ringWarn : 0, this.time, this.k.fx, S.clock, S.r);
      if (going && (S.beat || falling)) this.k.marks.ring(0, 0, S.r - 0.1, falling ? "#ff4a30" : "#c2cdf6", { width: 0.13 });
      if (falling) this.k.marks.ring(0, 0, ringAt(this.field.full, S.beat + 1, M), "#ff5336", { width: 0.15 });
    }
    const p = S.players.get(this.k.me), target = this.cue?.target;
    if (going && p?.alive && p.hold === "hot") this.k.marks.ring(0, 0, M.coreSize + 0.1, "#ff6330", { width: 0.14 });
    const kit = document.getElementById("gh");
    if (kit) {
      const polarity = going && p?.inGame && p.lives > 0 ? (p.tag === PLUS ? "red" : "blue") : "";
      if (polarity && kit.dataset.magnet !== polarity) kit.dataset.magnet = polarity;
      else if (!polarity && kit.dataset.magnet) delete kit.dataset.magnet;
      kit.classList.toggle("magnet-target", !!target);
      kit.classList.toggle("magnet-warning", !!this.cue?.warning);
    }
    if (target && p) {
      const a = this.k.actor(target), q = S.players.get(target);
      if (!a || !q) return;
      const angle = Math.atan2(q.y - p.y, q.x - p.x), dx = Math.cos(angle), dy = Math.sin(angle);
      this.k.marks.ring(a.x, a.y, 0.72 * this.k.content().world.main.size, GOLD, { width: 0.17 });
      this.k.marks.line(a.x + dx * 0.45, a.y + dy * 0.45, a.x + dx * 2.15, a.y + dy * 2.15, GOLD, { width: 0.46 });
    }
  }

  private eye = new Eye(); private lastDt = 0.016;
  override camera(at: Place, _self: Player | undefined, overview: boolean): Shot | null {
    if (overview) return this.eye.rest();
    // The smaller the floor, the steeper: nobody may be lost behind the big one.
    const k = this.duck(), short = innerHeight <= 520 && innerWidth >= innerHeight && !this.k.practice();
    const margin = this.k.practice() && innerWidth < innerHeight ? 1.05 : 0.5 + k * 0.5;
    const shot = this.eye.at(this.k.state().r + margin, this.pulled > 0 ? MIDDLE : at, this.lastDt, {
      up: 0.75 + 0.13 * k, top: short ? 0.75 : 0.8, low: short ? 0.77 : 0.95, tall: 1.9, wide: 0.9, tight: this.pulled > 0 ? 0.18 : 0,
    });
    this.eyeAt = shot.from;
    return shot;
  }

  override event(f: Fx): boolean {
    const F = this.k.fx, near = "id" in f && f.id === this.k.me ? 1 : 0.55;
    if (f.k === "hit") { if (f.power >= 1) { this.k.fx.sparks(f.x, 0.9, f.y, Math.round(5 + f.power * 2), "#fff0c8", { a: f.a, cone: 0.9, speed: 8 + f.power * 2, up: 3, life: 0.35, size: 0.05 }); if (f.id === this.k.me) { F.shake(0.12 * f.power); play("hit", 0.6); } } return true; }
    if (f.k === "out") { this.leaving.out(this.k, f, { hang: this.time - this.ringAt < 0.3 ? 0.5 : 0.14, g: 9 }); sound("whistle", near * 0.7, 1.9); this.core?.laugh(); this.field?.crowd.cheer(); return true; }
    if (f.k !== "do") return false;
    const mine = f.id === this.k.me;
    if (f.what === "flip") {
      const c = side(f.n), big = f.a;
      if (big > 0.35) { if (mine) this.wave(f.x, f.y, this.k.content().magnets.main.kickRange * (0.6 + big * 0.5), 0.25, c); zap(mine ? 0.7 : 0.25, 1.3); play("wall", mine ? 0.8 : 0.2, 1.5); }
      else { sound("sizzle", mine ? 0.35 : 0.08, 2.6); F.smoke(f.x, 2, f.y, 2, "#c9c4d8", { speed: 0.6, up: 1.4, size: 0.3, life: 0.5 }); }
    }
    if (f.what === "sling" && f.n > 0.3) {
      const c = side(this.k.state().players.get(f.id)?.tag ?? PLUS);
      F.sparks(f.x, 0.8, f.y, Math.round(9 * f.n), c, { a: f.a, cone: 0.7, speed: 15, up: 3, life: 0.45, size: 0.06 }); F.burst(f.x, 0.5, f.y, Math.round(4 * f.n), "#474c66", { a: f.a, cone: 0.6, speed: 12, up: 3, life: 0.5, size: 0.09 }); zap(mine ? 1 : 0.45, 1);
      if (mine) { F.shake(0.4 * f.n); buzz(90); }
    }
    if (f.what === "core") {
      this.core?.pop();
      this.wave(0, 0, (this.core?.r ?? 1) * 1.55, 0.34, side(f.n));
      zap(0.28, 0.8);
    }
    if (f.what === "rebound") {
      const strong = f.n > 0;
      if (strong || mine) {
        this.core?.pop(strong ? 1 : 0.4);
        const r = this.core?.r ?? 1;
        F.sparks(Math.cos(f.a) * r, 0.6, Math.sin(f.a) * r, strong ? 9 : 3, STEEL, { a: f.a, cone: 0.75, speed: strong ? 9 : 4, up: 3, life: 0.28 });
        play("wall", mine ? 0.6 : 0.2, strong ? 1.1 : 1.65);
      }
    }
    if (f.what === "pad") {
      if (mine) this.wave(f.x, f.y, 1.7, 0.4, MINT);
      F.sparks(f.x, 0.4, f.y, 8, MINT, { speed: 4, up: 9, life: 0.5, size: 0.055 });
      sound("zip", mine ? 0.7 : 0.12, 1.4);
    }
    if (f.what === "gather") {
      this.pulled = f.n; this.core?.pop(); sound("whoom", 0.7, 0.55);
      this.wave(0, 0, this.k.state().r, 0.6, "#ffffff");
    }
    if (f.what === "bump") {
      const far = f.n > 9, no = f.n % 10; if (far) { this.wave(f.x, f.y, 2.6, 0.35, "#ccafff"); play("boom", mine ? 0.6 : 0.3, 1.7); this.field?.crowd.cheer(0.6); }
      for (const o of this.k.state().things.values()) { if (o.kind === "bumper" && o.n === no) { const u = this.found(o); if (u) u.hit = far ? 1.6 : 1; } }
      F.sparks(f.x, 0.8, f.y, far ? 30 : 10, GOLD, { a: f.a, cone: far ? 0.9 : 1.4, speed: far ? 15 : 9 }); sound("ding", mine ? 0.8 : 0.35, 1.2 + no * 0.18); play("hit", mine ? 0.7 : 0.25); if (mine) F.shake(0.2);
    }
    if (f.what === "ring") { this.ringAt = this.time; this.field?.drop(f.n); play("break", 0.8); play("boom", 0.8, 1.2); F.shake(0.5); }
    if (f.what === "last") { this.core?.rage(); this.pulled = 0; this.field?.crowd.cheer(1.5); sound("creak", 1, 0.7); sound("whoom", 0.9, 0.8); }
    return true;
  }
  private wave(x: number, y: number, r: number, long: number, c: string): void { if (this.waves.length < 16) this.waves.push({ x, y, r, long, c, t: 0 }); }
  private found(t: Thing): { hit: number } | null { let u: { hit: number } | null = null; this.root.traverse((o) => { if (o.userData.thing === t) u = o.userData as { hit: number }; }); return u; }

  override dispose(): void {
    this.signs.dispose();
    const kit = document.getElementById("gh");
    if (kit) { delete kit.dataset.magnet; kit.classList.remove("magnet-target", "magnet-warning"); }
    for (const m of this.badges) { m.map?.dispose(); m.dispose(); }
  }
  override plate(p: Player): string {
    return p.alive && p === this.k.state().players.get(this.k.me) ? p.tag === PLUS ? "YOU +" : "YOU −" : "";
  }
  override buttons(p: Player): [string, string] { return [p.alive ? this.cue?.button ?? "Flip" : "", ""]; }
  override how(): [string, string] { return ["Flip to switch between red + and blue −", ""]; }
  override ready(): number { return this.cue?.ready ?? 0; }
  override status(): string { return this.cue?.line ?? ""; }
}
const MIDDLE: Place = { x: 0, y: 0, z: 0, aim: 0 };

/** Red plus and blue minus read the same from every camera angle, even on a phone. */
function poleBadge(plus: boolean, target = false): THREE.SpriteMaterial {
  const map = drawn(96, (g) => {
    const disc = (r: number, colour: string) => {
      g.fillStyle = colour; g.beginPath(); g.arc(48, 48, r, 0, 2 * Math.PI); g.fill();
    };
    disc(47, "#0b1030");
    if (target) disc(41, GOLD);
    disc(target ? 33 : 39, plus ? "#e32449" : "#166ae0");
    g.fillStyle = "#fff"; g.fillRect(25, 41, 46, 14);
    if (plus) g.fillRect(41, 25, 14, 46);
  });
  return new THREE.SpriteMaterial({ map, toneMapped: false, transparent: true, depthWrite: false, depthTest: false });
}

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
  readonly full: number; readonly least: number;
  readonly obj = new THREE.Group();
  private drops = { value: new Float32Array(RINGS).fill(-1) };
  private next = { value: new THREE.Vector4(0, 0, 0, 0) };
  private rings: THREE.Mesh[] = [];
  private pillar = new THREE.Group();
  private drums!: Many; private gap = 4; private spun = 0;

  constructor(R: number, M: Parameters<typeof ringAt>[2], light: boolean, lamps: Lamps) {
    this.full = R; this.rule = M; this.least = ringAt(R, M.rings, M);
    const map = drawn(light ? 256 : 512, art), free: (() => void)[] = [() => map.dispose()], own = <T extends { dispose(): void }>(g: T) => { free.push(() => g.dispose()); return g; };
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

    const P = R + 3, things = new THREE.Group(), dark = steel("#343864", 1.1, free), deep = steel("#1c2043", 2.6, free), copper = mat(COPPER, { metal: 0.65, rough: 0.32 }), chrome = mat(STEEL, { metal: 0.7, rough: 0.2 }), rose = mat("#9f3658", { rough: 0.38 }), azure = mat("#335ba2", { rough: 0.38 });
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = things) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    // What holds up the middle: a fat coil on a pillar.
    const mid = cut[M.rings];
    add(puck(mid * 0.62, 9, 0.05, 32), dark, 0, -5.1, 0, this.pillar); add(puck(mid * 0.9, 0.35, 0.08, 40), chrome, 0, -0.75, 0, this.pillar);
    const wind = own(new THREE.TorusGeometry(mid * 0.68, 0.16, 8, 40).rotateX(Math.PI / 2)); for (let i = 0; i < 12; i++) add(wind, copper, 0, -1.25 - i * 0.33, 0, this.pillar);
    this.obj.add(bake(this.pillar));

    // The hole: a hot wall, and what is at the bottom.
    const lining = own(solid({ color: "#3a3a5e", roughness: 0.5, metalness: 0.5, side: THREE.BackSide })), wall = new THREE.Mesh(own(new THREE.CylinderGeometry(P, P * 0.96, TABLE - HOT, 72, 1, true)), lining);
    patch(lining, { key: "magnet-wall", uniforms: { grime: noiseUniform, time: clock }, head: `uniform sampler2D grime; uniform float time; varying vec2 vPit; varying float vDeep; ${PLATES}`, vertex: `vPit = vec2(uv.x * ${(Math.round((P * Math.PI * 2) / 1.7) * 1.7).toFixed(2)}, position.y); vDeep = uv.y;`,
      color: "plateRough = .5; plates(vPit + 60., 1.7, diffuseColor.rgb, plateRough); vec2 seam = abs(fract((vPit + 60.) / 1.7) - .5); diffuseColor.rgb *= 1. - .75 * smoothstep(.47, .5, max(seam.x, seam.y)); float bolt = length((abs(seam - .5) - .07) * 1.7); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .5, .62), smoothstep(.06, .04, bolt));", rough: "roughnessFactor = plateRough;",
      light: "float heat = pow(1. - vDeep, 2.) * (.36 + .05 * sin(time * 2. + vPit.x)); totalEmissiveRadiance += vec3(1., .24, .04) * heat * (.25 + 1.6 * diffuseColor.rgb);" }); wall.position.y = (TABLE + HOT) / 2; this.obj.add(wall);
    const fire = new THREE.Mesh(own(new THREE.CircleGeometry(P, 48).rotateX(-Math.PI / 2)), own(new THREE.ShaderMaterial({ uniforms: { noise: noiseUniform, time: clock }, vertexShader: "varying vec2 q; void main() { q = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec2 q; uniform sampler2D noise; uniform float time; void main() { vec2 w = texture2D(noise, q * .03 + time * .01).rg - .5, p = q * .055 + w * .22; float a = texture2D(noise, p + time * vec2(.012, .006)).r, b = texture2D(noise, p * 2.3 - time * vec2(.01, .017)).g, crust = smoothstep(.42, .62, a * .6 + b * .4); vec3 hot = mix(vec3(2.6, .62, .06), vec3(3.4, 1.7, .35), smoothstep(.4, .15, a)); vec3 c = mix(hot, vec3(.16, .035, .03), crust); c *= .32 + .07 * sin(time * 1.7 + a * 9.); gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }))); fire.position.y = HOT; this.obj.add(fire);
    // Rollers with teeth above the fire.
    const teeth = own(rollers(P)), iron = mat("#4a4468", { metal: 0.5, rough: 0.45 });
    this.drums = new Many(teeth, iron, 5); this.drums.mesh.castShadow = false; this.obj.add(this.drums.mesh); this.gap = P * 0.43;

    // The table of the machine around the hole.
    const table = new THREE.Mesh(own(new THREE.RingGeometry(P - 0.05, 46, 72, 1).rotateX(-Math.PI / 2)), deep); table.position.y = TABLE; table.receiveShadow = true; this.obj.add(table);
    const lip = (r0: number, r1: number, y0: number, y1: number, m: THREE.Material) => { const e = 0.07, g = own(new THREE.LatheGeometry([[r1, y0], [r1, y1 - e], [r1 - e, y1], [r0 + e, y1], [r0, y1 - e], [r0, y0]].map(([a, b]) => new THREE.Vector2(a, b)), 96)); add(g, m, 0, 0, 0); };
    lip(P - 0.1, P + 0.5, TABLE - 1.2, TABLE + 0.32, surface("metal", { color: "#57567f", second: "#42446e", size: 1.1, wear: 1, rough: 0.4, metal: 0.4 }));
    lip(P - 0.16, P + 0.02, TABLE - 1.3, TABLE - 0.95, chrome);
    // Horseshoes as tall as a house, with their feet on the table.
    const spots: [number, number, number, number][] = [[-0.86, -0.62, 0.5, 1.15], [0.86, -0.62, -0.5, 1.15], [-1.02, 0.42, 1.2, 0.9], [1.02, 0.42, -1.2, 0.9]];
    for (const [x, z, turn, k] of spots) {
      const g = new THREE.Group(), l = P + 5.4; g.position.set(x * l, TABLE, z * l); g.rotation.y = turn; g.scale.setScalar(k * 1.5); things.add(g);
      const bend = own(new THREE.TorusGeometry(1.35, 0.52, 14, 20, Math.PI / 2)); add(bend, rose, 0, 1.2, 0, g).rotation.z = 0; add(bend, azure, 0, 1.2, 0, g).rotation.z = Math.PI / 2;
      add(puck(0.52, 1.5, 0.04, 20), rose, 1.35, 0.62, 0, g); add(puck(0.52, 1.5, 0.04, 20), azure, -1.35, 0.62, 0, g); add(puck(1.0, 0.3, 0.06, 24), chrome, 1.35, 0.1, 0, g); add(puck(1.0, 0.3, 0.06, 24), chrome, -1.35, 0.1, 0, g);
    }
    this.obj.add(bake(things));
    // Keep the audience behind the machine. Only the playable part of the table lights up.
    const seats: Seat[] = [];
    const full = spots.map(([x, z]) => [x * (P + 5.4), z * (P + 5.4), 3.6]);
    const row = P + 4.6, places = Math.round((row * Math.PI * 2) / 1.2);
    for (let i = 0; i < places; i++) {
      const a = i / places * Math.PI * 2, x = Math.cos(a) * row, z = Math.sin(a) * row;
      if (z > 0 || full.some(([u, v, d]) => Math.hypot(x - u, z - v) < d)) continue;
      seats.push({ x, z, y: TABLE, color: ["#b8323f", "#3a63b8", "#c9983a", "#8a3fc0", "#3aa890"][(i * 7) % 5] });
    }
    this.crowd = new Crowd(seats, "bolt", 1.15); this.obj.add(this.crowd.obj);
    // Light on the table, and from the fire.
    let l = 0; const lamp = (x: number, y: number, z: number, color: string, size: number, pool: number, power: number, floor = TABLE) => { const v = { x, y, z, color, size, pool, power, floor }; if (this.lampsAt < l + 1) { lamps.add(v); this.lampsAt++; } else lamps.set(l, v); l++; };
    this.lampsAt = lamps.obj.userData.used ?? 0;
    for (const [x, z] of spots) { lamp(x * (P + 5.4), TABLE + 1, z * (P + 5.4), z < 0 ? "#7f8cff" : "#c04bff", 0, 6.5, 0.5); }
    lamp(0, HOT + 1, 0, "#ff6a1e", P * 1.1, 0, 0.24); lamp(0, 0, 0, "#ffd9a8", 0, R * 0.95, 0.12, 0);
    lamps.obj.userData.used = this.lampsAt;
    this.obj.userData.free = () => free.forEach((f) => f());
  }
  private lampsAt = 0; crowd!: Crowd; private popped = 0; private puffs = 0; private rule: Parameters<typeof ringAt>[2];
  drop(n: number): void { this.drops.value[n - 1] = 0.001; }
  update(dt: number, gone: number, warn: number, time: number, fx: Stagehand["fx"], left: number, radius: number): void {
    // The final disc keeps shrinking between drops. Scale its support too, so no false ledge remains.
    const scale = gone >= this.rule.rings && this.least > 0 ? radius / this.least : 1;
    this.rings[this.rings.length - 1].scale.set(scale, 1, scale);
    this.pillar.scale.set(scale, 1, scale);
    const d = this.drops.value;
    for (let i = 0; i < RINGS; i++) { if (i < gone) d[i] = d[i] < 0 ? 9 : d[i] + dt; else d[i] = -1; }
    this.rings.forEach((r, i) => { if (i < this.rings.length - 1) { r.visible = i >= gone || (d[i] < 2.2); if (software) { r.position.y = i < gone ? -d[i] * d[i] * 11 : 0; } } });
    const out = ringAt(this.full, gone, this.rule), inn = ringAt(this.full, gone + 1, this.rule); this.next.value.set(gone, warn, out, 0);
    // Its bolts pop out one by one, and in the last second there is smoke from the seams.
    if (warn > 0) { const n = Math.floor(warn * 16); if (n !== this.popped) { this.popped = n; const a = n * 2.4 + gone, q = n % 2 ? out - 0.3 : inn + 0.2; fx.burst(Math.cos(a) * q, 0.15, Math.sin(a) * q, 2, STEEL, { speed: 1.6, up: 7, life: 0.8, size: 0.13 }); fx.sparks(Math.cos(a) * q, 0.1, Math.sin(a) * q, 5, "#ffc35a", { speed: 2.5, up: 5, life: 0.35, size: 0.045 }); sound("tick", 0.5, 0.7 + (n % 3) * 0.12); } if (left < 1.1 && (this.puffs += dt * (software ? 6 : 26)) > 1) { this.puffs = 0; const a = Math.random() * 6.2832, q = Math.random() < 0.6 ? inn : inn + (out - inn) * Math.random(); fx.smoke(Math.cos(a) * q, 0.05, Math.sin(a) * q, 1, "#b9b2cc", { speed: 0.5, up: 1.7, size: 0.4, life: 0.6 }); } } else this.popped = 0; this.crowd.update(dt, time);
    this.spun += dt * 1.2; for (let i = -2; i <= 2; i++) { const o = this.drums.o; o.position.set(0, HOT + 1.7, i * this.gap); o.scale.set(Math.sqrt(1 - (i * 0.43) ** 2), 1, 1); o.rotation.set(i % 2 ? this.spun : -this.spun, 0, 0); this.drums.set(i + 2); } this.drums.show(5);
  }
}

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

/** The floor stays quiet so lightning always means a pickup and gold arrows mean a launch. */
function art(g: CanvasRenderingContext2D, s: number): void {
  const c = s / 2;
  const enamel = g.createRadialGradient(c, c, 0, c, c, c);
  enamel.addColorStop(0, "#595795");
  enamel.addColorStop(1, "#33376b");
  g.fillStyle = enamel;
  g.fillRect(0, 0, s, s);
  g.lineWidth = c * 0.045;
  g.strokeStyle = "#c2cdf6";
  g.beginPath();
  g.arc(c, c, c * 0.975, 0, 2 * Math.PI);
  g.stroke();
}
function star(r1: number, r0: number): THREE.BufferGeometry { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? r0 : r1; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(r, 0); } s.closePath(); return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); }
/** A drum with rows of teeth, along x. */
function rollers(P: number): THREE.BufferGeometry {
  const at: number[] = [], up: number[] = [], index: number[] = [], long = P * 2, r = 1.15, n = 14, v = new THREE.Vector3(), quad = (p: number[][], k: number[]) => { const i = at.length / 3; for (const q of p) { at.push(...q); v.set(k[0], k[1], k[2]).normalize(); up.push(v.x, v.y, v.z); } index.push(i, i + 1, i + 2, i, i + 2, i + 3); }, on = (a: number, q: number) => [Math.cos(a) * q, Math.sin(a) * q];
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, [y0, z0] = on(a, r), [y1, z1] = on(b, r); quad([[-long / 2, y0, z0], [-long / 2, y1, z1], [long / 2, y1, z1], [long / 2, y0, z0]], [0, y0 + y1, z0 + z1]); }
  const cols = Math.round(long / 1.3); for (let c = 0; c < cols; c++) for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832 + c * 0.42, x = -long / 2 + (c + 0.5) * (long / cols), w = 0.36, t = 0.3, [y0, z0] = on(a - t, r - 0.05), [y1, z1] = on(a + t, r - 0.05), [y2, z2] = on(a + 0.16, r + 0.95); const A = [x - w, y0, z0], B = [x + w, y0, z0], C = [x + w, y1, z1], D = [x - w, y1, z1], E = [x - w * 0.4, y2, z2], F = [x + w * 0.4, y2, z2], [m0, n0] = on(a - 1, 1), [m1, n1] = on(a + 1.3, 1), [m2, n2] = on(a, 0.4); quad([A, E, F, B], [0, m0, n0]); quad([D, C, F, E], [0, m1, n1]); quad([B, F, F, C], [1, m2, n2]); quad([A, D, E, E], [-1, m2, n2]); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setIndex(index); return g;
}

function bumper(t: Thing): THREE.Group {
  const g = new THREE.Group(), cap = new THREE.Group(), color = "#977bd0", r = t.r, glow = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.3 }), low = new THREE.Group();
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
  private stretch = 0; private pull = 0; private ha = 0; private low = 0; private mad = 0; private head = new THREE.Group(); private base = new THREE.Group(); private blink = 2; readonly r: number; private now = new THREE.Color();
  constructor(r: number) {
    this.r = r; const still_ = this.base, steel = mat(STEEL, { metal: 0.6, rough: 0.25 }), dark = mat("#262a52", { metal: 0.3, rough: 0.5 }), copper = mat(COPPER, { metal: 0.65, rough: 0.3 }), white = mat("#ffffff", { rough: 0.25 }), black = mat("#14122a", { rough: 0.2 }), geos: THREE.BufferGeometry[] = [], own = <T extends THREE.BufferGeometry>(g: T) => { geos.push(g); return g; };
    put(still_, puck(r * 1.12, 0.26, 0.07, 40), dark, 0, 0.13, 0); put(still_, puck(r * 1.0, 0.16, 0.05, 40), steel, 0, 0.32, 0); put(still_, puck(r * 0.74, 1, 0.02, 28), dark, 0, 0.8, 0);
    const w = own(new THREE.TorusGeometry(r * 0.8, 0.095, 8, 36).rotateX(Math.PI / 2)); for (let i = 0; i < 5; i++) put(still_, w, copper, 0, 0.5 + i * 0.155, 0); put(still_, puck(r * 1.0, 0.14, 0.04, 40), steel, 0, 1.24, 0);
    this.body.add(bake(still_), this.head);
    // The head, with two arms of a horseshoe.
    const skin = new THREE.Group(), hard = new THREE.Group(), looks = new THREE.Group(); hard.add(looks);
    put(skin, own(new THREE.SphereGeometry(1, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2)), this.coat, 0, 1.3, 0, [r * 1.02, r * 0.86, r * 1.02]);
    const line = new THREE.CatmullRomCurve3([[0.5, 0.55], [0.98, 0.62], [1.2, 0.95], [1.16, 1.42]].map(([x, y]) => new THREE.Vector3(x * r, 1.3 + y * r * 0.85, -0.1))), horn = own(new THREE.TubeGeometry(line, 14, r * 0.21, 12));
    for (const s of [-1, 1]) { const h = put(skin, horn, this.coat); if (s < 0) { h.scale.x = -1; const g = own(horn.clone()); g.scale(-1, 1, 1); const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } h.geometry = g; h.scale.x = 1; } put(hard, puck(r * 0.225, r * 0.34, 0.04, 16), steel, s * 1.15 * r, 1.3 + 1.55 * r * 0.85, -0.1); }
    const face = new THREE.Group(); face.position.set(0, 1.3 + r * 0.3, r * 0.55); face.rotation.x = -0.52; this.head.add(face); looks.position.copy(face.position); looks.rotation.copy(face.rotation);
    for (const s of [-1, 1]) {
      const e = new THREE.Group(); e.position.set(s * r * 0.36, r * 0.16, r * 0.24); face.add(e); put(looks, G.ball, white, s * r * 0.36, r * 0.16, r * 0.24, [r * 0.31, r * 0.35, r * 0.24], false);
      const pupil = new THREE.Group(); e.add(pupil); put(pupil, G.ball, black, 0, 0, r * 0.17, [r * 0.15, r * 0.18, r * 0.1], false); put(pupil, G.ball, mat("#ffffff", { glow: 1 }), r * 0.05, r * 0.07, r * 0.265, r * 0.04, false); bake(pupil, false);
      const lid = put(e, own(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)), this.coat, 0, 0, 0, [r * 0.345, r * 0.385, r * 0.275], false); this.eyes.push({ pupil, lid, at: new THREE.Vector3() });
      const brow = put(face, bevel(r * 0.6, r * 0.14, r * 0.16, 0.03), dark, s * r * 0.37, r * 0.6, r * 0.36); this.brows.push(brow);
    }
    const m = (this.mouth = new THREE.Group()); m.position.set(0, -r * 0.34, r * 0.44); face.add(m); put(m, G.ball, black, 0, 0, 0, [r * 0.36, r * 0.17, r * 0.1], false); this.teeth = put(m, bevel(r * 0.5, r * 0.1, r * 0.08, 0.02), white, 0, r * 0.08, r * 0.06, 1, false); this.head.add(still(skin), bake(hard));
    this.obj.add(this.body); this.obj.userData.free = () => { this.coat.dispose(); geos.forEach((q) => q.dispose()); };
  }
  pop(strength = 1): void { this.pull = 9 * strength; this.stretch = -0.25 * strength; }
  rage(): void { this.mad = 2.4; this.pull = 5; }
  laugh(): void { this.ha = 1.1; }
  update(n: number, warn: number, dt: number, time: number, at: Actor | undefined, duck: number, last: boolean): void {
    this.low += (duck - this.low) * Math.min(1, dt * 2.5); this.mad = Math.max(0, this.mad - dt);
    // A soft colour change keeps the middle quieter than a throw.
    const c = last ? this.now.set("#686e93") : this.now.copy(tone(n)).lerp(tone(3 - n), warn * warn);
    const size = 0.8 - 0.13 * this.low, coil = 0.65 - 0.43 * this.low;
    this.base.scale.y = coil; this.head.position.y = -1.3 * (1 - coil);
    this.coat.color.copy(c); this.coat.emissive.copy(this.coat.color); this.coat.emissiveIntensity = 0.08 + warn * 0.14;
    for (let left = Math.min(dt, 0.05); left > 0; left -= 0.008) { const h = Math.min(left, 0.008), rest = -0.2 * warn; this.pull += ((rest - this.stretch) * 260 - this.pull * 11) * h; this.stretch += this.pull * h; }
    this.ha = Math.max(0, this.ha - dt); const ha = this.ha > 0 ? Math.abs(Math.sin(this.ha * 15)) * 0.09 : 0, breath = Math.sin(time * 2.1) * 0.015, tall = 1 + this.stretch + ha + breath, wide = 1 / Math.sqrt(Math.max(0.4, tall));
    this.body.scale.set(wide * size, tall * size, wide * size); this.body.rotation.z = this.ha > 0 ? Math.sin(this.ha * 9) * 0.05 : 0;
    const a = at ? Math.atan2(at.x, Math.max(-0.5, at.y) + 3) : 0;
    this.body.rotation.y += (Math.max(-0.6, Math.min(0.6, a)) - this.body.rotation.y) * Math.min(1, dt * 5);
    if ((this.blink -= dt) < -0.12) this.blink = 1.5 + Math.random() * 3;
    const shut = this.blink < 0 ? 1 : this.ha > 0 ? 0.62 : 0;
    for (const e of this.eyes) { const x = at ? Math.max(-1, Math.min(1, (at.x - this.body.rotation.y * 3) / 4)) : 0, y = at ? Math.max(-1, Math.min(0.8, -at.y / 6)) : 0; e.pupil.rotation.y += (x * 0.55 - e.pupil.rotation.y) * Math.min(1, dt * 12); e.pupil.rotation.x += (-y * 0.4 - e.pupil.rotation.x) * Math.min(1, dt * 12); const s = 1 - warn * 0.25; e.pupil.scale.set(s, s, 1); e.lid.rotation.x += ((-0.95 + shut * 1.7 + warn * 0.5) - e.lid.rotation.x) * Math.min(1, dt * 30); }
    this.brows.forEach((b, i) => { const s = i ? 1 : -1; b.rotation.z = s * (warn > 0 || this.mad > 0 ? 0.55 : this.ha > 0 ? -0.35 : 0.14); b.position.y = this.r * (0.62 - warn * 0.14 + (this.ha > 0 ? 0.12 : 0)); });
    const open = this.mad > 0 ? 1.5 : warn > 0 ? 0.6 + warn * 0.9 : this.ha > 0 ? 1.3 + Math.sin(this.ha * 30) * 0.4 : 0.35; this.mouth.scale.y += (open - this.mouth.scale.y) * Math.min(1, dt * 20); this.teeth.visible = open > 0.5;
  }
}

/** A round plate with lightning above it, that fills whoever steps on it. */
function pad(t: Thing): THREE.Group {
  const g = new THREE.Group(), low = new THREE.Group(), glow = new THREE.MeshStandardMaterial({ color: MINT, emissive: "#15ce98", emissiveIntensity: 1, roughness: 0.35 }), s = new THREE.Shape(), r = t.r;
  for (const [x, y] of [[-0.06, 0.42], [0.2, 0.42], [0.08, 0.1], [0.24, 0.1], [-0.12, -0.42], [-0.02, -0.04], [-0.2, -0.04]]) if (s.curves.length || x !== -0.06) s.lineTo(x, y); else s.moveTo(x, y); s.closePath();
  put(low, puck(r * 1.12, 0.09, 0.03, 32), mat(STEEL, { metal: 0.6, rough: 0.25 }), 0, 0.045, 0); put(low, puck(r * 0.74, 0.1, 0.03, 32), mat("#262a52", { rough: 0.4 }), 0, 0.07, 0); bake(low, false);
  const ring = new THREE.TorusGeometry(r * 0.93, 0.05, 8, 36).rotateX(Math.PI / 2), flash = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 }).translate(0, 0, -0.06), sign = new THREE.Group();
  put(g, ring, glow, 0, 0.1, 0, 1, false); put(sign, flash, glow, 0, 0.5, 0, 1.15, false); g.add(low, sign); g.userData = { glow, sign, full: 1, free: () => { glow.dispose(); ring.dispose(); flash.dispose(); } };
  return g;
}
