import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { play } from "../../../core/client/audio.ts";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { software } from "../../../core/client/device.ts";
import { Effects } from "../../../core/client/effects.ts";
import { Looks } from "../../../core/client/looks/index.ts";
import type { Fx, PartyState, Player, Thing } from "../schema.ts";
import type { Content } from "../spec.ts";
import { Finale } from "./finale.ts";
import { Hero, type HeroPose } from "./hero.ts";
import { MODELS } from "./models.ts";
import { release } from "./release.ts";
import { paint } from "./shapes.ts";
import type { Actor, Place, Stage } from "./stage.ts";
import { sound } from "./sounds.ts";
import { STAGES } from "./stages/index.ts";

/** Pixels per frame when the processor does the drawing. */
const SOFT = [960 * 540, 800 * 450, 640 * 360, 480 * 270];

/** Draws players, camera and light for every minigame. The rest is up to the stage of the minigame. */
export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(46, 1, 0.1, 400);
  readonly fx = new Effects(this.scene);
  readonly finale = new Finale();
  readonly looks: Looks;
  stage: Stage | null = null;
  private stageKey = "";
  private root = new THREE.Group();
  private actors = new Map<string, Actor>();
  private things = new Map<string, { t: Thing; o: THREE.Object3D | null; kind: string }>();
  private sun = new THREE.DirectionalLight("#fff1dc", 2.6);
  private sky = new THREE.HemisphereLight("#dfe9ff", "#5a5470", 1.35);
  private focus = new THREE.Vector3(0, 24, 0);
  private ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.76, 36).rotateX(-Math.PI / 2), paint("#ffffff", 0.85));
  private blobs: THREE.InstancedMesh;
  private mobile = false;
  quality = 0;
  private gaps: number[] = [];
  private state!: PartyState;
  private content!: Content;
  private me = "";
  /** Where everybody is on screen, for names and texts. */
  readonly spots = new Map<string, { x: number; y: number }>();
  private m = new THREE.Matrix4();
  private backdrop: THREE.CanvasTexture | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !software });
    this.looks = new Looks(this.renderer);
    this.renderer.toneMapping = software ? THREE.NoToneMapping : THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = !software;
    if (!software) {
      const p = new THREE.PMREMGenerator(this.renderer), room = new RoomEnvironment();
      this.scene.environment = p.fromScene(room, 0.04).texture;
      this.scene.environmentIntensity = 0.35;
      p.dispose(); room.dispose();
    }
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.03;
    Object.assign(this.sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 80 });
    this.blobs = new THREE.InstancedMesh(new THREE.CircleGeometry(0.55, 20).rotateX(-Math.PI / 2), paint("#0a0e22", 0.3), 64);
    this.blobs.frustumCulled = false;
    this.scene.add(this.sun, this.sun.target, this.sky, this.root, this.ring, this.blobs);
    addEventListener("resize", () => this.resize());
    this.resize();
  }

  setMobile(on: boolean): void { this.mobile = on; this.resize(); }
  private resize(): void {
    const w = innerWidth, h = Math.max(1, innerHeight), q = this.quality;
    const ratio = software ? Math.min(1, Math.sqrt(SOFT[q] / (w * h))) : Math.min(devicePixelRatio, this.mobile ? [1.75, 1.35, 1, 0.75][q] : [2, 1.5, 1, 0.75][q]);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const shadows = !software && !this.mobile && q < 2;
    if (this.sun.castShadow !== shadows) this.sun.castShadow = shadows;
    this.sun.shadow.mapSize.setScalar(q ? 1024 : 2048);
    this.blobs.visible = !shadows;
  }
  /** Lowers the quality when frames keep coming late. */
  pace(ms: number): void {
    if (ms > 1000 || document.hidden) { this.gaps = []; return; }
    this.gaps.push(ms);
    if (this.gaps.length < 90) return;
    const s = this.gaps.sort((a, b) => a - b), usual = s[s.length >> 1];
    this.gaps = [];
    if (usual > 21 && this.quality < 3) { this.quality++; this.resize(); }
  }

  /** Builds the stage of another minigame, and once more when the models are here. */
  private setStage(state: PartyState, content: Content): void {
    const mode = content.modes[state.mode] ?? Object.values(content.modes)[0], key = [mode.game, state.mode, mode.floorColor, mode.edgeColor, mode.skyColor, MODELS.ready].join();
    if (key === this.stageKey && !(this.stage!.fixed && Math.abs(this.stage!.madeFor - state.r) > 0.01)) return;
    this.stageKey = key;
    this.stage?.dispose();
    release(this.root);
    this.root.removeFromParent();
    this.scene.add((this.root = new THREE.Group()));
    this.things.clear();
    for (const a of this.actors.values()) this.dropActor(a);
    this.actors.clear();
    this.setSky(mode.skyColor);
    this.stage = new STAGES[mode.game](this.root, {
      fx: this.fx, me: this.me, mobile: this.mobile || software,
      state: () => this.state, content: () => this.content, mode: () => this.content.modes[this.state.mode],
      actor: (id) => this.actors.get(id), color: (id) => colorOf(this.state.players.get(id)), near: (x, y) => this.near(x, y),
    });
    this.stage.madeFor = state.r;
    this.stage.build();
  }
  private setSky(color: string): void {
    const c = document.createElement("canvas");
    c.width = 4; c.height = 256;
    const g = c.getContext("2d")!, f = g.createLinearGradient(0, 0, 0, 256), k = new THREE.Color(color);
    f.addColorStop(0, `#${k.clone().offsetHSL(0, 0, 0.1).getHexString()}`); f.addColorStop(0.5, color); f.addColorStop(1, `#${k.clone().offsetHSL(0, 0, -0.12).getHexString()}`);
    g.fillStyle = f; g.fillRect(0, 0, 4, 256);
    this.backdrop?.dispose();
    this.backdrop = new THREE.CanvasTexture(c);
    this.backdrop.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = this.backdrop;
    const dark = Math.max(0, 0.42 - k.getHSL({ h: 0, s: 0, l: 0 }).l);
    this.sun.intensity = 2.6 - dark * 1.6;
    this.sun.color.set("#fff1dc").lerp(new THREE.Color("#b9c6ff"), Math.min(0.7, dark * 2));
  }
  private dropActor(a: Actor): void { a.hero.obj.removeFromParent(); a.hero.dispose(); }
  private near(x: number, y: number): number { return Math.max(0, 1 - Math.hypot(x - this.focus.x, y - this.focus.z) / 30); }

  toScreen(x: number, h: number, y: number): { x: number; y: number; behind: boolean } {
    const v = new THREE.Vector3(x, h, y).project(this.camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight, behind: v.z > 1 };
  }

  update(state: PartyState, content: Content, me: string, pos: (id: string, p: Player) => Place, dt: number, overview: boolean): void {
    this.state = state; this.content = content; this.me = me;
    this.setStage(state, content);
    const stage = this.stage!, V = content.view.main;
    this.fx.amount = V.particles;
    const real = dt; dt = this.finale.step(state, pos, dt);
    this.drawThings(state, dt);
    this.drawPlayers(state, content, pos, dt);
    stage.update(dt);
    this.fx.update(dt);
    this.moveCamera(state, content, pos, real, overview);
    const mode = content.modes[state.mode], a = this.actors.get(me);
    this.looks.use(`minigames/${state.mode}`, `minigames/${mode?.game}`);
    if (!this.looks.render(this.scene, this.camera, { focus: new THREE.Vector3(this.focus.x, 0, this.focus.z), me: a?.alive ? { x: a.x, y: a.z, z: a.y, aim: a.aim } : null, sky: mode?.skyColor })) this.renderer.render(this.scene, this.camera);
  }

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
    let blobs = 0;
    this.ring.visible = false;
    for (const [id, a] of this.actors) if (!state.players.has(id)) { this.dropActor(a); this.actors.delete(id); }
    for (const [id, p] of state.players) {
      const skin = skinOf(content, p), key = colorOf(p) + JSON.stringify(skin);
      let a = this.actors.get(id);
      if (a?.key !== key) {
        if (a) this.dropActor(a);
        a = { hero: new Hero(colorOf(p), skin), id, key, x: p.x, y: p.y, z: p.z, aim: p.aim, speed: 0, flash: 0, alive: p.alive, gone: null, own: {} };
        this.root.add(a.hero.obj);
        this.actors.set(id, a);
      }
      const at = pos(id, p), hero = a.hero;
      if (p.alive && !a.alive) { a.x = at.x; a.y = at.y; a.gone = null; hero.act("back"); }
      a.alive = p.alive;
      const speed = Math.hypot(at.x - a.x, at.y - a.y) / Math.max(dt, 1e-3);
      a.speed += (Math.min(20, speed) - a.speed) * Math.min(1, dt * 14);
      a.x = at.x; a.y = at.y; a.z = at.z;
      const turn = Math.atan2(Math.sin(at.aim - a.aim), Math.cos(at.aim - a.aim));
      a.aim += turn * Math.min(1, dt * 16);
      a.flash = Math.max(0, a.flash - dt * 5);
      const pose: HeroPose = { dt, speed: a.speed, aim: a.aim, size, flash: Math.max(a.flash, p.shield > 0 ? 0.3 + 0.3 * Math.sin(performance.now() / 60) : 0), body: "stand" };
      hero.obj.visible = (p.inGame && p.alive) || !!a.gone;
      if (!p.alive || !p.inGame) stage.away(a);
      if (a.gone) this.leave(a, a.gone, pose, dt);
      else if (p.alive) {
        hero.obj.position.set(at.x, at.z, at.y);
        if (state.phase === "results") pose.body = p.place === 1 ? "cheer" : "stand";
        if (p.stun > 0) pose.spin = Math.sin(performance.now() / 45) * 0.25;
        stage.player(a, p, pose, dt);
        hero.pose(pose);
        if (id === this.me && state.phase !== "lobby") { this.ring.visible = true; this.ring.position.set(at.x, Math.max(0.03, at.z + 0.03), at.y); this.ring.scale.setScalar(size); }
        if (blobs < 64 && at.z < 3) this.blobs.setMatrixAt(blobs++, this.m.makeScale(size, 1, size).setPosition(at.x, 0.02, at.y));
      }
    }
    this.blobs.count = blobs;
    this.blobs.instanceMatrix.needsUpdate = true;
  }

  /** How somebody who is out leaves the picture. */
  private leave(a: Actor, g: NonNullable<Actor["gone"]>, pose: HeroPose, dt: number): void {
    const o = a.hero.obj, was = g.t;
    g.t += dt;
    pose.body = "fall"; pose.aim = g.a; pose.spin = g.t * 9; pose.lean = g.t * 5;
    if (g.how === "up") {
      o.position.x += Math.cos(g.a) * 5 * dt; o.position.z += Math.sin(g.a) * 5 * dt; o.position.y += (4 + g.t * 15) * dt;
      this.fx.burst(o.position.x, o.position.y, o.position.z, 2, "#ffb03b", { speed: 1.5, up: -2, size: 0.3, life: 0.5 });
      if (was < 0.75 && g.t >= 0.75) this.firework(o.position, colorOf(this.state.players.get(a.id)));
    } else if (g.how === "down") { o.position.x += Math.cos(g.a) * 4 * dt; o.position.z += Math.sin(g.a) * 4 * dt; o.position.y -= g.t * 28 * dt; }
    else if (g.how === "away") { o.position.x += Math.cos(g.a) * 24 * dt; o.position.z += Math.sin(g.a) * 24 * dt; o.position.y += (2 - g.t) * 3 * dt; }
    else { o.scale.setScalar(Math.max(0.01, 1 - g.t * 3)); }
    a.hero.pose(pose);
    if (g.t > (g.how === "poof" ? 0.32 : g.how === "up" ? 0.78 : 1.2)) { a.gone = null; o.scale.setScalar(1); o.visible = false; }
  }
  private firework(p: THREE.Vector3, color: string): void {
    for (const c of [color, "#ffffff", color]) this.fx.burst(p.x, p.y, p.z, 24, c, { speed: 9, up: 5, size: 0.24, life: 1, gravity: 9 });
    this.fx.flash(p.x, p.z, 3, color, 0.4, p.y);
    play("boom", 0.55, 1);
  }

  private moveCamera(state: PartyState, content: Content, pos: (id: string, p: Player) => Place, dt: number, overview: boolean): void {
    const V = content.view.main, self = state.players.get(this.me), aspect = this.camera.aspect, half = Math.tan((this.camera.fov / 2) * (Math.PI / 180));
    const at = self ? pos(this.me, self) : { x: 0, y: 0, z: 0, aim: 0 }, own = this.stage!.camera(at, self, overview), free = own && "from" in own ? own : null;
    let x = 0, y = 0, h: number, tilt = V.tilt;
    if (free) { x = free.to[0]; y = free.to[2]; h = 20; }
    else if (own && "x" in own) { x = own.x; y = own.y; h = own.height; tilt = own.tilt ?? tilt; }
    else {
      // The whole arena when it fits, and otherwise follow yourself up to its edge.
      const R = state.r + 0.8, all = Math.max((R * 1.13) / half, R / (half * aspect));
      const middle = overview && innerWidth > 860 ? Math.max(0.3, (innerWidth - 640) / innerWidth) : 1;
      h = overview ? Math.max((R * 0.94) / half, R / (half * aspect * middle)) : Math.min(all, Math.max(V.height, (V.height * 1.02) / Math.min(1, aspect * 1.6)));
      if (!overview && self) {
        const stay = (v: number, view: number) => { const most = Math.max(0, R - view); return Math.max(-most, Math.min(most, v)); };
        if (self.ghost && state.phase === "playing") {
          // Ghosts can float past the edge. Leave room for their ring and the thumb controls.
          const follow = (v: number, span: number) => v - Math.max(-span, Math.min(span, v));
          x = follow(at.x, half * aspect * h * 0.6);
          y = follow(at.y, half * h * 0.48);
        } else {
          x = stay(at.x, half * aspect * h); y = stay(at.y, half * h);
          // The near side takes more room on screen than the far side.
          y += R * 0.1 * Math.max(0, 1 - Math.abs(all - h) / 6);
        }
      }
    }
    // The last moment of a round is seen from close by.
    const close = overview ? 0 : this.finale.near;
    if (close && !free) { x += (this.finale.spot.x - x) * close; y += (this.finale.spot.y - y) * close; h *= 1 - 0.42 * close; }
    const k = this.focus.y === 24 ? 1 : 1 - Math.exp(-V.follow * dt), f = this.focus;
    f.x += (x - f.x) * k; f.z += (y - f.z) * k; f.y += (h - f.y) * (1 - Math.exp(-(close ? 6 : 3) * dt));
    const shake = this.fx.trauma ** 2 * 0.7 * V.shake, t = performance.now() / 1000, a = Math.atan(tilt), sx = Math.sin(t * 61) * shake, sy = Math.cos(t * 53) * shake;
    // On an upright phone the lowest part of the picture is under the thumbs.
    const lift = this.mobile && aspect < 1 && !overview ? f.y * half * 0.16 : 0;
    this.camera.position.set(f.x + sx, Math.cos(a) * f.y, f.z + sy + Math.sin(a) * f.y + lift);
    this.camera.lookAt(f.x + sx, 0, f.z + sy + lift);
    if (free) {
      const [bx, by, bz] = free.to, [ax, ay, az] = free.from.map((v, i) => v + (free.to[i] - v) * 0.3 * close);
      // Falling is fast, so only the sideways part is smooth.
      this.camera.position.set(ax + sx, ay + sy, az); this.camera.lookAt(bx + sx, by + sy, bz);
    }
    this.sun.position.set(f.x - 9, 26, f.z + 7);
    this.sun.target.position.set(f.x, 0, f.z);
    if (free) { this.sun.position.y += free.to[1]; this.sun.target.position.y = free.to[1]; }
    this.camera.updateMatrixWorld();
    for (const [id, p] of state.players) { const a2 = this.actors.get(id), o = a2?.hero.obj.position; if (o && p.alive) { const s = this.toScreen(o.x, o.y + (a2!.own.head ? a2!.own.head[0] : 1.75) * content.world.main.size, o.z + (a2!.own.head ? a2!.own.head[1] : 0)); this.spots.set(id, s); } else this.spots.delete(id); }
  }

  /** Particles, shake and sound of an effect. */
  event(f: Fx): void {
    if (!this.stage || !this.state) return;
    this.finale.event(f);
    if (f.k === "do" && f.what === "hurry") { sound("tick", 0.9, 1 + (5 - f.n) * 0.1); return; }
    const near = this.near(f.x, f.y), mine = "id" in f && f.id === this.me, F = this.fx, a = "id" in f ? this.actors.get(f.id) : undefined;
    if (f.k === "out" && a) {
      a.gone = { how: f.how, t: 0, a: f.a };
      a.alive = false;
      a.hero.obj.position.set(f.x, 0.1, f.y);
      a.hero.obj.scale.setScalar(1);
      if (mine) { F.shake(0.7); navigator.vibrate?.(120); }
    }
    if (this.stage.event(f)) return;
    switch (f.k) {
      case "out": {
        const c = colorOf(this.state.players.get(f.id));
        F.burst(f.x, 0.8, f.y, 20, c, { speed: 7, up: 5, size: 0.28, life: 0.7 });
        play(f.how === "down" || f.how === "away" ? "fall" : "smash", mine ? 1 : near * 0.7);
        if (f.by === this.me) play("ko");
        break;
      }
      case "hit": if (a) { a.flash = Math.min(1, f.power * 0.5); if (f.power > 1) a.hero.act("hit"); } F.burst(f.x, 0.7, f.y, 3 + f.power * 2, "#ffffff", { a: f.a, cone: 2.4, speed: 4 }); play("hit", (mine ? 1 : near * 0.6) * 0.7, f.power * 0.6); if (mine) F.shake(0.1 * f.power); break;
      case "boom": F.flash(f.x, f.y, f.r, "#ffd08a", 0.32, 0.8); F.burst(f.x, 0.8, f.y, 26, "#ffb03b", { speed: 9, up: 7, size: 0.3, life: 0.7 }); F.burst(f.x, 0.6, f.y, 12, "#5a5566", { speed: 4, up: 5, size: 0.5, life: 0.9, gravity: 2 }); F.shake(0.4 * near); play("boom", near, f.r / 2.6); break;
      case "dash": F.burst(f.x, 0.2, f.y, 7, "#ffffff", { a: (a?.aim ?? 0) + Math.PI, cone: 1, speed: 6, up: 1.5, life: 0.3 }); play("dash", mine ? 0.9 : near * 0.5); break;
      case "boo": {
        const color = colorOf(this.state.players.get(f.id)), pushed = f.targets.includes(this.me);
        F.flash(f.x, f.y, this.content.world.main.ghostRange, color, 0.3);
        play("boo", mine || pushed ? 1 : near * 0.5);
        for (const id of f.targets) {
          const target = this.actors.get(id);
          if (!target) continue;
          target.flash = 0.65;
          F.burst(target.x, 0.7, target.y, 8, color, { a: Math.atan2(target.y - f.y, target.x - f.x), cone: 1.4, speed: 5, up: 3 });
        }
        if (mine && f.targets.length) sound("plop", 0.8, 1.5);
        if (pushed) { F.shake(0.13); navigator.vibrate?.(35); }
        break;
      }
      case "back": F.burst(f.x, 0.4, f.y, 12, "#ffffff", { speed: 4, up: 4, life: 0.5 }); play("wall", mine ? 1 : near * 0.5); break;
    }
  }
}
