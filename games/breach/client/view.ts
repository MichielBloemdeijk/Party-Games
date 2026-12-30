import * as THREE from "three";
import { colorOf, COLORS, skinOf as clothesOf, TEAM_COLORS } from "../../../core/client/character.ts";
import { software, solid } from "../../../core/client/device.ts";
import { Effects } from "../../../core/client/effects.ts";
import { Marks } from "../../../core/client/marks.ts";
import { Feel } from "../../../core/client/feel.ts";
import { clock, noiseUniform, patch } from "../../../core/client/shade.ts";
import { Studio } from "../../../core/client/studio.ts";
import { BLOCKS, BUILT, CELL, passable, teamOf, upright } from "../cave.ts";
import { safeFor } from "../events.ts";
import { loadOf, type BreachState, type Player } from "../schema.ts";
import type { Build, Content, LevelDef, SkinId } from "../spec.ts";
import { plain, stuff } from "./bake.ts";
import { Decor, type CartSeen } from "./decor.ts";
import { GreatWall } from "./greatwall.ts";
import { CaveIn } from "./cavein.ts";
import { wear } from "./hats.ts";
import { Fallen } from "./fallen.ts";
import { Hazard, bridge } from "./hazard.ts";
import { LampMap, lampLit, lamplight } from "./lamplight.ts";
import { LOOKS } from "./looks/index.ts";
import { Character, FOSSILS, block as cutStone, boulder, many, melt, mesh, sack, small, some, trash, type Block, type Building, type Look, type Put, type Shine } from "./looks/shapes.ts";
import { Rock, type Stone } from "./rock.ts";
import { Rubble, brokenStone } from "./rubble.ts";
import { SKINS, skinOf } from "./skins.ts";
import { Slashes } from "./slash.ts";
import { Story } from "./story.ts";

let gems: THREE.MeshStandardMaterial | null = null;
/** Cut stone: dark at the foot, light on its edges, with a glint that runs over it. */
const GEM = (): THREE.MeshStandardMaterial => (gems ??= patch(stuff(0.6), { key: "gem", uniforms: { time: clock }, head: "uniform float time;", end: "vec3 e_ = normalize(vViewPosition); float r_ = pow(1. - saturate(dot(normal, e_)), 2.4), run_ = fract((vAt.x + vAt.z) * .21 + vAt.y * .35 - time * .22), glint_ = smoothstep(.0, .03, run_) * smoothstep(.09, .03, run_), slow_ = .8 + .35 * sin(time * 1.3 + vAt.x * 2. + vAt.z); float lit_ = dot(outgoingLight, vec3(.33)); outgoingLight = outgoingLight * slow_ + (diffuseColor.rgb + .35) * (r_ * .5 + glint_ * .9) * (.12 + min(1., lit_ * 1.6)); " }));
const BUILDINGS = Object.keys(BUILT) as Building[], HIGH = 1.16;
export interface Known { w: number; h: number; cells: Uint8Array; /** The cells of the railway of each clan, by team. */ rails: number[][] }
type Pos = { x: number; y: number; aim: number };
interface Flying { obj: THREE.Group; age: number; x: number; y: number }
interface Thing { c: number; obj: THREE.Group; x: number; y: number; move: ((now: number) => void) | void; light: Shine | null; tint: THREE.Color; born: number }
/** A light that is gone in a moment. */
interface Flash { x: number; y: number; r: number; color: THREE.Color; power: number; age: number; life: number }
const SRGB = Uint8Array.from({ length: 256 }, (_, i) => { const v = Math.min(1, i / 255 * 1.05); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); });
/** The glow of whoever can't be hurt, and what bounces off them. No clan has this colour. */
export const SAFE_COLOR = "#d8f3ff";
const SAFE = new THREE.Color(SAFE_COLOR), /** In this many seconds it fades. */ SAFE_FADE = 0.25;
const WHITE = new THREE.Color("#ffffff"), WARM = new THREE.Color("#ff9a4a"), BONE = new THREE.Color("#d9cbb2");

export class BreachView {
  readonly renderer: THREE.WebGLRenderer;
  readonly fx: Effects;
  readonly rubble: Rubble; readonly feel = new Feel(); private slashes = new Slashes();
  private scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(34, 1, 1, 160);
  private studio: Studio;
  readonly lamps = new LampMap();
  private rock = new Rock(); private wall = new GreatWall(); private decor = new Decor();
  private soft = software ? new THREE.PointLight("#ffd9a0", 0, 11, 1.1) : null;
  private skin: SkinId | null = null;
  private look!: Look;
  /** What sticks out of the rock, by the names in the look. */
  private layers = new Map<string, THREE.InstancedMesh>();
  private floor: THREE.Mesh | null = null; private floorKey = "";
  private hazard = new Hazard(); private hot = new THREE.Color();
  private planks = SKINS.dwarves.bridge.planks;
  private around: THREE.Group | null = null;
  private things = new Map<number, Thing>();
  private bodies = new Map<string, { look: string; body: Character; lamp: THREE.Color; x: number; y: number; swings: number; offX: number; offY: number; /** How high the cart lifts them. */ up: number }>();
  private fallen!: Fallen; private struck = new Map<string, { dx: number; dy: number; until: number }>();
  private flying = new Map<string, Flying>();
  private ghosts = new Map<string, THREE.Mesh>(); private ghost: THREE.Mesh | null = null; private ghostLook = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false }); private plate: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private marks = new Marks(this.scene);
  private mark: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private way: THREE.Mesh; private spot: THREE.Mesh;
  private cavein: CaveIn;
  private left = new Map<number, number>();
  private stale = true; private fresh = true; private dirty: number[] = [];
  private shining: { x: number; y: number; r: number; color: THREE.Color; power: number; flicker: number }[] = [];
  private pools: number[] = [];
  private flashes: Flash[] = [];
  private at = { x: 10, y: 10, zoom: 15 };
  private known: Known | null = null;
  private now = 0;
  private rocks: { level: LevelDef; content: Content } | null = null;
  private stones: Record<string, Stone> = {}; private solidMap: Uint8Array<ArrayBuffer> = new Uint8Array(0);
  /** 0..1: how close the wall is to falling, and how much the camera looks at it. */
  strain = 0; private watch = 0; private spotted = { x: 0, y: 0 };
  /** Seconds since the wall fell, or below 0 until it does. The camera goes there for that moment, wherever you are. */
  since = -99; private seen = false;
  /** Where the light of the breaking wall comes into the tunnels of your clan, and how far that is from the wall. */
  private rays: { x: number; y: number; far: number }[] | null = null;
  zoom = 0;
  shake = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.renderer.shadowMap.autoUpdate = true;
    this.studio = new Studio(this.renderer, this.scene, this.camera, "indoor", {});
    // The ledges of the rock are thin, and the light comes low: without this their shadows have steps in them.
    const soft = this.studio.rig.key.shadow; soft.radius = 2.3; soft.normalBias = 0.06;
    this.fx = new Effects(this.scene);
    this.rubble = new Rubble(many((g) => { mesh(g, cutStone, "#ffffff", [0, 0, 0], [1, 1, 1], { roughness: 0.95 }); }), software ? stuff(0.2) : brokenStone(stuff(0.2), this.wall.hot, this.wall.heat));
    this.wall.puff = (x, y, across) => {
      const C = SKINS[this.skin!].colors, close = Math.hypot(x - this.spotted.x, y - this.spotted.y) < 13; this.fx.shake(0.1);
      const lit = this.tmp.set(C.dust).lerp(WARM, 0.16).multiplyScalar(0.36).clone();
      for (const s of [-1, 1]) for (let n = 0; n < (close ? 3 : 1); n++) { const a = (s > 0 ? 0 : Math.PI) + (across ? Math.PI / 2 : 0); this.fx.smoke(x + (across ? (Math.random() - 0.5) * 2 : s * 0.8), 0.35 + n * 0.45, y + (across ? s * 0.8 : (Math.random() - 0.5) * 2), 1, lit, { a, cone: 1.1, speed: 7.5 - n * 1.6, up: 0.5 + n * 0.4, size: 1.15 + n * 0.25, life: 1.15, alpha: 0.5, glow: 1.01 }); }
      if (close) this.fx.sparks(x, 0.4, y, 3, "#ffb04a", { speed: 4, up: 5, size: 0.05, life: 0.7 });
    };
    this.rubble.solid = (x, y) => { const c = this.cell(x, y); return c > 0 && c !== CELL.HAZARD && c < 16; };
    this.rubble.landed = (x, y, size) => { if (Math.random() < 0.5) this.fx.dust(x, y, 2, { color: SKINS[this.skin!].colors.dust, y: 0.1, alpha: 0.3 }); if (size > 0.18) this.fx.shake(0.03); };
    this.cavein = new CaveIn(many((g) => { mesh(g, boulder, "#ffffff", [0, 0, 0], [0.5, 0.5, 0.5], { roughness: 0.95 }); }), software ? stuff(0.2) : brokenStone(stuff(0.2), { value: 0 }, this.wall.heat));
    this.cavein.landed = (x, y, up, size) => {
      if (!this.isNear(x, y)) return;
      const C = SKINS[this.skin!].colors, d = Math.hypot(x - this.at.x, y - this.at.y); this.fx.smoke(x, up, y, 2, this.dustColor.set(C.dust).multiplyScalar(0.32), { speed: 2.6, up: 0.6, size: 0.9, life: 0.9, alpha: 0.42 });
      this.rubble.throw(x, up, y, 3, C.rubble, { speed: 4, up: 4, size: 0.14, life: 1.6, spread: 0.4 }); if (d < 9) { this.fx.shake(0.05 * size); this.thud(1 - d / 9); }
    };
    this.cavein.lost = (x, y) => { for (let n = this.decor.lose(x, y); n > 0; n--) if (this.isNear(x, y)) { this.rubble.throw(x, 1, y, 4, "#8a5a30", { speed: 3, up: 3, size: 0.24, life: 2 }); this.fx.sparks(x, 1, y, 6, "#ffb04a", { speed: 3, up: 3 }); } };
    this.fallen = new Fallen(this.fx); this.fallen.solid = (x, y) => { const c = this.cell(x, y); return c > 0 && c !== CELL.HAZARD && c < 16; };
    this.fallen.landed = (x, y, hard) => { if (!this.isNear(x, y)) return; this.fx.dust(x, y, hard ? 7 : 2, { color: SKINS[this.skin!].colors.dust, y: 0.12, alpha: hard ? 0.4 : 0.25, size: hard ? 0.55 : 0.3, speed: hard ? 2.2 : 1 }); if (hard) this.fx.shake(0.1); };
    this.scene.add(this.fallen.obj, this.hazard.obj, this.rock.obj, this.wall.obj, this.decor.obj, this.rubble.obj, this.slashes.obj, this.lamps.air);
    if (this.soft) this.scene.add(this.soft);
    const flat = (o: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o });
    this.plate = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.72, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2), flat({ opacity: 0.9, depthTest: false })); this.plate.renderOrder = 8; this.plate.visible = false;
    // Four corners on the surface of the block. The lower edge empties with each hit.
    this.mark = new THREE.Mesh(new THREE.PlaneGeometry(1.13, 1.13).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, uniforms: { tint: { value: new THREE.Color() }, health: { value: 1 } },
      vertexShader: `varying vec2 p;
        void main() { p = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec2 p; uniform vec3 tint; uniform float health;
        void main() {
          vec2 q = abs(p);
          float corner = max(abs(max(q.x, q.y) - .85) - .066, .49 - min(q.x, q.y));
          float bar = health < 1. ? max(abs(p.y + .85) - .072, q.x - .43) : 1.;
          float d = min(corner, bar), aa = max(fwidth(p.x), fwidth(p.y));
          vec3 ink = vec3(.009, .012, .038);
          vec3 fill = bar < corner && p.x > (health - .5) * .86 ? ink : tint;
          gl_FragColor = vec4(mix(fill, ink, smoothstep(-aa, aa, d)), 1. - smoothstep(.055 - aa, .055 + aa, d));
          #include <colorspace_fragment>
        }`,
    }));
    this.mark.renderOrder = 7; this.mark.visible = false;
    const aim = flat({ color: "#ffffff", opacity: 0.55, depthTest: false });
    this.way = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.12).rotateX(-Math.PI / 2).translate(0.5, 0, 0), aim);
    this.spot = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 40).rotateX(-Math.PI / 2), aim);
    this.way.visible = this.spot.visible = false; this.way.renderOrder = this.spot.renderOrder = 9;
    this.scene.add(this.plate, this.mark, this.way, this.spot, this.cavein.obj);
    for (const m of [this.mark, this.plate]) m.position.y = 0.05;
  }
  private cell(x: number, y: number): number { const k = this.known; return !k || x < 0 || y < 0 || x >= k.w || y >= k.h ? CELL.BEDROCK : k.cells[Math.floor(y) * k.w + Math.floor(x)]; }

  /** The map changed, or somebody edited the blocks. */
  /** Takes away who and what lies around, for when it all begins again. */
  sweep(): void { this.fallen.clear(); this.rubble.clear(); }
  setMap(known: Known, level: LevelDef, content: Content): void {
    this.dress(skinOf(content), content.blocks.iron.blockColor);
    this.known = known; this.rocks = { level, content }; this.left.clear(); this.burning.clear(); this.dirty = []; this.stale = this.fresh = true;
    const { colors } = SKINS[this.skin!], look = this.look, rock = new THREE.Color(level.rockColor), no = new THREE.Color("#000000");
    this.stones = {};
    for (const kind of [...BLOCKS.slice(1), "keg", "unknown", "edge"]) {
      const own = content.blocks[kind]?.blockColor, [ore, glow] = look.ore[kind] ?? [0, 0], c = kind === "unknown" ? new THREE.Color(colors.unknown) : kind === "edge" ? new THREE.Color(colors.bedrock) : kind === "stone" ? rock.clone().lerp(new THREE.Color(own), 0.25) : rock.clone();
      this.stones[kind] = { color: c, tint: own ? (kind === "iron" || kind === "gem" ? this.calm(new THREE.Color(own)) : new THREE.Color(own)) : no, ore, glow, high: kind === "edge" ? 1.32 : kind === "unknown" ? 1.1 : kind === "stone" ? HIGH + 0.06 : kind === "wood" ? 0.52 : kind === "keg" ? 0.16 : kind === "chest" ? 0.62 : HIGH };
    }
  }
  /** Ore in the rock: less loud than whoever walks past it. Only what sticks out of it has the full colour. */
  private calm(c: THREE.Color): THREE.Color { const l = c.r * 0.3 + c.g * 0.55 + c.b * 0.15; return c.lerp(new THREE.Color(l, l, l), 0.45).multiplyScalar(0.62); }
  /** Throws away everything that was made for another skin. */
  private dress(skin: SkinId, ore: string): void {
    if (skin === this.skin) return;
    this.skin = skin; this.look = LOOKS[skin];
    for (const m of this.layers.values()) this.drop(m);
    this.layers.clear();
    for (const t of this.things.values()) trash(t.obj);
    for (const f of this.flying.values()) trash(f.obj);
    for (const d of this.bodies.values()) d.body.dispose();
    for (const g of this.ghosts.values()) { g.geometry.dispose(); g.removeFromParent(); }
    this.things.clear(); this.flying.clear(); this.bodies.clear(); this.ghosts.clear(); this.ghost = null; this.rubble.clear(); this.fallen.clear();
    this.layFloor(null, 0, 0);
    this.play?.story.dispose(); this.play = null;
    const { colors, hazard, bridge, light } = SKINS[skin];
    this.rock.style(this.look.cut); this.decor.dress(this.look, ore);
    this.hazard.restyle(hazard); this.hot.set(hazard.hot).lerp(new THREE.Color(hazard.flow), 0.6);
    this.planks = bridge.planks;
    this.studio.set("indoor", { look: light.look, grade: light.grade });
    this.lamps.dust = light.dust;
  }
  private drop(m: THREE.InstancedMesh): void { m.removeFromParent(); m.geometry.dispose(); m.dispose(); }
  changed(at: number[]): void { for (const i of at) { this.left.delete(i); this.dirty.push(i); } this.stale = true; }
  strike(id: string): void { this.bodies.get(id)?.body.strike(); }
  knock(i: number, ore: boolean): void { this.rock.knock(i, ore); }
  chip(i: number, left: number): void { this.left.set(i, left); this.dirty.push(i); this.stale = true; }

  // ---------------------------------------------------------------- what happens

  /** A light that is gone in a moment. */
  light(x: number, y: number, r: number, color: THREE.ColorRepresentation, power: number, life = 0.25): void { if (this.flashes.length < 24) this.flashes.push({ x, y, r, color: new THREE.Color(color), power: power * (this.look.floor.kind === "ice" ? 0.4 : 1), age: 0, life }); }
  /** The camera is pushed this way. */
  kick(x: number, y: number, much: number): void { const d = Math.hypot(x, y) || 1; this.feel.kick(x / d, y / d, much * this.shake); }
  /** The fuse of this keg burns for so many seconds. */
  fuse(i: number, seconds: number): void { this.burning.set(i, this.now + seconds + 0.2); }
  private burning = new Map<number, number>();
  /** A boulder comes down close by. */
  thud: (near: number) => void = () => {};
  punch(much: number): void { this.feel.punch(much * this.shake); }
  /** Somebody is hit, from this way and by a clan of this colour. */
  hit(id: string, color?: string, dx = 0, dy = 0): void { this.bodies.get(id)?.body.hit(color, dx, dy); }
  /** A blow on somebody who can't be hurt. */
  block(id: string): void { this.bodies.get(id)?.body.block(); }
  /** Somebody is knocked out by a blow this way. Their body flies off as soon as the server says that they are down. */
  knockOut(id: string, dx: number, dy: number): void { this.struck.set(id, { dx, dy, until: this.now + 1 }); }
  /** The last blow of a match: the camera goes there, and time goes slower for this many seconds. */
  last(x: number, y: number, seconds: number): void { this.blow = { x, y, left: seconds, all: seconds }; if (Math.hypot(x - this.at.x, y - this.at.y) > 9) { this.at.x = x; this.at.y = y + 0.5; this.at.zoom = this.zoom * 0.86; } }
  private blow: { x: number; y: number; left: number; all: number } | null = null;
  /** The arc of a weapon. */
  slash(x: number, y: number, a: number, side: number, color: string): void { this.slashes.add(x, 0.78, y, a, side, color); }
  /** The wall between the clans comes down. */
  fall(): void {
    const s = this.spotted, C = SKINS[this.skin!].colors;
    if (!this.seen) this.wall.near(this.at.x, this.at.y, s);
    this.wall.fall(this.rubble, s); this.punch(0.5);
    // Splinters and sparks from all the seams, right when it lets go.
    for (let n = -5; n <= 5; n++) {
      const across = this.cell(s.x, s.y + 3) !== CELL.WALL && this.cell(s.x + 3, s.y) === CELL.WALL, x = s.x + (across ? n * 1.1 : 0), y = s.y + (across ? 0 : n * 1.1);
      this.fx.sparks(x, 0.6 + Math.random() * 1.6, y, 5, "#ffd08a", { speed: 6, up: 5, size: 0.06, life: 0.6 }); this.rubble.throw(x, 1.4, y, 3, C.rubble, { speed: 4.5, up: 5, size: 0.13, life: 2.4, spread: 0.7 });
    }
  }
  /** How much of a show the fall is right now: 0 is your own dwarf, 1 is the wall. */
  get show(): number {
    const R = this.rocks?.content.world.main, t = this.since; if (!R || t < -R.wallBefore || t > R.wallAfter + 0.55) return 0;
    const k = t < 0 ? (t + R.wallBefore) / Math.min(0.85, R.wallBefore || 1) : (R.wallAfter + 0.5 - t) / 0.55, c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c);
  }
  /** The light of the cracks shines into the tunnels, further and further. So you see it at home too. */
  private shine(cells: Uint8Array, w: number, h: number, L: LampMap): void {
    if (!this.rays) {
      const far = new Int16Array(w * h).fill(-1), queue: number[] = [], open = (i: number) => cells[i] === CELL.FLOOR || cells[i] === CELL.HAZARD || (cells[i] >= 16 && cells[i] < CELL.UNKNOWN);
      for (let i = w; i < cells.length - w; i++) if (open(i) && [1, -1, w, -w].some((d) => cells[i + d] === CELL.WALL)) { far[i] = 0; queue.push(i); }
      this.rays = [];
      for (const i of queue) { if (far[i] % 3 === 1 && this.rays.length < 70) this.rays.push({ x: i % w + 0.5, y: Math.floor(i / w) + 0.5, far: far[i] }); if (far[i] < 34) for (const d of [1, -1, w, -w]) if (open(i + d) && far[i + d] < 0) { far[i + d] = far[i] + 1; queue.push(i + d); } }
    }
    const s = this.strain, beat = 0.75 + 0.25 * Math.sin(this.now * 13) * Math.sin(this.now * 7.3);
    for (const r of this.rays) { const much = s * s * 1.5 * beat * Math.max(0, 1 - r.far / (6 + s * 32)); if (much > 0.02 && Math.abs(r.x - this.at.x) < 26 && Math.abs(r.y - this.at.y) < 18) L.add(r.x, r.y, 4.2, this.wall.heat.value, much); }
  }
  /** A cart rolls over a joint of the rails here. */
  clack: (x: number, y: number) => void = () => {};
  /** The carts that you can see. */
  get carts(): readonly CartSeen[] { return this.decor.seen; }
  private cores = new Map<number, { x: number; y: number }>();
  /** Where the core of this clan stands, or stood. */
  coreAt(team: number): { x: number; y: number } | null { return this.cores.get(team) ?? null; }
  /** How many thirds of a core are left. It gets smaller and restless. */
  hurtCore(team: number, left: number): void { this.thirds.set(team, left); }
  private thirds = new Map<number, number>();
  get wallStands(): boolean { return this.wall.standing; }

  // ---------------------------------------------------------------- the mountain

  private layFloor(level: LevelDef | null, w: number, h: number): void {
    const key = level ? `${w} ${h} ${level.floorColor}` : "";
    if (this.floorKey === key) return;
    this.floorKey = key;
    if (this.floor) { this.floor.geometry.dispose(); trash(this.floor); this.floor = null; }
    if (this.around) { trash(this.around); this.around = null; }
    if (!level) return;
    const F = this.look.floor, m = solid({ color: software ? level.floorColor : "#ffffff", roughness: 0.95 });
    lampLit(m, 0.5);
    const more = {
      dirt: `// Trodden earth with gravel in it, and puddles where it is low.
        vec2 pp = p * 3.4 + n.rg, pid = floor(pp), ph = fract(sin(vec2(dot(pid, vec2(12.9, 78.2)), dot(pid, vec2(39.3, 11.1)))) * 43758.5), pd = fract(pp) - .5 - (ph - .5) * .45; float pr = (.07 + .2 * fract(ph.x * 7.7)) * step(mix(1.02 - .3 * smoothstep(.52, .7, n.b), .52, smoothstep(.02, .5, near)), fract(ph.y * 5.3)), dome = max(0., pr * pr - dot(pd, pd)), peb = smoothstep(0., .004, dome); c *= 1. - .35 * smoothstep(.09, .0, length(pd - vec2(-.03, .04)) - pr) * step(.01, pr); c = mix(c, c * (1.35 + ph.x) + .01, peb * stones); h = sqrt(dome) * .5 * stones + m.b * .025 + n.r * .03; wet_ = smoothstep(.62, .7, n.g * .7 + m.r * .3 + .06) * wet; c *= 1. - .62 * wet_; rough_ = mix(.95, .08, wet_); h *= 1. - wet_;`,
      ice: `// Clear ice: white cracks at two depths, and snow that was blown over it.
        float a = abs(m.g - .5), b = abs(texture2D(noise, p * .23 + 3.1).r - .5); c *= .8 + .4 * n.r; c += vec3(.16, .24, .28) * smoothstep(.022, .0, a) * smoothstep(.4, .6, n.g + .1) + vec3(.05, .1, .13) * smoothstep(.05, .0, b); float snow = smoothstep(.56, .8, n.r * .72 + texture2D(noise, p * .16 + 2.3).r * .28 + near * .5); c = mix(c, vec3(.62, .74, .84), snow * .8); rough_ = mix(.1, .95, snow); h = snow * .03;`,
      moon: `// Fine dust with craters of all sizes.
        vec2 cp = p * .42; vec2 id = floor(cp), f = fract(cp) - .5; float r1 = fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.5), rad = .12 + .3 * r1; vec2 o = vec2(fract(r1 * 17.), fract(r1 * 31.)) * .3 - .15; float d = length(f - o) / rad, bowl = smoothstep(1., .55, d) * step(.45, r1), lip = smoothstep(.25, .0, abs(d - 1.05)) * step(.45, r1); c *= 1. - .3 * bowl; c *= 1. + .35 * lip; h = lip * .09 - bowl * .08 + m.b * .03; vec4 g = texture2D(noise, p * 1.1); c *= 1. + .5 * smoothstep(.16, .1, g.a) * stones;`,
    }[F.kind];
    patch(m, {
      key: `floor-${F.kind}`, uniforms: { noise: noiseUniform, base: { value: new THREE.Color(level.floorColor) }, second: { value: new THREE.Color(F.second) }, stones: { value: F.stones }, wet: { value: F.wet } },
      head: "uniform sampler2D noise; uniform vec3 base, second; uniform float stones, wet; float floorH, floorRough;",
      color: `vec2 p = vAt.xz; vec4 n = texture2D(noise, p * .07), m = texture2D(noise, p * .31 + n.rg * .1); float near = smoothstep(.0, .55, texture2D(rockMap, p / mapSize).r), h = 0., wet_ = 0., rough_ = .95;
        vec3 c = mix(base, mix(base, second, .5), smoothstep(.35, .7, n.r * .6 + m.g * .4)); c *= .76 + .48 * m.r;
        ${more}
        // Dust and dark where the floor meets the rock.
        c *= 1. - .5 * near; diffuseColor.rgb = c; floorH = h; floorRough = rough_;`,
      rough: "roughnessFactor = floorRough;",
      normal: "vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx); float det = dot(sx, a); normal = normalize(max(abs(det), 1e-9) * normal - sign(det) * (dFdx(floorH) * a + dFdy(floorH) * b));",
    });
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(w + 24, h + 24).rotateX(-Math.PI / 2), m);
    this.floor.position.set(w / 2, 0, h / 2); this.floor.receiveShadow = true;
    this.around = this.look.around?.(w, h) ?? null;
    this.scene.add(this.floor, ...(this.around ? [this.around] : []));
  }

  private rebuild(): void {
    const { w, h, cells } = this.known!, { level, content } = this.rocks!, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), fresh = this.fresh;
    this.stale = this.fresh = false;
    this.layFloor(level, w, h);
    this.hazard.set(this.known!);
    const open = (i: number) => cells[i] === CELL.FLOOR || cells[i] === CELL.HAZARD || (cells[i] >= 16 && cells[i] < CELL.UNKNOWN);
    // What the light and the floor need to know.
    if (this.solidMap.length !== w * h) this.solidMap = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) this.solidMap[i] = open(i) ? 0 : cells[i] === CELL.WALL ? 235 : 255;
    this.lamps.setRock(this.solidMap, w, h, small ? 4 : 5);
    this.rock.size(w, h);
    const kindOf = (k: number) => BLOCKS[k] ?? (k === CELL.UNKNOWN ? "unknown" : k === CELL.WALL ? "edge" : k === CELL.KEG ? "keg" : "edge");
    this.rock.set(cells, (i) => this.left.get(i) ?? 1, (i) => this.stones[kindOf(cells[i])] ?? this.stones.dirt, fresh ? null : this.dirty);
    this.dirty = [];
    if (fresh) { this.cavein.reset(w, h); this.wall.set(this.look, cells, w, h); this.strain = 0; this.seen = false; }
    this.rays = null;

    const used = new Map<string, number>(), other = new THREE.Color();
    const put: Put = (shape, color, x, up, y, sx, sy, sz, rx = 0, ry = 0, rz = 0) => {
      const n = used.get(shape) ?? 0, r = this.layer(shape, n);
      r.setMatrixAt(n, m.compose(p.set(x, up, y), rx || ry || rz ? q.setFromEuler(e.set(rx, ry, rz)) : q.identity(), s.set(sx, sy, sz))); r.setColorAt(n, color); used.set(shape, n + 1);
    };
    this.shining = []; this.pools = [];
    for (let i = 0; i < cells.length; i++) {
      const k = cells[i], x = i % w, y = Math.floor(i / w);
      if (k === CELL.HAZARD && (x + y) % 2 === 0) this.pools.push(i);
      if (k < CELL.STONE || k === CELL.WALL || k === CELL.BEDROCK || k === CELL.HAZARD || k > 10) continue;
      const kind = kindOf(k), own = content.blocks[kind]?.blockColor ?? "#ffffff", left = this.left.get(i) ?? 1, sides: [boolean, boolean, boolean, boolean] = [x + 1 < w && open(i + 1), y + 1 < h && open(i + w), x > 0 && open(i - 1), y > 0 && open(i - w)], near = sides.includes(true);
      const front = y > 0 && sides[3], high = (front ? Math.min(0.62, this.stones[kind].high) : this.stones[kind].high) * (0.5 + 0.5 * left);
      this.look.block({ i, x: x + 0.5, y: y + 0.5, high, kind, rock: this.stones.dirt.color, color: own, open: sides, shade: (c, much = near ? 1 : 0.55) => other.set(c).multiplyScalar(much) } satisfies Block, put);
      const L = this.look.shine[kind];
      if (L) this.shining.push({ x: x + 0.5, y: y + (sides[1] ? 1 : 0.5), r: L.r * (near ? 1 : 0.65), color: new THREE.Color(L.color || own), power: L.power * (near ? 1 : 0.6), flicker: L.flicker ?? 0 });
    }
    // Something old in the rock: never two on one screen, and never the same as the one next to it.
    for (let gy = 0; gy * 12 < h && !software; gy++) for (let gx = 0; gx * 18 < w; gx++) {
      const a = some(gx * 7.7 + gy * 3.1 + w), b = some(gx * 2.3 + gy * 9.9 + 5), i = Math.floor(gy * 12 + 3 + b * 6) * w + Math.floor(gx * 18 + 4 + a * 10); if (cells[i] !== CELL.DIRT) continue;
      put(`fossil${(gx * 2 + gy * 3) % FOSSILS.length}`, other.set(this.stones.dirt.color).lerp(BONE, 0.5).multiplyScalar(0.62), i % w + 0.5, this.rock.top(i) - 0.035, Math.floor(i / w) + 0.5, 1.25, 1, 1.25, (a - 0.5) * 0.16, (b - 0.5) * 2.4, (b - 0.5) * 0.2);
    }
    for (const [name, r] of this.layers) { r.count = used.get(name) ?? 0; r.visible = r.count > 0; r.instanceMatrix.needsUpdate = true; if (r.instanceColor) r.instanceColor.needsUpdate = true; }
    for (const [i, t] of this.things) if (cells[i] !== t.c) { trash(t.obj); this.things.delete(i); }
    for (let i = 0; i < cells.length; i++) if (teamOf(cells[i]) && !this.things.has(i)) this.things.set(i, this.furnish(cells[i], i, fresh));
    if (fresh) { this.cores.clear(); this.thirds.clear(); }
    for (const t of this.things.values()) if ((t.c & 15) === BUILT.core && t.light) this.cores.set(teamOf(t.c), { x: t.x + 0.5, y: t.y + 0.5 });
    this.decor.set(cells, w, h, level.rockColor, this.now, fresh, this.known!.rails);
  }
  /** The mesh of this shape, with room for one more than `n`. It grows when it is full. */
  private layer(name: string, n: number): THREE.InstancedMesh {
    const old = this.layers.get(name);
    if (old && n < old.instanceMatrix.count) return old;
    const r = new THREE.InstancedMesh(old?.geometry ?? (name.startsWith("fossil") ? many(FOSSILS[Number(name[6])]) : this.look.shapes[name]()), name === "crystal" ? GEM() : plain(), old ? n * 2 : 128);
    r.setColorAt(0, WHITE);
    if (old) { r.instanceMatrix.array.set(old.instanceMatrix.array); r.instanceColor!.array.set(old.instanceColor!.array); old.removeFromParent(); old.dispose(); }
    r.castShadow = name !== "nugget" && name !== "crystal"; r.receiveShadow = true; r.frustumCulled = false;
    this.layers.set(name, r); this.scene.add(r);
    return r;
  }

  private furnish(k: number, i: number, fresh: boolean): Thing {
    const { w, cells } = this.known!, obj = new THREE.Group(), color = TEAM_COLORS[teamOf(k)], what = BUILDINGS.find((b) => BUILT[b] === (k & 15))!, L = this.look.lights[what], x = i % w + 0.5, y = Math.floor(i / w) + 0.5;
    const t: Thing = { c: k, obj, x, y, move: undefined, light: L ? { ...L, color: L.color ?? color } : null, tint: new THREE.Color(L?.color ?? color), born: fresh ? -9 : this.now };
    obj.position.set(x, 0, y); this.scene.add(obj);
    if (what === "bridge") bridge(obj, color, this.planks, cells, i, w);
    // The core covers two by two blocks, and the first of them draws it.
    else if (what === "core" && (cells[i - 1] === k || cells[i - w] === k)) { t.light = null; return t; }
    else t.move = this.look.furnish(what, obj, color, i);
    melt(obj, plain());
    return t;
  }

  // ---------------------------------------------------------------- pointing

  private ray = new THREE.Raycaster(); private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.35); private v3 = new THREE.Vector3(); private v2 = new THREE.Vector2();
  /** Where on the floor the mouse points. */
  pointAt(px: number, py: number): { x: number; y: number } {
    this.ray.setFromCamera(this.v2.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), this.camera);
    this.ray.ray.intersectPlane(this.plane, this.v3);
    return { x: this.v3.x, y: this.v3.z };
  }
  toScreen(x: number, y: number, up: number): { x: number; y: number } {
    const v = this.v3.set(x, up, y).project(this.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }
  /** Shows where something would be built. */
  setGhost(at: { x: number; y: number; ok: boolean; what: Build } | null, color = "#ffffff"): void {
    this.plate.visible = !!at;
    if (this.ghost) this.ghost.visible = false;
    if (!at) return;
    const key = `${at.what} ${color}`; let g = this.ghosts.get(key);
    if (!g) { g = new THREE.Mesh(many((o) => { this.look.furnish(at.what as Building, o, color, 1); }), this.ghostLook); g.renderOrder = 8; this.ghosts.set(key, g); this.scene.add(g); }
    this.ghost = g; g.visible = true; g.position.set(Math.floor(at.x) + 0.5, 0.02 + Math.abs(Math.sin(this.now * 4)) * 0.05, Math.floor(at.y) + 0.5);
    this.ghostLook.color.set(at.ok ? "#c8ffcf" : "#ff6a5a"); this.plate.position.set(g.position.x, 0.05, g.position.z); this.plate.scale.setScalar(1 + Math.sin(this.now * 8) * 0.04);
    this.plate.material.color.set(at.ok ? "#7dff8a" : "#ff4a3a");
  }
  /** Marks the block that a swing would hit. */
  setMark(i: number): void {
    const { w, cells } = this.known!, c = cells[i];
    this.mark.visible = !!BLOCKS[c] || c === CELL.KEG || upright(c);
    if (!this.mark.visible) return;
    this.mark.position.set(i % w + 0.5, upright(c) ? 1.02 : Math.max(0.55, this.rock.top(i)), Math.floor(i / w) + 0.5);
    const tint = this.mark.material.uniforms.tint.value as THREE.Color;
    tint.set(c === CELL.KEG ? "#ff4433" : c === CELL.DIRT || upright(c) ? "#ffe8ac" : this.rocks!.content.blocks[BLOCKS[c]].blockColor);
    this.mark.material.uniforms.health.value = this.left.get(i) ?? 1;
  }
  /** A line that shows where a shot goes, with a circle for how wide a bomb blows up. */
  setAim(from: { x: number; y: number }, shot: { angle: number; far: number; wide: number } | null): void {
    this.way.visible = !!shot; this.spot.visible = !!shot?.wide;
    if (!shot) return;
    this.way.position.set(from.x, 0.3, from.y); this.way.rotation.y = -shot.angle; this.way.scale.x = Math.max(0.01, shot.far);
    this.spot.position.set(from.x + Math.cos(shot.angle) * shot.far, 0.3, from.y + Math.sin(shot.angle) * shot.far); this.spot.scale.setScalar(shot.wide || 1);
  }

  // ---------------------------------------------------------------- the way over the floor

  private steps: THREE.InstancedMesh | null = null; private route: { x: number; y: number }[] = []; private routeAt = -9; private seenWay = 0;
  /** Glowing marks on the floor, along the tunnels to this place. null lets them go out. */
  trail(to: { x: number; y: number } | null, from: { x: number; y: number }, color: string): void {
    this.seenWay = Math.max(0, Math.min(1, this.seenWay + (to ? 0.05 : -0.05)));
    if (!this.steps) { if (!to) return; const s = new THREE.Shape(); s.moveTo(-0.2, -0.26); s.lineTo(0.04, -0.26); s.lineTo(0.26, 0); s.lineTo(0.04, 0.26); s.lineTo(-0.2, 0.26); s.lineTo(0.02, 0); s.closePath(); this.steps = new THREE.InstancedMesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 26); this.steps.setColorAt(0, WHITE); this.steps.frustumCulled = false; this.scene.add(this.steps); }
    const m = this.steps; m.visible = this.seenWay > 0.01; if (!m.visible) return;
    if (to && this.now - this.routeAt > 0.4) { this.routeAt = this.now; this.route = this.wayTo(from, to); }
    let n = 0, walked = 0, next = 0.9 + this.now * 1.6 % 0.9; const c = this.tmp;
    for (let i = 1; i < this.route.length && n < 26; i++) {
      const a = this.route[i - 1], b = this.route[i], l = Math.hypot(b.x - a.x, b.y - a.y) || 1e-3;
      for (; next < walked + l && n < 26; next += 0.9) {
        const k = (next - walked) / l, x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k; if (!this.isOpen(Math.floor(y) * this.known!.w + Math.floor(x))) continue;
        this.stepAt.makeRotationY(-Math.atan2(b.y - a.y, b.x - a.x)).setPosition(x, 0.045, y); m.setMatrixAt(n, this.stepAt);
        m.setColorAt(n++, c.set(color).multiplyScalar(this.seenWay * Math.min(1, (next - 0.7) * 0.8) * Math.max(0, 1 - next / 23) * (0.75 + 0.45 * Math.sin(next * 1.4 - this.now * 7))));
      }
      walked += l;
    }
    m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
  private stepAt = new THREE.Matrix4();
  /** The quickest way on the map as you know it: rather through a tunnel than through the rock. */
  private wayTo(from: { x: number; y: number }, to: { x: number; y: number }): { x: number; y: number }[] {
    const { w, h, cells } = this.known!, back = new Int32Array(w * h).fill(-1), cost = new Int32Array(w * h).fill(1e9), start = Math.floor(from.y) * w + Math.floor(from.x), end = Math.floor(to.y) * w + Math.floor(to.x), rows: number[][] = [[start]]; cost[start] = 0;
    for (let c = 0; c < rows.length; c++) for (const i of rows[c] ?? []) {
      if (cost[i] < c) continue; if (i === end) { rows.length = 0; break; }
      for (const d of [1, -1, w, -w]) {
        const j = i + d, k = cells[j]; if (j < 0 || j >= w * h || k === CELL.BEDROCK || k === CELL.WALL || k === CELL.UNKNOWN) continue;
        const n = c + (k === CELL.HAZARD ? 6 : passable(k) ? 1 : 4); if (n < cost[j]) { cost[j] = n; back[j] = i; (rows[n] ??= []).push(j); }
      }
    }
    if (back[end] < 0) return [];
    const way: { x: number; y: number }[] = []; for (let i = end; i >= 0; i = back[i]) way.push({ x: i % w + 0.5, y: Math.floor(i / w) + 0.5 }); way.reverse(); way[0] = { x: from.x, y: from.y };
    // As straight as the tunnels let you.
    const clear = (a: { x: number; y: number }, b: { x: number; y: number }) => { const l = Math.hypot(b.x - a.x, b.y - a.y), nx = -(b.y - a.y) / (l || 1) * 0.3, ny = (b.x - a.x) / (l || 1) * 0.3; for (let d = 0; d <= l; d += 0.25) for (const s of [-1, 1]) if (!this.isOpen(Math.floor(a.y + (b.y - a.y) * d / (l || 1) + ny * s) * w + Math.floor(a.x + (b.x - a.x) * d / (l || 1) + nx * s))) return false; return true; };
    const out = [way[0]]; for (let i = 0; i < way.length - 1;) { let j = i + 1; while (j + 1 < way.length && j - i < 14 && clear(way[i], way[j + 1])) j++; out.push(way[j]); i = j; } return out;
  }

  // ---------------------------------------------------------------- every frame

  private isFloor = (i: number) => { const c = this.known!.cells[i]; return c === CELL.FLOOR || c === CELL.HAZARD || (c >= 16 && c < CELL.UNKNOWN); };
  /** Floor that you can walk on, so nothing solid stands on it. */
  private isOpen = (i: number) => passable(this.known!.cells[i]); private topOf = (i: number) => this.rock.top(i);
  private isNear = (x: number, y: number) => Math.abs(x - this.at.x) < this.at.zoom * Math.max(1, innerWidth / innerHeight) * 0.62 + 3 && Math.abs(y - this.at.y) < this.at.zoom + 3;
  private dustColor = new THREE.Color();
  private tmp = new THREE.Color(); private drip = 0; private away: { x: number; y: number } = { x: 0, y: 0 };
  /** `bag` says how full somebody's bag is, 0..1. */
  update(state: BreachState, me: string, pos: (p: Player) => Pos, dt: number, focus: { x: number; y: number }, wide: boolean, sees: (x: number, y: number) => boolean, bag: (p: Player) => number): void {
    if (!this.known || !this.rocks) return;
    const real = dt; if (this.blow && (this.blow.left -= real) <= -1.2) this.blow = null; dt = this.feel.step(dt) * (this.blow && this.blow.left > 0 ? 0.27 : 1);
    if (this.blow && !this.feast) { focus = this.blow; wide = false; } this.now += dt;
    this.queue.shift()?.();
    if (this.stale) this.rebuild();
    this.rock.settle(dt);
    this.rock.work(focus.x, focus.y, this.now < 0.5 ? 99 : small || software ? 1 : 3, this.now < 0.5 ? Infinity : 2);
    const { w, h } = this.known, self = state.players.get(me), now = this.now, L = this.lamps, reach = this.at.zoom * Math.max(1, innerWidth / innerHeight) * 0.62;
    const near = (x: number, y: number, r = 4) => Math.abs(x - this.at.x) < reach + r && Math.abs(y - this.at.y) < reach + r;
    const { world, modes } = this.rocks.content, R = world.main;
    if (self?.alive && self.inGame && !wide && state.phase === "playing" && this.show < 0.1) {
      this.marks.ring(focus.x, focus.y, 0.54, "#fff5c9", { width: 0.08 });
      this.marks.ring(focus.x, focus.y, 0.45, TEAM_COLORS[self.team]);
    }
    L.begin(); if (this.blow) { L.add(this.blow.x, this.blow.y + 1.2, 7.5, WARM, 1.5); L.add(this.blow.x, this.blow.y, 3, WARM, 0.9); }
    if (!self?.alive) this.rock.you.value.z = Math.max(0, this.rock.you.value.z - dt * 6);

    const won = state.phase === "results";
    for (const [id, p] of state.players) {
      const party = this.feast?.at.get(id), at = party ?? pos(p), shown = this.feast ? !!party : p.alive && p.inGame && sees(at.x, at.y) && near(at.x, at.y, 3), hat = clothesOf(this.rocks.content as never, p), look = `${colorOf(p)} ${COLORS[p.color % COLORS.length]} ${hat.hat} ${hat.accent}`;
      let d = this.bodies.get(id);
      if (!shown || d?.look !== look) { if (d && (d.look !== look || !p.alive || !p.inGame || !sees(at.x, at.y))) { const s = this.struck.get(id); if (s && !p.alive && d.body.obj.visible && s.until > now) { const [coat, own, hat_, accent] = d.look.split(" "); this.fallen.add(d.body, `${this.skin} ${d.look}`, { pick: p.pick, sword: p.sword, bow: p.bow, armour: p.armour }, () => wear(this.look.character(coat, own), hat_, accent), s.dx, s.dy, d.lamp); } else d.body.dispose(); this.struck.delete(id); this.bodies.delete(id); d = undefined; } else if (d) d.body.obj.visible = false; if (!shown) continue; }
      if (!d) { const [coat, own, hat_, accent] = look.split(" "); d = { look, body: new Character(() => wear(this.look.character(coat, own), hat_, accent)), lamp: new THREE.Color("#ffe0ae").lerp(this.tmp.set(coat), 0.12), x: at.x, y: at.y, swings: -1, offX: 0, offY: 0, up: 0 }; this.scene.add(d.body.obj); this.bodies.set(id, d); if (this.since > 0 && this.since < 4) d.body.grown(); }
      d.body.obj.visible = true;
      // Friends walk through each other, but on the screen they stand next to each other.
      if (p.riding && !party) d.offX = d.offY = 0;
      else if (!party && id !== me) {
        let px = 0, py = 0;
        for (const [other, o] of state.players) if (other !== id && o.alive && o.inGame && o.team === p.team) { const b = pos(o), ex = at.x + d.offX - b.x, ey = at.y + d.offY - b.y, far = Math.hypot(ex, ey); if (far > 0.95) continue; const turn = far > 0.05 ? Math.atan2(ey, ex) : p.color * 2.4, much = (0.95 - far) * (other === me ? 1 : 0.5); px += Math.cos(turn) * much; py += Math.sin(turn) * much; }
        const e = Math.min(1, dt * 9); d.offX += (px - (px || py ? 0 : d.offX)) * e; d.offY += (py - (px || py ? 0 : d.offY)) * e; const l = Math.hypot(d.offX, d.offY); if (l > 0.7) { d.offX *= 0.7 / l; d.offY *= 0.7 / l; }
        for (const [a, b] of [[at.x + d.offX * 1.5, at.y], [at.x, at.y + d.offY * 1.5]]) if (!this.isOpen(Math.floor(b) * w + Math.floor(a))) { if (b === at.y) d.offX *= 0.5; else d.offY *= 0.5; }
      }
      let foe = false;
      for (const o of state.players.values()) if (o.alive && o.inGame && o.team !== p.team && Math.hypot(o.x - p.x, o.y - p.y) < 3.4 && sees(o.x, o.y)) foe = true;
      const ahead = this.cell(at.x + Math.cos(at.aim) * 0.95, at.y + Math.sin(at.aim) * 0.95), wall = ahead > 0 && ahead < 16 && ahead !== CELL.HAZARD;
      d.body.update(p, at.x + d.offX, at.y + d.offY, at.aim, { fighting: foe, wall, bag: bag(p), dashing: p.dashT > 0, still: p.riding, happy: !!party || (won && p.alive) }, dt);
      d.up += ((p.riding && !party ? 0.5 : 0) - d.up) * (1 - Math.exp(-dt * 16)); d.body.obj.position.y += d.up;
      // Nobody can hurt them yet. It fades in the last moment, so that you see when it is over.
      const safe = party ? 0 : Math.min(1, safeFor(p, state, (modes[state.mode] ?? Object.values(modes)[0]).prepare, R) / SAFE_FADE); d.body.safe(safe);
      if (safe > 0) L.add(at.x, at.y, 1.9, SAFE, 1.1 * safe);
      const mine = id === me; if (mine) {
        // Something in front of you: another dwarf, or what is left of the wall.
        let hid = this.since > -1 && this.since < 7 && Math.abs(at.x - this.spotted.x) < 3; const front = this.cell(at.x, at.y + 0.75); if (front > 0 && front < 16 && front !== CELL.HAZARD) hid = true;
        d.body.outline(foe ? "#ffefad" : TEAM_COLORS[p.team] ?? "#ffffff", hid || foe ? 0.6 : 0); this.rock.you.value.set(at.x, at.y, Math.min(1, this.rock.you.value.z + dt * 6));
      }
      if (p.swings !== d.swings) { if (foe && d.swings >= 0) this.slash(at.x, at.y, at.aim, p.swings % 2 ? 1 : -1, TEAM_COLORS[p.team] ?? "#ffffff"); d.swings = p.swings; }
      // Everybody carries their own light, and that is what you see coming.
      // And under everybody the floor is a little lighter, in the colour of their clan.
      L.add(at.x, at.y, 1.7, this.tmp.set(TEAM_COLORS[p.team] ?? "#ffffff").lerp(WARM, 0.35), mine ? 0.9 : 0.75);
      L.add(at.x + Math.cos(at.aim) * 0.25, at.y + Math.sin(at.aim) * 0.25, mine ? 8.5 : 6.5, d.lamp, mine ? 2.1 : 1.5, 0.82, at.aim);
      if (p.dashT > 0 && Math.random() < dt * 40) this.fx.dust(at.x, at.y, 1, { color: SKINS[this.skin!].colors.dust, y: 0.15, alpha: 0.35 });
      else if (Math.hypot(at.x - d.x, at.y - d.y) > 0.75) { d.x = at.x; d.y = at.y; this.fx.dust(at.x - Math.cos(at.aim) * 0.2, at.y - Math.sin(at.aim) * 0.2, 1, { color: SKINS[this.skin!].colors.dust, y: 0.08, alpha: 0.18 }); }
    }
    for (const [id, d] of this.bodies) if (!state.players.has(id)) { d.body.dispose(); this.bodies.delete(id); }
    if (this.soft) { this.soft.position.set(focus.x, 1.8, focus.y); this.soft.intensity = 14; }

    for (const [id, a] of state.arrows) {
      const f = this.fly(id, (g) => { this.look.arrow(g, TEAM_COLORS[a.team]); g.rotation.y = -Math.atan2(a.vy, a.vx); }, dt), x = a.x + a.vx * f.age, y = a.y + a.vy * f.age;
      f.obj.position.set(x, 0.62, y); f.obj.visible = sees(x, y);
      if (f.obj.visible) L.add(x, y, 1.8, this.tmp.set(TEAM_COLORS[a.team]), 0.9);
    }
    for (const [id, b] of state.bombs) {
      // A throw can land in unbroken rock. Keep the fuse and warning above its surface.
      const landing = Math.floor(b.ty) * w + Math.floor(b.tx), high = this.isFloor(landing) ? 0 : this.rock.top(landing);
      const f = this.fly(id, (g) => this.look.bomb(g), real), k = Math.min(1, f.age / b.fly), x = b.x + (b.tx - b.x) * k, y = b.y + (b.ty - b.y) * k, up = 0.18 + high * k + Math.sin(k * Math.PI) * 1.6;
      f.obj.position.set(x, up, y); f.obj.rotation.set(k < 1 ? f.age * 9 : 0, 0, k < 1 ? f.age * 6 : 0);
      const burn = Math.max(0, f.age - b.fly), beat = Math.abs(Math.sin(burn * (8 + burn * 14))); f.obj.scale.setScalar(k < 1 ? 1.15 : 1.15 + 0.3 * beat);
      f.obj.visible = sees(x, y);
      // Enemy bombs and your own can hurt you. Warn at the landing spot even during the throw.
      if (f.obj.visible && sees(b.tx, b.ty) && near(b.tx, b.ty, R.bombRadius)) {
        const danger = b.team !== self?.team || b.owner === me || modes[state.mode]?.friendlyFire;
        if (danger) this.marks.spot(b.tx, b.ty, R.bombRadius, "#ff4935", f.age / b.fuse, { y: high, alpha: 0.83 });
        else this.marks.ring(b.tx, b.ty, R.bombRadius, TEAM_COLORS[b.team], { y: high, width: 0.055, alpha: 0.55 });
      }
      if (f.obj.visible) { L.add(x, y, 3.2, this.tmp.set("#ff9a3a"), 0.9 + beat * 1.1); if (Math.random() < dt * 45) this.fx.sparks(x, up + 0.35, y, 1, "#ffd27a", { speed: 1.2, up: 1.6, size: 0.05, life: 0.3 }); }
    }
    for (const [id, b] of state.sacks) {
      const f = this.fly(id, (g) => sack(g, this.rocks!.content.blocks.gem.blockColor, this.rocks!.content.blocks.iron.blockColor), dt), up = Math.min(1, f.age / 0.35);
      f.obj.position.set(b.x, Math.sin(up * Math.PI) * 0.7 + Math.abs(Math.sin(now * 2.4 + b.x)) * 0.1 * up, b.y); f.obj.rotation.y = now * 0.7 + b.x; f.obj.scale.setScalar(0.4 + 0.75 * up); f.obj.visible = sees(b.x, b.y) && near(b.x, b.y, 2);
      if (f.obj.visible) { L.add(b.x, b.y, 2.4, this.tmp.set("#5cf2d6"), 0.8 + 0.25 * Math.sin(now * 4)); if (Math.random() < dt * 2.5) this.fx.star(b.x + (Math.random() - 0.5) * 0.5, 0.3 + Math.random() * 0.4, b.y + (Math.random() - 0.5) * 0.4, 0.16, "#c8fff4", 0.35); }
    }
    for (const [i, u] of this.burning) {
      if (now > u || this.known.cells[i] !== CELL.KEG) { this.burning.delete(i); continue; }
      const x = i % w + 0.5, y = Math.floor(i / w) + 0.5, beat = 0.5 + 0.5 * Math.sin((u - now) * -34); L.add(x, y, 4.4, this.tmp.set("#ff7a20"), 1.2 + beat * 2.2);
      this.marks.ring(x, y, R.kegRadius, "#ff4935", { urgent: 1 });
      if (Math.random() < dt * 70) this.fx.sparks(x + 0.05, 0.95, y, 2, "#ffd27a", { speed: 2, up: 3, size: 0.06, life: 0.35 });
    }
    for (const [id, f] of this.flying) if (!state.arrows.has(id) && !state.bombs.has(id) && !state.sacks.has(id)) { trash(f.obj); this.flying.delete(id); }

    // From so far away nobody sees the shadow of a fence, and each of them costs a draw.
    const shade = !wide; for (const t of this.things.values()) if (t.obj.userData.shade !== shade) { t.obj.userData.shade = shade; t.obj.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = shade; }); }
    for (const t of this.things.values()) {
      t.obj.visible = near(t.x, t.y, 3) && !this.cavein.gone(t.x, t.y); if (!t.obj.visible) continue;
      t.move?.(now);
      const k = Math.min(1, (now - t.born) / 0.35); t.obj.scale.setScalar(k < 1 ? Math.max(0.01, 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2) : 1);
      if (t.light) L.add(t.x + (t.light.dx ?? 0), t.y + (t.light.dy ?? 0), t.light.r, t.tint, t.light.power * k * (1 - (t.light.flicker ?? 0) * (0.5 + 0.3 * Math.sin(now * 11 + t.x) + 0.2 * Math.sin(now * 23 + t.y))));
      if ((t.c & 15) === BUILT.core && t.light) { const left = this.thirds.get(teamOf(t.c)) ?? 3, heart = t.obj.children.find((o) => o.name === "moves"); if (heart && left < 3) { heart.scale.setScalar(0.55 + left * 0.14 + Math.sin(now * (22 - left * 5)) * 0.03); heart.rotation.z = Math.sin(now * 9) * 0.1; if (Math.random() < dt * 5) this.fx.sparks(t.x + 0.5, 1.1, t.y + 0.5, 2, t.tint, { speed: 3, up: 4, size: 0.05, life: 0.5 }); } }
      if ((t.c & 15) === BUILT.forge && Math.random() < dt * 5) { if (Math.random() < 0.6) this.fx.sparks(t.x, 0.5, t.y + 0.4, 2, "#ffb04a", { speed: 1.4, up: 3, size: 0.05, life: 0.7 }); else this.fx.smoke(t.x, 1.65, t.y - 0.2, 1, "#6a625c", { speed: 0.2, up: 0.9, size: 0.45, life: 1.6, alpha: 0.28 }); }
    }
    for (const g of this.shining) if (near(g.x, g.y) && !this.cavein.gone(g.x, g.y)) L.add(g.x, g.y, g.r, g.color, g.power * (1 - g.flicker * (0.5 + 0.5 * Math.sin(now * 1.9 + g.x * 3 + g.y * 5))));
    const cold = SKINS[this.skin!].hazard.sparks < 0.5;
    for (const i of this.pools) { const x = i % w + 0.5, y = Math.floor(i / w) + 0.5; if (near(x, y)) L.add(x, y, cold ? 2 : 3, this.hot, (cold ? 0.22 : 0.62) + 0.1 * Math.sin(now * 1.3 + x * 2 + y)); }
    this.decor.update(now, L, this.at, reach, dt, [...state.carts].map(([key, c]) => { const team = Number(key), rider = [...state.players.values()].find((p) => p.riding && p.alive && p.inGame && p.team === team); return { team, s: c.s, full: loadOf(c) / Math.max(1, R.cartLoad), rider: rider && pos(rider) }; }), this.bodies.get(me));
    for (const c of this.decor.seen) {
      if (!near(c.x, c.y, 2)) continue;
      this.marks.ring(c.x, c.y, 0.62, TEAM_COLORS[c.team], { width: 0.05, alpha: 0.45 }); L.add(c.x, c.y, 2.2, this.tmp.set(TEAM_COLORS[c.team]), 0.5 + 0.5 * Math.min(1, c.full));
      if (!c.clack) continue;
      this.clack(c.x, c.y);
      for (const side of [-1, 1]) this.fx.sparks(c.x - Math.sin(c.a) * 0.25 * side, 0.12, c.y + Math.cos(c.a) * 0.25 * side, 2, "#ffcf7a", { speed: 1.6, up: 1.4, size: 0.04, life: 0.25 });
    }
    this.wall.update(now, dt, this.strain, L, this.at, reach);
    if (this.strain > 0.05 && this.wall.standing) this.shine(this.known.cells, w, h, L);
    for (let n = this.flashes.length - 1; n >= 0; n--) { const f = this.flashes[n]; f.age += dt; if (f.age >= f.life) { this.flashes.splice(n, 1); continue; } L.add(f.x, f.y, f.r, f.color, f.power * (1 - f.age / f.life) ** 1.6); }
    if (this.strain > 0 && this.wall.standing) this.crumble(dt);
    // Water that drips from the roof, somewhere close.
    if ((this.drip -= dt) < 0 && !software) { this.drip = 0.25 + Math.random() * 0.5; const x = this.at.x + (Math.random() - 0.5) * reach * 1.6, y = this.at.y + (Math.random() - 0.5) * reach * 1.2; if (this.cell(x, y) === CELL.FLOOR) { if (this.skin !== "astronauts") { this.fx.sparks(x, 2.6, y, 1, "#bfe6ff", { speed: 0, up: -1, size: 0.05, life: 0.42 }); this.fx.ring(x, y, 0.28, "#bfe6ff", 0.5, 0.03, 0.35); } else this.fx.smoke(x, 0.4, y, 1, "#a9a0d8", { speed: 0.15, up: 0.1, size: 0.3, life: 2, alpha: 0.1 }); } }

    this.hazard.update(dt, this.fx, focus);
    const a = this.feast ? 1 : state.safe, bad = a < 1;
    this.cavein.update(a, dt, this.isFloor, this.topOf, this.stones.dirt.color, this.isNear);
    if (bad) {
      // Dust rolls ahead of it, wherever you see the edge.
      const C = SKINS[this.skin!].colors, X = w / 2 * a, Y = h / 2 * a; this.fx.trauma = Math.max(this.fx.trauma, 0.12);
      for (let n = 0; n < 3; n++) if (Math.random() < dt * 22) { const side = Math.random() < 0.5, s = Math.random() < 0.5 ? -1 : 1, x = side ? w / 2 + s * X : this.at.x + (Math.random() - 0.5) * reach * 2, y = side ? this.at.y + (Math.random() - 0.5) * reach * 1.6 : h / 2 + s * Y; if (near(x, y, 1) && this.isFloor(Math.floor(y) * w + Math.floor(x))) this.fx.smoke(x, 0.4, y, 1, this.dustColor.set(C.dust).multiplyScalar(0.3), { a: side ? (s > 0 ? Math.PI : 0) : s > 0 ? -Math.PI / 2 : Math.PI / 2, cone: 0.8, speed: 2.2, up: 0.5, size: 1.1, life: 1.4, alpha: 0.4 }); }
    }
    this.fallen.update(dt, L);
    this.rubble.update(dt); this.slashes.update(dt);

    // Whoever is close to the wall sees it crack. And when it falls everybody goes there: the closest place with a tunnel that ends at it.
    const party = this.feast; if (party) {
      // On the left of the list, or above it.
      const t = now - party.since, side = Math.min(1, Math.max(0, (t - 1.7) / 0.5)), tall = innerHeight > innerWidth; wide = false; this.at.zoom = tall ? 10 : 7.6;
      focus = { x: party.core.x + (tall ? 0 : side * 2.6), y: party.core.y + (tall ? 1.6 + side * 1.4 : 1.25) };
      L.add(party.core.x, party.core.y + 2.6, 8, this.tmp.set("#ffc98a"), this.look.floor.kind === "ice" ? 0.6 : 1.6); L.add(party.core.x, party.core.y, 7, this.tmp.set(TEAM_COLORS[party.team]), (this.look.floor.kind === "ice" ? 0.7 : 1.5) + Math.sin(now * 5) * 0.3);
      // Paper is only for the end of the match.
      if (party.last && Math.random() < dt * (t < 1.5 ? 14 : 3)) this.fx.confetti(party.core.x + (Math.random() - 0.5) * 6, 3.4, party.core.y + (Math.random() - 0.3) * 4, 6, { colors: [TEAM_COLORS[party.team], "#ffffff", "#ffd34d"] });
    }
    const show = this.show; if (!show) this.seen = false;
    if (this.wall.standing && !this.seen) { const mouth = (s: { x: number; y: number; across: boolean }) => [-1.5, 1.5].some((d) => { const x = s.x + (s.across ? 0 : d), y = s.y + (s.across ? d : 0); return this.cell(x, y) === CELL.FLOOR; }); this.far = this.wall.near(focus.x, focus.y, this.spotted, mouth); this.seen = show > 0;
      // You look along your own side of it, so that you see how high it is, and then what is behind it.
      if (this.seen) this.swing = this.cell(this.spotted.x, this.spotted.y + 2.5) === CELL.WALL || this.cell(this.spotted.x, this.spotted.y - 2.5) === CELL.WALL ? (focus.x < this.spotted.x ? -0.85 : 0.85) : focus.y < this.spotted.y ? 0.5 : 0; }
    const look = !wide && this.strain > 0.3 && this.far < 9 && this.wall.standing ? 1 : 0; this.watch += (look - this.watch) * (1 - Math.exp(-dt * (look ? 2.2 : 1.1)));
    const pull = Math.max(show, Math.min(0.5, 4 / Math.max(5, this.far + 1)) * this.watch * (this.since < 0 ? 1 : 0));
    this.away.x = focus.x + (this.spotted.x - focus.x) * pull; this.away.y = focus.y + (this.spotted.y - focus.y) * pull;
    if (show > 0) wide = false;
    const wideZoom = Math.max(h + 3, (w + 3) / Math.max(0.5, innerWidth / innerHeight)), zoom = (wide ? wideZoom : this.zoom * (this.blow ? 0.84 : 1) * (small ? 0.86 : 1) * Math.max(1, Math.min(1.55, innerHeight / innerWidth))) * (1 + this.watch * 0.1 * (1 - show) + show * 0.02), k = show > 0 ? 1 - Math.exp(-real * 30) : 1 - Math.exp(-(this.blow ? real : dt) * (wide ? 4 : this.glide ? 3.2 : 9));
    this.at.x += ((wide ? w / 2 : this.away.x) - this.at.x) * k; this.at.y += ((wide ? h / 2 : this.away.y - (innerHeight > innerWidth && !party ? 1.35 * (1 - show) : 0)) - this.at.y) * k; if (!party) this.at.zoom += (zoom - this.at.zoom) * (1 - Math.exp(-dt * 5));
    this.fx.update(dt);
    const size = `${innerWidth} ${innerHeight}`; if (size !== this.sized) { this.sized = size; this.studio.resize(innerWidth, innerHeight, small); }
    this.studio.pace(real * 1000);
    const back = this.at.zoom / 2 / Math.tan(this.camera.fov / 2 * Math.PI / 180), sh = this.fx.trauma ** 2 * 0.42 * this.shake, jx = (Math.sin(now * 71) + Math.sin(now * 113) * 0.5) * sh, jy = (Math.cos(now * 57) + Math.sin(now * 97) * 0.5) * sh, flat = (wide ? 0.95 : 0.77) - show * 0.27, level = back * Math.sqrt(1 - flat * flat), yaw = show * this.swing + (1 - show) * this.pan;
    this.camera.position.set(this.at.x + jx + Math.sin(yaw) * level, back * flat, this.at.y + Math.cos(yaw) * level + jy + 0.2);
    this.camera.lookAt(this.at.x + jx, 0.2 + show * 0.7, this.at.y + jy + 0.2);
    this.feel.aim(this.camera, back); this.camera.updateMatrixWorld();
    this.marks.draw();
    L.draw(this.renderer);
    this.studio.look(this.at.x, 0.5, this.at.y, Math.max(9, this.at.zoom * 0.95));
    this.studio.render(real);
  }
  /** You look at somebody else, so the camera takes its time. */
  glide = false;
  /** Side angle for the TV camera. Players keep north at the top. */
  pan = 0;
  private sized = ""; private far = 99; private swing = 0;
  /** Dust and small stones from the wall, with every shake more. */
  private crumble(dt: number): void {
    const s = this.strain, at = this.at, C = SKINS[this.skin!].colors;
    // It rains grit from the roof, everywhere.
    if (Math.random() < dt * (2 + s * 16)) { const x = at.x + (Math.random() - 0.5) * 17, y = at.y + (Math.random() - 0.5) * 10; if (this.cell(x, y) === CELL.FLOOR) { this.rubble.throw(x, 4.2, y, 1 + Math.floor(s * 3), C.rubble, { speed: 0.5, up: -3, size: 0.06 + s * 0.06, life: 1.5, spread: 0.25 }); this.fx.smoke(x, 2.4, y, 1, C.dust, { speed: 0.15, up: -1.2, gravity: 2, size: 0.5 + s * 0.3, life: 1, alpha: 0.2 }); } }
    if (Math.random() < dt * (3 + s * 26)) { const p = this.spotted, a = (Math.random() - 0.5) * 12, x = p.x + (Math.random() < 0.5 ? -1 : 1), y = p.y + a; if (Math.abs(p.x - at.x) < 16) { this.fx.dust(x, y, 1, { color: C.dust, y: 1.4 * Math.random(), alpha: 0.35 }); if (Math.random() < 0.6) this.rubble.throw(x, 1.5 + Math.random() * 0.6, y, 1 + Math.floor(s * 2), C.rubble, { speed: 1.4, up: 1, size: 0.09 + s * 0.08, life: 1.6, a: x < p.x ? Math.PI : 0, cone: 1.6 }); } }
  }

  // ---------------------------------------------------------------- the menu

  private mugs = new Map<string, Promise<string>>(); private queue: (() => void)[] = []; private shots: { target: THREE.WebGLRenderTarget; lens: THREE.PerspectiveCamera } | null = null;
  /** A picture of the head of this dwarf, as an address for an image. The same one is only drawn once. */
  mug(coat: string, own: string, hat: string, accent: string, whole = false): Promise<string> {
    const key = `${this.skin} ${coat} ${own} ${hat} ${accent} ${whole}`, old = this.mugs.get(key); if (old) return old;
    const made = new Promise<string>((done) => this.queue.push(() => done(this.shoot(coat, own, hat, accent, whole)))); this.mugs.set(key, made); return made;
  }
  private lit(): void {
    if (this.stage.children.some((o) => o instanceof THREE.HemisphereLight)) return;
    const sun = new THREE.DirectionalLight("#fff3dd", 3), back = new THREE.DirectionalLight("#8fb4ff", 1.6); sun.position.set(3, 5, 4); back.position.set(-3, 3, -4);
    this.stage.add(new THREE.HemisphereLight("#dfe8ff", "#5a4f58", 1.3), sun, back);
  }
  /** Draws in the stage of the menu, without the light of the mountain. */
  private apart(draw: () => void): void { const power = lamplight.lampPower.value, cave = lamplight.cave.value.clone(); lamplight.lampPower.value = 0; lamplight.cave.value.set(0, 0, 1e4, 1e4); draw(); lamplight.lampPower.value = power; lamplight.cave.value.copy(cave); }
  private shoot(coat: string, own: string, hat: string, accent: string, whole: boolean): string {
    const S = whole ? 320 : 192, r = this.renderer, body = new Character(() => wear(this.look.character(coat, own), hat, accent)), was = this.stage.background, clear = r.getClearAlpha(), px = new Uint8Array(S * S * 4);
    if (this.shots && this.shots.target.width !== S) { this.shots.target.dispose(); this.shots = null; }
    if (!this.shots) { const target = new THREE.WebGLRenderTarget(S, S, { samples: software ? 0 : 4 }), lens = new THREE.PerspectiveCamera(27, 1, 0.1, 20); if (whole) { lens.position.set(0.8, 1.9, 5.4); lens.lookAt(0, 1.06, 0); } else { lens.position.set(0.7, 1.75, 4.2); lens.lookAt(0, 1.38, 0); }; this.shots = { target, lens }; }
    this.lit(); this.stage.background = null; this.stage.add(body.obj);
    body.grown(); for (let n = 0; n < 12; n++) body.update({ pick: 1, sword: 1, bow: 0, armour: 0, swings: 0 }, 0, 0, 1.15, { fighting: false, bag: 0, dashing: false }, 0.1); body.empty();
    this.apart(() => { r.setClearAlpha(0); r.setRenderTarget(this.shots!.target); r.clear(); r.render(this.stage, this.shots!.lens); r.readRenderTargetPixels(this.shots!.target, 0, 0, S, S, px); r.setRenderTarget(null); r.setClearAlpha(clear); });
    body.dispose(); this.stage.background = was;
    const c = document.createElement("canvas"), g = c.getContext("2d")!; c.width = c.height = S; const out = g.createImageData(S, S);
    // From light to what a screen shows, and the right way up.
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = ((S - 1 - y) * S + x) * 4, b = (y * S + x) * 4; for (let k = 0; k < 3; k++) out.data[b + k] = SRGB[px[a + k]]; out.data[b + 3] = px[a + 3]; }
    g.putImageData(out, 0, 0); return c.toDataURL("image/png");
  }

  private feast: { team: number; at: Map<string, Pos>; core: { x: number; y: number }; obj: THREE.Group; since: number; last: boolean } | null = null;
  /** The clan that won stands in its own hall around its core, whole again. 0 is nobody. */
  celebrate(team: number, state: BreachState): void {
    if ((this.feast?.team ?? 0) === team) return;
    if (this.feast) { trash(this.feast.obj); this.feast = null; this.cavein.obj.visible = true; }
    const core = this.cores.get(team), k = this.known; if (!team || !core || !k) return;
    const at = new Map<string, Pos>(), places = [[-0.85, 1.75], [0.85, 1.75], [-2.05, 0.95], [2.05, 0.95], [0, 2.75], [-1.75, 2.7], [1.75, 2.7], [-2.2, -0.4], [2.2, -0.4]].filter(([x, y]) => this.isFloor(Math.floor(core.y + y) * k.w + Math.floor(core.x + x)));
    let n = 0; for (const [id, p] of state.players) if (p.team === team && p.inGame && n < 9) { const [x, y] = places[n] ?? [(n % 3 - 1) * 1.2, 1.8 + n * 0.3]; n++; at.set(id, { x: core.x + x, y: core.y + y, aim: Math.PI / 2 - x * 0.12 }); }
    const obj = new THREE.Group(); this.look.furnish("core", obj, TEAM_COLORS[team], 0); melt(obj, plain()); obj.position.set(core.x - 0.5, 0, core.y - 0.5); this.scene.add(obj);
    this.feast = { team, at, core, obj, since: this.now, last: !state.winner.endsWith("round") }; this.cavein.obj.visible = false; this.rubble.clear(); this.fallen.clear(); this.blow = null;
    this.at.x = core.x; this.at.y = core.y + 1; this.at.zoom = 9; this.punch(0.5);
  }
  private stage = new THREE.Scene();
  private skipped = 0;
  /** The game in three small plays, for the menu and the explanation, with your own character in it. Gives back which one is playing. */
  story(to: HTMLCanvasElement[], who: { coat: string; own: string; hat: string; accent: string; foe: number; gem: string }, now: number, fresh = false): number {
    const { coat, own, hat, accent, foe, gem } = who, look = `${coat} ${own} ${hat} ${accent} ${foe} ${gem}`, r = this.renderer, size = r.getSize(this.v2), n = r.getPixelRatio(), t = now / 1000;
    if (!this.skin) return 0;
    if (this.play?.look !== look) { this.play?.story.dispose(); const c = SKINS[this.skin].colors; this.play = { look, story: new Story(this.look, coat, own, hat, accent, c.rubble, gem, foe), all: true }; }
    if (fresh) this.play.all = true;
    const part = this.play.story.update(t), alone = to.length === 1;
    // Without graphics acceleration, every fourth frame is enough.
    if (software && this.skipped++ % 4 && !this.play.all) return part;
    to.forEach((c, k) => {
      const which = alone ? part : k, W = Math.min(size.x, 272), H = Math.min(size.y, Math.round(W * 0.6));
      // The other two stand still. They are only drawn again when the play goes on to the next.
      if (which !== part && !this.play!.all && this.part === part) return;
      this.play!.story.at(which, W / H); r.setRenderTarget(null); r.setViewport(0, 0, W, H); r.setScissor(0, 0, W, H); r.setScissorTest(true);
      this.apart(() => r.render(this.play!.story.obj, this.play!.story.lens));
      if (c.width !== Math.round(W * n) || c.height !== Math.round(H * n)) { c.width = Math.round(W * n); c.height = Math.round(H * n); }
      c.getContext("2d")!.drawImage(r.domElement, 0, r.domElement.height - c.height, c.width, c.height, 0, 0, c.width, c.height);
    });
    r.setScissorTest(false); r.setViewport(0, 0, size.x, size.y); this.part = part; this.play.all = false;
    return part;
  }
  private play: { look: string; story: Story; all: boolean } | null = null; private part = 0;

  private fly(id: string, make: (g: THREE.Group) => void, dt: number): Flying {
    let f = this.flying.get(id);
    if (!f) { f = { obj: new THREE.Group(), age: 0, x: 0, y: 0 }; make(f.obj); melt(f.obj, plain()); this.scene.add(f.obj); this.flying.set(id, f); } else f.age += dt;
    return f;
  }
}
