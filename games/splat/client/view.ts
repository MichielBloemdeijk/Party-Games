import * as THREE from "three";
import { play } from "../../../core/client/audio.ts";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { software, solid } from "../../../core/client/device.ts";
import { Effects } from "../../../core/client/effects.ts";
import { Looks } from "../../../core/client/looks/index.ts";
import { ModernBody, buildGun } from "../../../core/client/models.ts";
import { fieldOf, type Field } from "../level.ts";
import { TALL, bodyOf, bunkerSolid, eyeOf, placedSolids, tallness, type BunkerSolid } from "../move.ts";
import type { Ball, Bunker, Fx, Grenade, PaintState, Player } from "../schema.ts";
import { castRay, rayHit, topAt, pushOut } from "../solids.ts";
import type { Content, LevelDef, WeaponDef } from "../spec.ts";
import { FieldMesh, Splats } from "./field.ts";
import { Shades, simpleSky } from "./soft.ts";
import { Pace, STEPS } from "./pace.ts";
import { gunSound, playTune, playWet } from "./sounds.ts";
import { NukeView, nukeStage, type NukeStage } from "./nuke.ts";
import { RewardView } from "./rewards.ts";
import { gunKind } from "../../../core/client/look.ts";

export interface Place { x: number; y: number; z: number; aim: number; pitch: number; lean: number }
const smooth = (t: number): number => t * t * (3 - 2 * t);
/** How high the sights are above the grip. */
const sightOf = (w: WeaponDef | undefined): number => ({ blaster: 0.34, minigun: 0.41, sniper: 0.44, shotgun: 0.32, launcher: 0.47 })[gunKind(w)];
interface Actor { body: ModernBody; tilt: THREE.Object3D | undefined; head: THREE.Object3D | undefined; hand: THREE.Object3D | undefined; arm: THREE.Object3D | undefined; key: string; aim: number; x: number; y: number; flash: number; kick: number; alive: boolean; shield: THREE.Mesh; crown: THREE.Group }
interface Shot { mesh: THREE.Mesh; b: Ball; age: number; dies: number; drop: number; from: THREE.Vector3; stretch: number }

const forward = (yaw: number, pitch: number) => new THREE.Vector3(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch));
const UP = new THREE.Vector3(0, 1, 0);

/** Draws the 3D game. It only reads game state and never changes it. In Three.js y is up, so game (x, y, z) becomes (x, z, y). */
export class PaintView {
  readonly renderer: THREE.WebGLRenderer;
  readonly looks: Looks;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(80, 1, 0.05, 400);
  readonly fx: Effects;
  third = false;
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
  private solids: BunkerSolid[] = [];
  private mesh: FieldMesh | null = null;
  private levelKey = "";
  private splats: Splats;
  private actors = new Map<string, Actor>();
  private shots = new Map<string, Shot>();
  private grenades = new Map<string, { obj: THREE.Group; light: THREE.MeshLambertMaterial }>();
  private bunkers = new Map<string, { obj: THREE.Group; mats: THREE.Material[]; age: number; shape: BunkerSolid; hp: number; shake: number }>();
  private sun = new THREE.DirectionalLight("#fff4e0", 2.3);
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private geo = { ball: new THREE.SphereGeometry(1, 12, 9), box: new THREE.BoxGeometry(1, 1, 1), band: new THREE.TorusGeometry(1, 0.2, 8, 20), bubble: new THREE.SphereGeometry(1, 20, 14) };
  private paints = new Map<string, THREE.MeshBasicMaterial>();
  private bubble = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.22, depthWrite: false });
  // The gun in your hands is drawn on top of the world, so it never sticks into walls.
  private hands = new THREE.Scene();
  private handCam = new THREE.PerspectiveCamera(55, 1, 0.01, 10);
  private gun = new THREE.Group();
  private gunKey = "";
  private gunMats: THREE.Material[] = [];
  private gunKick = 0;
  private bob = 0;
  private sway = { x: 0, y: 0, yaw: 0, pitch: 0 };
  private eye = new THREE.Vector3();
  private eyeSet = false;
  private quality = 0;
  private gaps: number[] = [];
  /** Frame time at full quality. */
  private first = 0;
  private settled = false;
  private soft = new Pace();
  private scenery = "";
  private shades = software ? new Shades(this.scene) : null;
  private mobile = false;
  private time = 0;
  /** What the crosshair points at, for looking over the shoulder. */
  aim = { yaw: 0, pitch: 0 };
  watching = "";
  private rewards = new RewardView(this.scene);
  private nuke = new NukeView(this.scene);
  /** What part of the nuke show everybody is looking at. */
  stage: NukeStage = "";
  private skyColors = { low: new THREE.Color(), high: new THREE.Color(), k: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !software });
    this.looks = new Looks(this.renderer);
    this.renderer.autoClear = false;
    this.renderer.shadowMap.enabled = !software;
    this.renderer.toneMapping = software ? THREE.NoToneMapping : THREE.NeutralToneMapping;
    this.sun.castShadow = !software;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { low: { value: new THREE.Color() }, high: { value: new THREE.Color() } },
      vertexShader: "varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 low; uniform vec3 high; varying vec3 d; void main() { float h = normalize(d).y; gl_FragColor = vec4(mix(low, high, smoothstep(-0.02, 0.6, h)), 1.0);\n#include <colorspace_fragment>\n}",
    }));
    simpleSky(this.sky.material);
    // The sky comes last, so only the part that you see is drawn.
    this.sky.renderOrder = 2;
    this.scene.add(this.sky, new THREE.HemisphereLight("#eef4ff", "#b3aa98", 2.1), this.sun, this.sun.target);
    const light = new THREE.DirectionalLight("#fff4e0", 2.4);
    light.position.set(-1, 3, 2);
    this.hands.add(new THREE.HemisphereLight("#e6f0ff", "#6a6a78", 1.7), light, this.gun);
    this.fx = new Effects(this.scene);
    this.splats = new Splats(this.scene);
    addEventListener("resize", () => this.resize());
    this.resize();
  }

  setMobile(on: boolean): void { this.mobile = on; this.resize(); }
  private resize(): void {
    let ratio = Math.min(this.mobile ? 1.5 : 2, devicePixelRatio) * [1, 0.8, 0.65, 0.5][this.quality];
    if (software) ratio = Math.min(ratio, Math.sqrt(STEPS[this.soft.step] / (innerWidth * Math.max(1, innerHeight))));
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = this.handCam.aspect = innerWidth / Math.max(1, innerHeight);
    this.handCam.updateProjectionMatrix();
    this.sun.castShadow = !software && this.quality < 3;
    const size = this.mobile || this.quality > 1 ? 1024 : 2048;
    if (this.sun.shadow.mapSize.x !== size) { this.sun.shadow.mapSize.setScalar(size); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
  }
  /** Call every frame with the milliseconds since the last one. Lowers the quality when this device cannot keep up. */
  pace(ms: number): void {
    if (software) { if (!document.hidden && this.soft.frame(ms)) this.resize(); return; }
    if (ms > 1000 || document.hidden) { this.gaps = []; return; }
    this.gaps.push(ms);
    if (this.gaps.length < 120) return;
    const usual = this.gaps.sort((a, b) => a - b)[60];
    this.gaps = [];
    if (this.settled) return;
    if (this.quality === 0) this.first = usual;
    if (usual > 19 && this.quality < 3) this.quality++;
    else {
      // A quarter of the pixels should be much faster. If not, drawing is not what makes it slow, so keep it pretty.
      if (usual > 19 && usual > this.first * 0.6) this.quality = 0;
      else if (usual <= 19) return;
      this.settled = true;
    }
    this.resize();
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
    const r = Math.hypot(this.field.hx, this.field.hy) + 2;
    this.sun.position.set(-r * 0.7, r * 1.4, r * 0.55);
    this.mesh = new FieldMesh(this.field, l, this.sun.position);
    this.scene.add(this.mesh.obj);
    this.splats.clear();
    const sky = new THREE.Color(l.skyColor), low = sky.clone().lerp(new THREE.Color("#ffffff"), 0.55);
    this.sky.material.uniforms.low.value.copy(low);
    this.sky.material.uniforms.high.value.copy(sky).offsetHSL(0, 0.05, -0.12);
    this.skyColors = { low: low.clone(), high: this.sky.material.uniforms.high.value.clone(), k: 0 };
    this.scene.fog = new THREE.Fog(low, 60, 260);
    Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 4 });
    this.sun.shadow.camera.updateProjectionMatrix();
  }

  /** Is nothing between the camera and a point? For name tags. */
  sees(x: number, y: number, z: number): boolean {
    const c = this.camera.position;
    return !castRay(this.solids, c.x, c.z, c.y, x - c.x, y - c.z, z - c.y);
  }
  toScreen(x: number, y: number, z: number): { x: number; y: number } | null {
    const v = new THREE.Vector3(x, z, y).project(this.camera);
    return v.z > 1 ? null : { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }

  update(state: PaintState, content: Content, me: string, pos: (id: string, p: Player) => Place, look: { yaw: number; pitch: number }, dt: number, overview: boolean): void {
    const V = content.view.main, level = content.levels[state.level] ?? Object.values(content.levels)[0], self = state.players.get(me);
    this.time += dt;
    this.setLevel(level);
    const scene = `${state.phase}${overview}${this.stage}${this.levelKey.length}`;
    if (scene !== this.scenery) { this.scenery = scene; this.soft.fresh(); }
    this.solids = [...this.field.solids, ...placedSolids(state)];
    this.stepNuke(state, content);
    this.fx.amount = V.particles * (this.quality > 1 ? 0.5 : 1);

    this.moveCamera(state, content, me, pos, look, dt, overview);
    const cut = this.stage === "cloud" || this.stage === "winner", first = !cut && !overview && !!self?.alive && !this.third;
    this.drawPlayers(state, content, first ? me : "", pos, dt);
    this.shades?.update([...this.actors.values()].filter((a) => a.body.obj.visible).map((a) => a.body.obj.position), this.solids);
    this.drawShots(state, content, me, dt);
    this.drawGrenades(state);
    this.drawBunkers(state, dt);
    this.rewards.update(state, this.solids, dt, this.time, (x, y, z, c) => this.fx.burst(x, z, y, 2, c, { speed: 0.5, up: 1.6, size: 0.24, life: 1.6, gravity: -0.6 }));
    // For a moment after the blast, time almost stands still.
    this.fx.update(this.stage === "blast" && state.nukeT - content.streaks.main.nukeDelay < 0.5 ? dt * 0.15 : dt);

    const hands = first && !this.scoped, mine = self?.alive && !overview && !cut ? pos(me, self) : null;
    this.looks.use("splat");
    if (hands) this.drawHands(self, content, look, dt);
    if (this.looks.render(this.scene, this.camera, { me: mine && { x: mine.x, y: mine.z + 1, z: mine.y, aim: mine.aim }, sky: level.skyColor, hide: [this.sky] }, hands ? [this.hands, this.handCam] : null)) return;
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (hands) {
      this.renderer.clearDepth();
      this.renderer.render(this.hands, this.handCam);
    }
  }

  private stepNuke(state: PaintState, content: Content): void {
    const delay = content.streaks.main.nukeDelay, t = state.nukeT, color = colorOf(state.players.get(state.nukeBy)), reach = Math.max(this.field.hx, this.field.hy);
    this.stage = state.phase === "lobby" ? "" : nukeStage(state.nukeBy, t, delay);
    this.nuke.update(this.stage, t, delay, color, reach);
    // In free play the paint goes away again when the show is over.
    this.mesh!.cover(color, this.stage && t > delay ? Math.min(1, (t - delay) / 1.2) : 0);
    const k = this.stage ? NukeView.sky(t, delay) : 0, S = this.skyColors;
    if (k !== S.k) {
      S.k = k;
      const low = this.sky.material.uniforms.low.value.copy(S.low), high = this.sky.material.uniforms.high.value.copy(S.high);
      NukeView.tint(low, high, k);
      (this.scene.fog as THREE.Fog).color.copy(low);
      this.sun.color.set("#fff4e0").lerp(new THREE.Color("#ff6a4a"), k * 0.6);
    }
    if (this.stage === "falling") this.fx.trauma = Math.max(this.fx.trauma, 0.5 * Math.max(0, 1 - (delay - t) / 3));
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

  private moveCamera(state: PaintState, content: Content, me: string, pos: (id: string, p: Player) => Place, look: { yaw: number; pitch: number }, dt: number, overview: boolean): void {
    const V = content.view.main, cam = this.camera, self = state.players.get(me), shake = this.fx.trauma ** 2 * V.shake, t = this.time;
    this.watching = "";
    let fov = V.fov;
    if (this.stage === "cloud" || this.stage === "winner") fov = this.filmCamera(state, content, pos);
    else if (overview || !self) {
      // Slowly circle the whole field.
      // Fit the field between the menu panels.
      const free = innerWidth <= 860 ? 1 : Math.max(0.3, (innerWidth - 640) / innerWidth), r = Math.max(this.field.hx, this.field.hy) * Math.min(4, Math.max(1.5, 1.9 / (cam.aspect * free))), a = t * 0.06;
      cam.position.set(Math.cos(a) * r, r * 0.72, Math.sin(a) * r);
      cam.lookAt(0, 0, 0);
      fov = 50;
      this.eyeSet = false;
    } else {
      let who = self, id = me, third = this.third;
      if (!self.alive) {
        // Out: watch a teammate, or anybody else who is still in.
        const live = [...state.players].filter(([, p]) => p.alive), mate = live.find(([, p]) => self.team && p.team === self.team && content.modes[state.mode]?.teams >= 2) ?? live[0];
        third = true;
        if (mate && !content.modes[state.mode]?.respawn) { [id, who] = mate; this.watching = who.name; }
      }
      const p = pos(id, who), head = eyeOf({ ...p, aim: look.yaw, lean: who === self ? p.lean : 0, duck: who.duck }), want = new THREE.Vector3(head.x, head.z, head.y);
      // Steps and slopes move the feet at once, so let the eyes follow softly.
      if (!this.eyeSet || this.eye.distanceTo(want) > 3) this.eye.copy(want);
      this.eyeSet = true;
      this.eye.set(want.x, this.eye.y + (want.y - this.eye.y) * (1 - Math.exp(-28 * dt)), want.z);
      const yaw = look.yaw + Math.sin(t * 47) * shake * 0.05, pitch = look.pitch + Math.cos(t * 53) * shake * 0.05, dir = forward(yaw, pitch);
      cam.position.copy(this.eye);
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
      if (!third) cam.up.add(new THREE.Vector3(-Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(p.lean * 0.14));
      cam.lookAt(cam.position.clone().add(dir));
      this.aim = { yaw: look.yaw, pitch: look.pitch };
      if (this.third && self.alive) {
        // The paint leaves from your eyes, so turn them to whatever is under the crosshair.
        const d = forward(look.yaw, look.pitch), c = cam.position.clone().addScaledVector(d, back), far = 120;
        let t = castRay(this.solids, c.x, c.z, c.y, d.x * far, d.z * far, d.y * far)?.t ?? 1;
        for (const [oid, o] of state.players) {
          if (oid === me || !o.alive) continue;
          for (const part of bodyOf({ ...pos(oid, o), duck: o.duck }, 0.45)) t = Math.min(t, rayHit(part, c.x, c.z, c.y, d.x * far, d.z * far, d.y * far)?.t ?? 1);
        }
        const to = c.addScaledVector(d, Math.max(2 / far, t) * far).sub(want);
        this.aim = { yaw: Math.atan2(to.z, to.x), pitch: Math.atan2(to.y, Math.hypot(to.x, to.z)) };
      }
      fov = (Math.atan(Math.tan((V.fov * Math.PI) / 360) / this.zoom) * 360) / Math.PI;
    }
    if (Math.abs(cam.fov - fov) > 0.05) cam.fov += (fov - cam.fov) * (1 - Math.exp(-40 * dt));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  private drawPlayers(state: PaintState, content: Content, hide: string, pos: (id: string, p: Player) => Place, dt: number): void {
    for (const [id, a] of this.actors) if (!state.players.has(id)) { this.scene.remove(a.body.obj); a.body.dispose(); this.actors.delete(id); }
    for (const [id, p] of state.players) {
      const skin = skinOf(content, p), key = colorOf(p) + JSON.stringify(skin);
      let a = this.actors.get(id);
      if (a?.key !== key) {
        if (a) { this.scene.remove(a.body.obj); a.body.dispose(); }
        const body = new ModernBody(colorOf(p), skin), shield = new THREE.Mesh(this.geo.bubble, this.bubble);
        shield.scale.set(0.75, 1.05, 0.75);
        shield.position.y = 0.85;
        const crown = this.rewards.crown();
        crown.position.y = 1.32;
        crown.scale.setScalar(0.85);
        body.obj.add(shield, crown);
        a = { body, tilt: body.obj.getObjectByName("chest"), head: body.obj.getObjectByName("head"), hand: body.obj.getObjectByName("handslotr"), arm: body.obj.getObjectByName("upperarmr"), key, aim: p.aim, x: p.x, y: p.y, flash: 0, kick: 0, alive: false, shield, crown };
        this.scene.add(body.obj);
        this.actors.set(id, a);
      }
      const at = pos(id, p);
      if (p.alive && !a.alive) { a.body.act("spawn"); a.x = at.x; a.y = at.y; }
      a.alive = p.alive;
      const vx = (at.x - a.x) / Math.max(dt, 1e-3), vy = (at.y - a.y) / Math.max(dt, 1e-3);
      a.x = at.x; a.y = at.y;
      a.flash = Math.max(0, a.flash - dt * 6);
      a.kick *= Math.exp(-16 * dt);
      a.body.obj.visible = p.alive && id !== hide;
      if (!a.body.obj.visible) continue;
      const turn = Math.atan2(Math.sin(at.aim - a.aim), Math.cos(at.aim - a.aim));
      a.aim += turn * Math.min(1, dt * 20);
      a.body.obj.position.set(at.x, at.z, at.y);
      a.body.pose({
        dt, vx, vy, aim: a.aim, dashing: p.dashT > 0, dashDir: Math.atan2(p.dashY, p.dashX), fall: 0, air: p.air > 0.08, flash: a.flash, kick: a.kick, size: content.world.main.playerRadius / 0.45,
        reloading: p.a.reload > 0, cheer: state.phase === "results" || (this.stage === "winner" && id === state.nukeBy), weapon: p.gold && content.weapons[p.a.weapon] ? { ...content.weapons[p.a.weapon], color: "#ffcf33" } : content.weapons[p.a.weapon],
      });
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
      if (a.hand && a.arm && p.zoom > 0 && !p.a.reload && state.phase !== "results") {
        a.arm.rotateOnAxis(new THREE.Vector3(-ahead.z, 0, ahead.x).applyQuaternion(a.arm.getWorldQuaternion(new THREE.Quaternion()).invert()), p.zoom * 0.5);
        const now = a.hand.getWorldQuaternion(new THREE.Quaternion()), to = ahead.clone().multiplyScalar(Math.cos(at.pitch)).setY(Math.sin(at.pitch));
        const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1).applyQuaternion(now), to), parent = a.hand.parent!.getWorldQuaternion(new THREE.Quaternion()).invert();
        a.hand.quaternion.slerp(parent.multiply(turn).multiply(now), p.zoom);
      }
      a.body.obj.scale.y = up;
      a.crown.visible = p.gold;
      a.crown.rotation.y = this.time * 1.5;
      if (p.gold && Math.random() < dt * 14) this.fx.burst(at.x, at.z + 0.9, at.y, 1, "#ffcf33", { speed: 0.9, up: 1.6, size: 0.12, life: 0.7, gravity: 0 });
      a.shield.visible = p.shield > 0 && state.phase === "playing";
      if (p.dashT > 0 && Math.random() < dt * 60) this.fx.burst(at.x, at.z + 0.6, at.y, 1, colorOf(p), { speed: 0.5, up: 0.5, size: 0.3, life: 0.35, gravity: 0 });
    }
  }

  /** Where paint seems to leave the gun. */
  private muzzle(id: string, me: string, b: { x: number; y: number; z: number }, dir: THREE.Vector3): THREE.Vector3 {
    const right = new THREE.Vector3(-dir.z, 0, dir.x).normalize(), own = id === me && !this.third;
    return new THREE.Vector3(b.x, b.z, b.y).addScaledVector(dir, own ? 0.7 : 0.8).addScaledVector(right, own ? 0.2 * (1 - smooth(this.aiming)) : 0.18).addScaledVector(UP, own ? -0.16 + 0.08 * smooth(this.aiming) : -0.45);
  }

  private drawShots(state: PaintState, content: Content, me: string, dt: number): void {
    for (const [id, s] of this.shots) if (!state.bullets.has(id)) { this.scene.remove(s.mesh); this.shots.delete(id); }
    for (const [id, b] of state.bullets) {
      let s = this.shots.get(id);
      if (!s) {
        const w = content.weapons[b.weapon], drop = (w?.drop ?? 0) * content.world.main.ballDrop, speed = Math.hypot(b.vx, b.vy, b.vz) || 1, size = 0.09 * (w?.size ?? 1);
        const mesh = new THREE.Mesh(this.geo.ball, this.paint(colorOf(state.players.get(b.owner)))), start = new THREE.Vector3(b.x, b.z, b.y);
        mesh.scale.setScalar(size);
        // Find out when it hits something, so that it never seems to fly through a wall.
        let dies = 3, z = b.z, vz = b.vz;
        for (let t = 0; t < 1.6; t += 0.05) {
          const dz = vz * 0.05 - drop * 0.00125, hit = castRay(this.solids, b.x + b.vx * t, b.y + b.vy * t, z, b.vx * 0.05, b.vy * 0.05, dz);
          if (hit) { dies = t + hit.t * 0.05; break; }
          z += dz; vz -= drop * 0.05;
        }
        s = { mesh, b, age: 0, dies, drop, from: this.muzzle(b.owner, me, b, new THREE.Vector3(b.vx, b.vz, b.vy).divideScalar(speed)).sub(start), stretch: Math.min(5, 1 + speed / 28) };
        this.scene.add(mesh);
        this.shots.set(id, s);
      } else s.age += dt;
      const t = s.age, fade = Math.max(0, 1 - t / 0.14);
      s.mesh.visible = t < s.dies;
      s.mesh.position.set(b.x + b.vx * t, b.z + b.vz * t - (s.drop * t * t) / 2, b.y + b.vy * t).addScaledVector(s.from, fade);
      s.mesh.lookAt(s.mesh.position.x + b.vx, s.mesh.position.y + b.vz - s.drop * t, s.mesh.position.z + b.vy);
      s.mesh.scale.z = s.mesh.scale.x * s.stretch;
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
      g.obj.scale.setScalar(b.fuse < 0.15 ? 0.27 : 0.19);
      g.light.emissive.set(Math.sin(b.fuse * (b.fuse < 0.5 ? 60 : 25)) > 0 ? "#ffffff" : "#000000");
      g.light.emissiveIntensity = 0.5;
    }
  }

  /** Placed bunkers are inflatable: rounded tubes in the colour of their owner. */
  private drawBunkers(state: PaintState, dt: number): void {
    for (const [id, v] of this.bunkers) if (!state.barriers.has(id)) {
      this.scene.remove(v.obj);
      v.obj.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      for (const m of v.mats) m.dispose();
      this.bunkers.delete(id);
      this.splats.drop(id);
    }
    for (const [id, b] of state.barriers as Iterable<[string, Bunker]>) {
      let v = this.bunkers.get(id);
      if (!v) {
        const color = new THREE.Color(colorOf(state.players.get(b.owner))), obj = new THREE.Group(), mats = [solid({ color, roughness: 0.4 }), solid({ color: color.clone().lerp(new THREE.Color("#ffffff"), 0.5), roughness: 0.4 })];
        const n = Math.max(1, Math.round(b.tall / 0.42)), r = b.tall / n / 2;
        for (let i = 0; i < n; i++) {
          const tube = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.01, b.len - r * 2), 6, 14).rotateX(Math.PI / 2).scale(0.25 / r, 1.06, 1), mats[i % 2]);
          tube.position.y = r * (2 * i + 1);
          tube.castShadow = tube.receiveShadow = true;
          obj.add(tube);
        }
        obj.position.set(b.x, b.z, b.y);
        obj.rotation.y = -b.a;
        v = { obj, mats, age: 0, shape: bunkerSolid(b, id), hp: b.hp, shake: 0 };
        this.scene.add(obj);
        this.bunkers.set(id, v);
      }
      v.age += dt;
      if (b.hp < v.hp) { v.hp = b.hp; v.shake = 1; }
      v.shake = Math.max(0, v.shake - dt * 6);
      const grow = Math.min(1, v.age / 0.18), sag = b.life < 1 ? Math.max(0.2, b.life) : 1;
      v.obj.scale.set(1 + Math.sin(this.time * 60) * 0.08 * v.shake, Math.max(0.05, grow * (2 - grow) * sag * (0.85 + (0.15 * b.hp) / b.maxHp)), 1);
    }
  }

  private drawHands(self: Player, content: Content, look: { yaw: number; pitch: number }, dt: number): void {
    const w = content.weapons[self.a.weapon], color = colorOf(self), key = `${gunKind(w)}${w?.color}${color}${self.gold}`;
    if (key !== this.gunKey) {
      this.gunKey = key;
      this.gun.clear();
      for (const m of this.gunMats) m.dispose();
      const dark = solid({ color: self.gold ? "#ffcf33" : "#2b3350", roughness: 0.4 }), glow = solid({ color: w?.color ?? "#fff", emissive: w?.color ?? "#fff", emissiveIntensity: 0.35 }), glove = solid({ color, roughness: 0.6 });
      this.gunMats = [dark, glow, glove];
      const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, s: [number, number, number] = [1, 1, 1]) => {
        const mesh = new THREE.Mesh(g, m);
        mesh.position.set(x, y, z); mesh.scale.set(...s);
        this.gun.add(mesh);
        return mesh;
      };
      buildGun(gunKind(w), add, dark, glow);
      // Sights: put the front post between the two at the back, and its tip is where the paint goes.
      const high = sightOf(w);
      for (const side of [-1, 1]) add(this.geo.box, dark, side * 0.055, high - 0.045, -0.02, [0.03, 0.09, 0.04]);
      add(this.geo.box, dark, 0, high - 0.09, -0.02, [0.14, 0.03, 0.05]);
      add(this.geo.box, dark, 0, (high + 0.13) / 2, 0.62, [0.022, high - 0.15, 0.03]);
      add(this.geo.box, glow, 0, high - 0.0125, 0.62, [0.022, 0.025, 0.032]);
      // A round hopper full of paint, beside the gun to keep the sights free, a glove and a sleeve.
      add(this.geo.ball, glove, -0.17, 0.18, 0.1, [0.085, 0.085, 0.14]);
      add(this.geo.ball, glove, 0, -0.08, 0, [0.1, 0.12, 0.11]);
      add(this.geo.box, glove, 0.05, -0.19, -0.3, [0.13, 0.13, 0.5]).rotation.set(-0.35, -0.15, 0);
      this.gun.scale.setScalar(0.3);
    }
    const speed = self.air > 0 ? 0 : Math.hypot(self.mx, self.my);
    this.bob += dt * speed * 1.5;
    this.gunKick *= Math.exp(-14 * dt);
    const S = this.sway, k = 1 - Math.exp(-12 * dt), dy = Math.atan2(Math.sin(look.yaw - S.yaw), Math.cos(look.yaw - S.yaw)), dp = look.pitch - S.pitch;
    S.yaw = look.yaw; S.pitch = look.pitch;
    S.x += (Math.max(-0.05, Math.min(0.05, -dy * 0.7)) - S.x) * k;
    S.y += (Math.max(-0.05, Math.min(0.05, -dp * 0.7)) - S.y) * k;
    const swing = Math.min(1, speed / 6), reload = self.a.reload > 0 ? Math.min(1, self.a.reload * 4, ((w?.reload ?? 1) - self.a.reload) * 5 + 0.2) : 0;
    const z = smooth(this.aiming), near = 1 - z * 0.92, mix = (hip: number, up: number) => hip + (up - hip) * z;
    this.gun.position.set(mix(0.2, 0) + S.x * near + Math.sin(this.bob) * 0.012 * swing * near, mix(-0.19, -0.3 * sightOf(w)) + S.y * near - Math.abs(Math.cos(this.bob)) * 0.014 * swing * near - reload * 0.12, mix(-0.42, -0.34) + this.gunKick * mix(0.09, 0.05));
    this.gun.rotation.set(-this.gunKick * mix(0.12, 0.05) + reload * 0.7, Math.PI + 0.06 * (1 - z), reload * 0.4 - Math.sin(z * Math.PI) * 0.18);
  }

  private inSolid = (p: THREE.Vector3): boolean => p.y <= 0.001 || this.solids.some((s) => p.y >= s.z0 - 0.001 && p.y <= topAt(s, p.x, p.z) + 0.001 && !!pushOut(s, p.x, p.z, 0.02));
  private mark(x: number, y: number, z: number, nx: number, ny: number, nz: number, size: number, color: string): void {
    const at = new THREE.Vector3(x, z, y), n = new THREE.Vector3(nx, nz, ny), under = at.clone().addScaledVector(n, -0.06);
    const bunker = this.solids.find((s) => s.id && under.y <= s.z1 && under.y >= s.z0 && pushOut(s, under.x, under.z, 0.05))?.id;
    this.splats.add(at, n, size, color, this.inSolid, bunker);
  }

  /** Paint, particles, shake and sound for a one-shot event. */
  event(f: Fx, state: PaintState, content: Content, me: string): void {
    const actor = "id" in f ? this.actors.get(f.id) : undefined, p = "id" in f ? state.players.get(f.id) : undefined, mine = "id" in f && f.id === me, F = this.fx, size = content.view.main.splats;
    const at = "x" in f ? f : { x: p?.x ?? 0, y: p?.y ?? 0, z: p?.z ?? 0 }, c = this.camera.position, near = Math.max(0, 1 - Math.hypot(at.x - c.x, at.y - c.z, at.z - c.y) / 45);
    switch (f.k) {
      case "shot": {
        const w = content.weapons[f.w] as WeaponDef | undefined;
        if (actor) { actor.kick = 1; actor.body.act("shot"); }
        if (mine) { this.gunKick = 1; F.shake(w && w.damage * w.pellets > 60 ? 0.22 : 0.06); }
        playWet(gunSound(w), mine ? 0.9 : near * near * 0.7);
        break;
      }
      case "splat": {
        const color = colorOf(state.players.get(f.by));
        this.mark(f.x, f.y, f.z, f.nx, f.ny, f.nz, (0.55 + Math.random() * 0.35) * size * Math.sqrt(f.s), color);
        F.burst(f.x + f.nx * 0.05, f.z + f.nz * 0.05, f.y + f.ny * 0.05, 5, color, { speed: 2.5, up: 2.5, size: 0.08, life: 0.35 });
        playWet("splat", near * near * 0.7);
        break;
      }
      case "hit": {
        if (actor) { actor.flash = 1; actor.body.act("hit"); }
        const color = colorOf(state.players.get(f.by));
        if (!mine || this.third) F.burst(f.x, f.z, f.y, 14, color, { a: f.a + Math.PI, cone: 2.4, speed: 4, up: 3, size: 0.12, life: 0.45 });
        if (mine) F.shake(Math.min(0.6, 0.2 + f.damage / 150));
        playWet("hit", mine || f.by === me ? 1 : near * 0.4, 1.1 - Math.min(3, f.damage / 25) * 0.08);
        break;
      }
      case "out": {
        const color = colorOf(state.players.get(f.by));
        F.burst(f.x, f.z, f.y, 45, color, { speed: 7, up: 7, size: 0.2, life: 0.8 });
        for (let i = 0; i < 6; i++) this.spray(f.x, f.y, f.z, 3, color, size * 1.3);
        play("fall", mine ? 1 : near * 0.6);
        if (f.by === me && !mine) play("ko");
        break;
      }
      case "boom": {
        const color = colorOf(state.players.get(f.by));
        F.flash(f.x, f.y, f.r * 0.7, color, 0.25, f.z);
        F.burst(f.x, f.z, f.y, 60, color, { speed: f.r * 4, up: 8, size: 0.2, life: 0.7 });
        for (let i = 0; i < 16; i++) this.spray(f.x, f.y, f.z, f.r * 1.5, color, size * 1.7);
        // Raindrops come many at a time, so together they may only just be felt.
        const small = f.r < 2;
        F.shake(small ? 0.1 * near * near : 0.6 * near);
        playWet("burst", small ? near * 0.45 : near, 1.15 - Math.min(0.4, f.r * 0.06));
        if (!small) playTune("blast", near * near, 1.25 - Math.min(0.4, f.r * 0.07));
        break;
      }
      case "turret": this.rewards.shot(f.x, f.y); playWet("sprayer", near * near * 0.7, 0.85); break;
      case "pickup": F.burst(f.x, f.z + 0.5, f.y, 30, "#ffcf33", { speed: 4, up: 5, size: 0.14, life: 0.6 }); playTune("reward", mine ? 1 : near * 0.5); break;
      case "nuke": {
        const color = colorOf(state.players.get(f.id));
        this.splats.clear();
        for (let i = 0; i < 24; i++) F.burst((Math.random() * 2 - 1) * this.field.hx, 1 + Math.random() * 3, (Math.random() * 2 - 1) * this.field.hy, 26, color, { speed: 11, up: 13, size: 0.55, life: 2.4 });
        for (let i = 0; i < 220; i++) this.spray((Math.random() * 2 - 1) * this.field.hx, (Math.random() * 2 - 1) * this.field.hy, 6, 9, color, size * 3);
        F.shake(1);
        break;
      }
      case "bounce": play("chip", near * 0.7); break;
      case "wall": play("wall", near); break;
      case "break": F.burst(f.x, f.z, f.y, 20, "#ffffff", { speed: 5, size: 0.22, life: 0.5 }); play("break", near); break;
      case "dash": play("dash", mine ? 1 : near * 0.5); break;
      case "throw": actor?.body.act("throw"); if (mine) this.gunKick = 1.5; play("throw", mine ? 1 : near * 0.5); break;
    }
  }

  /** Throws a drop of paint in a random direction and leaves a mark where it lands. */
  private spray(x: number, y: number, z: number, reach: number, color: string, size: number): void {
    const a = Math.random() * 6.283, up = Math.random() * 1.7 - 1.1, dx = Math.cos(a) * reach, dy = Math.sin(a) * reach, hit = castRay(this.solids, x, y, z, dx, dy, up * reach);
    if (hit && hit.t > 0) this.mark(x + dx * hit.t, y + dy * hit.t, z + up * reach * hit.t, hit.nx, hit.ny, hit.nz, (0.5 + Math.random() * 0.6) * size, color);
  }
}
