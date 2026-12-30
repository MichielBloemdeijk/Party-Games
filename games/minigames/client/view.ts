import * as THREE from "three";
import { play } from "../../../core/client/audio.ts";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { software } from "../../../core/client/device.ts";
import { Effects, Ribbon } from "../../../core/client/effects.ts";
import { Feel } from "../../../core/client/feel.ts";
import { Marks } from "../../../core/client/marks.ts";
import type { Free } from "../../../core/client/game-hud.ts";
import type { Mood } from "../../../core/client/film.ts";
import { feet, thin } from "../../../core/client/nature.ts";
import { LOOKS } from "../../../core/client/light.ts";
import { Studio, type StudioOptions } from "../../../core/client/studio.ts";
import type { Fx, PartyState, Player, Thing } from "../schema.ts";
import type { Content, MiniId } from "../spec.ts";
import { Finale } from "./finale.ts";
import { Hero, type HeroPose } from "./hero.ts";
import { MODELS } from "./models.ts";
import { release } from "./release.ts";
import { buzz } from "./shake.ts";
import { paint } from "./shapes.ts";
import type { Actor, Place, Stage } from "./stage.ts";
import { sound } from "./sounds.ts";
import { STAGES } from "./stages/index.ts";

/** What you should feel when it happens to you, besides a bump, a fall and a stun. How long, in milliseconds. */
const FELT: Record<string, number> = { slam: 90, light: 60, bump: 70, clang: 80, offduck: 60, boing: 80, bowl: 50, land: 40, stuck: 40, shoulder: 60, blocked: 40, foam: 60, splat: 80, leap: 50 };
/** Seconds that somebody flies through the air before they are only a twinkle. */
const GONE = 1.45;
/** The light of minigames whose stage has no `mood` of its own, and what you see past the edge of the floor. */
const LIGHT: Partial<Record<MiniId, [Mood, StudioOptions?]>> = {
  bitterbal: ["indoor"], magnets: ["indoor", { look: { key: "#fff6ea", sky: "#c2cdf6", ground: "#5a5a78", edge: "#9fc3ff", edgePower: 1 } }],
  airlock: ["space", { below: "stars" }], chairs: ["day", { look: { haze: undefined, key: "#fff6e6", power: 3.4 } }], chute: ["day", { look: { haze: undefined }, grade: { tilt: 0 } }],
  blanket: ["night", { look: { key: "#ffe6c8", power: 2.4, from: [-0.6, 1, 0.5], sky: "#a4a8ec", ground: "#6a5058", fill: 1.4, haze: undefined } }], cheers: ["indoor", { below: "mist", look: { horizon: "#7a3c22", mid: "#5a2a1c", low: "#241010", haze: "#4a241a", hazeFrom: 24, hazeTo: 80 } }], tiles: ["space", { below: "stars" }],
  behind: ["night", { below: "mist", look: { key: "#d5deff", fill: 1.3, horizon: "#3d5a78", low: "#141c38" } }], midnight: ["night", { below: "mist", look: { key: "#e0e4ff", sky: "#a3aef0", fill: 1.35 } }], walkies: ["day", { below: "clouds" }],
  // The shadows on the floor are the game here, so the real ones stay right below everybody.
  shade: ["day", { look: { key: "#ffe9c4", from: [0.02, 1, 0.05], ground: "#c9a078", horizon: "#ffe2b8", low: "#f0b878", haze: "#ffd9a8" } }],
  swapshot: ["space", { below: "stars" }], photo: ["party", { below: "mist" }], lift: ["indoor", { below: "mist" }], tooslow: ["day", { look: { key: "#ffe3b8", from: [-0.7, 0.75, -0.1], horizon: "#ffe6cc", haze: "#dfe6e6" } }],
};

/** Draws players, camera and light for every minigame. The rest is up to the stage of the minigame. */
export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(46, 1, 0.5, 400);
  readonly fx = new Effects(this.scene);
  readonly marks = new Marks(this.scene);
  readonly finale = new Finale();
  stage: Stage | null = null;
  /** The part of the picture that no card covers, see core/client/game-hud.ts. */
  free: Free | null = null;
  /** 1 while the camera looks at you before the start, and 0 when it is back at the game. */
  private intro = 0;
  private shift = { x: 0, y: 0, size: 1 };
  private stageKey = "";
  private root = new THREE.Group();
  private actors = new Map<string, Actor>();
  private things = new Map<string, { t: Thing; o: THREE.Object3D | null; kind: string; hidden?: boolean }>();
  readonly studio: Studio;
  /** Freezes the picture for a moment when something hits, and pushes the camera. */
  readonly feel = new Feel();
  private focus = new THREE.Vector3(0, 24, 0);
  private blobs: THREE.InstancedMesh;
  private mobile = false;
  private state!: PartyState;
  private content!: Content;
  private me = "";
  /** Where everybody is on screen, for names and texts. */
  readonly spots = new Map<string, { x: number; y: number }>();
  /** Where the game can happen, between what the page puts on top and the thumbs. */
  safe: Free = { x: 0, y: 0.2, w: 1, h: 0.6 };
  /** The ending is over the whole picture, so nobody sees this one. */
  covered = false;
  private m = new THREE.Matrix4(); private eye = new THREE.Vector3(); private to = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, private readonly watch?: { focus: string }) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.studio = new Studio(this.renderer, this.scene, this.camera, "day");
    this.blobs = new THREE.InstancedMesh(new THREE.CircleGeometry(0.55, 20).rotateX(-Math.PI / 2), paint("#0a0e22", 0.3), 64);
    this.blobs.frustumCulled = false;
    this.scene.add(this.root, this.blobs);
    addEventListener("resize", () => this.resize());
    this.resize();
  }

  setMobile(on: boolean): void { this.mobile = on; this.resize(); }
  private resize(): void { this.studio.resize(innerWidth, Math.max(1, innerHeight), this.mobile); }
  /** Lowers the quality when frames keep coming late. */
  pace(ms: number): void { const was = this.quality; this.studio.pace(ms); if (was !== this.quality) { this.thin(); for (const a of this.actors.values()) a.hero.simple(this.mobile || this.quality > 2); } }
  private thin(): void { thin(this.root, [1, 0.7, 0.45, 0.3, 0.15][this.quality]); }
  get quality(): number { return this.studio.film.step; }

  /** Is the round that you see now only practice? */
  practice = false;
  /** Builds the stage of another minigame, and once more when the models are here. */
  private setStage(state: PartyState, content: Content): void {
    const mode = content.modes[state.mode] ?? Object.values(content.modes)[0], key = [mode.game, state.mode, mode.floorColor, mode.edgeColor, mode.skyColor, MODELS.ready].join();
    if (key === this.stageKey) {
      const s = this.stage!, other = s.fixed && Math.abs(s.madeFor - state.r) > 0.01; if (!other || (s.closes && state.r < s.madeFor && (state.phase === "playing" || state.phase === "results"))) return;
    }
    // The TV skips the lobby. Cut to the new stage without travelling across the old one.
    if (this.watch && this.stageKey !== key) this.focus.set(0, 24, 0);
    this.stageKey = key;
    this.stage?.dispose();
    release(this.root);
    this.root.removeFromParent();
    this.scene.add((this.root = new THREE.Group()));
    this.things.clear();
    for (const a of this.actors.values()) this.dropActor(a);
    this.actors.clear();
    this.dust = `#${new THREE.Color(mode.floorColor).lerp(new THREE.Color("#f4ead8"), 0.35).getHexString()}`;
    this.stage = new STAGES[mode.game](this.root, {
      fx: this.fx, marks: this.marks, me: this.me, mobile: this.mobile || software, watch: this.watch,
      practice: () => this.practice, state: () => this.state, content: () => this.content, mode: () => this.content.modes[this.state.mode],
      actor: (id) => this.actors.get(id), color: (id) => colorOf(this.state.players.get(id)), near: (x, y) => this.near(x, y),
      toScreen: (x, height, y) => this.toScreen(x, height, y),
    });
    this.setLight(this.stage.mood ?? LIGHT[mode.game] ?? ["plain"], mode.skyColor);
    this.stage.madeFor = state.r;
    this.stage.build();
    this.thin();
  }
  private setLight([mood, o = {}]: [Mood, StudioOptions?], color: string): void {
    const base = { ...LOOKS[mood], ...o.look }, mix = (a: string, by: number, lift = 0) => `#${new THREE.Color(a).lerp(new THREE.Color(color).offsetHSL(0, 0, lift), by).getHexString()}`;
    this.studio.set(mood, { ...o, look: { ...o.look, low: mix(base.low, 0.6, -0.04), mid: mix(base.mid, 0.35), horizon: mix(base.horizon, 0.4, 0.12) } });
  }
  private dropActor(a: Actor): void { a.hero.obj.removeFromParent(); a.hero.dispose(); }
  private near(x: number, y: number): number { return Math.max(0, 1 - Math.hypot(x - this.focus.x, y - this.focus.z) / 30); }

  toScreen(x: number, h: number, y: number): { x: number; y: number; behind: boolean } {
    const v = new THREE.Vector3(x, h, y).project(this.camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight, behind: v.z > 1 };
  }

  update(state: PartyState, content: Content, me: string, pos: (id: string, p: Player) => Place, dt: number, overview: boolean): void {
    // Practice and the live room can reuse object ids for different things.
    if (this.state !== state) this.stageKey = "";
    this.state = state; this.content = content; this.me = me;
    this.setStage(state, content);
    const stage = this.stage!, V = content.view.main;
    this.fx.amount = V.particles;
    const real = dt; dt = this.feel.step(this.finale.step(state, pos, dt)); this.blobs.visible = !this.studio.shadows; feet.clear();
    this.drawThings(state, dt);
    this.drawPlayers(state, content, pos, dt);
    this.stun(state.players.get(me));
    stage.update(dt);
    this.cheer(state, dt);
    this.fx.update(dt);
    this.moveCamera(state, content, pos, real, overview);
    if (!overview && !this.watch && state.phase === "playing") this.warn(stage.threats());
    if (!this.covered) { this.marks.draw(); this.studio.render(real); }
  }

  /** An arrow on the floor at the edge of the picture, towards danger that is outside of it. */
  private warn(list: { x: number; y: number; color: string }[]): void {
    for (const t of list) {
      const s = this.toScreen(t.x, 0.5, t.y), pad = 26; if (s.x > -pad && s.x < innerWidth + pad && s.y > -pad && s.y < innerHeight + pad) continue;
      // Along the line to it, from the middle of the picture, the last place that is still well inside.
      let lo = 0, hi = 1; for (let i = 0; i < 9; i++) { const k = (lo + hi) / 2, q = this.toScreen(this.focus.x + (t.x - this.focus.x) * k, 0, this.focus.z + (t.y - this.focus.z) * k); if (q.x > 14 && q.x < innerWidth - 14 && q.y > innerHeight * 0.2 && q.y < innerHeight * 0.72) lo = k; else hi = k; }
      const x = this.focus.x + (t.x - this.focus.x) * lo, y = this.focus.z + (t.y - this.focus.z) * lo, d = Math.hypot(t.x - x, t.y - y) || 1, ux = (t.x - x) / d, uy = (t.y - y) / d;
      this.marks.line(x - ux * 1.3, y - uy * 1.3, x, y, t.color, { width: 0.34, urgent: 0.6 });
    }
  }

  /** Dust below running feet, and a ribbon behind whoever goes really fast. */
  private trail(a: Actor, at: Place, dt: number): void {
    const own = a.own, fast = a.speed > 8.5 && at.z < 4 && !own.smoky && this.state.phase !== "results";
    // Only when they start, turn or stop, and now and then on a fast run.
    const was = own.was ?? 0, vx = Math.cos(a.aim), vz = Math.sin(a.aim), turned = own.vx === undefined ? 0 : 1 - (vx * own.vx + vz * own.vz); own.rest = (own.rest ?? 0) - dt;
    if (dt > 0 && at.z < 0.6) {
      const go = a.speed > 2.5 && was <= 2.5, stop = a.speed < 3 && was >= 3 && (own.top ?? 0) > 5, bend = turned > 0.5 && a.speed > 3; own.top = Math.max(a.speed, (own.top ?? 0) - dt * 12); own.step = (own.step ?? 0) + a.speed * dt;
      if (own.rest < 0 && (go || stop || bend || (a.speed > 8 && own.step > 1.6))) { own.rest = 0.16; own.step = 0; this.fx.dust(at.x - vx * (stop ? -0.3 : 0.25), at.y - vz * (stop ? -0.3 : 0.25), go || stop || bend ? 4 : 2, { color: this.dust, a: a.aim + (stop ? 0 : Math.PI), cone: 1.3, y: at.z, size: 0.26, speed: 2.6 }); if (bend || go) { own.vx = vx; own.vz = vz; } }
      own.was = a.speed; const k = Math.min(1, dt * 6); own.vx = (own.vx ?? vx) + (vx - (own.vx ?? vx)) * k; own.vz = (own.vz ?? vz) + (vz - (own.vz ?? vz)) * k;
    }
    if (fast && !own.ribbon) { own.ribbon = new Ribbon(colorOf(this.state.players.get(a.id)), 0.5, 15, 1.05); this.root.add(own.ribbon.obj); own.ribbon.obj.userData.free = () => own.ribbon.dispose(); }
    if (own.ribbon) { own.hot = fast ? 1 : Math.max(0, own.hot - dt * 7); own.ribbon.strength = own.hot; if (own.hot) own.ribbon.add(at.x, at.z + 0.42 * this.content.world.main.size, at.y); else own.ribbon.cut(); }
  }
  /** Colour of what people kick up. */
  private dust = "#e6dcc8";
  private phase = "";
  /** After a round the winner gets paper where they are, until core/client/game-end.ts puts them on a stand. */
  private cheer(state: PartyState, dt: number): void {
    if (state.phase !== this.phase) {
      this.phase = state.phase; this.bang = 0.3; for (const a of this.actors.values()) a.hero.simple(state.phase !== "results" && (this.mobile || this.quality > 2));
    }
    if (state.phase !== "results") return;
    if ((this.bang -= dt) > 0) return;
    this.bang = 1.1;
    for (const [id, p] of state.players) { const a = this.actors.get(id); if (p.place === 1 && p.alive && a) for (const s of [-1, 1]) this.fx.confetti(a.x + s * 1.1, a.z + 0.4, a.y, 26, { up: 9, speed: 2.5 }); }
  }
  private bang = 0;

  private drawThings(state: PartyState, dt: number): void {
    const stage = this.stage!;
    for (const [id, v] of this.things) if (state.things.get(id) !== v.t) { if (v.o) release(v.o); v.o?.removeFromParent(); this.things.delete(id); }
    for (const [id, t] of state.things as Iterable<[string, Thing]>) {
      let v = this.things.get(id);
      if (!v) {
        v = { t, o: stage.thing(t), kind: t.kind };
        if (v.o) { v.o.position.set(t.x, t.z, t.y); v.o.rotation.y = -t.a; this.root.add(v.o); }
        this.things.set(id, v);
      }
      if (!v.o) continue;
      const o = v.o.position, k = Math.hypot(t.x - o.x, t.y - o.z) > 4 ? 1 : 1 - Math.exp(-22 * dt);
      o.x += (t.x - o.x) * k; o.z += (t.y - o.z) * k; o.y += (t.z - o.y) * k;
      stage.moveThing(t, v.o, dt);
    }
  }

  private drawPlayers(state: PartyState, content: Content, pos: (id: string, p: Player) => Place, dt: number): void {
    const stage = this.stage!, size = content.world.main.size;
    // In Magnets the outfit colour could be mistaken for a pole. Its stage draws the charge and target rings.
    const magnets = state.phase === "playing" && content.modes[state.mode]?.game === "magnets";
    let blobs = 0;
    for (const [id, a] of this.actors) if (!state.players.has(id)) { this.dropActor(a); this.actors.delete(id); }
    for (const [id, p] of state.players) {
      const skin = skinOf(content, p), key = colorOf(p) + JSON.stringify(skin);
      let a = this.actors.get(id);
      if (a?.key !== key) {
        if (a) this.dropActor(a);
        a = { hero: new Hero(colorOf(p), skin), id, key, x: p.x, y: p.y, z: p.z, aim: p.aim, speed: 0, flash: 0, alive: p.alive, gone: null, own: {} };
        a.hero.simple(this.mobile || this.quality > 2); this.root.add(a.hero.obj);
        this.actors.set(id, a);
      }
      const at = this.apart(a, pos(id, p), dt, size), hero = a.hero;
      if (!p.alive || (a.own.late = (a.own.late ?? 0) - dt) < 0) a.own.late = 0;
      if (p.alive && !a.alive && !a.own.late) { a.x = at.x; a.y = at.y; a.gone = null; hero.act("back"); }
      if (!a.own.late) a.alive = p.alive;
      const speed = Math.hypot(at.x - a.x, at.y - a.y) / Math.max(dt, 1e-3);
      a.speed += (Math.min(20, speed) - a.speed) * Math.min(1, dt * 14);
      a.x = at.x; a.y = at.y; a.z = at.z;
      const turn = Math.atan2(Math.sin(at.aim - a.aim), Math.cos(at.aim - a.aim));
      a.aim += turn * Math.min(1, dt * 16);
      a.flash = Math.max(0, a.flash - dt * 5);
      const pose: HeroPose = { dt, speed: a.speed, aim: a.aim, size, flash: a.flash, edge: p.shield > 0 ? 0.5 + 0.5 * Math.sin(performance.now() / 55) : 0, body: "stand" };
      hero.obj.visible = (p.inGame && p.alive) || !!a.gone;
      // Not through the blanket in bed. On a small screen only for yourself and for whoever has something that matters.
      hero.seen(p.alive && !a.gone && at.z > -0.2 && stage.outlines && content.modes[state.mode]?.game !== "blanket" && !software && (id === this.me || p.tag > 0 || !(this.mobile || this.quality > 1)));
      if (!p.alive || !p.inGame) { stage.away(a); if (a.own.ribbon) { a.own.hot = 0; a.own.ribbon.strength = 0; a.own.ribbon.cut(); } }
      if (a.gone) this.leave(a, a.gone, pose, dt);
      else if (p.alive) {
        hero.obj.position.set(at.x, at.z, at.y);
        if (state.phase === "results") pose.body = p.place === 1 ? "cheer" : "stand";
        if (p.shield > 0) this.marks.ring(at.x, at.y, 0.95 * size, magnets ? "#f8fbff" : colorOf(p), { y: Math.max(0, at.z), width: 0.07, alpha: Math.min(0.9, p.shield * 2) });
        if (p.stun > 0) pose.spin = Math.sin(performance.now() / 45) * 0.25;
        // Hello, this is you.
        if (id === this.me && this.intro > 0.5 && state.phase === "countdown") { pose.aim = Math.PI / 2 - this.side + Math.sin(performance.now() / 700) * 0.25; pose.arms = "up"; }
        stage.player(a, p, pose, dt);
        // What they carry is a part of them, so nobody shows through their own bag.
        if (a.own.bags !== hero.gear.children.length) { a.own.bags = hero.gear.children.length; hero.gear.traverse((o) => { o.renderOrder = Math.max(2, o.renderOrder); }); }
        hero.pose(pose);
        if (state.phase !== "lobby") this.trail(a, at, dt);
        const followed = id === this.watch?.focus && stage.together && stage.outlines && content.modes[state.mode]?.game !== "blanket" && state.phase === "playing";
        if (followed || !magnets && id === this.me && state.phase !== "lobby") this.marks.ring(at.x, at.y, 0.7 * size, "#ffffff", { y: Math.max(0, at.z), width: 0.12 });
        else if (!magnets && state.phase === "playing" && stage.outlines && at.z < 0.6) this.marks.ring(at.x, at.y, 0.6 * size, colorOf(p), { y: Math.max(0, at.z), width: 0.055, alpha: 0.6 });
        feet.add(at.x, at.z, at.y, 0.75 * size);
        if (blobs < 64 && at.z < 3) this.blobs.setMatrixAt(blobs++, this.m.makeScale(size, 1, size).setPosition(at.x, 0.02, at.y));
      }
    }
    this.blobs.count = blobs;
    this.blobs.instanceMatrix.needsUpdate = true;
  }

  /** People who stand on each other are a heap that nobody can read, so in the picture they make a little room. You stay where you are. */
  private apart(a: Actor, at: Place, dt: number, size: number): Place {
    const own = a.own, most = 1.2 * size; let x = 0, y = 0;
    if (a.id !== this.me && a.alive && this.stage!.outlines && this.state.phase === "playing") for (const b of this.actors.values()) {
      if (b === a || !b.alive || Math.abs(b.z - at.z) > 1) continue;
      const dx = at.x - (b.own.realX ?? b.x), dy = at.y - (b.own.realY ?? b.y), d = Math.hypot(dx, dy); if (d >= most || d < 0.05) continue;
      const k = ((most - d) / d) * (b.id === this.me ? 0.7 : 0.4); x += dx * k; y += dy * k;
    }
    const l = Math.hypot(x, y), k = 1 - Math.exp(-9 * dt), s = l > 0.32 * size ? (0.32 * size) / l : 1;
    own.realX = at.x; own.realY = at.y; own.offX = (own.offX ?? 0) + (x * s - (own.offX ?? 0)) * k; own.offY = (own.offY ?? 0) + (y * s - (own.offY ?? 0)) * k;
    if (Math.abs(own.offX) + Math.abs(own.offY) < 0.002) return at;
    const to: Place = (own.at ??= {}); to.x = at.x + own.offX; to.y = at.y + own.offY; to.z = at.z; to.aim = at.aim; return to;
  }
  /** How somebody who is out leaves the picture. */
  private leave(a: Actor, g: NonNullable<Actor["gone"]>, pose: HeroPose, dt: number): void {
    const o = a.hero.obj, was = g.t, F = this.fx;
    g.t += dt;
    pose.body = "fall"; pose.aim = g.a; pose.spin = g.t * 9; pose.lean = g.t * 5;
    if (g.how === "up") {
      // Black and spinning in a high arc over the edge, with a trail of smoke, and far away a little twinkle.
      const w = (a.own.way ??= this.camera.aspect > 1 ? { x: Math.sign(o.position.x + Math.cos(g.a) * 2 || 1), z: -0.3 } : { x: o.position.x * 0.04, z: -1 }), l = Math.hypot(w.x, w.z) || 1;
      o.position.x += (w.x / l) * 8 * dt; o.position.z += (w.z / l) * 8 * dt; o.position.y = 0.1 + 11 * g.t - 9.5 * g.t * g.t; pose.soot = 1; pose.aim = Math.atan2(w.z, w.x); pose.spin = 0; pose.lean = -g.t * 8; pose.tint = "#ff7a2a"; pose.flash = Math.max(0, 0.7 - g.t * 2.5);
      if ((a.own.trail = (a.own.trail ?? 0) - dt) < 0) { a.own.trail = 0.022; F.smoke(o.position.x, o.position.y + 0.6, o.position.z, 1, g.t < 0.2 ? "#ff9a3b" : "#6d6275", { speed: 0.3, up: 0.3, size: 0.75 - g.t * 0.2, life: 0.9, alpha: 0.85, glow: g.t < 0.2 ? 1.6 : 1 }); }
      if (was < GONE && g.t >= GONE) this.twinkle(o.position, colorOf(this.state.players.get(a.id)));
    } else if (g.how === "down") { o.position.x += Math.cos(g.a) * 4 * dt; o.position.z += Math.sin(g.a) * 4 * dt; o.position.y -= g.t * 28 * dt; }
    else if (g.how === "away") { o.position.x += Math.cos(g.a) * 24 * dt; o.position.z += Math.sin(g.a) * 24 * dt; o.position.y += (2 - g.t) * 3 * dt; }
    else { o.scale.setScalar(Math.max(0.01, 1 - g.t * 3)); }
    a.hero.pose(pose);
    if (g.t > (g.how === "poof" ? 0.32 : g.how === "up" ? GONE : 1.2)) { a.gone = null; a.own.way = null; o.scale.setScalar(1); o.visible = false; }
  }
  private twinkle(p: THREE.Vector3, color: string): void {
    this.fx.star(p.x, p.y, p.z, 1.5, "#ffffff", 0.16); this.fx.glow(p.x, p.y, p.z, 2.4, color, 0.5, 1.8); this.fx.burst(p.x, p.y, p.z, 10, color, { speed: 5, up: 3, size: 0.24, life: 0.8, gravity: 5, kind: "stars" });
    sound("ding", 0.5, 1.6);
  }

  /** How far the camera must be to see all of an arena of size R, and how much closer to you than its middle it then looks. `a` is how slanted it looks, `top` and `low` how much of the picture it may fill. */
  private fit(R: number, a: number, wide: number, top: number, low: number): { d: number; z: number } {
    const half = Math.tan((this.camera.fov / 2) * (Math.PI / 180)), sin = Math.sin(a), cos = Math.cos(a), tall = 1.9;
    const edge = (d: number) => (low * half * d) / (cos + low * half * sin), far = (d: number, v: number) => (tall * sin - v * cos) / ((d - v * sin - tall * cos) * half);
    let near = 4, most = 90;
    for (let i = 0; i < 22; i++) { const d = (near + most) / 2, t = R - edge(d); if (far(d, -R - t) > top || (R + 0.35) / ((d + t * sin) * half) > wide) near = d; else most = d; }
    const t = R - edge(most), spare = top - far(most, -R - t);
    // Room that is left goes half above and half below.
    return { d: most, z: t + (spare > 0 ? (spare * 0.5 * half * most) / cos : 0) };
  }

  /** A card covers a part of the picture before the start, so there you are in what is left of it: close by and waving. Then the camera pulls back in one move. */
  private compose(state: PartyState, at: Place, dt: number): void {
    const c = this.camera, free = this.free, before = state.phase === "countdown" && !!free && !!state.players.get(this.me)?.inGame, s = this.shift;
    if (before && !this.intro) this.side = this.open(state, at);
    this.intro = before ? 1 : Math.max(0, this.intro - dt / 0.8);
    if (!this.intro) { if (c.view?.enabled) c.clearViewOffset(); return; }
    if (before) { s.x = free.x + free.w / 2 - 0.5; s.y = free.y + free.h / 2 - 0.5; s.size = Math.min(1, free.h / 0.62); }
    const k = this.intro * this.intro * (3 - 2 * this.intro), size = 1 + (s.size - 1) * k, tall = 2.5 * this.content.world.main.size, d = tall / 2 / Math.tan((c.fov / 2) * (Math.PI / 180)) / 0.62, a = this.side + Math.sin(performance.now() / 2000) * 0.1;
    const p = c.position, from = this.from.copy(c.quaternion), [px, py, pz] = [p.x, p.y, p.z];
    p.copy(this.eye.set(at.x + Math.sin(a) * d, at.z + 1.7, at.y + Math.cos(a) * d)); c.lookAt(this.to.set(at.x, at.z + tall * 0.44, at.y));
    p.set(px + (this.eye.x - px) * k, py + (this.eye.y - py) * k, pz + (this.eye.z - pz) * k); c.quaternion.slerp(from, 1 - k);
    // Smaller around the middle of that part: a larger window on the same picture.
    const W = innerWidth, H = innerHeight, w = W / size, h = H / size; c.setViewOffset(W, H, W / 2 - w * (0.5 + s.x * k), H / 2 - h * (0.5 + s.y * k), w, h);
  }
  private side = 0; private from = new THREE.Quaternion();
  /** From which side nothing stands between the camera and you: straight ahead when that is possible. */
  private open(state: PartyState, at: Place): number {
    let best = 0, most = -9;
    for (let i = 0; i < 11; i++) {
      const a = Math.ceil(i / 2) * (i % 2 ? 0.28 : -0.28), sx = Math.sin(a), sy = Math.cos(a); let free = 3;
      const see = (x: number, y: number, wide: number) => { const dx = x - at.x, dy = y - at.y, on = dx * sx + dy * sy; if (on > 0.5 && on < 7) free = Math.min(free, Math.abs(dx * sy - dy * sx) - wide * (1 - on / 22)); };
      for (const t of state.things.values()) see(t.x, t.y, 1.5);
      for (const [id, p] of state.players) if (id !== this.me && p.inGame) see(p.x, p.y, 1.2);
      const score = Math.min(1, free) - Math.abs(a) * 0.45; if (score > most) { most = score; best = a; }
    }
    return best;
  }

  /** How far the picture moved to the side, up and back, so that a ghost sees everybody. */
  private wider = new THREE.Vector3();
  /** Out of the game you still want to see how it ends. Whoever is alive stays in the picture, and so do you: it slides, and goes back when that is not enough. */
  private gather(state: PartyState, pos: (id: string, p: Player) => Place, dt: number, on: boolean): void {
    const c = this.camera, w = this.wider, v = this.eye; let x = 0, y = 0, back = 0;
    if (!on && w.lengthSq() < 1e-4) { w.set(0, 0, 0); return; }
    c.updateMatrixWorld();
    if (on) {
      const half = Math.tan((c.fov / 2) * (Math.PI / 180)), wide = half * c.aspect, up = c.aspect < 1, top = up ? 1 - 2 * this.safe.y : 0.84, low = up ? 2 * (this.safe.y + this.safe.h) - 1 : 0.92, all = this.crowd; let n = 0;
      // A ghost needs room for its ring and the thumb controls.
      for (const [id, p] of state.players) if (p.inGame && (p.alive || id === this.me)) { const o = pos(id, p), mine = id === this.me; for (const high of [0, 2]) { v.set(o.x, o.z + high * this.content.world.main.size, o.y).applyMatrix4(c.matrixWorldInverse); all[n++] = v.x; all[n++] = v.y; all[n++] = -v.z; all[n++] = mine ? 0.75 : 1; } }
      const fits = (s: number): boolean => {
        let l = -1e9, r = 1e9, b = -1e9, t = 1e9;
        for (let i = 0; i < n; i += 4) { const d = Math.max(0.1, all[i + 2] + s), k = all[i + 3]; l = Math.max(l, all[i] - 0.94 * k * wide * d); r = Math.min(r, all[i] + 0.94 * k * wide * d); b = Math.max(b, all[i + 1] - top * half * d); t = Math.min(t, all[i + 1] + low * k * half * d); }
        x = l > r ? (l + r) / 2 : Math.max(l, Math.min(r, 0)); y = b > t ? (b + t) / 2 : Math.max(b, Math.min(t, 0));
        return l <= r && b <= t;
      };
      if (!fits(0)) { let near = 0, far = c.position.length(); for (let i = 0; i < 12; i++) { const s = (near + far) / 2; if (fits(s)) far = s; else near = s; } fits((back = far)); }
    }
    w.lerp(this.to.set(x, y, back), 1 - Math.exp(-4 * dt));
    c.translateX(w.x); c.translateY(w.y); c.translateZ(w.z);
  }
  private crowd: number[] = [];

  private moveCamera(state: PartyState, content: Content, pos: (id: string, p: Player) => Place, dt: number, overview: boolean): void {
    const V = content.view.main, id = this.watch?.focus ?? this.me, self = state.players.get(id), aspect = this.camera.aspect, up = aspect < 1;
    const at = self ? pos(id, self) : { x: 0, y: 0, z: 0, aim: 0 }, own = this.stage!.camera(at, self, overview), free = own && "from" in own ? own : null, fov = free ? 46 : 40;
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    const half = Math.tan((fov / 2) * (Math.PI / 180)), R = state.r;
    let x = 0, y = 0, h: number, a = Math.atan(up ? V.tilt * V.upright : V.tilt * 1.14), sharp = R * 0.8 + 3;
    if (free) { x = free.to[0]; y = free.to[2]; h = 20; }
    else if (own && "x" in own) { x = own.x; y = own.y; h = own.height * 1.05; if (own.tilt) a = Math.atan(own.tilt); sharp = 9; }
    else {
      // The whole arena when it fits, and otherwise follow yourself up to its edge. In the lobby it stays clear of the menu.
      // An arena that gets smaller during a round keeps some room around it, so that what falls off stays in the picture.
      const room = this.stage!.closes ? R + Math.max(0, this.stage!.madeFor - R) * 0.4 : R, middle = overview && innerWidth > 860 ? Math.max(0.3, (innerWidth - 640) / innerWidth) : 1, all = this.fit(room, a, aspect * middle * 0.98, overview ? 0.9 : up ? 1 - 2 * this.safe.y : 0.8, overview ? 0.9 : up ? 2 * (this.safe.y + this.safe.h) - 1 : 0.93);
      // Upright a phone is narrow, and there it is better to see nearly everybody, a bit smaller.
      const most = overview ? all.d : Math.max(V.height, up ? all.d * V.wide : 0);
      h = Math.min(all.d, most); y = all.z * (h / all.d);
      if (!overview && self) {
        const over = 1 - h / all.d;
        // A little along with you, also when everything fits: that makes the picture live.
        const stay = (v: number, view: number, free_: number) => { const room = Math.max(0, R + 0.6 - view); return Math.max(-room, Math.min(room, v)) + v * free_; };
        x = stay(at.x, half * aspect * h, 0.05); y += over > 0.02 ? stay(at.y, (half * h) / Math.cos(a) * 0.86, 0.03) : at.y * 0.03;
      }
    }
    // Upright, the thumbs cover the bottom and the page the top. Whoever you are stays in the box between them.
    if (up && !this.watch && !free && !overview && self && !self.ghost && state.phase !== "results") {
      const tall = half * h, sin = Math.sin(a), cos = Math.cos(a), zAt = (v: number) => (v * tall) / (cos + v * half * sin), low = zAt(-0.22), high = zAt(0.72), side = half * aspect * h * 0.68;
      y = Math.max(at.y + low, Math.min(at.y + high, y)); x = Math.max(at.x - side, Math.min(at.x + side, x));
    }
    // Keep each stage's special shots. On an open floor drift in from a wide shot to follow the action.
    let turn = 0;
    if (this.watch && !own && self && state.phase !== "results") {
      const live = state.phase === "playing" ? 1 : Math.max(0, 1 - state.timer / 3);
      x += (at.x - x) * 0.48 * live; y += (at.y - y) * 0.48 * live;
      h *= 1.12 - 0.29 * live;
      turn = Math.sin(performance.now() * 0.00023) * 0.22;
    }
    // The last moment of a round is seen from close by.
    const close = overview ? 0 : this.finale.near;
    if (close && !free) { x += (this.finale.spot.x - x) * close; y += (this.finale.spot.y - y) * close; h += (Math.min(h * 0.58, 13 / Math.min(1, aspect * 1.5)) - h) * close; }
    const k = this.focus.y === 24 ? 1 : 1 - Math.exp(-(close ? 11 : V.follow) * dt), f = this.focus;
    f.x += (x - f.x) * k; f.z += (y - f.z) * k; f.y += (h - f.y) * (1 - Math.exp(-(close ? 9 : 3) * dt));
    const shake = this.fx.trauma ** 2 * 0.7 * V.shake, t = performance.now() / 1000, sx = Math.sin(t * 61) * shake, sy = Math.cos(t * 53) * shake;
    this.camera.position.set(f.x + sx + Math.sin(turn) * Math.sin(a) * f.y, Math.cos(a) * f.y, f.z + sy + Math.cos(turn) * Math.sin(a) * f.y);
    this.camera.lookAt(f.x + sx, 0, f.z + sy);
    if (free) {
      const [bx, by, bz] = free.to, [ax, ay, az] = free.from.map((v, i) => v + (free.to[i] - v) * 0.3 * close);
      // Falling is fast, so only the sideways part is smooth.
      this.camera.position.set(ax + sx, ay + sy, az); this.camera.lookAt(bx + sx, by + sy, bz);
    }
    this.gather(state, pos, dt, !overview && !!self?.ghost && self.inGame && state.phase === "playing" && this.stage!.together && !close);
    this.compose(state, at, dt);
    this.feel.aim(this.camera, f.y);
    this.studio.film.depth = free ? 12 : sharp * (1 - close * 0.5);
    this.studio.look(f.x, free ? free.to[1] : 0, f.z, free ? 18 : Math.min(20, Math.max(12, R + 5)));
    this.camera.updateMatrixWorld();
    for (const [id, p] of state.players) { const a2 = this.actors.get(id), o = a2?.hero.obj.position; if (o && p.alive && a2!.own.head !== null) { const s = this.toScreen(o.x, o.y + (a2!.own.head ? a2!.own.head[0] : a2!.hero.top - 0.1) * content.world.main.size, o.z + (a2!.own.head ? a2!.own.head[1] : 0)); this.spots.set(id, s); } else this.spots.delete(id); }
  }

  private stunned = 0;
  /** Whoever cannot move for a moment feels why. */
  private stun(p: Player | undefined): void {
    const now = p?.alive ? p.stun : 0;
    if (now > this.stunned + 0.15 && this.state.phase === "playing") buzz(60);
    this.stunned = now;
  }
  /** A bump names only one of the two, so for the other one it counts where it was: right between them. */
  private touched(f: Fx): void {
    const me = this.actors.get(this.me); if (!me?.alive) return;
    if (f.k === "hit" && f.power > 0.7 && (f.id === this.me || Math.hypot(f.x - me.x, f.y - me.y) < 0.75 * this.content.world.main.size)) buzz(25 + f.power * 30);
    if (f.k === "do" && f.id === this.me && FELT[f.what]) buzz(FELT[f.what]);
  }
  /** Particles, shake and sound of an effect. */
  event(f: Fx): void {
    if (!this.stage || !this.state) return;
    this.finale.event(f);
    this.touched(f);
    if (f.k === "do" && f.what === "hurry") { sound("tick", 0.9, 1 + (5 - f.n) * 0.1); return; }
    const near = this.near(f.x, f.y), mine = "id" in f && f.id === this.me, F = this.fx, a = "id" in f ? this.actors.get(f.id) : undefined;
    if (f.k === "out" && a) {
      // The news is here before the state that says so, and until then they are not back yet.
      a.gone = { how: f.how, t: 0, a: f.a }; a.own.late = 0.4; a.own.way = null;
      a.alive = false;
      a.hero.obj.position.set(f.x, 0.1, f.y);
      a.hero.obj.scale.setScalar(1);
      this.feel.hit(mine ? 0.12 : 0.06 * near); this.feel.kick(Math.cos(f.a), Math.sin(f.a), mine ? 0.5 : 0.2 * near);
      if (mine) { F.shake(0.5); buzz(120); play("down"); }
    }
    if (this.stage.event(f)) return;
    switch (f.k) {
      case "out": {
        const c = colorOf(this.state.players.get(f.id));
        F.burst(f.x, 0.8, f.y, 20, c, { speed: 7, up: 5, size: 0.28, life: 0.7, kind: "stars" }); F.star(f.x, 0.9, f.y, 1.5); F.ring(f.x, f.y, 2, c, 0.4);
        play(f.how === "down" || f.how === "away" ? "fall" : "smash", mine ? 1 : near * 0.7);
        if (f.by === this.me) play("ko");
        break;
      }
      case "hit": if (a) { a.flash = Math.min(1, f.power * 0.5); if (f.power > 1) a.hero.act("hit"); } if (f.power > 0.6 || mine) F.star(f.x, 1.1, f.y, Math.min(0.95, 0.3 + f.power * 0.3), "#fff0b0", 0.15); F.sparks(f.x, 0.8, f.y, 4 + f.power * 4, "#ffd98a", { a: f.a, cone: 1.6, speed: 7, up: 3 }); F.dust(f.x, f.y, 2, { color: this.dust, a: f.a, cone: 1.5, speed: 3 }); this.feel.hit(0.035 * f.power * (mine ? 1 : near * 0.5)); if (mine || f.power > 1) this.feel.kick(Math.cos(f.a), Math.sin(f.a), 0.16 * f.power * (mine ? 1 : near * 0.5)); play("hit", (mine ? 1 : near * 0.6) * 0.7, f.power * 0.6); if (mine) F.shake(0.1 * f.power); break;
      case "boom": F.boom(f.x, 0.7, f.y, f.r); this.feel.hit(0.07 * near); this.feel.punch(0.35 * near); F.shake(0.4 * near); play("boom", near, f.r / 2.6); break;
      case "dash": a?.hero.act("dash"); F.dust(f.x, f.y, 5, { color: this.dust, a: (a?.aim ?? 0) + Math.PI, cone: 1.1, speed: 4.5, size: 0.5 }); play("dash", mine ? 0.9 : near * 0.5); break;
      case "boo": {
        const color = colorOf(this.state.players.get(f.id)), pushed = f.targets.includes(this.me);
        F.flash(f.x, f.y, this.content.world.main.ghostRange, color, 0.3);
        play("boo", mine || pushed ? 1 : near * 0.5);
        for (const id of f.targets) {
          const target = this.actors.get(id);
          if (!target) continue;
          target.flash = 0.65;
          F.burst(target.x, 0.7, target.y, 8, color, { a: Math.atan2(target.y - f.y, target.x - f.x), cone: 1.4, speed: 5, up: 3, kind: "stars" });
        }
        if (mine && f.targets.length) sound("plop", 0.8, 1.5);
        if (pushed) { F.shake(0.13); buzz(35); }
        break;
      }
      case "back": F.burst(f.x, 0.4, f.y, 12, "#ffffff", { speed: 4, up: 4, life: 0.5 }); play("wall", mine ? 1 : near * 0.5); break;
    }
  }
}
