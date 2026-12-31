import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { play } from "../../../core/client/audio.ts";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { software, solid } from "../../../core/client/device.ts";
import { Effects } from "../../../core/client/effects.ts";
import { ModernBody } from "../../../core/client/models.ts";
import { patch } from "../../../core/client/shade.ts";
import { Studio } from "../../../core/client/studio.ts";
import { abilityOf } from "../abilities.ts";
import { classFor, comesBack } from "../goals.ts";
import { fieldOf, type Field } from "../level.ts";
import { HELI_EYE, RIDE, TALL, bodyOf, eyeOf, heliSolid, placedSolids, tallness, type BunkerSolid } from "../move.ts";
import type { Ball, Fx, Grenade, PaintState, Player } from "../schema.ts";
import { castRay, rayHit, topAt, pushOut } from "../solids.ts";
import { wallBetween } from "../squares.ts";
import type { Content, LevelDef, WeaponDef } from "../spec.ts";
import { FieldMesh, Splats } from "./field.ts";
import { mixGoo } from "./goo.ts";
import { Bunkers } from "./bunker.ts";
import { Drops } from "./drops.ts";
import { Hands } from "./hands.ts";
import { Bow, drawing, reach } from "./bow.ts";
import { BOW, PARTS, buildMarker } from "./marker.ts";
import { Paintwork } from "./paintwork.ts";
import { AbilityView } from "./abilities.ts";
import { ObjectiveView } from "./objectives.ts";
import { BLOCKS_AT, Podium, SLOW } from "./podium.ts";
import { placeOf } from "./places.ts";
import { Shades } from "./soft.ts";
import { Pace, STEPS } from "./pace.ts";
import { gunSound, playTune, playWet } from "./sounds.ts";
import { NukeView, nukeStage, type NukeStage } from "./nuke.ts";
import { RewardView, type Air } from "./rewards.ts";

export interface Place { x: number; y: number; z: number; aim: number; pitch: number; lean: number }
const smooth = (t: number): number => t * t * (3 - 2 * t);
interface Actor { lines: THREE.Mesh[]; far: Far | null; away: boolean; /** Drawn this many more times with everything it has, so that nothing is new later. */ young: number; /** When they were last in sight, in a big battle. */ sight: number; body: ModernBody; tilt: THREE.Object3D | undefined; head: THREE.Object3D | undefined; hand: THREE.Object3D | undefined; arm: THREE.Object3D | undefined; key: string; aim: number; x: number; y: number; flash: number; kick: number; alive: boolean; shield: THREE.Mesh; crown: THREE.Group; marker: THREE.Mesh; markerKey: string; /** Only for whoever has a bow. `loose` is the time since the last arrow, and `busy` since something else left the right hand. */ bow: Bow | null; loose: number; wait: number; busy: number; blots: THREE.Mesh[] }
interface Shot { color: THREE.Color; size: number; b: Ball; age: number; dies: number; drop: number; from: THREE.Vector3; stretch: number }

const forward = (yaw: number, pitch: number) => new THREE.Vector3(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch));
const UP = new THREE.Vector3(0, 1, 0), BALLS = 400;

/** Draws the 3D game. It only reads game state and never changes it. In Three.js y is up, so game (x, y, z) becomes (x, z, y). */
export class PaintView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(80, 1, 0.05, 420);
  readonly fx: Effects;
  third = false;
  /** A TV can frame the action after the cover is up to date. The finale still owns its camera. */
  track?: (solids: BunkerSolid[]) => number;
  /** Current zoom, 1 = none. Follows `aiming`. */
  zoom = 1;
  /** From 0 (gun at the hip) to 1 (looking along the sights). */
  aiming = 0;
  /** Looking through a scope, so without a gun in the picture. */
  get scoped(): boolean { return this.zoom >= 2 && !this.third; }
  /** Raises or lowers the gun. Call every frame. */
  aimDown(on: boolean, zoom: number, dt: number): void {
    this.aiming = Math.max(0, Math.min(1, this.aiming + (on ? dt : -dt) / 0.18));
    this.zoom = 1 + (zoom - 1) * smooth(this.aiming);
  }
  field!: Field;
  /** The picture comes from a missile, not from where you stand. */
  get away(): boolean { return !!this.after || !!this.steered; }
  private solids: BunkerSolid[] = [];
  private mesh: FieldMesh | null = null;
  private levelKey = "";
  /** Without a graphics card the marks lie on the walls as loose pictures. */
  private splats: Splats | null = null;
  readonly work: Paintwork;
  readonly studio: Studio;
  private actors = new Map<string, Actor>();
  private shots = new Map<string, Shot>();
  /** Following a missile that you steer, or for a moment what it did. */
  private after: { at: THREE.Vector3; way: THREE.Vector3; t: number } | null = null; private steered: { at: THREE.Vector3; way: THREE.Vector3 } | null = null;
  private barrels = new THREE.Mesh(new THREE.BufferGeometry(), PARTS); private barrelColor = ""; private recoil = 0; private chop = 0; private jet = 0;
  private grenades = new Map<string, { obj: THREE.Group; light: THREE.MeshLambertMaterial }>();
  private bunkers = new Bunkers(this.scene);
  private geo = { ball: new THREE.SphereGeometry(1, 12, 9), box: new THREE.BoxGeometry(1, 1, 1), band: new THREE.TorusGeometry(1, 0.2, 8, 20), bubble: new THREE.SphereGeometry(1, 20, 14) };
  private paints = new Map<string, THREE.MeshBasicMaterial>();
  private bubble = new THREE.MeshBasicMaterial({ color: "#7ce6ff", transparent: true, opacity: 0.29, depthWrite: false });
  private hands = new Hands();
  private drops: Drops;
  /** How fast paint in the air goes: 1 is normal. */
  slow = 1;
  /** The end of a match: seconds since the last splat, below 0 while it still goes on, and who stands on the blocks, the best first. */
  ending = -1; order: string[] = [];
  private podium = new Podium(this.scene);
  /** Did a splat end it? Then everybody sees that one again. */
  again = false; get justSplatted(): boolean { return !!this.last && this.time - this.last.at < 0.5; }
  /** The last splat, for the picture at the end. */
  last: { by: string; id: string; x: number; y: number; z: number; at: number } | null = null;
  private toss = 0;
  /** Everybody stands at the blocks. */
  get blocks(): boolean { return this.ending > BLOCKS_AT && this.order.length > 0; }
  private landed = (p: THREE.Vector3, n: THREE.Vector3, size: number, color: string): void => this.mark(p.x, p.z, p.y, n.x, n.z, n.y, size, color);
  private balls: THREE.InstancedMesh; private tails: THREE.InstancedMesh; private o = new THREE.Object3D(); private c = new THREE.Color();
  private eye = new THREE.Vector3();
  private eyeSet = false;
  private soft = new Pace();
  private scenery = "";
  private shades = software ? new Shades(this.scene) : null;
  private mobile = false;
  private time = 0;
  /** What the crosshair points at, for looking over the shoulder. */
  aim = { yaw: 0, pitch: 0 };
  /** Start of the shoulder crosshair ray, relative to the eyes, after camera collision. */
  shoulder = { x: 0, y: 0, z: 0 };
  watching = "";
  private rewards = new RewardView(this.scene);
  private goals = new ObjectiveView(this.scene);
  private tricks = new AbilityView(this.scene);
  private nuke = new NukeView(this.scene);
  /** What part of the nuke show everybody is looking at. */
  stage: NukeStage = "";
  private glow = 0; private base = { low: new THREE.Color(), high: new THREE.Color(), key: new THREE.Color() };

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.studio = new Studio(this.renderer, this.scene, this.camera, "day", { grade: { tilt: 0 } });
    this.work = new Paintwork(this.renderer);
    this.barrels.visible = false; this.barrels.rotation.y = Math.PI; this.camera.add(this.hands.obj, this.barrels); this.scene.add(this.camera);
    if (software) this.splats = new Splats(this.scene);
    this.fx = new Effects(this.scene);
    this.drops = new Drops(this.scene, this.work); this.drops.cast = (x, y, z, dx, dy, dz) => { const h = castRay(this.solids, x, z, y, dx, dz, dy); return h && { t: h.t, nx: h.nx, ny: h.nz, nz: h.ny }; };
    // All paint in the air is two objects: the balls, and the drops behind them.
    const wet = solid({ color: "#ffffff", roughness: 0.15, emissive: "#ffffff", emissiveIntensity: 0 });
    this.balls = new THREE.InstancedMesh(this.geo.ball, wet, BALLS); this.tails = new THREE.InstancedMesh(this.geo.ball, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }), BALLS);
    for (const m of [this.balls, this.tails]) { m.frustumCulled = false; m.count = 0; m.setColorAt(0, this.c); this.scene.add(m); }
    this.bunkers.puff = (x, y, z) => this.fx.smoke(x, z, y, 1, "#ffffff", { size: 0.28, alpha: 0.5, life: 0.5, up: 0.4 });
    addEventListener("resize", () => this.resize());
    this.resize();
  }

  /** A picture of the marker of every class, for the buttons to choose one. */
  pictures: string[] = [];
  private picked = "";
  private takePictures(content: Content): void {
    const list = Object.values(content.classes).map((c) => content.weapons[c.primary]), key = list.map((w) => `${w?.name}${w?.color}`).join();
    if (key === this.picked) return;
    this.picked = key;
    const W = 320, H = 176, r = this.renderer, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, W / H, 0.1, 20), sun = new THREE.DirectionalLight("#fff2dc", 3.4), rim = new THREE.DirectionalLight("#7ac8ff", 3);
    sun.position.set(-2, 4, 3); rim.position.set(3, 1, -4); scene.add(sun, rim, new THREE.HemisphereLight("#e4ecff", "#77709a", 2.2)); if (this.scene.environment) scene.environment = this.scene.environment;
    const target = new THREE.WebGLRenderTarget(W, H, { samples: software ? 0 : 4, colorSpace: THREE.SRGBColorSpace }), data = new Uint8Array(W * H * 4), was = r.getRenderTarget(), clear = r.getClearColor(new THREE.Color()).clone(), alpha = r.getClearAlpha(), mesh = new THREE.Mesh(new THREE.BufferGeometry(), PARTS);
    scene.add(mesh); mesh.rotation.y = -Math.PI / 2 + 0.42; mesh.rotation.x = 0;
    this.pictures = list.map((w) => {
      mesh.geometry.dispose(); mesh.geometry = buildMarker(w, "#ff5fa2").geometry; mesh.geometry.computeBoundingBox();
      const b = new THREE.Box3().setFromObject(mesh), mid = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3()), far = Math.max(size.x / (W / H), size.y) / 2 / Math.tan((10 * Math.PI) / 180) * 1.12;
      cam.position.set(mid.x, mid.y + far * 0.16, mid.z + far); cam.lookAt(mid);
      r.setRenderTarget(target); r.setClearColor("#000000", 0); r.clear(); r.render(scene, cam); r.readRenderTargetPixels(target, 0, 0, W, H, data);
      const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
      const g = canvas.getContext("2d")!, img = g.createImageData(W, H);
      for (let y = 0; y < H; y++) img.data.set(data.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
      g.putImageData(img, 0, 0);
      return canvas.toDataURL();
    });
    r.setRenderTarget(was); r.setClearColor(clear, alpha); target.dispose(); mesh.geometry.dispose();
    this.pictures.forEach((p, i) => document.documentElement.style.setProperty(`--gun-${i + 1}`, `url(${p})`));
  }

  setMobile(on: boolean): void { this.mobile = on; this.resize(); }
  private resize(): void {
    let ratio = Math.min(this.mobile ? 1.5 : 1.75, devicePixelRatio);
    // Never more points than a full HD screen and a half: beyond that nobody sees it, and a laptop does.
    ratio = Math.min(ratio, Math.sqrt((this.mobile ? 1.3e6 : 3.1e6) / (innerWidth * Math.max(1, innerHeight))));
    if (software) ratio = Math.min(ratio, Math.sqrt(STEPS[this.soft.step] / (innerWidth * Math.max(1, innerHeight))));
    this.renderer.setPixelRatio(ratio);
    this.studio.resize(innerWidth, innerHeight, this.mobile);
    this.camera.aspect = innerWidth / Math.max(1, innerHeight); lineWide.value.set(4 / innerWidth, 4 / Math.max(1, innerHeight));
    this.hands.view(this.camera.aspect, 6, 20);
  }
  /** Call every frame with the milliseconds since the last one. Lowers the quality when this device cannot keep up. */
  pace(ms: number): void {
    if (software) { if (!document.hidden && this.soft.frame(ms)) this.resize(); return; }
    this.studio.pace(ms);
  }

  private paint(color: string): THREE.MeshBasicMaterial {
    let m = this.paints.get(color);
    if (!m) this.paints.set(color, (m = new THREE.MeshBasicMaterial({ color, toneMapped: false })));
    return m;
  }

  private setLevel(l: LevelDef): void {
    const key = JSON.stringify(l);
    if (key === this.levelKey) return;
    this.levelKey = key;
    if (this.mesh) { this.scene.remove(this.mesh.obj); this.mesh.dispose(); }
    this.field = fieldOf(l);
    this.work.lay(this.field, this.mobile);
    const kind = placeOf(l), from = kind.options.look?.from ?? [-0.6, 0.8, 0.2];
    this.studio.set(kind.mood, kind.options); this.glow = 0;
    { const u = this.studio.sky.obj.material.uniforms; this.base.low.copy(u.horizon.value); this.base.high.copy(u.top.value); this.base.key.copy(this.studio.rig.key.color); }
    this.mesh = new FieldMesh(this.field, l, this.work, this.mobile, new THREE.Vector3(...from));
    this.scene.add(this.mesh.obj);
    this.fresh();
    this.spot = null; if (!software) this.showRare();
  }
  private rare: THREE.Group | null = null; private rareFor = 0;
  /** One of everything that comes by later, below the ground. The first time that a new kind of thing is drawn takes long, and like this that is before the match. It stays, hidden, because otherwise it is forgotten again. */
  private showRare(): void {
    this.mesh?.fragments.warm();
    mixGoo(); this.drops.burst(0, -40, 0, 2, "#ffffff", { gravity: 0 }); this.drops.splash(0, -40, 0, 0.5, "#ffffff"); this.rareFor = 4; if (this.rare) { this.rare.visible = true; return; }
    const g = (this.rare = new THREE.Group()), one = <T extends object>(...all: T[]) => new Map(all.map((v, i) => [String(i), v])), at = { x: 0, y: 0, z: 0, owner: "", a: 0 };
    const state = { players: new Map(), barriers: one({ ...at, tall: 1.3, len: 2, hp: 1, maxHp: 1, life: 9 }), turrets: one({ ...at, hp: 1, life: 9, aim: 0, pitch: 0 }), crates: one({ ...at, fall: 1, life: 9 }, { ...at, owner: "?", fall: 1, life: 9 }, { ...at, owner: "?", fall: 0, life: 9, hold: 9 }), strikes: one({ ...at, len: 8, t: 1 }), missiles: one({ ...at, aim: 0, pitch: 0 }), helis: one({ ...at, mx: 0, my: 0, aim: 0, pitch: 0, hp: 1, maxHp: 1 }) } as unknown as PaintState;
    (state.players as Map<string, unknown>).set("?", { ...at, color: 0, team: 0, alive: true });
    new Bunkers(g, true).update(state, 1, () => {}); new RewardView(g).update(state, [], 0, 0, () => {}, { S: { missileSpeed: 0, missileBoost: 1 } as Air["S"], sky: () => ({ ...at, aim: 0, pitch: 0, lean: 0 }), inside: "", trail: () => {} }); new ObjectiveView(g).update(ObjectiveView.samples(), 0, "", () => null); new AbilityView(g).update(AbilityView.samples(), 0, 0, "", () => ({ ...at, aim: 0, pitch: 0, lean: 0 }), () => {});
    g.add(new THREE.Mesh(this.blot, solid({ color: "#ffffff", roughness: 0.14 })));
    g.traverse((o) => { o.frustumCulled = false; }); g.position.y = -40; this.scene.add(g);
  }
  /** After practice, as if nobody was ever here. */
  wipe(): void { this.fresh(); }
  /** Only old paint, from games before this one. */
  private fresh(): void {
    this.splats?.clear(); this.work.clear();
    this.work.used(this.field, this.mesh!.place.old, ["#d9d2c8", "#8fa6c8", "#c98f86", "#a9b88a", "#b79ac0"]);
  }

  /** Is nothing between the camera and a point? For name tags. */
  sees(x: number, y: number, z: number): boolean {
    const c = this.camera.position;
    return !castRay(this.solids, c.x, c.z, c.y, x - c.x, y - c.z, z - c.y);
  }
  /** Where the head of somebody is in the picture, for a name above it. */
  head(id: string): { x: number; y: number; z: number } | null { const a = this.actors.get(id); if (!a?.head) return null; const v = a.head.getWorldPosition(this.v); return { x: v.x, y: v.z, z: v.y + 0.35 }; }
  toScreen(x: number, y: number, z: number): { x: number; y: number } | null {
    const v = new THREE.Vector3(x, z, y).project(this.camera);
    return v.z > 1 ? null : { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }

  update(state: PaintState, content: Content, me: string, pos: (id: string, p: Player) => Place, sky: Air["sky"], look: { yaw: number; pitch: number }, dt: number, overview: boolean): void {
    const V = content.view.main, level = content.levels[state.level] ?? Object.values(content.levels)[0], self = state.players.get(me);
    this.time += dt;
    this.setLevel(level);
    if (!this.track) this.takePictures(content);
    const scene = `${state.phase}${overview}${this.stage}${this.levelKey.length}`;
    if (scene !== this.scenery) { this.scenery = scene; this.soft.fresh(); }
    this.solids = [...this.field.solids, ...placedSolids(state)];
    this.stepNuke(state, content);
    this.fx.amount = V.particles * (this.studio.film.step > 1 || this.mobile ? 0.5 : 1);

    const blocks = this.blocks, replay = this.ending >= 0 && !this.stage && this.again && !!this.last;
    this.replay = replay;
    if (blocks) { const s = this.stand(); this.podium.place(s.x, s.y, s.yaw); this.party(state, dt); } else this.podium.obj.visible = false;
    this.slow = replay && this.ending < SLOW ? 0.16 : 1;
    const cut = this.stage === "cloud" || this.stage === "winner" || blocks || replay, ride = !cut && !overview && self?.alive ? self.ride : RIDE.none;
    // After the bang you see for a moment what your missile did.
    if (ride !== RIDE.missile && this.steered) { this.after = self?.alive && !cut && !overview ? { ...this.steered, t: 0.75 } : null; this.steered = null; }
    if (this.after && (this.after.t -= dt) <= 0) this.after = null;
    this.moveCamera(state, content, me, pos, sky, look, dt, overview);
    const away = ride === RIDE.missile || !!this.after, flies = ride === RIDE.heli && !away, first = !cut && !overview && !!self?.alive && !this.third && !flies && !away;
    this.drawPlayers(state, content, first ? me : "", pos, dt * (this.slow < 1 ? 0.25 : 1), overview && !cut ? me : "");
    this.shades?.update([...this.actors.values()].filter((a) => a.body.obj.visible).map((a) => a.body.obj.position), this.solids);
    this.drawShots(state, content, me, dt);
    this.drawGrenades(state);
    this.mesh!.fragments.update(state.broken, this.camera.position, dt * this.slow);
    this.bunkers.update(state, dt, (id) => this.splats?.drop(id));
    this.rewards.update(state, this.solids, dt, this.time, (x, y, z, c) => this.fx.burst(x, z, y, 2, c, { speed: 0.5, up: 1.6, size: 0.24, life: 1.6, gravity: -0.6 }), {
      S: content.streaks.main, sky, inside: away || flies ? me : "",
      trail: (x, y, z, kind) => { if (kind === "fire") this.fx.smoke(x, z, y, 1, "#ff9a3c", { speed: 0.4, up: 0.3, size: 0.5, life: 0.25, glow: 1.6 }); this.fx.smoke(x, z, y, 1, kind === "fire" ? "#e9e6f0" : "#6a6474", { speed: 0.5, up: 0.7, size: 0.8, life: 1.1, alpha: 0.55 }); },
    });
    this.hum(state, sky, me, dt);
    this.goals.update(state, this.time, first ? me : "", (id) => { const p = state.players.get(id); return p ? pos(id, p) : null; });
    this.tricks.update(state, dt, this.time, first ? me : "", (id) => { const p = state.players.get(id); return p ? pos(id, p) : null; }, (x, y, z, color, a) => {
      if (a === undefined) this.fx.smoke(x, z, y, 1, color, { size: 0.35, alpha: 0.6, life: 0.6, up: 0.9 });
      else this.drops.burst(x, z, y, 1, color, { a, cone: 0.5, speed: 13, up: 0.6, size: 0.12, life: 0.5, gravity: 1 });
    });
    // For a moment after the blast, time almost stands still.
    this.fx.update(this.stage === "blast" && state.nukeT - content.streaks.main.nukeDelay < 0.5 ? dt * 0.15 : dt);

    this.mesh!.update(dt, this.time, (x, y, z, n, color, size) => this.fx.smoke(x, y, z, n, color, { size, alpha: 0.45, life: 3, up: 1.4 }));

    this.drops.amount = this.fx.amount; this.drops.update(this.stage === "blast" ? dt * 0.4 : dt * this.slow, this.landed);
    const hands = first && !this.scoped, c = this.camera.position;
    this.hands.obj.visible = hands && (state.phase !== "results" || !this.stage);
    // The marker has a lens of its own, see `closeBy`. Without a graphics card there is no such thing, so there it grows to the same size.
    if (software) { const k = Math.tan((this.camera.fov * Math.PI) / 360) / Math.tan((26 * Math.PI) / 180); this.hands.obj.scale.set(k, k, 1); }
    this.barrels.visible = flies; this.recoil = Math.max(0, this.recoil - dt * 14);
    if (flies && self) {
      if (this.barrelColor !== colorOf(self)) { this.barrelColor = colorOf(self); this.barrels.geometry = this.rewards.gunner(this.barrelColor); }
      // Always at the bottom of the picture, also on a phone that stands up.
      const low = Math.tan((this.camera.fov * Math.PI) / 360) / 0.84;
      this.barrels.position.set(0, -0.5 * Math.max(0.6, low) - this.aiming * 0.05, -0.3 + this.recoil * 0.05);
    }
    if (hands && self) this.hands.update(self, content, colorOf(self), look, this.aiming, dt);
    this.work.update(dt);
    // Shadows where you look, sharp close by.
    if (blocks) { const s = this.stand(); this.studio.look(s.x, 0.5, s.y, 7); }
    else if (overview || cut && !replay) this.studio.look(0, 0, 0, Math.hypot(this.field.hx, this.field.hy) * 0.9);
    else if (away || flies) { const reach = 30, k = Math.min(reach, c.y / Math.max(0.2, -Math.sin(look.pitch)) * Math.cos(look.pitch)); this.studio.look(c.x + Math.cos(look.yaw) * k, 0.5, c.z + Math.sin(look.yaw) * k, this.mobile ? 20 : reach); }
    else { const reach = this.mobile ? 13 : 19; this.studio.look(c.x + Math.cos(look.yaw) * reach * 0.6, Math.max(0, c.y - 1.5), c.z + Math.sin(look.yaw) * reach * 0.6, reach); }
    if (this.rareFor > 0 && --this.rareFor === 0) this.rare!.visible = false;
    this.studio.render(dt);
  }

  private stepNuke(state: PaintState, content: Content): void {
    const delay = content.streaks.main.nukeDelay, t = state.nukeT, color = colorOf(state.players.get(state.nukeBy)), reach = Math.max(this.field.hx, this.field.hy);
    this.stage = state.phase === "lobby" ? "" : nukeStage(state.nukeBy, t, delay);
    this.nuke.update(this.stage, t, delay, color, reach);
    // A wave of paint. In free play it goes away again when the show is over.
    this.work.flood(color, this.stage && t > delay ? Math.min(1, (t - delay) / 1.6) * Math.hypot(this.field.hx, this.field.hy) * 1.25 + 4 : 0);
    const k = this.stage ? NukeView.sky(t, delay) : 0;
    if (k !== this.glow) {
      this.glow = k;
      const u = this.studio.sky.obj.material.uniforms, B = this.base, key = this.studio.rig.key.color;
      u.horizon.value.copy(B.low); u.top.value.copy(B.high); NukeView.tint(u.horizon.value, u.top.value, k); key.copy(B.key).lerp(this.c.set("#ff6a4a"), k * 0.6);
    }
    if (this.stage === "falling") this.fx.trauma = Math.max(this.fx.trauma, 0.5 * Math.max(0, 1 - (delay - t) / 3));
  }
  private spot: { x: number; y: number; yaw: number } | null = null;
  /** The best place on the field to have your picture taken: with a long view behind you, and the sun on your face. */
  private stand(): { x: number; y: number; yaw: number } {
    if (this.spot) return this.spot;
    const from = this.mesh!.place.options.look?.from ?? [-0.6, 0.8, 0.2]; let most = -Infinity, best = { x: 0, y: 0, yaw: 0 };
    for (const s of this.field.open) for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a), ray = (x: number, y: number, z: number, w: number, d: number) => castRay(this.field.solids, x, y, z, dx * d, dy * d, 0, w)?.t ?? 1;
      if (Math.abs(s.x - dx * 6) > this.field.hx || Math.abs(s.y - dy * 6) > this.field.hy || ray(s.x - dx * 6, s.y - dy * 6, 1, 0.7, 7.5) < 1) continue;
      const score = ray(s.x, s.y, 1.2, 0, 34) * 26 - (dx * from[0] + dy * from[2]) * 7 + ray(s.x - dx * 11, s.y - dy * 11, 1.7, 0.6, 11) * (innerWidth < innerHeight ? 30 : 6) + Math.min(0, Math.abs(s.x) - 4) - Math.abs(s.x + dx * 8) * 0.2 - Math.abs(s.y + dy * 8) * 0.3;
      if (score < most) continue;
      // Everybody has to be in the picture, so nothing may stand in front of the others.
      let hidden = 0; const cx = s.x - dx * 6.5, cy = s.y - dy * 6.5;
      for (const side of [-3.4, -2.6, -1.5, 1.5, 2.6, 3.4]) { const back = 0.9 + Math.abs(side) * 0.45, x = s.x + dx * back - dy * side, y = s.y + dy * back + dx * side; if (Math.abs(x) > this.field.hx - 0.5 || Math.abs(y) > this.field.hy - 0.5 || (castRay(this.field.solids, cx, cy, 0.7, x - cx, y - cy, 0, 0.3)?.t ?? 1) < 1) hidden += 4 - Math.abs(side); }
      if (score - hidden * 30 > most) { most = score - hidden * 30; best = { x: s.x, y: s.y, yaw: a }; }
    }
    // They have been at it already: fresh paint around them.
    const fresh = ["#ff4d9d", "#29c5f6", "#ffd23d", "#57e06b", "#a566ff", "#ff8a3d"], c = Math.cos(best.yaw), n = Math.sin(best.yaw), at = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 26; i++) {
      const far = -2.4 + Math.random() * 9, side = (Math.random() - 0.5) * 9, x = best.x + c * far - n * side, y = best.y + n * far + c * side, color = fresh[i % fresh.length], hit = i % 2 ? castRay(this.field.solids, best.x, best.y, 0.5 + Math.random(), (x - best.x) * 3, (y - best.y) * 3, 0) : null;
      if (hit) this.work.splat(at.set(best.x + (x - best.x) * 3 * hit.t, 0.6 + Math.random() * 0.9, best.y + (y - best.y) * 3 * hit.t), this.v.set(hit.nx, hit.nz, hit.ny), 0.7 + Math.random() * 0.7, color); else if (!this.field.solids.some((q) => Math.hypot(q.x - x, q.y - y) < Math.max(q.w, q.d) * 0.7)) this.work.splat(at.set(x, 0, y), up, 0.6 + Math.random() * 0.9, color, 0);
    }
    return (this.spot = best);
  }
  /** Before a match: you, big, with your marker, in the place where it will happen. */
  private showCamera(t: number): number {
    const cam = this.camera, s = this.stand(), wide = cam.aspect > 1.15, far = wide ? 4.3 : 6.2, a = s.yaw + Math.sin(t * 0.22) * 0.09;
    cam.up.copy(UP); cam.position.set(s.x - Math.cos(a) * far, 1.25 + Math.sin(t * 0.31) * 0.05, s.y - Math.sin(a) * far); cam.lookAt(s.x, wide ? 0.95 : 0.4, s.y);
    this.eyeSet = false;
    return 42;
  }
  private replay = false; private replayAt: { of: object; a: number; far: number } | null = null;
  /** Is the last splat on screen, slowly? */
  get replaying(): boolean { return this.replay && !this.blocks; }
  /** The last splat, slowly: whoever was hit close by, and the one who did it behind that. */
  private replayCamera(state: PaintState, pos: (id: string, p: Player) => Place): number {
    const cam = this.camera, f = this.last!, by = state.players.get(f.by), w = by ? pos(f.by, by) : null, self = !w || f.by === f.id, a = self ? this.time * 0.1 : Math.atan2(f.y - w!.y, f.x - w!.x), t = Math.min(1, this.ending / 2);
    const D = 4.3 * Math.max(1, 1.3 / cam.aspect);
    // Beside the line between the two: where there is room, and where you see both of them. It stays there.
    if (this.replayAt?.of !== f) {
      let most = -1; for (const side of [0.45, -0.45, 0.75, -0.75, 1.1, -1.1, 0.15, 1.8, -1.8]) {
        const q = a + side, far = castRay(this.solids, f.x, f.y, f.z + 0.3, Math.cos(q) * D, Math.sin(q) * D, 0.6, 0.2)?.t ?? 1, x = f.x + Math.cos(q) * D * far * 0.95, y = f.y + Math.sin(q) * D * far * 0.95, both = !self && !castRay(this.solids, x, y, f.z + 0.95, w!.x - x, w!.y - y, w!.z + 0.4 - f.z, 0.02), good = Math.min(far, 0.9) + (both ? 0.35 : 0) - Math.abs(side) * 0.05;
        if (good > most) { most = good; this.replayAt = { of: f, a: q, far }; }
      }
    }
    const { a: best, far } = this.replayAt!;
    const k = D * far * 0.95 * (1 - t * 0.12); cam.up.copy(UP); cam.position.set(f.x + Math.cos(best) * k, f.z + 0.95, f.y + Math.sin(best) * k);
    const to = self ? 0 : Math.min(0.3, 2 / Math.max(2, Math.hypot(w!.x - f.x, w!.y - f.y))); cam.lookAt(f.x + (self ? 0 : (w!.x - f.x) * to), f.z + 0.25 + (self ? 0 : (w!.z - f.z) * to * 0.6), f.y + (self ? 0 : (w!.y - f.y) * to));
    this.eyeSet = false; return 52 - t * 5;
  }
  /** The blocks from the front, slowly closer. */
  private blocksCamera(): number {
    const cam = this.camera, s = this.stand(), t = this.ending - BLOCKS_AT, wide = cam.aspect > 1.15, want = (wide ? innerHeight < 520 ? 7.4 : 6.7 : 10.6) - Math.min(1, t / 6) * 0.8, back = castRay(this.solids, s.x, s.y, 1.7, -Math.cos(s.yaw) * 12, -Math.sin(s.yaw) * 12, 0, 0.5)?.t ?? 1, far = Math.max(4.6, Math.min(want, back * 12 - 0.4)), a = s.yaw + Math.sin(t * 0.3 - 0.4) * 0.12;
    cam.up.copy(UP); cam.position.set(s.x - Math.cos(a) * far, 1.75, s.y - Math.sin(a) * far); cam.lookAt(s.x, wide ? innerHeight < 520 ? 1.85 : 1.62 : 1.7, s.y); this.eyeSet = false; return (Math.atan((Math.tan((22 * Math.PI) / 180) * want) / far) * 360) / Math.PI;
  }
  /** Everybody next to the blocks throws paint over the best three. */
  private party(state: PaintState, dt: number): void {
    if ((this.toss -= dt) > 0 || this.order.length < 2) return;
    this.toss = 0.16 + Math.random() * 0.2; const n = this.order.length, i = n > 3 ? 3 + Math.floor(Math.random() * (n - 3)) : Math.floor(Math.random() * n), p = state.players.get(this.order[i]), s = this.stand(); if (!p) return;
    const at = Podium.spot(i, n, s.x, s.y, s.yaw), to = Math.atan2(s.y - at.y, s.x - at.x), color = colorOf(p), how = { a: to, cone: 0.5, speed: 3.4, up: 7, size: 0.13, life: 1.5, gravity: 9 };
    this.drops.burst(at.x, at.z + 1.7, at.y, 5, color, how); this.drops.burst(at.x, at.z + 1.7, at.y, 2, color, { ...how, thread: 1 }); this.actors.get(this.order[i])?.body.act("throw"); play("throw", 0.35);
  }
  /** Everybody sees the same: first the cloud from far away, then the winner. */
  private filmCamera(state: PaintState, content: Content, pos: (id: string, p: Player) => Place): number {
    const cam = this.camera, after = state.nukeT - content.streaks.main.nukeDelay, reach = Math.max(this.field.hx, this.field.hy), hero = state.players.get(state.nukeBy), tall = Math.max(1, 1.5 / cam.aspect);
    cam.up.copy(UP);
    if (this.stage === "winner" && hero) {
      const p = pos(state.nukeBy, hero), a = p.aim + Math.sin((after - 7) * 0.35) * 0.8;
      const far = 3.6 * tall, hit = castRay(this.solids, p.x, p.y, p.z + 1.4, Math.cos(a) * far, Math.sin(a) * far, 0.5, 0.2)?.t ?? 1;
      cam.position.set(p.x + Math.cos(a) * far * hit * 0.95, p.z + 1.9, p.y + Math.sin(a) * far * hit * 0.95);
      cam.lookAt(p.x, p.z + 1.1, p.y);
    } else {
      const a = 0.7 + after * 0.05, r = reach * (2.8 + after * 0.08) * tall;
      // High enough to look over the trees at the painted field.
      cam.position.set(Math.cos(a) * r, reach * 1.25, Math.sin(a) * r);
      cam.lookAt(0, reach * 0.75, 0);
    }
    this.eyeSet = false;
    return 50;
  }

  private moveCamera(state: PaintState, content: Content, me: string, pos: (id: string, p: Player) => Place, sky: Air["sky"], look: { yaw: number; pitch: number }, dt: number, overview: boolean): void {
    const V = content.view.main, cam = this.camera, self = state.players.get(me), shake = this.fx.trauma ** 2 * V.shake, t = this.time;
    this.watching = "";
    let fov = V.fov;
    if (this.stage === "cloud" || this.stage === "winner") fov = this.filmCamera(state, content, pos);
    else if (this.blocks) fov = this.blocksCamera();
    else if (this.replay) fov = this.replayCamera(state, pos);
    else if (this.track) fov = this.track(this.solids);
    else if (overview || !self) fov = this.showCamera(t);
    else {
      const nose = self.alive && self.ride === RIDE.missile ? this.rewards.nose(me) : undefined;
      if (nose || this.after) {
        cam.up.copy(UP); this.eyeSet = false; this.aim = { yaw: look.yaw, pitch: look.pitch };
        const yaw = look.yaw + Math.sin(t * 47) * shake * 0.05, pitch = look.pitch + Math.cos(t * 53) * shake * 0.05;
        // You look where you want to go, and the missile follows.
        if (nose) { const way = forward(yaw, pitch); cam.position.copy(nose.at); cam.lookAt(nose.at.clone().add(way)); this.steered = { at: nose.at.clone(), way: forward(nose.aim, nose.pitch) }; }
        else { const a = this.after!; cam.position.copy(a.at).addScaledVector(a.way, -9 - (0.75 - a.t) * 6); cam.position.y = Math.max(cam.position.y, 5); cam.lookAt(a.at); }
        const want = (nose && state.missiles.get(me)?.fast ? 82 : 68) + Math.max(0, 0.95 - cam.aspect) * 22;
        cam.fov += (want - cam.fov) * (1 - Math.exp(-8 * dt)); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        return;
      }
      const heli = self.alive && self.ride === RIDE.heli ? state.helis.get(me) : undefined;
      let who = self, id = me, third = this.third && !heli;
      if (!self.alive) {
        // Out: watch a teammate, or anybody else who is still in.
        const live = [...state.players].filter(([, p]) => p.alive), mate = live.find(([, p]) => self.team && p.team === self.team && content.modes[state.mode]?.teams >= 2) ?? live[0];
        third = true;
        if (mate && !comesBack(content.modes[state.mode], self)) { [id, who] = mate; this.watching = who.name; }
      }
      const p = heli ? sky(me, heli) : pos(id, who), head = heli ? { ...p, z: p.z + HELI_EYE } : eyeOf({ ...p, aim: look.yaw, lean: who === self ? p.lean : 0, duck: who.duck }), want = new THREE.Vector3(head.x, head.z, head.y);
      // Steps and slopes move the feet at once, so let the eyes follow softly.
      if (!this.eyeSet || this.eye.distanceTo(want) > 3) this.eye.copy(want);
      this.eyeSet = true;
      this.eye.set(want.x, this.eye.y + (want.y - this.eye.y) * (1 - Math.exp(-28 * dt)), want.z);
      const yaw = look.yaw + Math.sin(t * 47) * shake * 0.05, pitch = look.pitch + Math.cos(t * 53) * shake * 0.05, dir = forward(yaw, pitch);
      cam.position.copy(this.eye);
      if (!third && !heli) { const h = this.hands.head; cam.position.y += h.dip + h.y; cam.position.x -= Math.sin(yaw) * h.x; cam.position.z += Math.cos(yaw) * h.x; }
      let back = 0;
      if (third) {
        const far3 = V.thirdDistance * (1 - 0.35 * smooth(this.aiming)), right = new THREE.Vector3(-Math.sin(yaw), 0, Math.cos(yaw)), e = this.eye, off = right.multiplyScalar(this.watching || !self.alive ? 0 : 0.55).addScaledVector(dir, -far3).addScaledVector(UP, 0.25);
        let free = castRay(this.solids, e.x, e.z, e.y, off.x, off.z, off.y, 0.15)?.t ?? 1;
        // Stay inside the nets.
        for (const [from, by, half] of [[e.x, off.x, this.field.hx - 0.25], [e.z, off.z, this.field.hy - 0.25]]) if (Math.abs(from + by) > half) free = Math.min(free, Math.max(0, (Math.sign(by) * half - from) / by));
        const k = Math.max(0.05, free * 0.97);
        cam.position.addScaledVector(off, k);
        back = far3 * k;
      }
      // Your head tilts along when you lean.
      cam.up.copy(UP);
      if (!third && !heli) cam.up.add(new THREE.Vector3(-Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(p.lean * 0.14 + this.hands.head.roll));
      cam.lookAt(cam.position.clone().add(dir));
      this.aim = { yaw: look.yaw, pitch: look.pitch };
      if (third && self.alive) {
        // The paint leaves from your eyes, so turn them to whatever is under the crosshair.
        const d = forward(look.yaw, look.pitch), c = cam.position.clone().addScaledVector(d, back), far = 120;
        this.shoulder = { x: c.x - want.x, y: c.z - want.z, z: c.y - want.y };
        let t = castRay(this.solids, c.x, c.z, c.y, d.x * far, d.z * far, d.y * far)?.t ?? 1;
        for (const [oid, o] of state.players) {
          if (oid === me || !o.alive) continue;
          for (const part of bodyOf({ ...pos(oid, o), duck: o.duck }, 0.45)) t = Math.min(t, rayHit(part, c.x, c.z, c.y, d.x * far, d.z * far, d.y * far)?.t ?? 1);
        }
        for (const [oid, h] of state.helis) t = Math.min(t, rayHit(heliSolid(sky(oid, h)), c.x, c.z, c.y, d.x * far, d.z * far, d.y * far)?.t ?? 1);
        const to = c.addScaledVector(d, Math.max(2 / far, t) * far).sub(want);
        this.aim = { yaw: Math.atan2(to.z, to.x), pitch: Math.atan2(to.y, Math.hypot(to.x, to.z)) };
      }
      // Keep peripheral threats in view upright. Ease back to the full zoom for precise shots.
      const wide = 1 + Math.max(0, 0.95 - cam.aspect) * 0.66 * (1 - smooth(this.aiming));
      fov = (Math.atan(Math.tan((V.fov * Math.PI) / 360) * wide / this.zoom) * 360) / Math.PI;
    }
    if (Math.abs(cam.fov - fov) > 0.05) cam.fov += (fov - cam.fov) * (1 - Math.exp(-40 * dt));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  private drawPlayers(state: PaintState, content: Content, hide: string, pos: (id: string, p: Player) => Place, dt: number, show: string): void {
    let row = 0; const many = state.players.size > 16;
    if (many) this.seen.setFromProjectionMatrix(this.m.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    for (const [id, a] of this.actors) if (!state.players.has(id)) { this.scene.remove(a.body.obj); this.free(a); this.actors.delete(id); }
    for (const [id, p] of state.players) {
      const skin = skinOf(content, p), key = colorOf(p) + JSON.stringify(skin);
      let a = this.actors.get(id);
      if (a?.key !== key) {
        if (a) { this.scene.remove(a.body.obj); this.free(a); }
        const body = new ModernBody(colorOf(p), skin), shield = new THREE.Mesh(this.geo.bubble, this.bubble);
        shield.scale.set(0.75, 1.05, 0.75);
        shield.position.y = 0.85;
        const crown = this.rewards.crown();
        crown.position.y = 1.32;
        crown.scale.setScalar(0.85);
        body.obj.add(shield, crown);
        const marker = new THREE.Mesh(new THREE.BufferGeometry(), PARTS); marker.castShadow = !software;
        body.obj.getObjectByName("handslotr")?.add(marker);
        const far = farHead(body.obj); standOut(body.obj, colorOf(p)); const lines = outlines(body.obj, colorOf(p), far);
        a = { lines, far, away: false, young: software ? 0 : 3, sight: -9, body, marker, markerKey: "", bow: null, loose: 9, wait: 1, busy: 9, blots: [], tilt: body.obj.getObjectByName("chest"), head: body.obj.getObjectByName("head"), hand: body.obj.getObjectByName("handslotr"), arm: body.obj.getObjectByName("upperarmr"), key, aim: p.aim, x: p.x, y: p.y, flash: 0, kick: 0, alive: false, shield, crown };
        this.scene.add(body.obj);
        this.actors.set(id, a);
      }
      let at = pos(id, p);
      if (show) {
        // Before the match everybody stands together for a picture, with you in front.
        const s = this.stand(), i = id === show ? 0 : ++row, side = (i % 2 ? 1 : -1) * Math.ceil(i / 2), back = i ? 0.9 + Math.ceil(i / 2) * 0.55 : 0, c = Math.cos(s.yaw), n = Math.sin(s.yaw);
        at = { x: s.x + c * back - n * side * 1.15, y: s.y + n * back + c * side * 1.15, z: 0, aim: s.yaw + Math.PI + (i ? -side * 0.12 : 0.35 + Math.sin(this.time * 0.5) * 0.1), pitch: 0, lean: 0 };
      }
      const stands = this.blocks ? this.order.indexOf(id) : -1; let cheers = state.phase === "results";
      if (stands >= 0) { const s = this.stand(), q = Podium.spot(stands, this.order.length, s.x, s.y, s.yaw); at = { ...at, x: q.x, y: q.y, z: q.z, aim: q.aim, pitch: 0, lean: 0 }; cheers = q.cheer; }
      if (p.alive && !a.alive) { a.body.act("spawn"); a.x = at.x; a.y = at.y; this.clean(a); }
      const w = content.weapons[p.a.weapon] ?? content.weapons[classFor(content, p).primary], mk = `${w?.name}${w?.look}${w?.color}${colorOf(p)}${p.gold}`;
      if (mk !== a.markerKey) { a.markerKey = mk; a.marker.geometry.dispose(); a.marker.geometry = buildMarker(w, colorOf(p), p.gold).geometry; }
      a.alive = p.alive;
      const vx = (at.x - a.x) / Math.max(dt, 1e-3), vy = (at.y - a.y) / Math.max(dt, 1e-3);
      a.x = at.x; a.y = at.y;
      a.flash = Math.max(0, a.flash - dt * 6);
      a.kick *= Math.exp(-16 * dt);
      a.body.obj.visible = (stands >= 0 || !this.blocks && (p.alive || !!show)) && id !== hide && !(p.barrel > 0 && !show && stands < 0) && row < 7 && (!many || stands >= 0 || this.inView(at) && (this.inSight(at) ? (a.sight = this.time, true) : this.time - a.sight < 0.3));
      if (!a.body.obj.visible) continue;
      const turn = Math.atan2(Math.sin(at.aim - a.aim), Math.cos(at.aim - a.aim));
      a.aim += turn * Math.min(1, dt * 20);
      a.body.obj.position.set(at.x, at.z, at.y);
      a.body.pose({
        dt, vx: stands >= 0 ? 0 : vx, vy: stands >= 0 ? 0 : vy, aim: a.aim, dashing: p.dashT > 0, dashDir: Math.atan2(p.dashY, p.dashX), fall: 0, air: p.air > 0.08 && stands < 0, flash: a.flash, kick: a.kick, size: content.world.main.playerRadius / 0.45,
        reloading: p.a.reload > 0, cheer: cheers && !this.replay || (this.stage === "winner" && id === state.nukeBy), weapon: w,
      });
      // Our own marker instead of the simple one.
      if (a.marker.parent) for (const o of a.marker.parent.children) o.visible = o === a.marker;
      // The animations only aim straight ahead, so bend the upper body.
      if (state.phase !== "results") a.tilt?.rotateX(-at.pitch * 0.8);
      // Leaning: a little from the feet, the most from the waist, so that the head ends up where it can be hit.
      const ahead = new THREE.Vector3(Math.cos(a.aim), 0, Math.sin(a.aim)), up = tallness(p) / TALL;
      a.body.obj.scale.y = 1;
      a.body.obj.quaternion.setFromAxisAngle(ahead, at.lean * 0.5);
      if (at.lean) {
        a.body.obj.position.x -= ahead.z * at.lean * 0.14;
        a.body.obj.position.z += ahead.x * at.lean * 0.14;
        for (const [bone, much] of [[a.tilt, 1.12], [a.head, -0.53]] as const) bone?.rotateOnAxis(ahead.clone().applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()).invert()), at.lean * much);
      }
      // The animation holds the gun loosely. While aiming it comes up to the helmet and points exactly where the paint goes.
      if (a.hand && a.arm && w?.look !== "bow" && p.zoom > 0 && !p.a.reload && state.phase !== "results") {
        a.arm.rotateOnAxis(new THREE.Vector3(-ahead.z, 0, ahead.x).applyQuaternion(a.arm.getWorldQuaternion(new THREE.Quaternion()).invert()), p.zoom * 0.5);
        const now = a.hand.getWorldQuaternion(new THREE.Quaternion()), to = ahead.clone().multiplyScalar(Math.cos(at.pitch)).setY(Math.sin(at.pitch));
        const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1).applyQuaternion(now), to), parent = a.hand.parent!.getWorldQuaternion(new THREE.Quaternion()).invert();
        a.hand.quaternion.slerp(parent.multiply(turn).multiply(now), p.zoom);
      }
      if (w?.look === "bow") this.archer(a, w, colorOf(p), ahead, at.pitch, p.zoom, dt, !p.a.reload && state.phase !== "results" && stands < 0); else if (a.bow?.obj.visible) { a.bow.obj.visible = false; a.marker.visible = true; }
      a.body.obj.scale.y = up;
      a.crown.visible = id === (this.blocks ? this.order[0] : state.leader);
      a.crown.rotation.y = this.time * 1.5;
      if (p.gold && Math.random() < dt * 14) this.fx.burst(at.x, at.z + 0.9, at.y, 1, "#ffcf33", { speed: 0.9, up: 1.6, size: 0.12, life: 0.7, gravity: 0 });
      const away = !show && !this.blocks && Math.hypot(at.x - this.camera.position.x, at.y - this.camera.position.z) > (a.away ? 7.5 : 8.5);
      if (a.young > 0) { a.young--; for (const l of a.lines) l.visible = true; if (a.far) a.far.one.visible = true; a.away = !away; }
      else if (away !== a.away) { a.away = away; for (const l of a.lines) l.visible = away; if (a.far) { a.far.one.visible = away; for (const m of a.far.parts) m.visible = !away; } a.marker.castShadow = !software && !away; a.bow?.shadow(!away); a.body.obj.traverse((o) => { if (/ArmLeft/.test(o.name)) o.castShadow = !away; }); for (const [i, m] of a.blots.entries()) m.visible = !away || i >= a.blots.length - 2; }
      if (a.far) (a.far.one.material as THREE.MeshStandardMaterial).emissive.setScalar(a.flash * 0.9);
      a.shield.visible = p.shield > 0 && state.phase === "playing" && !show;
      if (p.slide > 0 && Math.random() < dt * 40) this.fx.smoke(at.x, at.z + 0.1, at.y, 1, "#e6dccd", { size: 0.35, alpha: 0.4, life: 0.5 });
      if (p.dashT > 0 && Math.random() < dt * 60) this.drops.burst(at.x, at.z + 0.6, at.y, 1, colorOf(p), { speed: 0.7, up: 0.7, size: 0.14, life: 0.35, gravity: 2 });
    }
  }

  /** Somebody with a bow: half turned, the left arm out with the bow, and the right hand on the string. `up` is false when the arms do something else. */
  private archer(a: Actor, w: WeaponDef, color: string, ahead: THREE.Vector3, pitch: number, zoom: number, dt: number, up: boolean): void {
    const o = a.body.obj, bone = (n: string) => o.getObjectByName(n), l = bone("handslotl"), r = a.hand, la = bone("upperarml"), ll = bone("lowerarml"), ra = a.arm, rl = bone("lowerarmr"); a.marker.visible = false; if (!l || !r || !la || !ll || !ra || !rl) return;
    if (!a.bow) { a.bow = new Bow(PARTS); o.add(a.bow.obj); a.bow.shadow(!a.away); }
    a.loose += dt; a.busy += dt; const b = a.bow, size = r.getWorldScale(this.v).x; b.dress(w, color); b.obj.visible = true; b.obj.scale.setScalar(size / o.getWorldScale(this.v).x);
    if (!up) { l.getWorldPosition(b.obj.position); o.worldToLocal(b.obj.position); b.obj.quaternion.copy(o.getWorldQuaternion(this.q).invert()).multiply(l.getWorldQuaternion(this.q2)); b.set(0, null); return; }
    a.tilt?.rotateY(-0.55); a.head?.rotateY(0.55); o.updateWorldMatrix(true, true);
    const way = ahead.clone().multiplyScalar(Math.cos(pitch)).setY(Math.sin(pitch)), right = new THREE.Vector3(-ahead.z, 0, ahead.x), top = new THREE.Vector3().crossVectors(right, way), d = drawing(a.loose, a.wait, 0.5 + 0.5 * zoom), throws = a.busy < 0.45;
    // As far as the left arm goes, in front of the chest.
    const from = la.getWorldPosition(new THREE.Vector3()), arm = from.distanceTo(ll.getWorldPosition(this.v)) + ll.getWorldPosition(this.v).distanceTo(l.getWorldPosition(this.v2)), grip = from.addScaledVector(way, arm * 0.95).addScaledVector(right, arm * 0.2).addScaledVector(UP, arm * (-0.12 + zoom * 0.14));
    const m = this.m.makeBasis(right.clone().negate(), top, way); this.q.setFromRotationMatrix(m).multiply(this.q2.setFromAxisAngle(this.v.set(0, 0, 1), 0.22));
    b.obj.quaternion.copy(o.getWorldQuaternion(new THREE.Quaternion()).invert()).multiply(this.q); b.obj.position.copy(grip).addScaledVector(way, -BOW.grip * size); o.worldToLocal(b.obj.position); b.obj.updateWorldMatrix(true, true);
    reach(la, ll, l, grip, this.v2.copy(right).multiplyScalar(-1).addScaledVector(UP, -0.6));
    const hand = b.nock(d.pull, new THREE.Vector3()).lerp(this.v.set(-0.5, -0.5, -0.55), d.away);
    b.set(throws ? 0 : d.draw, d.arrow && !throws ? hand : null);
    if (!throws) reach(ra, rl, r, b.obj.localToWorld(hand.clone()), this.v2.copy(right).addScaledVector(way, -0.8).addScaledVector(UP, 0.25));
  }

  /** With fifty people, whoever is not in the picture costs nothing. Close by they stay, because of their shadow. */
  private inView(at: Place): boolean { this.ball.center.set(at.x, at.z + 0.9, at.y); return Math.hypot(at.x - this.camera.position.x, at.y - this.camera.position.z) < 9 || this.seen.intersectsSphere(this.ball); }
  /** And whoever is behind a wall neither. Looks a bit past them on both sides, so that nobody appears too late around a corner. */
  private inSight(at: Place): boolean {
    const c = this.camera.position, dx = at.x - c.x, dy = at.y - c.z, d = Math.hypot(dx, dy); if (d < 9) return true;
    for (const [side, up] of [[0, 2], [0.9, 1.7], [-0.9, 1.7], [0.9, 0.6], [-0.9, 0.6]]) if (!wallBetween(this.field, c.x, c.z, c.y, at.x - (dy / d) * side, at.y + (dx / d) * side, at.z + up)) return true;
    return false;
  }
  private seen = new THREE.Frustum(); private m = new THREE.Matrix4(); private ball = new THREE.Sphere(new THREE.Vector3(), 1.6);
  private free(a: Actor): void { a.bow?.dispose(); a.body.dispose(); if (a.far) { a.far.one.geometry.dispose(); (a.far.one.material as THREE.Material).dispose(); } (a.lines[0]?.material as THREE.Material | undefined)?.dispose(); }
  private blot = blotShape();
  /** Paint that stays on somebody until they are out. */
  private smear(a: Actor, x: number, y: number, z: number, way: number, color: string): void {
    const bone = z - a.body.obj.position.y > 1.15 ? a.head : a.tilt;
    if (software || !bone) return;
    const m = a.blots.length < 5 ? new THREE.Mesh(this.blot, solid({ color, roughness: 0.14 })) : a.blots.shift()!; a.blots.push(m); if (a.away) for (const [i, b] of a.blots.entries()) b.visible = i >= a.blots.length - 2;
    (m.material as THREE.MeshStandardMaterial).color.set(color);
    // On the outside, on the side where it came from.
    const back = way + Math.PI + (Math.random() - 0.5) * 1.1, r = bone === a.head ? 0.3 : 0.27, at = this.v.set(a.body.obj.position.x + Math.cos(back) * r, z + (Math.random() - 0.5) * 0.16, a.body.obj.position.z + Math.sin(back) * r);
    bone.add(m); bone.updateWorldMatrix(true, false); bone.worldToLocal(at); m.position.copy(at);
    this.o.position.set(0, 0, 0); this.o.rotation.set(Math.PI / 2 - 0.2, 0, 0); m.quaternion.copy(bone.getWorldQuaternion(this.q).invert()).multiply(this.q2.setFromUnitVectors(UP, this.v2.set(Math.cos(back), 0.15, Math.sin(back)).normalize())); m.rotateY(Math.random() * 6.3);
    const s = (0.13 + Math.random() * 0.09) / bone.getWorldScale(this.v2).x; m.scale.set(s, s * 0.5, s);
  }
  private v = new THREE.Vector3(); private v2 = new THREE.Vector3(); private q = new THREE.Quaternion(); private q2 = new THREE.Quaternion();
  private clean(a: Actor): void { for (const m of a.blots) { m.removeFromParent(); (m.material as THREE.Material).dispose(); } a.blots = []; }

  /** What flies makes noise all the time: only the closest one of each, or your own. */
  private hum(state: PaintState, sky: Air["sky"], me: string, dt: number): void {
    const c = this.camera.position; let heli = 0, jet = 0, fast = 1; this.chop -= dt; this.jet -= dt;
    for (const [id, h] of state.helis) { const at = sky(id, h); heli = Math.max(heli, id === me ? 0.7 : 1 - Math.hypot(at.x - c.x, at.y - c.z, at.z - c.y) / 45); }
    for (const [id, m] of state.missiles) { const n = id === me ? 0.8 : 1 - Math.hypot(m.x - c.x, m.y - c.z, m.z - c.y) / 50; if (n > jet) { jet = n; fast = m.fast ? 1.35 : 1; } }
    if (state.phase !== "playing" || this.stage) return;
    if (heli > 0 && this.chop <= 0) { this.chop = 0.105; playTune("chop", heli * heli); }
    if (jet > 0 && this.jet <= 0) { this.jet = 0.3; playTune("jet", jet * jet, fast); }
  }
  private twin = 0.15;
  /** Where paint seems to leave the gun. */
  private muzzle(id: string, me: string, b: { x: number; y: number; z: number }, weapon: string, dir: THREE.Vector3): THREE.Vector3 {
    const right = new THREE.Vector3(-dir.z, 0, dir.x).normalize(), own = id === me && !this.third, from = new THREE.Vector3(b.x, b.z, b.y);
    // A sentry has its own barrel, and what falls from the sky has none. A helicopter has two, below it.
    if (weapon === "sentry" || weapon === "strike" || weapon === "rain") return from;
    if (weapon === "heli") return from.addScaledVector(dir, 1.1).addScaledVector(right, (this.twin = -this.twin)).addScaledVector(UP, id === me ? -0.42 : 0.3);
    return from.addScaledVector(dir, own ? 0.7 : 0.8).addScaledVector(right, own ? 0.2 * (1 - smooth(this.aiming)) : 0.18).addScaledVector(UP, own ? -0.16 + 0.08 * smooth(this.aiming) : -0.45);
  }

  private drawShots(state: PaintState, content: Content, me: string, dt: number): void {
    for (const id of this.shots.keys()) if (!state.bullets.has(id)) this.shots.delete(id);
    let n = 0; const o = this.o;
    for (const [id, b] of state.bullets) {
      let s = this.shots.get(id);
      if (!s) {
        const w = content.weapons[b.weapon], drop = (w?.drop ?? 0) * content.world.main.ballDrop, speed = Math.hypot(b.vx, b.vy, b.vz) || 1, start = new THREE.Vector3(b.x, b.z, b.y);
        // Find out when it hits something, so that it never seems to fly through a wall.
        let dies = 3, z = b.z, vz = b.vz;
        for (let t = 0; t < 1.6; t += 0.05) {
          const dz = vz * 0.05 - drop * 0.00125, hit = castRay(this.solids, b.x + b.vx * t, b.y + b.vy * t, z, b.vx * 0.05, b.vy * 0.05, dz);
          if (hit) { dies = t + hit.t * 0.05; break; }
          z += dz; vz -= drop * 0.05;
        }
        s = { color: new THREE.Color(colorOf(state.players.get(b.owner))), size: 0.08 * (w?.size ?? 1), b, age: 0, dies, drop, from: this.muzzle(b.owner, me, b, b.weapon, new THREE.Vector3(b.vx, b.vz, b.vy).divideScalar(speed)).sub(start), stretch: Math.min(3.2, 1 + speed / 40) };
        this.shots.set(id, s);
      } else s.age += dt;
      const t = s.age, fade = Math.max(0, 1 - t / 0.14);
      if (t >= s.dies || n >= BALLS) continue;
      const fall = b.vz - s.drop * t, l = Math.hypot(b.vx, fall, b.vy) || 1, wob = (1 + Math.sin(t * 70) * 0.12) * Math.min(1, 0.4 + t * 9);
      o.position.set(b.x + b.vx * t, b.z + b.vz * t - (s.drop * t * t) / 2, b.y + b.vy * t).addScaledVector(s.from, fade);
      this.v.set(o.position.x + b.vx, o.position.y + fall, o.position.z + b.vy); o.lookAt(this.v);
      const close = Math.min(1, 0.04 + o.position.distanceTo(this.camera.position) * 0.4); o.scale.set(s.size * wob * close, (s.size / wob) * close, s.size * s.stretch * close); o.updateMatrix(); this.balls.setMatrixAt(n, o.matrix); this.balls.setColorAt(n, s.color);
      // A thin tail of paint: this is what your eye follows.
      const tail = close * Math.min(1.5, l * 0.022, l * Math.max(0, t - 0.03) * 0.5);
      o.position.x -= (b.vx / l) * tail; o.position.y -= (fall / l) * tail; o.position.z -= (b.vy / l) * tail; o.scale.set(s.size * 0.5 * close, s.size * 0.5 * close, tail * close + 0.01); o.updateMatrix(); this.tails.setMatrixAt(n, o.matrix); this.tails.setColorAt(n, s.color);
      n++;
    }
    // Every visible shot has just been rewritten, even if the previous frame was skipped.
    for (const m of [this.balls, this.tails]) {
      m.count = n;
      if (n) for (const a of [m.instanceMatrix, m.instanceColor!]) {
        a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true;
      }
    }
  }

  private drawGrenades(state: PaintState): void {
    for (const [id, g] of this.grenades) if (!state.bombs.has(id)) { this.scene.remove(g.obj); g.light.dispose(); this.grenades.delete(id); }
    for (const [id, b] of state.bombs as Iterable<[string, Grenade]>) {
      let g = this.grenades.get(id);
      if (!g) {
        const obj = new THREE.Group(), light = new THREE.MeshLambertMaterial({ color: colorOf(state.players.get(b.owner)) }), ball = new THREE.Mesh(this.geo.ball, light), band = new THREE.Mesh(this.geo.band, this.paint("#20263a"));
        ball.castShadow = true;
        obj.add(ball, band);
        obj.scale.setScalar(0.19);
        g = { obj, light };
        this.scene.add(obj);
        this.grenades.set(id, g);
      }
      g.obj.position.set(b.x, b.z, b.y);
      g.obj.rotation.set(b.fuse * 9, b.fuse * 5, 0);
      // The grenade starts at eye height. Limit its apparent size as it leaves the hand.
      const close = Math.min(1, g.obj.position.distanceTo(this.camera.position) / (2.1 * this.zoom));
      const swell = smooth(Math.max(0, Math.min(1, 1 - b.fuse / 0.22)));
      g.obj.scale.setScalar((0.19 + 0.08 * swell) * close);
      g.light.emissive.set("#ffe59a");
      g.light.emissiveIntensity = 0.18 + 0.18 * Math.cos(12 * b.fuse) + 0.4 * swell;
    }
  }

  private inSolid = (p: THREE.Vector3): boolean => p.y <= 0.001 || this.solids.some((s) => p.y >= s.z0 - 0.001 && p.y <= topAt(s, p.x, p.z) + 0.001 && !!pushOut(s, p.x, p.z, 0.02));
  private mark(x: number, y: number, z: number, nx: number, ny: number, nz: number, size: number, color: string): void {
    const at = new THREE.Vector3(x, z, y), n = new THREE.Vector3(nx, nz, ny), under = at.clone().addScaledVector(n, -0.06);
    const bunker = this.solids.find((s) => s.id && under.y <= s.z1 && under.y >= s.z0 && pushOut(s, under.x, under.z, 0.05))?.id;
    // Bunkers move, so their paint is on their own print.
    if (this.splats) this.splats.add(at, n, size, color, this.inSolid, bunker);
    else if (bunker) this.bunkers.paint(bunker, at, size * 1.35, color); else this.work.splat(at, n, size * 1.35, color);
  }

  /** Paint, particles, shake and sound for a one-shot event. */
  event(f: Fx, state: PaintState, content: Content, me: string): void {
    const actor = "id" in f ? this.actors.get(f.id) : undefined, p = "id" in f ? state.players.get(f.id) : undefined, mine = "id" in f && f.id === me, F = this.fx, size = content.view.main.splats;
    const at = "x" in f ? f : { x: p?.x ?? 0, y: p?.y ?? 0, z: p?.z ?? 0 }, c = this.camera.position, distance = Math.hypot(at.x - c.x, at.y - c.z, at.z - c.y), near = Math.max(0, 1 - distance / 45);
    // The camera's right axis is also the listener's, even in the overhead view.
    const right = this.camera.matrixWorld.elements, pan = 0.7 * ((at.x - c.x) * right[0] + (at.y - c.z) * right[2]) / Math.max(distance, 4);
    if (f.k === "out") this.last = { by: f.by, id: f.id, x: f.x, y: f.y, z: f.z, at: this.time };
    switch (f.k) {
      case "shot": {
        const w = content.weapons[f.w] as WeaponDef | undefined;
        const wait = p && p.a.cd > 0.2 ? p.a.cd : 1 / (w?.fireRate || 1);
        if (f.w === "heli") {
          this.rewards.fired(f.id); if (mine) { this.recoil = 1; F.shake(0.02); }
          playWet("sprayer", mine ? 0.8 : near * near * 0.9, 0.72, mine ? 0 : pan); break;
        }
        if (actor) { if (f.w === p?.a.weapon) { actor.loose = 0; actor.wait = wait; } else actor.busy = 0; actor.kick = 1; actor.body.act(w && w.look !== "gun" && w.look !== "bow" ? "throw" : "shot"); }
        if (mine) { const heavy = w ? Math.min(1, (w.damage * w.pellets) / 90) : 0; this.hands.shoot(heavy, wait, f.w === p?.a.weapon); F.shake(heavy > 0.6 ? 0.2 : 0.035); }
        playWet(gunSound(w), mine ? 0.9 : near * near * 0.7, 1, mine ? 0 : pan);
        break;
      }
      case "splat": {
        const color = colorOf(state.players.get(f.by));
        this.mark(f.x, f.y, f.z, f.nx, f.ny, f.nz, (0.55 + Math.random() * 0.35) * size * Math.sqrt(f.s), color);
        { const D = this.drops, x = f.x + f.nx * 0.05, y = f.z + f.nz * 0.05, z = f.y + f.ny * 0.05, how = { a: Math.atan2(f.ny, f.nx), cone: f.nz > 0.5 ? 6.3 : 2.6, life: 0.5 };
          D.burst(x, y, z, 9, color, { ...how, speed: 3.4, up: 3.2, size: 0.07 }); D.burst(x, y, z, 3, color, { ...how, speed: 3, up: 3, size: 0.06, thread: 1 });
          if (f.nz > 0.7 && near > 0.3) D.splash(f.x, f.z, f.y, 0.34 * Math.sqrt(f.s), color, 0.28); }
        playWet("splat", near * near * 0.7, 1, pan);
        break;
      }
      case "hit": {
        const color = colorOf(state.players.get(f.by));
        const air = !!f.air; if (actor && !air) { actor.flash = 1; actor.body.act("hit"); this.smear(actor, f.x, f.y, f.z, f.a, color); }
        if (mine && !air) this.hands.hurt();
        if (air && Math.random() < 0.5) F.sparks(f.x, f.z, f.y, 4);
        if (!mine || this.third && !air) { this.drops.burst(f.x, f.z, f.y, 16, color, { a: f.a + Math.PI, cone: 2.6, speed: 4.4, up: 3.4, size: 0.1, life: 0.5 }); this.drops.burst(f.x, f.z, f.y, 5, color, { a: f.a + Math.PI, cone: 2.8, speed: 3.6, up: 3.2, size: 0.09, life: 0.5, thread: 1 }); }
        if (mine) F.shake(air ? 0.14 : Math.min(0.6, 0.2 + f.damage / 150));
        playWet(!mine && f.by === me ? "tag" : "hit", mine || f.by === me ? 1 : near * 0.4, 1.1 - Math.min(3, f.damage / 25) * 0.08);
        break;
      }
      case "out": {
        const color = colorOf(state.players.get(f.by));
        // Somebody bursts: a crown that tears, threads that bend down, drops of all sizes, and paint on the ground at once.
        const D = this.drops, low = topUnder(this.solids, f.x, f.y, f.z), way = p ? Math.atan2(p.vy, p.vx) : 0;
        D.splash(f.x, f.z - 0.35, f.y, 0.75, color, 0.32); D.splash(f.x, low + 0.02, f.y, 1.25, color, 0.4);
        D.burst(f.x, f.z, f.y, 9, color, { speed: 5.4, up: 6.4, size: 0.17, life: 0.75, thread: 1 }); D.burst(f.x, f.z, f.y, 34, color, { a: way, cone: 4, speed: 6.5, up: 6, size: 0.2, life: 0.85 }); D.burst(f.x, f.z + 0.2, f.y, 36, color, { speed: 3.4, up: 4.4, size: 0.09, life: 0.7 });
        this.mark(f.x, f.y, low, 0, 0, 1, 2.1 * size, color); for (let i = 0; i < 6; i++) this.spray(f.x, f.y, f.z, 3, color, size * 1.3);
        play("fall", mine ? 1 : near * 0.6);
        if (mine) play("down"); else if (f.by === me) play("ko");
        break;
      }
      case "boom": {
        const color = colorOf(state.players.get(f.by));
        // A short flash, a ring that runs over the ground, and a big crown of paint.
        const D = this.drops, low = topUnder(this.solids, f.x, f.y, f.z), big = f.r > 2 ? 1 : 0.45;
        F.glow(f.x, f.z + 0.3, f.y, f.r * 0.9, "#ffffff", 0.09, 1.5); F.ring(f.x, f.y, f.r * 1.15, color, 0.26, low + 0.07, 1.1);
        D.splash(f.x, low + 0.02, f.y, f.r * 0.95, color, 0.44); if (big === 1) D.splash(f.x, low + 0.05, f.y, f.r * 0.5, color, 0.34);
        D.burst(f.x, f.z, f.y, 12 * big, color, { speed: f.r * 2.6, up: 8, size: 0.2, life: 0.85, thread: 1 }); D.burst(f.x, f.z, f.y, 80 * big, color, { speed: f.r * 3.6, up: 8.5, size: 0.22, life: 0.9 });
        this.mark(f.x, f.y, low, 0, 0, 1, f.r * 1.15 * size, color);
        for (let i = 0; i < 16; i++) this.spray(f.x, f.y, f.z, f.r * 1.5, color, size * 1.7);
        // Raindrops come many at a time, so together they may only just be felt.
        const small = f.r < 2;
        F.shake(small ? 0.1 * near * near : 0.6 * near);
        playWet("burst", small ? near * 0.45 : near, 1.15 - Math.min(0.4, f.r * 0.06));
        if (!small) playTune("blast", near * near, 1.25 - Math.min(0.4, f.r * 0.07));
        break;
      }
      case "turret": this.rewards.shot(f.x, f.y); playWet("sprayer", near * near * 0.7, 0.85, pan); break;
      case "crash": F.boom(f.x, f.z, f.y, 2.6); F.smoke(f.x, f.z, f.y, 14, "#4d4658", { speed: 3, up: 1, size: 1.6, life: 1.8, alpha: 0.8 }); this.drops.burst(f.x, f.z, f.y, 60, colorOf(p), { speed: 8, up: 5, size: 0.24, life: 1.2 }); F.shake(mine ? 0.7 : 0.35 * near); playTune("blast", Math.max(mine ? 1 : 0, near), 0.85); play("break", near); break;
      case "prize": F.shake(0.15 * near); playTune("incoming", 0.5, 1.5); break;
      case "crown": playTune("reward", mine ? 1 : 0.35, 1.2); break;
      case "pickup": F.burst(f.x, f.z + 0.5, f.y, 30, "#ffcf33", { speed: 4, up: 5, size: 0.14, life: 0.6 }); playTune("reward", mine ? 1 : near * 0.5); break;
      case "nuke": {
        const color = colorOf(state.players.get(f.id));
        for (let i = 0; i < 24; i++) this.drops.burst((Math.random() * 2 - 1) * this.field.hx, 1 + Math.random() * 3, (Math.random() * 2 - 1) * this.field.hy, 24, color, { speed: 11, up: 13, size: 0.3, life: 2.4 });
        if (this.splats) for (let i = 0; i < 220; i++) this.spray((Math.random() * 2 - 1) * this.field.hx, (Math.random() * 2 - 1) * this.field.hy, 6, 9, color, size * 3);
        F.shake(1);
        break;
      }
      case "took": F.burst(f.x, f.z + 0.7, f.y, 18, "#ffffff", { speed: 3, up: 4, size: 0.11, life: 0.5 }); playTune("tick", mine ? 1 : near * 0.4, 1.3); break;
      case "trick": {
        const what = abilityOf(f.what), to = state.players.get(f.to), mark = (o: { x: number; y: number; z: number }) => { F.ring(o.x, o.y, 1.3, "#54d6ff", 0.35, o.z + 0.1, 1); F.smoke(o.x, o.z + 0.8, o.y, 8, "#bdeeff", { size: 0.7, alpha: 0.6, life: 0.5 }); };
        actor?.body.act("throw");
        if (what === "swap") { mark(f); if (to) mark(to); play("dash", mine || f.to === me ? 1 : near, 1.4); }
        else if (what === "face") { this.drops.burst(f.x, f.z + 1.2, f.y, 60, colorOf(p), { speed: 7, up: 4, size: 0.2, life: 0.7 }); playWet("burst", mine ? 1 : near); }
        else if (what === "blower") playTune("hiss", mine ? 1 : near, 0.7);
        else play(what === "hook" || what === "potato" || what === "soap" ? "throw" : "wall", mine ? 1 : near * 0.8);
        break;
      }
      case "passed": F.burst(f.x, f.z + 1.8, f.y, 14, "#ff7b3a", { speed: 3, up: 4, size: 0.13, life: 0.5 }); playTune("warning", mine ? 1 : near * 0.6, 1.4); break;
      case "mirrored": F.sparks(f.x, f.z, f.y, 5); play("chip", Math.max(near, mine ? 1 : 0)); break;
      case "plop": this.drops.burst(f.x, f.z, f.y, 8, colorOf(state.players.get(f.by)), { speed: 2.5, up: 2, size: 0.08, life: 0.4 }); playWet("splat", near * near * 0.7, 1.4, pan); break;
      case "bounce": play("chip", near * 0.7); break;
      case "wall": play("wall", near); break;
      case "break": F.smoke(f.x, f.z, f.y, 6, "#ffffff", { size: 0.5, alpha: 0.5, life: 0.5 }); play("break", near); break;
      case "dash": play("dash", mine ? 1 : near * 0.5); break;
      case "throw": actor?.body.act("throw"); if (mine) this.hands.toss(); play("throw", mine ? 1 : near * 0.5); break;
    }
  }

  /** Throws a drop of paint in a random direction and leaves a mark where it lands. */
  private spray(x: number, y: number, z: number, reach: number, color: string, size: number): void {
    const a = Math.random() * 6.283, up = Math.random() * 1.7 - 1.1, dx = Math.cos(a) * reach, dy = Math.sin(a) * reach, hit = castRay(this.solids, x, y, z, dx, dy, up * reach);
    if (hit && hit.t > 0) this.mark(x + dx * hit.t, y + dy * hit.t, z + up * reach * hit.t, hit.nx, hit.ny, hit.nz, (0.5 + Math.random() * 0.6) * size, color);
  }
}

/** Everybody has an edge of light in their own colour, and the further away, the brighter: you never lose somebody against a wall. */
function standOut(o: THREE.Object3D, color: string): void {
  const own = { value: new THREE.Color(color) };
  o.traverse((x) => {
    const m = (x as THREE.Mesh).material as THREE.Material | undefined;
    if (!m || m === PARTS || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) return;
    (m as THREE.MeshStandardMaterial).fog = false;
    patch(m, { key: "seen", uniforms: { ownColor: own }, head: "uniform vec3 ownColor;",
      end: `float far_ = smoothstep(5., 20., length(vViewPosition)), re = pow(1. - saturate(dot(normal, normalize(vViewPosition))), mix(2.8, 1.3, far_)); outgoingLight += ownColor * far_ * .28 + mix(ownColor, vec3(1.), .45) * re * (.3 + far_ * .9);` });
  });
}

interface Far { one: THREE.Mesh; parts: THREE.Mesh[] }
/** A helmet is up to six things to draw. From a distance it is one, with the colours in its corners. */
function farHead(o: THREE.Object3D): Far | null {
  const helmet = o.getObjectByName("head")?.children.find((c) => c.type === "Group"), parts: THREE.Mesh[] = [], shapes: THREE.BufferGeometry[] = [];
  for (const m of helmet?.children ?? []) {
    const mat = (m as THREE.Mesh).material as THREE.MeshStandardMaterial; if (!(m instanceof THREE.Mesh) || !mat.isMeshStandardMaterial || mat.map || mat.transparent) continue;
    const g = new THREE.BufferGeometry(), from = m.geometry as THREE.BufferGeometry, n = from.getAttribute("position").count, c = mat.color.clone(), col = new Float32Array(n * 3);
    // What gives light is brighter than white.
    if (mat.emissive.getHex()) c.lerp(mat.emissive, 0.5).multiplyScalar(1 + mat.emissiveIntensity); for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    g.setAttribute("position", from.getAttribute("position").clone()); g.setAttribute("normal", from.getAttribute("normal").clone()); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setIndex(from.index ? from.index.clone() : [...Array(n).keys()]); m.updateMatrix(); g.applyMatrix4(m.matrix); shapes.push(g); parts.push(m);
  }
  const all = shapes.length > 1 ? mergeGeometries(shapes) : null; for (const g of shapes) g.dispose(); if (!all) return null;
  const mat = patch(solid({ color: "#ffffff", vertexColors: true, roughness: 0.42 }), { key: "far-head", rough: "roughnessFactor = mix(.1, .42, smoothstep(.004, .03, dot(vColor.rgb, vec3(.33))));" });
  const one = new THREE.Mesh(all, mat); one.visible = false; one.castShadow = !software; one.frustumCulled = false; helmet!.add(one); return { one, parts };
}

/** The same shape a bit bigger, inside out: a thin dark line around somebody, as on the signs, two points wide however far away. It needs no graphics card. You see it from about seven metres. */
const lineWide = { value: new THREE.Vector2(2 / 640, 2 / 360) };
function outlines(o: THREE.Object3D, color: string, far: Far | null): THREE.Mesh[] {
  const c = new THREE.Color("#0c1024").lerp(new THREE.Color(color), 0.12), m = new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide, fog: false, toneMapped: false }), list: THREE.Mesh[] = [], from: THREE.Mesh[] = [], seen = new Set<THREE.BufferGeometry>();
  m.onBeforeCompile = (s) => { s.uniforms.wide = lineWide; s.vertexShader = s.vertexShader.replace("void main() {", "uniform vec2 wide;\nvoid main() {").replace("#include <project_vertex>", "#include <project_vertex>\n{ vec3 on = normal;\n#ifdef USE_SKINNING\n mat4 sm = bindMatrixInverse * (skinWeight.x * getBoneMatrix(skinIndex.x) + skinWeight.y * getBoneMatrix(skinIndex.y)) * bindMatrix; on = (sm * vec4(on, 0.)).xyz;\n#endif\n vec4 q = projectionMatrix * vec4(normalMatrix * on, 0.); gl_Position.xy += normalize(q.xy + 1e-5) * wide * gl_Position.w; gl_Position.z += .0004 * gl_Position.w; }"); };
  m.customProgramCacheKey = () => "outline";
  o.traverse((x) => { if (x instanceof THREE.Mesh && (x.visible || x === far?.one) && !far?.parts.includes(x) && x.material !== PARTS && x.geometry.getAttribute("normal") && !(x.material as THREE.Material).transparent && !/glass|crown/i.test(x.name)) from.push(x); });
  for (const x of from) {
    // The big shapes make the edge: small things on them, and a second coat over the same shape, only cost time.
    const size = (x.geometry.index?.count ?? x.geometry.getAttribute("position").count) / 3; if (size < 200) x.castShadow = false; if (size < 700 || !(x instanceof THREE.SkinnedMesh) && x !== far?.one && size > 1700 || seen.has(x.geometry)) continue; seen.add(x.geometry);
    const l = x instanceof THREE.SkinnedMesh ? new THREE.SkinnedMesh(x.geometry, m) : new THREE.Mesh(x.geometry, m); if (l instanceof THREE.SkinnedMesh) l.bind((x as THREE.SkinnedMesh).skeleton, (x as THREE.SkinnedMesh).bindMatrix);
    l.position.copy(x.position); l.quaternion.copy(x.quaternion); l.scale.copy(x.scale); l.frustumCulled = false; l.castShadow = false; l.visible = false; x.parent!.add(l); list.push(l);
  }
  return list;
}
/** How high the ground or the roof is below a point. */
function topUnder(solids: BunkerSolid[], x: number, y: number, z: number): number { const h = castRay(solids, x, y, z + 0.1, 0, 0, -4); return h ? Math.max(0, z + 0.1 - 4 * h.t) : 0; }

/** A lump of paint with drops around it, that lies on somebody. */
function blotShape(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 22, 10), p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z), k = 1 + r * (0.22 * Math.sin(a * 5) + 0.16 * Math.sin(a * 3 + 1)); p.setXYZ(i, x * k, p.getY(i) * 0.55, z * k); }
  g.computeVertexNormals(); return g;
}
